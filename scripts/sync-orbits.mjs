import { readFile, writeFile, rename } from 'node:fs/promises'
import { parse } from 'csv-parse/sync'
import { json2satrec, propagate } from 'satellite.js'
import { FEEDS, HOUR, mission, navigation, validRow, validSnapshot, epochMs } from '../src/services/snapshot.ts'
import { pathToFileURL } from 'node:url'

export function buildSnapshot(csv, publishedAt, retrievedAt) {
  const feeds = {}
  const seen = new Set()
  for (const feed of FEEDS) {
    const best = new Map()
    const rows = parse(csv[feed], {columns:true, bom:true, skip_empty_lines:true, trim:true})
    for (const row of rows) {
      if (!validRow(row, retrievedAt)) continue
      if (feed === 'active' ? !mission(row) && !navigation(row.OBJECT_NAME) : !/\bDEB\b/.test(row.OBJECT_NAME)) continue
      const id = +row.NORAD_CAT_ID
      if (seen.has(id) || (best.has(id) && epochMs(best.get(id)) >= epochMs(row))) continue
      const state = propagate(json2satrec(row), new Date(retrievedAt))
      if (!state || !Object.values(state.position).every(Number.isFinite)) continue
      best.set(id,row)
    }
    // Keep a bounded, stable sample for each debris family, excluding parent spacecraft.
    feeds[feed] = [...best.values()].sort((a,b)=>a.NORAD_CAT_ID-b.NORAD_CAT_ID)
      .slice(0,feed === 'active' ? 1000 : 30)
    for (const row of feeds[feed]) seen.add(+row.NORAD_CAT_ID)
  }
  const snapshot = {schema:1,publishedAt,retrievedAt,feeds}
  if (!validSnapshot(snapshot,retrievedAt)) throw new Error('Invalid or incomplete catalog. Keeping the previous snapshot.')
  return snapshot
}

export async function synchronize(previous, request = fetch, now = Date.now(), clock = Date.now, lastCheck = 0) {
  // GP releases have their own timetable. A late download should not skip
  // the following release. Guard directory reads separately from GP downloads.
  if (now - Math.max(lastCheck,previous?.retrievedAt ?? 0) <= HOUR) return null
  async function get(path) {
    const response = await request('https://celestrak.org/NORAD/elements/'+path, {
      redirect:'manual', signal:AbortSignal.timeout(45000),
      headers:{'User-Agent':'NETRA educational viewer (github.com/PavanDurgaSaiGupta/netra-isro)'}
    })
    if (response.status !== 200) throw new Error('CelesTrak '+path+' returned '+response.status+'. Stopped without retries. Inspect usage and provider availability.')
    return response.text()
  }
  const directory = JSON.parse(await get('jsonDir.php'))
  const stamp = directory.find(entry=>entry.FILE_NAME==='gp-data.csv')?.FILE_MTIME
  const publishedAt = Date.parse(stamp?.replace(' ','T').replace(' UTC','Z'))
  if (!(publishedAt > 0) || publishedAt > now + 300000) throw new Error('Unexpected GP timestamp')
  if (previous && previous.publishedAt >= publishedAt) return null
  const csv = {}
  for (const feed of FEEDS) csv[feed] = await get('gp.php?GROUP='+feed+'&FORMAT=csv')
  const snapshot = buildSnapshot(csv,publishedAt,clock())
  if (previous && FEEDS.some(key=>previous.feeds[key].length > 5 && snapshot.feeds[key].length < previous.feeds[key].length * .75)) {
    throw new Error('Catalog shrank unexpectedly. Review the upstream feeds.')
  }
  // A later release can contain an older estimate. Retain the newer epoch only
  // for the same physical object, still present and still propagating.
  if (previous) {
    for (const feed of FEEDS) {
      const prior = new Map(previous.feeds[feed].map(row=>[+row.NORAD_CAT_ID,row]))
      snapshot.feeds[feed] = snapshot.feeds[feed].map(row=>{
        const last=prior.get(+row.NORAD_CAT_ID)
        if (!last || !row.OBJECT_ID || row.OBJECT_ID!==last.OBJECT_ID || epochMs(last)<=epochMs(row)) return row
        const state=propagate(json2satrec(last),new Date(snapshot.retrievedAt))
        return state && Object.values(state.position).every(Number.isFinite) ? last : row
      })
    }
  }
  return snapshot
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2]
  const previous = JSON.parse(await readFile(file,'utf8'))
  if (!validSnapshot(previous)) throw new Error('Previous catalog failed validation')
  const checkedFile = file + '.checked'
  const lastCheck = Number(await readFile(checkedFile,'utf8').catch(error=>{
    if (error.code==='ENOENT') return 0
    throw error
  }))
  const now = Date.now()
  const snapshot = await synchronize(previous,fetch,now,Date.now,lastCheck)
  if (snapshot) {
    await writeFile(file+'.tmp',JSON.stringify(snapshot)+'\n')
    await rename(file+'.tmp',file)
    const old = new Map(Object.values(previous.feeds).flat().map(row=>[row.NORAD_CAT_ID,epochMs(row)]))
    const rows = Object.values(snapshot.feeds).flat()
    const advanced = rows.filter(row=>old.has(row.NORAD_CAT_ID) && epochMs(row)>old.get(row.NORAD_CAT_ID))
    console.log('New provider release',new Date(snapshot.publishedAt).toISOString(),advanced.length,'updated epochs including navigation overlays')
  } else if (now - Math.max(lastCheck,previous.retrievedAt)>HOUR) {
    await writeFile(checkedFile,String(Date.now())+'\n')
    console.log('Directory checked. No newer GP release.')
  } else console.log('Directory check skipped within one hour of the last check.')
}

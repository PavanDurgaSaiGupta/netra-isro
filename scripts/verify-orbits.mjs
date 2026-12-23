import { readFile, appendFile } from 'node:fs/promises'
import { setTimeout as wait } from 'node:timers/promises'
import { CATALOG_URL, catalogItems } from '../src/services/catalog.ts'
import { epochMs, HOUR, validSnapshot } from '../src/services/snapshot.ts'
import { computeState } from '../src/services/satelliteData.ts'

const expected = JSON.parse(await readFile(process.argv[2],'utf8'))
if (!validSnapshot(expected)) throw new Error('Invalid local snapshot')

// Allow the GitHub CDN to finish publishing. Never retry requests to CelesTrak.
let verified = false
for (const delay of [0,15,30,60,90,120]) {
  await wait(delay * 1000)
  try {
    const res = await fetch(CATALOG_URL,{signal:AbortSignal.timeout(15000),cache:'no-cache'})
    if (!res.ok) throw new Error('GitHub snapshot HTTP '+res.status)
    const data = await res.json()
    if (!validSnapshot(data) || JSON.stringify(data)!==JSON.stringify(expected)) {
      throw new Error('Public snapshot does not yet match the checked out file')
    }
    verified = true
    break
  } catch (error) {
    console.warn(error.message)
  }
}
if (!verified) throw new Error('Public snapshot verification failed')

const now=Date.now()
const items=catalogItems(expected)
const failed=items.filter(item=>!computeState(item,new Date(now),'celestrak'))
const older=items.filter(item=>now-epochMs(item.omm)>48*HOUR)
const report=[
  '## Public catalog verified',
  'Provider release '+new Date(expected.publishedAt).toISOString(),
  'Snapshot saved '+new Date(expected.retrievedAt).toISOString(),
  'Propagated '+(items.length-failed.length)+' of '+items.length+' objects.',
  'Epochs over 48 hours old ('+older.length+') '+older.map(item=>item.noradId).join(', '),
].join('\n\n')+'\n'
console.log(report)
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY,report)
if (failed.length) throw new Error('Propagation failed for '+failed.map(x=>x.noradId).join(', '))
if (now-expected.publishedAt>=6*HOUR) throw new Error('The public release is at least six hours old. Check upstream availability.')

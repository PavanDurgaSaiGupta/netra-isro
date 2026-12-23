import type { OMMJsonObject } from 'satellite.js'
import { SEED_CATALOG, type SeedItem } from './seedCatalog'
import { classifyOrbit } from './satelliteData'
import { FEEDS, HOUR, validSnapshot, mission, type Snapshot } from './snapshot'

export const CATALOG_URL = 'https://raw.githubusercontent.com/PavanDurgaSaiGupta/netra-isro/netra-data/catalog.json'
const indexed = new Map(SEED_CATALOG.map(s=>[s.noradId,s]))

function object(row: OMMJsonObject, debris: boolean): SeedItem {
  const noradId = +row.NORAD_CAT_ID
  const known = indexed.get(noradId)
  return {
    id: known?.id ?? (debris ? 'deb-' : 'isro-') + noradId,
    name: row.OBJECT_NAME, noradId,
    type: debris ? 'debris' : noradId === 25544 ? 'station' : 'payload',
    orbitClass: classifyOrbit(+row.MEAN_MOTION, +row.INCLINATION),
    color: debris ? '#ff7845' : '#60ebce',
    operator: debris ? 'ORBITAL DEBRIS' : known?.operator ?? (row.OBJECT_NAME==='NISAR' ? 'NASA / ISRO' : 'ISRO'),
    conjunctionRisk: known?.conjunctionRisk ?? (debris ? 'MEDIUM' : 'LOW'),
    launchYear: +row.OBJECT_ID.slice(0,4) || known?.launchYear || 0,
    tle1: '', tle2: '', omm: row,
  }
}

export function catalogItems(snapshot: Snapshot) {
  return FEEDS.flatMap(group => snapshot.feeds[group]
    .filter(row => group !== 'active' || mission(row))
    .map(row => object(row, group !== 'active')))
}

// A single atomic object store. Storage restrictions must never disable tracking.
function offline(value?: Snapshot): Promise<Snapshot | null> {
  return new Promise((resolve,reject)=>{
    const open = indexedDB.open('netra-orbits',1)
    open.onupgradeneeded = ()=> open.result.createObjectStore('catalog')
    open.onerror = open.onblocked = ()=> reject(new Error('Storage unavailable'))
    open.onsuccess = ()=>{
      const db = open.result
      const tx = db.transaction('catalog',value ? 'readwrite' : 'readonly')
      const store = tx.objectStore('catalog')
      const get = store.get('latest')
      get.onsuccess = ()=>{
        if (value && (!validSnapshot(get.result) || get.result.publishedAt < value.publishedAt)) store.put(value,'latest')
      }
      tx.oncomplete = ()=>resolve(get.result ?? null)
      tx.onabort = ()=>reject(tx.error)
      db.close()
    }
  })
}

let memory: Snapshot | null = null
let pending: ReturnType<typeof load> | undefined
async function load() {
  const cached = memory ?? await offline().catch(()=>null)
  if (cached && validSnapshot(cached)) memory = cached
  let network = false
  try {
    const res = await fetch(CATALOG_URL, {cache:'no-cache',signal:AbortSignal.timeout(7500)})
    if (!res.ok) throw new Error('Catalog HTTP ' + res.status)
    const candidate = await res.json()
    if (!validSnapshot(candidate) || (memory && candidate.publishedAt < memory.publishedAt)) {
      throw new Error('Invalid or older snapshot')
    }
    network = true
    if (!memory || candidate.publishedAt > memory.publishedAt) {
      memory = candidate
      void offline(candidate).catch(()=>{})
    }
  } catch (err) {
    console.warn('NETRA snapshot unavailable',err)
  }
  if (!memory) return {items: SEED_CATALOG, status: 'SEED' as const, fetchedAt:0, snapshot:null}
  const fresh = Date.now() - memory.publishedAt < 6 * HOUR
  return {items:catalogItems(memory), status:network && fresh ? 'ONLINE' as const : 'CACHE' as const,
    fetchedAt: memory.retrievedAt, snapshot:memory}
}

export function loadCatalog() {
  return pending ??= load().finally(()=>{pending=undefined})
}

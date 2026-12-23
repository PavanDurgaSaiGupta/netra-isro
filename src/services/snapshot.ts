import type { OMMJsonObject } from 'satellite.js'

export const FEEDS = ['active','cosmos-2251-debris','fengyun-1c-debris','cosmos-1408-debris','iridium-33-debris'] as const
export type Feed = typeof FEEDS[number]
export type Snapshot = {
  schema: 1
  retrievedAt: number
  publishedAt: number
  feeds: Record<Feed, OMMJsonObject[]>
}

export function navigation(name: string) {
  if (/^(IRNSS-|NVS-)/.test(name)) return 'irnss'
  if (/^NAVSTAR /.test(name)) return 'gps-ops'
  if (/^GSAT\d+ .*GALILEO/.test(name)) return 'galileo'
  if (/^BEIDOU/.test(name)) return 'beidou'
  return null
}

export function mission(row: OMMJsonObject) {
  return +row.NORAD_CAT_ID === 25544 ||
    /^(CARTOSAT-|RISAT-|RESOURCESAT-|OCEANSAT-|EOS-\d|GSAT-|INSAT-|ASTROSAT\b|IRNSS-|NVS-|NISAR\b|SPADEX\b)/i.test(row.OBJECT_NAME)
}

export const epochMs = (row: OMMJsonObject) => Date.parse(row.EPOCH + 'Z')
export const HOUR = 3_600_000
export function validRow(row: OMMJsonObject, now: number) {
  if (!row || typeof row.OBJECT_NAME !== 'string' || !row.OBJECT_NAME.trim() ||
      typeof row.OBJECT_ID !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?$/.test(row.EPOCH)) return false
  const fields = [row.NORAD_CAT_ID, row.MEAN_MOTION, row.ECCENTRICITY, row.INCLINATION,
    row.RA_OF_ASC_NODE, row.ARG_OF_PERICENTER, row.MEAN_ANOMALY, row.BSTAR,
    row.MEAN_MOTION_DOT, row.MEAN_MOTION_DDOT, row.ELEMENT_SET_NO]
  return fields.every(x => (typeof x === 'number' || typeof x === 'string' && !!x.trim()) && Number.isFinite(+x)) &&
    Number.isSafeInteger(+row.NORAD_CAT_ID) && +row.NORAD_CAT_ID > 0 &&
    +row.MEAN_MOTION > 0 && +row.MEAN_MOTION < 20 &&
    +row.ECCENTRICITY >= 0 && +row.ECCENTRICITY < 1 &&
    +row.INCLINATION >= 0 && +row.INCLINATION <= 180 &&
    [row.RA_OF_ASC_NODE,row.ARG_OF_PERICENTER,row.MEAN_ANOMALY].every(a=>+a>=0 && +a<360) &&
    epochMs(row) > 0 && epochMs(row) <= now + 48*HOUR
}

export function validSnapshot(data: Snapshot, now = Date.now()) {
  if (!data || data.schema !== 1 || !Number.isFinite(data.retrievedAt) ||
      !Number.isFinite(data.publishedAt) || data.publishedAt <= 0 ||
      data.publishedAt > data.retrievedAt + 300000 || data.retrievedAt > now + 300000) return false
  const ids = new Set<number>()
  return FEEDS.every(key => {
    const rows = data.feeds?.[key]
    return Array.isArray(rows) && rows.length >= (key === 'active' ? 10 : 1) &&
      rows.length <= 1000 && rows.every(row => {
        if (!validRow(row, data.retrievedAt) || ids.has(+row.NORAD_CAT_ID)) return false
        if (key === 'active' ? !mission(row) && !navigation(row.OBJECT_NAME) : !/\bDEB\b/.test(row.OBJECT_NAME)) return false
        ids.add(+row.NORAD_CAT_ID)
        return true
      })
  }) && data.feeds.active.some(r=>+r.NORAD_CAT_ID===25544) && data.feeds.active.filter(mission).length >= 10 &&
    ['irnss','gps-ops','galileo','beidou'].every(group=>data.feeds.active.some(r=>navigation(r.OBJECT_NAME)===group))
}

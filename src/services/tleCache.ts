// CelesTrak TLE cache + TLE validation — extracted to lower satelliteData.ts complexity
// No import from satelliteData.ts to avoid circular dependency.

export const CELESTRAK_TLE_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=active&FORMAT=tle'
export const CACHE_KEY = 'netra_celestrak_cache_v4'
export const CACHE_TIME_KEY = 'netra_celestrak_time_v4'
export const CACHE_TTL_MS = 15 * 60 * 1000

// Live debris clouds — the seed catalog's frozen debris half is replaced by these
// (the confirmed "222-days-stale seeds" finding). Fetched paced, capped per cloud.
export const DEBRIS_GROUP_URLS = ['cosmos-2251-debris', 'fengyun-1c-debris', 'cosmos-1408-debris', 'iridium-33-debris'].map(
  (group) => `https://celestrak.org/NORAD/elements/gp.php?GROUP=${group}&FORMAT=tle`,
)
const ETAG_KEY = 'netra_celestrak_etags_v4'

export function readEtags(): Record<string, string> {
  try {
    const raw = localStorage.getItem(ETAG_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, string>
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export function writeEtag(url: string, etag: string): void {
  try {
    const etags = readEtags()
    etags[url] = etag
    localStorage.setItem(ETAG_KEY, JSON.stringify(etags))
  } catch {
    // storage may be full or blocked — conditional requests just won't apply
  }
}

import type { SeedItem } from './seedCatalog.js'
export type { SeedItem } from './seedCatalog.js'

export interface CelesTrakResult {
  items: SeedItem[]
  status: 'ONLINE' | 'PARTIAL' | 'CACHE' | 'SEED'
  fetchedAt: number
}

interface CelesTrakCachePayload {
  items: SeedItem[]
  fetchedAt: number
  endpoint: string
  format: 'tle'
  etags?: Record<string, string>
}

function tleChecksum(line: string): number {
  let sum = 0
  for (const ch of line.slice(0, 68)) {
    if (ch === '-') sum++
    else if (ch >= '0' && ch <= '9') sum += ch.charCodeAt(0) - 48
  }
  return sum % 10
}

export function validTLE(tle1: string, tle2: string, noradId?: number, strict = false): boolean {
  if (typeof tle1 !== 'string' || typeof tle2 !== 'string') return false
  if (
    tle1.length !== 69 ||
    tle2.length !== 69 ||
    !tle1.startsWith('1 ') ||
    !tle2.startsWith('2 ') ||
    tle1.slice(2, 7).trim() !== tle2.slice(2, 7).trim() ||
    (noradId !== undefined && Number(tle1.slice(2, 7)) !== noradId)
  )
    return false
  return !strict || (Number(tle1.slice(68)) === tleChecksum(tle1) && Number(tle2.slice(68)) === tleChecksum(tle2))
}

export function readCelesTrakCache(): CelesTrakResult | null {
  let raw: string | null
  let timeRaw: string | null
  try {
    raw = localStorage.getItem(CACHE_KEY)
    timeRaw = localStorage.getItem(CACHE_TIME_KEY)
  } catch {
    return null
  }
  if (!raw || !timeRaw) return null
  try {
    const parsed = JSON.parse(raw) as CelesTrakCachePayload
    const age = Date.now() - parsed.fetchedAt
    const fresh = Number.isFinite(parsed.fetchedAt) && age >= 0 && age < CACHE_TTL_MS
    const proven =
      (parsed.endpoint === CELESTRAK_TLE_URL || parsed.endpoint === 'multi') &&
      parsed.format === 'tle' &&
      Array.isArray(parsed.items) &&
      parsed.items.length > 0 &&
      parsed.items.every(
        (it) =>
          it &&
          typeof it.id === 'string' &&
          typeof it.name === 'string' &&
          typeof it.operator === 'string' &&
          typeof it.color === 'string' &&
          Number.isInteger(it.noradId) &&
          ['payload', 'debris', 'station'].includes(it.type) &&
          ['LEO', 'MEO', 'GEO', 'SSO', 'IGSO'].includes(it.orbitClass) &&
          validTLE(it.tle1, it.tle2, it.noradId),
      )
    if (!fresh || !proven) return null
    return { items: parsed.items, status: 'CACHE', fetchedAt: parsed.fetchedAt }
  } catch {
    return null
  }
}

export function writeCelesTrakCache(items: SeedItem[], fetchedAt: number, etags?: Record<string, string>): void {
  const payload: CelesTrakCachePayload = { items, fetchedAt, endpoint: 'multi', format: 'tle', etags }
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload))
    localStorage.setItem(CACHE_TIME_KEY, String(fetchedAt))
    if (etags) localStorage.setItem(ETAG_KEY, JSON.stringify(etags))
  } catch {
    // storage may be full or blocked — seed fallback will be used
  }
}

// Payload regardless of age — lets a 304 Not Modified refresh re-stamp a stale cache
// instead of re-downloading a catalog that has not changed upstream.
export function readCelesTrakPayloadAnyAge(): CelesTrakCachePayload | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as CelesTrakCachePayload
    if (!parsed || parsed.endpoint !== 'multi' || !Array.isArray(parsed.items) || !parsed.items.length ||
      !parsed.items.every(item => item && typeof item.operator === 'string' && typeof item.name === 'string' && validTLE(item.tle1, item.tle2, item.noradId))) return null
    return parsed
  } catch {
    return null
  }
}

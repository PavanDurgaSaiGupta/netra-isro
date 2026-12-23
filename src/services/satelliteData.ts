import * as satellite from 'satellite.js'
import { validTLE } from './tleCache.js'
import { SEED_CATALOG, type SeedItem } from './seedCatalog.js'
export { validTLE }
export type { SeedItem }

export interface SatelliteItem {
  omm?: satellite.OMMJsonObject
  nextPos?: [number, number, number]
  id: string
  name: string
  noradId: number
  type: 'payload' | 'debris' | 'station'
  orbitClass: 'LEO' | 'MEO' | 'GEO' | 'SSO' | 'IGSO'
  tle1: string
  tle2: string
  lat: number
  lng: number
  altKm: number
  speedKmS: number
  pos3D: [number, number, number]
  azimuthDeg: number
  elevationDeg: number
  rangeKm: number
  isOverhead: boolean
  color: string
  source: 'celestrak' | 'wheretheiss' | 'cached' | 'seed'
  conjunctionRisk: 'LOW' | 'MEDIUM' | 'CRITICAL'
  operator: string
  inclinationDeg: number
  periodMin: number
  launchYear: number
  isAscending?: boolean
}

// ISTRAC Ground Station Bengaluru coordinates
export const BENGALURU_OBSERVER = {
  latitude: satellite.degreesToRadians(12.9716),
  longitude: satellite.degreesToRadians(77.5946),
  height: 0.92, // 920 meters above sea level
}

export function formatIST(d: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(d)
}

export { SEED_CATALOG }

// Convert geodetic coordinates to centered 3D vector matching Earth's radius (R = 2.0)
export function geodeticToVector3(lat: number, lng: number, altKm: number): [number, number, number] {
  const earthRadius = 2.0
  // Scaling: LEO (200-1200km) -> 2.15 to 2.4; GEO (35786km) -> 4.8
  const scaledAlt = Math.min(altKm / 35786, 1.25) * 2.8
  const r = earthRadius + 0.12 + scaledAlt

  const phi = (90 - lat) * (Math.PI / 180)
  const theta = (lng + 180) * (Math.PI / 180)

  const x = -(r * Math.sin(phi) * Math.cos(theta))
  const z = r * Math.sin(phi) * Math.sin(theta)
  const y = r * Math.cos(phi)

  return [x, y, z]
}

export type Elements = Pick<SeedItem,'noradId' | 'tle1' | 'tle2' | 'omm'>

export function elementKey({noradId,tle1,tle2,omm}: Elements) {
  return JSON.stringify({noradId,tle1,tle2,omm})
}

export function createRecord(item: Elements) {
  if (item.omm) return satellite.json2satrec(item.omm)
  if (!validTLE(item.tle1,item.tle2,item.noradId)) throw new Error('Invalid TLE')
  return satellite.twoline2satrec(item.tle1,item.tle2)
}

// Catalog objects are immutable. Retire parsed records when their snapshot is replaced.
const records = new WeakMap<SeedItem,satellite.SatRec>()

// Compute live orbital state via satellite.js SGP4 propagator
export function computeState(
  base: (typeof SEED_CATALOG)[0],
  date: Date = new Date(),
  source: SatelliteItem['source'] = 'seed',
): SatelliteItem | null {
  try {
    if (!Number.isFinite(date.getTime())) return null
    let satrec = records.get(base)
    if (!satrec) {
      if (!base.omm && !validTLE(base.tle1,base.tle2,base.noradId)) return null
      satrec = createRecord(base)
      records.set(base,satrec)
    }
    const pv = satellite.propagate(satrec, date)
    if (!pv || !pv.position || !pv.velocity ||
      typeof pv.position === 'boolean' || typeof pv.velocity === 'boolean' ||
      ![pv.position.x, pv.position.y, pv.position.z, pv.velocity.x, pv.velocity.y, pv.velocity.z].every(Number.isFinite)) return null

    const gmst = satellite.gstime(date)
    const geodetic = satellite.eciToGeodetic(pv.position, gmst)
    const lat = satellite.degreesLat(geodetic.latitude)
    const lng = satellite.degreesLong(geodetic.longitude)
    const altKm = geodetic.height
    const speedKmS = Math.hypot(pv.velocity.x, pv.velocity.y, pv.velocity.z)

    // Look angles from Bengaluru DSSAM ground station
    const posEcf = satellite.eciToEcf(pv.position, gmst)
    const lookAngles = satellite.ecfToLookAngles(BENGALURU_OBSERVER, posEcf)
    const azimuthDeg = (lookAngles.azimuth * 180) / Math.PI
    const elevationDeg = (lookAngles.elevation * 180) / Math.PI
    const rangeKm = lookAngles.rangeSat

    // Inclination and Period
    const inclinationDeg = (satrec.inclo * 180) / Math.PI
    const periodMin = (2 * Math.PI) / satrec.no
    if (![lat, lng, altKm, speedKmS, azimuthDeg, elevationDeg, rangeKm, inclinationDeg, periodMin].every(Number.isFinite) ||
      altKm <= 0 || speedKmS <= 0 || rangeKm <= 0 || periodMin <= 0) return null

    return {
      ...base,
      lat,
      lng,
      altKm,
      speedKmS,
      pos3D: geodeticToVector3(lat, lng, altKm),
      azimuthDeg,
      elevationDeg,
      rangeKm,
      isOverhead: elevationDeg > 0,
      source,
      inclinationDeg,
      periodMin,
      launchYear: base.launchYear,
      isAscending: pv.velocity.z >= 0,
    }
  } catch (err) {
    console.warn('Propagation error for', base.name, err)
    return null
  }
}



function isISROName(name: string): boolean {
  return (
    name.includes('CARTOSAT') || name.includes('RISAT') || name.includes('RESOURCESAT') ||
    name.includes('GSAT') || name.includes('IRNSS') || name.includes('OCEANSAT') ||
    name.includes('EOS') || name.includes('INSAT')
  )
}

export function classifyOrbit(meanMotion: number, inclination: number): SeedItem['orbitClass'] {
  return Math.abs(meanMotion - 1.0027) < 0.05
    ? inclination < 5
      ? 'GEO'
      : 'IGSO'
    : meanMotion < 6
      ? 'MEO'
      : inclination > 96 && inclination < 103
        ? 'SSO'
        : 'LEO'
}

export function parseCelesTrakTLE(text: string): Array<(typeof SEED_CATALOG)[0]> {
  const lines = text.split(/\r?\n/)
  const liveItems: Array<(typeof SEED_CATALOG)[0]> = []
  const seedMap = new Map(SEED_CATALOG.map((s) => [s.noradId, s]))
  for (let i = 0; i < lines.length - 2; i++) {
    const name = lines[i].trim()
    const l1 = lines[i + 1]
    const l2 = lines[i + 2]
    if (!l1.startsWith('1 ') || !l2.startsWith('2 ')) continue
    const norad = Number(l1.slice(2, 7))
    if (!Number.isInteger(norad)) continue
    i += 2
    if (!validTLE(l1, l2, norad, true)) continue
    const match = seedMap.get(norad)
    if (match) {
      liveItems.push({ ...match, tle1: l1, tle2: l2 })
    } else if (isISROName(name.toUpperCase())) {
      const inclination = Number(l2.slice(8, 16))
      const meanMotion = Number(l2.slice(52, 63))
      const launchYear = Number(l1.slice(9, 11))
      if (!Number.isFinite(inclination) || !Number.isFinite(meanMotion) || meanMotion <= 0) continue
      liveItems.push({
        id: `isro-${norad}`,
        name,
        noradId: norad,
        type: 'payload',
        orbitClass: classifyOrbit(meanMotion, inclination),
        color: '#00f0ff',
        operator: 'ISRO',
        conjunctionRisk: 'LOW',
        launchYear: launchYear + (launchYear >= 57 ? 1900 : 2000),
        tle1: l1,
        tle2: l2,
      })
    }
  }
  return liveItems
}

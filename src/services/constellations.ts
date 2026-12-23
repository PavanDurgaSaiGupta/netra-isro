import { navigation, type Snapshot } from './snapshot'
import type { OMMJsonObject } from 'satellite.js'

export type ConstellationGroup = 'irnss' | 'gps-ops' | 'galileo' | 'beidou'

export const CONSTELLATION_GROUPS: ConstellationGroup[] = ['irnss', 'gps-ops', 'galileo', 'beidou']

export const CONSTELLATION_LABELS: Record<ConstellationGroup, string> = {
  irnss: 'IRNSS',
  'gps-ops': 'GPS',
  galileo: 'GALILEO',
  beidou: 'BEIDOU',
}

export type ConstellationSat = {noradId: number; omm: OMMJsonObject}
export function constellationGroups(snapshot: Snapshot | null) {
  const groups: Record<ConstellationGroup, ConstellationSat[]> = {irnss:[], 'gps-ops':[], galileo:[], beidou:[]}
  for (const omm of snapshot?.feeds.active ?? []) {
    const key = navigation(omm.OBJECT_NAME)
    if (key) groups[key].push({noradId:+omm.NORAD_CAT_ID,omm})
  }
  return groups
}

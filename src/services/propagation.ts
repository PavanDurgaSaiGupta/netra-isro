import { computeState, type SeedItem, type SatelliteItem } from './satelliteData'

export type Job = { seq:number; tick:number; rate:number; source:SatelliteItem['source']; items?:SeedItem[] }

export function sample(items:SeedItem[], {tick,rate,source}: Omit<Job,'seq'>) {
  const date = new Date(tick)
  const next = new Date(tick + 1500*rate)
  const states: SatelliteItem[] = []
  for (const item of items) {
    const state = computeState(item,date,source)
    if (!state) continue
    if (rate) state.nextPos = computeState(item,next,source)?.pos3D
    states.push(state)
  }
  return states
}

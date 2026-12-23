// Use monotonic timestamps from the actual render loop. A report must cover
// one uninterrupted interval at a fixed drawing-buffer size.
export const TEST_MS = 6_000
export function startFrameSample() {
  return { start: -1, last: -1, width: 0, height: 0, intervals: [] as number[], done: false }
}

export function sampleFrame(state: ReturnType<typeof startFrameSample>, now: number, width: number, height: number) {
  if (state.done) return
  if (state.start < 0) {
    state.width = width
    state.height = height
    state.start = state.last = now
    return
  }
  if (!width || !height || width !== state.width || height !== state.height) {
    state.done = true
    return 'Test interrupted. The render size changed. Wait for it to settle and try again.'
  }
  if (now <= state.last) return
  const duration = now - state.start
  state.intervals.push(now - state.last)
  state.last = now
  if (duration < TEST_MS) return
  state.done = true
  const gaps = state.intervals.sort((a,b)=>a-b)
  if (gaps.length < 2 || duration > TEST_MS * 2) return 'Test interrupted. Too few frames to measure.'
  const fps = Math.round(gaps.length * 1000 / duration)
  const p95 = Math.round(gaps[Math.ceil(gaps.length * .95) - 1])
  const slow = gaps.filter(ms=>ms>50).length
  const advice = fps < 30 || p95 > 50 ? ' Try Battery saver or the 2D map.' : ''
  return fps+' FPS average · '+p95+' ms p95 frame time · '+width+' × '+height+' px. '+
    slow+' of '+gaps.length+' frames took over 50 ms.'+advice
}

import {useEffect, useRef, useState} from 'react'
import { sample, type Job } from '../services/propagation'
import type {SeedItem, SatelliteItem} from '../services/satelliteData'

export function useOrbitStates(items:SeedItem[],tick:number,rate:number,source:SatelliteItem['source']) {
  const [states,setStates] = useState(()=>sample(items,{tick,rate,source}))
  const worker = useRef<Worker | null>(null)
  const previous = useRef<SeedItem[] | undefined>(undefined)
  const seq = useRef(0)
  const [local,setLocal] = useState(false)
  useEffect(()=>{
    if (local || typeof Worker === 'undefined') return
    try {
      const w = new Worker(new URL('../services/propagation.worker.ts',import.meta.url), {type:'module'})
      worker.current = w
      w.onmessage = ({data}) => {
        if (seq.current === data.seq) setStates(data.states)
      }
      w.onerror = () => setLocal(true)
      return ()=>{w.terminate(); worker.current=null; previous.current=undefined}
    } catch { setLocal(true) }
  },[local])

  useEffect(()=>{
    const job: Job = {seq:++seq.current,tick,rate,source}
    if (previous.current !== items) job.items = items
    previous.current = items
    if (worker.current) worker.current.postMessage(job)
    else setStates(sample(items,job))
  },[items,tick,rate,source,local])
  return states
}

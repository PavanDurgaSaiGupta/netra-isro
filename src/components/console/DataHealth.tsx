import { useEffect, useState } from 'react'
import { useSatellites } from '../../context/SatelliteContext'
import type {SatelliteItem} from '../../services/satelliteData'
import { epochMs, HOUR } from '../../services/snapshot'

export function epochAge(epoch: number, now: number) {
  const diff = now - epoch
  const hours = Math.floor(Math.abs(diff)/HOUR)
  const duration = hours >= 48 ? Math.floor(hours/24)+'d' : hours ? hours+'h' : Math.floor(Math.abs(diff)/60000)+'m'
  return diff < 0 ? 'in '+duration : duration+' ago'
}
function time(ms:number){
  return new Date(ms).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kolkata'})+' IST'
}

export function useWallTime() {
  const [now,setNow] = useState(Date.now)
  useEffect(()=>{
    const interval = setInterval(()=>setNow(Date.now()),60000)
    return ()=>clearInterval(interval)
  },[])
  return now
}

export default function DataHealth({onSelect,recent,setRecent}:{recent:boolean,setRecent:(on:boolean)=>void,onSelect:(item:SatelliteItem)=>void}) {
  const { snapshot, satellites, apiStatus, refreshData } = useSatellites()
  const now = useWallTime()
  const [checking,setChecking] = useState(false)
  const [result,setResult] = useState('')
  const old = satellites.filter(s=>s.omm && now-epochMs(s.omm)>48*HOUR)
  const demo = satellites.filter(s=>!s.omm).length
  return <>
    <dl className="measurements">
      <dt>Source</dt><dd>{apiStatus==='SYNCING' ? 'Checking' : !snapshot ? 'Demo only' : apiStatus==='ONLINE' ? 'CelesTrak GP' : 'Cached GP'}</dd>
      {snapshot && <>
        <dt>Provider release</dt><dd>{time(snapshot.publishedAt)}</dd>
        <dt>Snapshot saved</dt><dd>{time(snapshot.retrievedAt)}</dd>
        <dt>Epochs over 48h old</dt><dd className={old.length?'aged':''}>{old.length}</dd>
        <dt>Source groups</dt><dd>{Object.keys(snapshot.feeds).length}</dd>
      </>}
      <dt>Propagated objects</dt><dd>{satellites.length}</dd>
      <dt>Demo objects</dt><dd>{demo}</dd>
    </dl>
    {snapshot && <div className="layer-list">
      <button aria-pressed={recent} onClick={()=>setRecent(!recent)}>Last 48h only · {satellites.length-old.length-demo}</button>
    </div>}
    {old.length>0 && <details className="older-epochs">
      <summary>Inspect older elements</summary>
      <div className="layer-list">{old.map(s=>
        <button key={s.id} onClick={()=>{setRecent(false);onSelect(s)}}>{s.name} · #{s.noradId} · {s.omm && epochAge(epochMs(s.omm),now)}</button>
      )}</div>
    </details>}
    <p>Positions are SGP4 estimates. An epoch is the reference time for each object's orbital data. Older elements can give less accurate predictions.</p>
    <p>The shared catalog checks for releases every 2 hours. This device checks the snapshot every 30 minutes while open.</p>
    <div className="layer-list">
      <button disabled={checking} onClick={async()=>{
        setChecking(true)
        const status = await refreshData()
        setResult(status==='ONLINE' ? 'Snapshot verified.' : status==='CACHE' ? 'Showing the last saved snapshot.' : 'No newer snapshot available.')
        setChecking(false)
      }}>{checking?'Checking…':'Check snapshot'}</button>
      <a href="https://celestrak.org/NORAD/elements/" target="_blank" rel="noreferrer">CelesTrak ↗</a>
    </div>
    <p role="status">{result}</p>
  </>
}

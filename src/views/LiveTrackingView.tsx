import { lazy, Suspense, useState, useEffect, useRef, useMemo } from 'react'
import { useSatellites } from '../context/SatelliteContext'
import { TEST_MS } from '../lib/frameTest'
import {epochMs,HOUR} from '../services/snapshot'
import DataHealth, {useWallTime} from '../components/console/DataHealth'
import OrbitMap from '../components/OrbitMap'
import WebGLErrorBoundary from '../components/WebGLErrorBoundary'
import TelemetryReadout from '../components/console/TelemetryReadout'
import SatelliteDetailDrawer from '../components/console/SatelliteDetailDrawer'
import OverheadRadar from '../components/OverheadRadar'
import TimeControls from '../components/console/TimeControls'
import LiveDateline from '../components/console/LiveDateline'
import HudIcon from '../components/HudIcon'
import type { SatelliteItem } from '../services/satelliteData'
import { CONSTELLATION_GROUPS, CONSTELLATION_LABELS, constellationGroups, type ConstellationGroup } from '../services/constellations'
import './cockpit.css'

const OrbitScene = lazy(() => import('../components/OrbitScene'))
const REGIMES = ['ALL', 'ISRO', 'DEBRIS', 'LEO', 'MEO', 'GEO'] as const
const panels = ['Layers','Radar','Telemetry'] as const
type Panel = typeof panels[number] | 'Search' | 'Data health' | null
export default function LiveTrackingView() {
  const {
    searchQuery, setSearchQuery, filterRegime, setFilterRegime, filteredSatellites,
    satellites, selectedSat, setSelectedSat, triggerRecenter, triggerResetView, snapshot, apiStatus,
  } = useSatellites()
  const [panel,setPanel] = useState<Panel>(null)
  const [index,setIndex] = useState(0)
  const [trails,setTrails] = useState(true)
  const [labels,setLabels] = useState(false)
  const [rotate,setRotate] = useState(false)
  const [expanded,setExpanded] = useState(false)
  const [recent,setRecent] = useState(false)
  const wallTime=useWallTime()
  const since=recent ? wallTime-48*HOUR : 0
  const groups = useMemo(()=>constellationGroups(snapshot,since),[snapshot,since])
  const [testing,setTesting] = useState(false)
  const [report,setReport] = useState('')
  function finishTest(message:string) {
    setTesting(false)
    setReport(message)
  }
  const [map,setMap] = useState(false)
  const [economy,setEconomy] = useState(false)
  const [active,setActive] = useState(new Set<ConstellationGroup>())
  const [failed,setFailed] = useState(false)
  const [ready,setReady] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const [full,setFull] = useState(false)
  const results = useMemo(()=>since
    ? filteredSatellites.filter(s=>s.omm && epochMs(s.omm)>=since)
    : filteredSatellites,[filteredSatellites,since])
  useEffect(()=>{
    if (since && selectedSat && (!selectedSat.omm || epochMs(selectedSat.omm)<since)) triggerResetView()
  },[since,selectedSat,triggerResetView])
  useEffect(()=>{
    if (!testing) return
    const cancel = ()=>finishTest('Test interrupted. Keep the 3D cockpit visible for six seconds.')
    if (map || failed || economy || document.hidden) {
      cancel()
      return
    }
    window.addEventListener('pagehide',cancel)
    document.addEventListener('visibilitychange',cancel)
    const timeout = window.setTimeout(cancel,TEST_MS*2)
    return ()=>{
      window.removeEventListener('pagehide',cancel)
      document.removeEventListener('visibilitychange',cancel)
      window.clearTimeout(timeout)
    }
  },[testing,map,failed,economy])
  const visibleIndex = Math.max(0, Math.min(index, results.length - 1))
  const searchOpen = panel === 'Search'

  useEffect(() => {
    const change = () => setFull(document.fullscreenElement === root.current)
    document.addEventListener('fullscreenchange',change)
    return () => document.removeEventListener('fullscreenchange',change)
  }, [])
  useEffect(() => {
    if (!selectedSat) setExpanded(false)
  }, [selectedSat])

  function select(sat: SatelliteItem) {
    if (!results.some(s=>s.id===sat.id)) { setSearchQuery(''); setFilterRegime('ALL') }
    setRotate(false)
    if (selectedSat?.id === sat.id) triggerResetView()
    else setSelectedSat(sat)
    setPanel(null)
    if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur()
    setExpanded(false)
  }
  function reset() {
    setRecent(false)
    setPanel(null)
    setRotate(false)
    setSearchQuery('')
    setFilterRegime('ALL')
    triggerResetView()
  }
  function toggle(group: ConstellationGroup) {
    const next = new Set(active)
    if (!next.delete(group)) next.add(group)
    setActive(next)
  }
  return (
    <div className={`tracking-view cockpit${selectedSat ? ' has-target' : ''}${expanded ? ' expanded' : ''}`}
      ref={root} onKeyDown={e => {
        if (e.key === 'Escape' && panel) { e.stopPropagation(); setPanel(null) }
      }}>
      <h1 className="sr-only">Orbital tracking cockpit</h1>
      <div className="flight-bar" onFocus={()=>setExpanded(false)}>
        <div className="object-search">
          <HudIcon name="search"/>
          <input type="search" placeholder="Find satellite or NORAD ID" aria-label="Search objects"
            role="combobox" aria-expanded={searchOpen} aria-controls="results"
            aria-activedescendant={searchOpen && results.length > 0 ? 'result-' + visibleIndex : undefined}
            value={searchQuery} onFocus={()=>setPanel('Search')} onClick={()=>setPanel('Search')}
            onChange={e=>{ setIndex(0); setSearchQuery(e.target.value); setPanel('Search') }}
            onKeyDown={e=>{
              if (e.key === 'Enter' && results[visibleIndex]) select(results[visibleIndex])
              if (results.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
                e.preventDefault()
                setPanel('Search')
                const next = (visibleIndex + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length
                setIndex(next)
                document.getElementById('result-' + next)?.scrollIntoView({block:'nearest'})
              }
            }}/>
        </div>
        <div className="flight-filters">{REGIMES.map(r=>
          <button key={r} aria-pressed={filterRegime===r} onClick={()=>{setFilterRegime(r);setIndex(0);if (selectedSat) triggerResetView()}}>{r}</button>
        )}</div>
        <div className="instrument-tools">{panels.map(name=>
          <button key={name} aria-expanded={panel===name} onClick={()=>{
            setPanel(panel===name ? null : name)
          }}><HudIcon name={name==='Layers'?'status':name==='Radar'?'radar':'telemetry'}/>{name}</button>
        )}</div>
      </div>
      <div className="orbit-workspace">
        <div className="tracking-view__scene-container">
          {map || failed ? <OrbitMap filteredSatellites={results} onSelect={select}/> : <WebGLErrorBoundary onUnavailable={setFailed} fallback={<OrbitMap filteredSatellites={results} onSelect={select}/> }>
            {!ready && !failed && <span className="earth-loading" role="status">Preparing Earth…</span>}
            <Suspense fallback={<div className="earth-wait">Loading orbital viewer…</div>}>
              <OrbitScene filteredSatellites={results} onTestComplete={testing?finishTest:undefined} economy={economy} trails={trails} labels={labels} rotate={rotate} groups={groups} activeGroups={active}
                onSelect={select} onReady={setReady} onUnavailable={setFailed} />
            </Suspense>
          </WebGLErrorBoundary>}
        </div>
        <div className="scope-caption">
          <strong>{selectedSat?.name ?? 'Earth overview'}</strong>
          <span>{results.length} of {satellites.length} objects{recent?' · ≤48h':''} · {failed ? '2D fallback' : map ? '2D map' : 'SGP4'}</span>
        </div>
        <button className="data-health" aria-expanded={panel==='Data health'} aria-label="Data health"
          onClick={()=>setPanel('Data health')}>
          <span className={apiStatus==='ONLINE'?'ok':''}/>{apiStatus==='SYNCING'?'Syncing':!snapshot?'Demo':apiStatus==='ONLINE'?'CelesTrak':'Cached'} · Data
        </button>
        <div className="camera-tools">
          <button onClick={reset} title="Reset filters and view"><HudIcon name="center"/>{map || failed ? 'Reset':'India'}</button>
          {selectedSat && !failed && !map && <button onClick={triggerRecenter}>Follow</button>}
          {document.fullscreenEnabled && <button aria-label={full?'Exit fullscreen':'Fullscreen'} title="Fullscreen"
            onClick={()=>{void (full ? document.exitFullscreen() : root.current?.requestFullscreen())?.catch(()=>{})}}>
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2"><path d={full?'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6':'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'}/></svg></button>}
        </div>
        {!panel && !selectedSat && !map && !failed && <div className="orbit-key"><span>Spacecraft</span><span>Debris</span><span>Altitude compressed</span></div>}
        {panel && <>
          <div className="panel-shade" onClick={()=>setPanel(null)}/>
          <div className={'flight-panel'+(searchOpen?' search-panel':'')}>
            <div className="flight-heading"><strong>{searchOpen ? results.length+' matches' : panel}</strong>
              <button aria-label="Close panel" onClick={()=>setPanel(null)}><HudIcon name="close"/></button></div>
            {searchOpen && <>
              <div role="listbox" id="results" aria-label="Matching objects">
              {results.map((sat,i)=><button role="option" id={'result-'+i} key={sat.id} aria-selected={visibleIndex===i}
                onClick={()=>select(sat)}><span>{sat.name}</span><small>{sat.noradId} · {sat.orbitClass}</small></button>)}
              </div>
              {!results.length && <p>No matching objects.</p>}
              <button onClick={()=>{setSearchQuery('');setFilterRegime('ALL');setRecent(false);setIndex(0)}}>Clear filters</button>
            </>}
            {panel==='Radar' && <OverheadRadar satellites={since?satellites.filter(s=>s.omm && epochMs(s.omm)>=since):satellites} onSelectSat={select}/>}
            {panel==='Telemetry' && <TelemetryReadout filteredSatellites={results}/>}
            {panel==='Data health' && <DataHealth recent={recent} setRecent={setRecent} onSelect={select}/>}
            {panel==='Layers' && <>
              <div className="layer-list">
                <button aria-pressed={map || failed} onClick={()=>{setReport('');setReady(false);setMap(!(map || failed));setFailed(false);setPanel(null)}}>{failed?'Retry 3D':'2D map'}</button>
                <button aria-pressed={economy} disabled={map || failed} onClick={()=>{setReport('');setEconomy(!economy);setRotate(false)}}>Battery saver</button>
              </div>
              <div hidden={map || failed}>
              <div className="layer-list">
                <button aria-pressed={trails} onClick={()=>setTrails(!trails)}>Orbit rings</button>
                <button aria-pressed={labels} onClick={()=>setLabels(!labels)}>Object names</button>
                <button aria-pressed={rotate} disabled={!!selectedSat || economy} onClick={()=>setRotate(!rotate)}>Auto rotate</button>
              </div>
              <div className="layer-list">
                <button disabled={!ready || economy} onClick={()=>{setReport('');setTesting(!testing)}}>
                  {testing?'Cancel frame test':'Run 6s frame test'}
                </button>
              </div>
              <p role="status">{testing?'Measuring frames… Keep this tab visible for six seconds. You can close Layers and move the globe.':
                economy?'Turn off Battery saver to test continuous rendering.':report || 'Measures this browser’s 3D frame rate. Results stay on this device.'}</p>
              <p>Navigation constellations</p>
              <div className="layer-list">{CONSTELLATION_GROUPS.map(g=>
                <button className="constellation-lens__pill" key={g} disabled={!groups?.[g].length}
                  aria-pressed={active.has(g)} onClick={()=>toggle(g)}>{CONSTELLATION_LABELS[g]} · {groups ? groups[g].length || 'Unavailable' : 'Loading'}</button>)}</div>
              <p>Orbit rings and altitudes are schematic. The selected path uses propagated positions.</p></div>
            </>}
          </div>
        </>}
      </div>
      <div className="time-dock"><TimeControls/><LiveDateline/></div>
      {selectedSat && <button className="sheet-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {expanded ? 'Collapse details ↓' : selectedSat.name+' · '+selectedSat.altKm.toFixed(0)+' km · Details ↑'}</button>}
      <SatelliteDetailDrawer flatMap={map || failed}/>
    </div>
  )
}

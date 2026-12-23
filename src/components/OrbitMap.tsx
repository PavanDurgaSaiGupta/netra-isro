import {useSatellites} from '../context/SatelliteContext'
import type {SatelliteItem} from '../services/satelliteData'

export default function OrbitMap({onSelect,filteredSatellites}:{filteredSatellites:SatelliteItem[],onSelect:(sat: SatelliteItem)=>void}) {
  const {selectedSat} = useSatellites()
  return <div className="flat-earth" role="region" aria-label="2D orbital map">
    <div className="map-surface" style={{backgroundImage:'url('+import.meta.env.BASE_URL+'textures/earth-day.jpg)'}}>
      {filteredSatellites.map(s=><button type="button" key={s.id} title={s.name} aria-label={s.name}
        aria-pressed={s.id===selectedSat?.id} onClick={()=>onSelect(s)}
        style={{left:(s.lng+180)/3.6+'%',top:(90-s.lat)/1.8+'%',color:s.type==='debris'?'#ff7b42':'#63fede'}}/>)}
    </div>
    <div className="fallback-list">
      {filteredSatellites.map(s=><button key={s.id} onClick={()=>onSelect(s)}>
        {s.name} · {s.lat.toFixed(1)}° / {s.lng.toFixed(1)}°
      </button>)}
    </div>
  </div>
}

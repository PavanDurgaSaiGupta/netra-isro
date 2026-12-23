import { useSatellites } from '../../context/SatelliteContext'

import type { SatelliteItem } from '../../services/satelliteData'

export default function TelemetryReadout({filteredSatellites}:{filteredSatellites:SatelliteItem[]}) {
  const { selectedSat } = useSatellites()
  const rows = selectedSat ? [selectedSat] : filteredSatellites
  if (!rows.length) return <p>No objects match these filters.</p>
  const avg = (key: 'speedKmS' | 'altKm' | 'inclinationDeg') => rows.reduce((sum, s) => sum+s[key],0)/rows.length
  return <>
    <p>{selectedSat?.name ?? 'Mean of '+rows.length+' filtered objects'}</p>
    <dl className="measurements">
      <dt>Orbital speed</dt><dd>{avg('speedKmS').toFixed(2)} km/s</dd>
      <dt>Altitude</dt><dd>{avg('altKm').toFixed(1)} km</dd>
      <dt>Inclination</dt><dd>{avg('inclinationDeg').toFixed(2)}°</dd>
      <dt>Above Bengaluru horizon</dt><dd>{rows.filter(s=>s.isOverhead).length}</dd>
    </dl>
    <p>SGP4 estimates at mission time</p>
  </>
}

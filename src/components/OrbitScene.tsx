import { Suspense, useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import * as satellite from 'satellite.js'
import { useSatellites } from '../context/SatelliteContext'
import { geodeticToVector3 } from '../services/satelliteData'
import {
  CONSTELLATION_GROUPS,
  type ConstellationGroup,
  type ConstellationSat,
} from '../services/constellations'
import GroundStationBeam from './orbit/GroundStationBeam'
import { Earth, EarthFallback } from './orbit/Earth'
import SatelliteMarker from './orbit/SatelliteMarker'
import { LabelDeconflict } from './orbit/LabelDeconflict'
import CameraController from './orbit/CameraController'
import { useAdaptiveRendering, isWebGLAvailable } from '../lib/adaptiveRendering'

function Starfield3D({ count }: { count: number }) {
  const geo = useMemo(() => {
    const pos = new Float32Array(count * 3)
    const v = new THREE.Vector3()
    for (let i = 0; i < count; i++) {
      // Deterministic spherical distribution (pure, reproducible across renders)
      const u = (((Math.sin(i * 12.9898 + 78.233) * 43758.5453) % 1) + 1) % 1
      const theta = ((((Math.sin(i * 39.346 + 11.135) * 43758.5453) % 1) + 1) % 1) * Math.PI * 2
      const phi = Math.acos(2 * u - 1)
      const dist = 35 + ((((Math.sin(i * 73.156 + 45.123) * 43758.5453) % 1) + 1) % 1) * 25
      v.set(
        dist * Math.sin(phi) * Math.cos(theta),
        dist * Math.sin(phi) * Math.sin(theta),
        dist * Math.cos(phi),
      )
      pos.set([v.x, v.y, v.z], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [count])

  useEffect(() => {
    return () => {
      geo.dispose()
    }
  }, [geo])

  return (
    <points geometry={geo}>
      <pointsMaterial size={0.075} color="#d4e0ff" transparent opacity={0.75} sizeAttenuation depthWrite={false} />
    </points>
  )
}

// A frame after the textured Earth mounts, the scene is ready to interact with.
function FirstFrame({ onReady }: { onReady: (ready: boolean) => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (frames.current === 1) onReady(true)
    frames.current++
  })
  return null
}

// Earth-fixed track sampled across one period, refreshed on mission minutes.
function TargetPath({ tle1, tle2, period }: {tle1: string; tle2: string; period: number}) {
  const {simTime} = useSatellites()
  const minute = Math.floor(simTime / 60000)
  const line = useMemo(() => {
    const rec = satellite.twoline2satrec(tle1,tle2)
    const points: THREE.Vector3[] = []
    const colors: number[] = []
    for (let i = -96; i <= 96; i++) {
      const date = new Date((minute + period * i / 192) * 60000)
      const pv = satellite.propagate(rec, date)
      if (!pv?.position || typeof pv.position === 'boolean') continue
      const gd = satellite.eciToGeodetic(pv.position, satellite.gstime(date))
      const v = geodeticToVector3(satellite.degreesLat(gd.latitude), satellite.degreesLong(gd.longitude), gd.height)
      if (!v.every(Number.isFinite)) continue
      points.push(new THREE.Vector3(...v))
      const strength = 1 - .94*Math.abs(i)/96
      colors.push(.05*strength, strength*.9, strength)
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points)
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors,3))
    return new THREE.Line(geometry, new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.92}))
  }, [tle1,tle2,period,minute])
  useEffect(()=>()=>{line.geometry.dispose(); line.material.dispose()},[line])
  return <primitive object={line}/>
}

const CONSTELLATION_COLORS: Record<ConstellationGroup, string> = {
  irnss: '#ff6b1a', // orange — ISRO command color (v2 identity)
  'gps-ops': '#ffd23f', // amber
  galileo: '#4da3ff', // instrument blue
  beidou: '#ff5fa2', // magenta
}

// One instanced mesh per active group; positions are written straight to the
// instance matrices on the 1.5 s tick — zero React state per update.
function ConstellationGroupPoints({ group, sats }: { group: ConstellationGroup; sats: ConstellationSat[] }) {
  const {simTime} = useSatellites()
  const meshRef = useRef<THREE.InstancedMesh>(null)

  const geometry = useMemo(() => new THREE.SphereGeometry(0.008, 8, 6), [])
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: CONSTELLATION_COLORS[group],
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      }),
    [group],
  )
  useEffect(
    () => () => {
      geometry.dispose()
      material.dispose()
    },
    [geometry, material],
  )

  // Parsing a TLE is expensive — parse each element set once and reuse the satrec.
  const satrecs = useMemo(() => {
    const map = new Map<number, ReturnType<typeof satellite.twoline2satrec>>()
    for (const sat of sats) {
      try {
        map.set(sat.noradId, satellite.twoline2satrec(sat.tle1, sat.tle2))
      } catch {
        // malformed element set — leave it out of the lens
      }
    }
    return map
  }, [sats])

  useEffect(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const hidden = new THREE.Matrix4().makeScale(0, 0, 0)
    const placed = new THREE.Matrix4()
    const update = () => {
      const now = new Date(simTime)
      let i = 0
      for (const sat of sats) {
        const rec = satrecs.get(sat.noradId)
        let visible = false
        if (rec && !rec.error) {
          try {
            const pv = satellite.propagate(rec, now)
            if (pv && pv.position && typeof pv.position !== 'boolean') {
              const gmst = satellite.gstime(now)
              const gd = satellite.eciToGeodetic(pv.position, gmst)
              const [x, y, z] = geodeticToVector3(
                satellite.degreesLat(gd.latitude),
                satellite.degreesLong(gd.longitude),
                gd.height,
              )
              if ([x, y, z].every(Number.isFinite)) {
                placed.setPosition(x, y, z)
                mesh.setMatrixAt(i, placed)
                visible = true
              }
            }
          } catch {
            // propagation failure this tick — hide the point
          }
        }
        if (!visible) mesh.setMatrixAt(i, hidden)
        i++
      }
      mesh.instanceMatrix.needsUpdate = true
    }
    update()
  }, [sats, satrecs, simTime])

  if (sats.length === 0) return null
  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, sats.length]}
      geometry={geometry}
      material={material}
      frustumCulled={false}
    />
  )
}

function ConstellationPoints({
  activeGroups,
  groups,
}: {
  activeGroups: ReadonlySet<ConstellationGroup>
  groups: Record<ConstellationGroup, ConstellationSat[]>
}) {
  return (
    <>
      {CONSTELLATION_GROUPS.map((group) =>
        activeGroups.has(group) && groups[group].length > 0 ? (
          <ConstellationGroupPoints key={group} group={group} sats={groups[group]} />
        ) : null,
      )}
    </>
  )
}

interface SceneProps {
  trails: boolean
  labels: boolean
  rotate: boolean
  groups: Record<ConstellationGroup, ConstellationSat[]> | null
  activeGroups: ReadonlySet<ConstellationGroup>
  onSelect: (sat: import('../services/satelliteData').SatelliteItem) => void
  onReady: (value: boolean) => void
  onUnavailable: (value: boolean) => void
}

export default function OrbitScene({trails,labels,rotate,groups,activeGroups,onSelect,onReady,onUnavailable}: SceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const { filteredSatellites, selectedSat, recenterTrigger, resetViewTrigger, timeRate } = useSatellites()
  const { profile } = useAdaptiveRendering()
  const hasWebGL = useMemo(() => isWebGLAvailable(), [])
  useEffect(()=>{ onUnavailable(!hasWebGL) },[hasWebGL,onUnavailable])
  const markers = selectedSat && !filteredSatellites.some(s=>s.id===selectedSat.id)
    ? [...filteredSatellites,selectedSat] : filteredSatellites
  if (!hasWebGL) {
    return (
      <div className="orbit-canvas-container" role="region" aria-label="2D telemetry mode">
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            height: '100%',
            width: '100%',
            background: 'radial-gradient(circle at center, #0b1a2e 0%, #05070a 85%)',
            color: '#e6edf3',
            textAlign: 'center',
            padding: '24px',
            boxSizing: 'border-box',
          }}
        >
          <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#ff6b1a" strokeWidth="1.4" style={{ marginBottom: 12 }} aria-hidden="true">
            <circle cx="12" cy="12" r="4.4" />
            <ellipse cx="12" cy="12" rx="10" ry="4.6" transform="rotate(-24 12 12)" strokeOpacity="0.5" />
            <circle cx="20.6" cy="11" r="1.15" fill="#ff6b1a" stroke="none" />
          </svg>
          <div
            style={{
              fontFamily: 'ui-monospace, SFMono-Regular, monospace',
              color: '#ff6b1a',
              fontSize: 11,
              letterSpacing: '0.12em',
              marginBottom: 8,
            }}
          >
            NETRA  /  POSITION LIST
          </div>
          <p style={{ maxWidth: 400, fontSize: 13, color: '#8b94a3', lineHeight: 1.5 }}>
            WebGL 2 is unavailable. Choose an object to inspect its estimated position.
          </p>
          <div className="fallback-list">
            {markers.map(s => <button key={s.id} onClick={()=>onSelect(s)}>{s.name} · {s.lat.toFixed(1)}°, {s.lng.toFixed(1)}°</button>)}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="orbit-canvas-container">
      {/* role="img" lives on the Canvas wrapper (R3F spreads props onto its div), not on
          the container — the lens buttons below must not sit inside a role="img" subtree,
          which removes descendants from the accessibility tree (WCAG 4.1.2). */}
      <Canvas
        role="img"
        aria-label="Interactive 3D globe showing Bharat's satellites and debris in orbit — use mouse to rotate, scroll to zoom, click a satellite to inspect"
        shadows={profile.shadows}
        dpr={profile.dpr}
        camera={{ position: [1.75, 2.95, -7.35], fov: 45 }}
        gl={{ antialias: true, alpha: true }}
      >
        <ambientLight color="#aecbff" intensity={0.53} />
        <directionalLight
          position={[6, 4, -4]}
          intensity={2.05}
          color="#fffdf8"
          castShadow={profile.shadows}
          shadow-mapSize={[profile.shadowMapSize, profile.shadowMapSize]}
        />
        <pointLight position={[-7, -3, 5]} intensity={3} color="#005577" />
        <Suspense fallback={<EarthFallback />}>
          <Earth segments={profile.sphereSegments} />
          <GroundStationBeam />
          <FirstFrame onReady={onReady} />
          <Starfield3D count={profile.starCount} />
          {selectedSat && <TargetPath tle1={selectedSat.tle1} tle2={selectedSat.tle2} period={selectedSat.periodMin}/>}
          {groups && <ConstellationPoints activeGroups={activeGroups} groups={groups} />}
          {markers.map((sat) => (
            <SatelliteMarker
              key={sat.id}
              sat={sat}
              isSelected={selectedSat?.id === sat.id}
              onSelect={()=>onSelect(sat)}
              showRing={trails && !selectedSat && (sat.type !== 'debris' || markers.length < 32)}
              labelsMode={labels ? 'all' : 'selected'}
            />
          ))}
          {/* #2: resolves label chip collisions after all markers ran their frame */}
          <LabelDeconflict />
        </Suspense>
        <OrbitControls
          ref={controlsRef}
          target={[0, 0, 0]}
          enableZoom
          minDistance={2.4}
          maxDistance={18}
          zoomSpeed={0.85}
          enablePan
          panSpeed={0.45}
          autoRotate={rotate && !selectedSat && timeRate !== 0}
          autoRotateSpeed={0.35}
          enableDamping
          dampingFactor={0.06}
          minPolarAngle={Math.PI * 0.12}
          maxPolarAngle={Math.PI * 0.88}
        />
        <CameraController controlsRef={controlsRef} selectedSat={selectedSat} recenterTrigger={recenterTrigger} resetViewTrigger={resetViewTrigger} />
      </Canvas>
      <span className="sr-only">3D orbital surveillance cockpit — {filteredSatellites.length} objects rendered. Select a satellite from the list or click in the 3D view.</span>
    </div>
  )
}

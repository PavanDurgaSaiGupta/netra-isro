import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { startFrameSample, sampleFrame } from '../lib/frameTest'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import * as THREE from 'three'
import { gsap } from '../lib/motion'
import * as satellite from 'satellite.js'
import { useSatellites } from '../context/SatelliteContext'
import { type SatelliteItem, geodeticToVector3, elementKey, createRecord } from '../services/satelliteData'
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
import { useAdaptiveRendering, detectDeviceProfile, isWebGLAvailable } from '../lib/adaptiveRendering'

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
function TargetPath({ elements, period }: {elements: string; period: number}) {
  const {simTime} = useSatellites()
  const minute = Math.floor(simTime / 60000)
  const line = useMemo(() => {
    const rec = createRecord(JSON.parse(elements))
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
  }, [elements,period,minute])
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

  // Parsing orbital elements is expensive — parse each element set once and reuse the satrec.
  const satrecs = useMemo(() => {
    const map = new Map<number, ReturnType<typeof satellite.twoline2satrec>>()
    for (const sat of sats) {
      try {
        map.set(sat.noradId, satellite.json2satrec(sat.omm))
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
        if (rec) {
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

// Count actual Three.js frame callbacks. Background tabs and demand rendering
// are excluded so an idle interval cannot masquerade as a GPU slowdown.
function FrameTest({finish}:{finish:(message:string)=>void}) {
  const sample = useMemo(()=>startFrameSample(),[])
  useFrame(({gl})=>{
    if (document.hidden || gl.getContext().isContextLost()) return
    const canvas = gl.domElement
    const message = sampleFrame(sample,performance.now(),canvas.width,canvas.height)
    if (message) finish(message)
  })
  return null
}

function AdaptiveProfile({economy,report}:{economy:boolean,report:boolean}) {
  const {profile}=useAdaptiveRendering(!economy && !report)
  const {invalidate}=useThree()
  const last=useRef('')
  useEffect(()=>{
    if(last.current && last.current!==profile.tier) invalidate()
    last.current=profile.tier
  },[profile.tier,invalidate])
  return null
}

function DoubleTapFocus({controlsRef}:{controlsRef:React.RefObject<OrbitControlsImpl|null>}) {
  const last=useRef({time:0,x:0,y:0})
  const camera=useThree(state=>state.camera)
  const clock=useRef<gsap.core.Tween|null>(null)
  useEffect(()=>()=>{clock.current?.kill()},[])
  return <group onPointerDown={event=>{
    if(event.nativeEvent.pointerType!=='touch')return
    const time=performance.now()
    const previous=last.current
    const dx=event.clientX-previous.x
    const dy=event.clientY-previous.y
    last.current={time,x:event.clientX,y:event.clientY}
    if(time-previous.time>360 || dx*dx+dy*dy>32*32)return
    const controls=controlsRef.current
    if(!controls || !event.ray.intersectSphere(earthSphere,new THREE.Vector3()))return
    const focus=event.ray.intersectSphere(earthSphere,new THREE.Vector3())
    if(!focus)return
    event.stopPropagation()
    clock.current?.kill()
    const targetEnd=focus.clone().multiplyScalar(1.015)
    const direction=camera.position.clone().sub(controls.target).normalize()
    const distance=THREE.MathUtils.clamp(camera.position.distanceTo(controls.target)*0.78,3.1,12)
    const cameraEnd=targetEnd.clone().addScaledVector(direction,distance)
    const state={progress:0}
    const startTarget=controls.target.clone()
    const startCamera=camera.position.clone()
    clock.current=gsap.to(state,{progress:1,duration:.42,ease:'power2.out',onUpdate:()=>{
      controls.target.lerpVectors(startTarget,targetEnd,state.progress)
      camera.position.lerpVectors(startCamera,cameraEnd,state.progress)
      controls.update()
    }})
  }} />
}

interface SceneProps {
  filteredSatellites: SatelliteItem[]
  onTestComplete?: (message:string)=>void
  economy: boolean
  trails: boolean
  labels: boolean
  rotate: boolean
  groups: Record<ConstellationGroup, ConstellationSat[]> | null
  activeGroups: ReadonlySet<ConstellationGroup>
  onSelect: (sat: import('../services/satelliteData').SatelliteItem) => void
  onReady: (value: boolean) => void
  onUnavailable: (value: boolean) => void
}

// One draw call for the debris cloud. Selected objects retain the detailed marker.
function DebrisCloud({items,onSelect}:{items:SatelliteItem[], onSelect:SceneProps['onSelect']}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const elapsed = useRef(0)
  const matrix = useMemo(()=>new THREE.Matrix4(),[])
  const point = useMemo(()=>new THREE.Vector3(),[])
  const next = useMemo(()=>new THREE.Vector3(),[])
  useLayoutEffect(()=>{elapsed.current=0},[items])
  useFrame(({camera},dt)=>{
    const mesh = ref.current
    if (!mesh) return
    elapsed.current = Math.min(1,elapsed.current+dt/1.5)
    items.forEach((item,i)=>{
      point.set(...item.pos3D)
      if (item.nextPos) point.lerp(next.set(...item.nextPos),elapsed.current)
      const radius = THREE.MathUtils.clamp(camera.position.distanceTo(point)*0.0034,0.011,0.055)
      mesh.setMatrixAt(i,matrix.makeScale(radius,radius,radius).setPosition(point))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.boundingSphere = null
  })
  return <instancedMesh ref={ref} args={[undefined,undefined,items.length]} frustumCulled={false}
    onClick={event=>{
      const index = event.instanceId
      if (index===undefined || !items[index] || event.ray.intersectsSphere(earthSphere) &&
          event.ray.intersectSphere(earthSphere,point) && event.ray.origin.distanceTo(point)<event.distance) return
      event.stopPropagation()
      onSelect(items[index])
    }}>
    <sphereGeometry args={[1,8,6]}/>
    <meshBasicMaterial color="#ff864c" toneMapped={false}/>
  </instancedMesh>
}
const earthSphere = new THREE.Sphere(new THREE.Vector3(),2)

export default function OrbitScene({filteredSatellites,onTestComplete,economy,trails,labels,rotate,groups,activeGroups,onSelect,onReady,onUnavailable}: SceneProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const { selectedSat, recenterTrigger, resetViewTrigger, timeRate } = useSatellites()
  const [profile,setProfile]=useState(()=>detectDeviceProfile())
  const {profile:adaptive}=useAdaptiveRendering(!economy && !onTestComplete)
  useEffect(()=>setProfile(adaptive),[adaptive])
  const hasWebGL = useMemo(() => isWebGLAvailable(), [])
  useEffect(()=>{ onUnavailable(!hasWebGL) },[hasWebGL,onUnavailable])
  const markers = selectedSat && !filteredSatellites.some(s=>s.id===selectedSat.id)
    ? [...filteredSatellites,selectedSat] : filteredSatellites
  const debris = useMemo(()=> !labels && filteredSatellites.length>=32
    ? filteredSatellites.filter(s=>s.type==='debris' && s.id!==selectedSat?.id) : [],
    [labels,filteredSatellites,selectedSat?.id])
  if (!hasWebGL) return null

  return (
    <div className="orbit-canvas-container">
      {/* role="img" lives on the Canvas wrapper (R3F spreads props onto its div), not on
          the container — the lens buttons below must not sit inside a role="img" subtree,
          which removes descendants from the accessibility tree (WCAG 4.1.2). */}
      <Canvas
        role="img"
        aria-label="Interactive 3D globe showing Bharat's satellites and debris in orbit — use mouse to rotate, scroll to zoom, click a satellite to inspect"
        onCreated={({gl})=>{
          gl.domElement.addEventListener('webglcontextlost',event=>{
            event.preventDefault()
            if (gl.domElement.isConnected) onUnavailable(true)
          },{once:true})
        }}
        frameloop={economy?'demand':'always'}
        shadows={false}
        dpr={economy ? 0.85 : profile.dpr[0]}
        camera={{ position: [1.75, 2.95, -7.35], fov: 45 }}
        gl={{ antialias: !profile.isMobile, alpha: true, powerPreference:profile.isMobile?"low-power":"high-performance" }}
      >
        <ambientLight color="#aecbff" intensity={0.53} />
        <directionalLight
          position={[6, 4, -4]}
          intensity={2.05}
          color="#fffdf8"
        />
        <pointLight position={[-7, -3, 5]} intensity={3} color="#005577" />
        <Suspense fallback={<EarthFallback />}>
          <Earth segments={economy ? 32 : profile.sphereSegments} />
          <DoubleTapFocus controlsRef={controlsRef} />
          <GroundStationBeam />
          <AdaptiveProfile economy={economy} report={!!onTestComplete} />
          <FirstFrame onReady={onReady} />
          {onTestComplete && <FrameTest finish={onTestComplete}/>}
          <Starfield3D count={economy ? 240 : profile.starCount} />
          {selectedSat && <TargetPath elements={elementKey(selectedSat)} period={selectedSat.periodMin}/>}
          {groups && <ConstellationPoints activeGroups={activeGroups} groups={groups} />}
          {!!debris.length && <DebrisCloud items={debris} onSelect={onSelect}/>}
          {markers.map((sat) => debris.length && sat.type==='debris' && selectedSat?.id!==sat.id ? null : (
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
          autoRotate={!economy && rotate && !selectedSat && timeRate !== 0}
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

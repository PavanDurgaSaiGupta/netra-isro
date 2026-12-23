import { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { prefersReducedMotion } from '../../lib/motion'
import { useSatellites } from '../../context/SatelliteContext'

const RANDOM_EVENTS = [
  'TLE EPHEMERIS SYNCED WITH CELESTRAK GP FEED (NORAD ID: 44233)',
  'DOPPLER RESIDUAL WITHIN ±1.4 HZ — S-BAND BEACON NOMINAL',
  'CONJUNCTION SCREENING PASSED: 1,510 ACTIVE SATELLITE PAIRS CHECKED',
  'ISTRAC BENGALURU MONITORS OVERHEAD ELEVATION VECTOR (+22.4°)',
  'SOLAR FLUX SENSOR (F10.7) STABLE AT 146 SFU — DRAG MODEL BALANCED',
  'CARTOSAT-3 SUB-SATELLITE GROUND TRACK RE-PROPAGATED (SSO 97.5°)',
  'X-BAND SYNCHRONIZATION WITH SRIHARIKOTA TRACKING RADAR CONFIRMED',
  'DEBRIS COUPLING ANALYSIS: PROBABILITY OF COLLISION (Pc) < 1E-06',
]

interface AlertsFeedProps {
  items?: ReturnType<typeof useSatellites>['alerts']
  maxLines?: number
  showHeader?: boolean
  className?: string
}

export default function AlertsFeed({ items, maxLines = 8, showHeader = true, className = '' }: AlertsFeedProps) {
  const { alerts, addAlert } = useSatellites()
  const listRef = useRef<HTMLDivElement>(null)

  // Append new simulated alerts every 9 seconds
  useEffect(() => {
    const timer = setInterval(() => {
      const msg = RANDOM_EVENTS[Math.floor(Math.random() * RANDOM_EVENTS.length)]
      const isWarn = msg.includes('DEBRIS') || msg.includes('SOLAR')
      addAlert(msg, msg.includes('SOLAR') ? 'WEATHER' : isWarn ? 'CONJUNCTION' : 'TLE', isWarn ? 'warning' : 'nominal')
    }, 9500)

    return () => clearInterval(timer)
  }, [addAlert])

  // GSAP slide & fade in on newest row (skipped entirely under reduced motion —
  // the new row simply appears)
  useEffect(() => {
    if (!listRef.current || prefersReducedMotion()) return
    const firstRow = listRef.current.querySelector('.alerts-feed__item:first-child')
    if (firstRow) {
      gsap.fromTo(
        firstRow,
        { opacity: 0, y: -8, backgroundColor: 'rgba(255,107,26,0.15)' },
        { opacity: 1, y: 0, backgroundColor: 'rgba(255,107,26,0)', duration: 0.5, ease: 'power2.out' }
      )
    }
  }, [alerts])

  const displayedAlerts = (items ?? alerts).slice(0, maxLines)

  return (
    <div className={`alerts-feed ${className}`} aria-label="Simulated mission log">
      {showHeader && (
        <div className="alerts-feed__head hud-text">
          <div className="alerts-feed__title-wrap">
            <span className="alerts-feed__live-dot" />
            <span className="alerts-feed__title">MISSION ALERTS & LOGS</span>
          </div>
          <span className="alerts-feed__stream-code hud__faint">TRAINING DATA</span>
        </div>
      )}

      <div className="alerts-feed__list" ref={listRef}>
        {displayedAlerts.length === 0 && <p>No events in this category yet.</p>}
        {displayedAlerts.map((item, idx) => {
          // Calculate aging opacity: newest = 1, older lines fade down
          const opacity = Math.max(0.85, 1 - idx * 0.03)
          const isWarn = item.severity !== 'nominal'
          return (
            <div
              key={item.id}
              className={`alerts-feed__item ${isWarn ? 'alerts-feed__item--warning' : ''}`}
              style={{ opacity }}
            >
              <span className="alerts-feed__timestamp hud-text">[{item.timestamp}]</span>
              <span className="alerts-feed__code hud-text">{item.code}</span>
              <span className="alerts-feed__msg">{item.message}</span>
            </div>
          )
        })}
      </div>

      <div className="alerts-feed__foot hud-text hud__faint">
        <span>SIMULATED EVENTS</span>
        <span>{displayedAlerts.length} SHOWN</span>
      </div>
    </div>
  )
}

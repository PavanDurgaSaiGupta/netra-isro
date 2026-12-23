import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import Footer from '../components/Footer'
import './InstructionsView.css'

function Key({ children }: { children: ReactNode }) {
  return <kbd className="hud-key">{children}</kbd>
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="guide-steps">
      {items.map((item, i) => (
        <li key={i} data-step={String(i + 1).padStart(2, '0')}>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  )
}

export default function InstructionsView() {
  return (
    <div className="about-view">
      <div className="about-view__inner">
        {/* Hero */}
        <section className="about-view__hero">
          <span className="kicker hud-text">NETRA // OPERATOR FLIGHT MANUAL</span>
          <h1 className="about-view__headline display">
            HOW TO RUN THE COCKPIT
          </h1>
          <p className="about-view__lead">
            Everything NETRA can do, in the order you will need it — from boot to live
            tracking, on a desktop or a phone. No account, no setup, no manual required.
          </p>
          <div className="guide-cta">
            <Link to="/tracking" className="btn-primary">
              LAUNCH LIVE 3D COCKPIT ↗
            </Link>
          </div>
        </section>

        <div className="guide-grid">
          {/* 01 — Boot sequence */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">01 // BOOT SEQUENCE</span>
            <h2 className="guide-card__title">From load to liftoff</h2>
            <Steps
              items={[
                <>Select <strong>3D Cockpit</strong> to open the globe above India.</>,
                <>The top bar identifies the orbital data source. Demo elements give approximate training positions when external feeds are unavailable.</>,
                <>Open Layers to show names, orbit rings or navigation constellations.</>,
              ]}
            />
            <p className="guide-note">
              On devices without WebGL 2, use the object list to view coordinates and inspect telemetry.
            </p>
          </section>

          {/* 02 — Cockpit controls */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">02 // 3D COCKPIT CONTROLS</span>
            <h2 className="guide-card__title">Fly the globe</h2>
            <Steps
              items={[
                <>Drag anywhere to orbit the camera around Earth; scroll or pinch to zoom from the full planet down to a single satellite.</>,
                <>Hover a marker to reveal its name; click it to open the inspector drawer with live orbital telemetry.</>,
                <>The inspector follows the selected satellite in real time — press <strong>Esc</strong> or its close control to dismiss it.</>,
              ]}
            />
            <div className="guide-kbd-row">
              <span>
                <Key>↑</Key>
                <Key>↓</Key> move through search results
              </span>
              <span>
                <Key>Enter</Key> inspect the highlighted result
              </span>
              <span>
                <Key>Esc</Key> close the inspector, suggestions, or side menu
              </span>
            </div>
          </section>

          {/* 03 — Search & filters */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">03 // FIND &amp; FILTER</span>
            <h2 className="guide-card__title">Locate any object</h2>
            <Steps
              items={[
                <>Type a satellite name, a NORAD ID, or an operator into the search box — results filter as you type.</>,
                <>Refine with the regime chips: <strong>ALL</strong> · <strong>ISRO</strong> · <strong>DEBRIS</strong> · <strong>LEO</strong> · <strong>GEO</strong>, to isolate one class of objects.</>,
                <>Use the clear control to drop the filter and bring back the full fleet.</>,
              ]}
            />
            <p className="guide-note">
              Selecting a result from the list jumps the camera and opens the inspector in one step.
            </p>
          </section>

          {/* 04 — Time controls */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">04 // TIME CONTROLS</span>
            <h2 className="guide-card__title">Bend time without losing truth</h2>
            <Steps
              items={[
                <>Orbits propagate from the available elements — the clock chip shows the current simulation time.</>,
                <>Scrub the clock backward or forward in steps of 1 minute or 10 minutes to rewind or preview a pass.</>,
                <>Accelerate time to <strong>1×</strong>, <strong>10×</strong>, or <strong>60×</strong> real time to watch whole orbits unfold in seconds.</>,
                <>The <strong>LIVE</strong> control snaps the clock back to real time; the badge reads LIVE whenever you are within 2.5 seconds of now.</>,
              ]}
            />
          </section>

          {/* 05 — Mobile */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">05 // ON YOUR PHONE</span>
            <h2 className="guide-card__title">The mobile HUD</h2>
            <Steps
              items={[
                <>Search by name or number. Open Layers, Radar or Telemetry from the toolbar.</>,
                <>One panel opens at a time; tap the backdrop or the panel close control to dismiss it.</>,
                <>Navigate the whole site from the bottom bar: BRIEFING, 3D COCKPIT, CATALOG, DEBRIS, ALERTS, and this GUIDE.</>,
                <>Tap Details below the timeline to expand the selected spacecraft. Tap again to return to the globe.</>,
              ]}
            />
          </section>

          {/* 06 — Performance tiers */}
          <section className="guide-card guide-card--wide">
            <span className="guide-card__num hud-text">06 // PERFORMANCE TIERS</span>
            <h2 className="guide-card__title">Smooth on every device</h2>
            <p className="guide-card__desc">
              NETRA profiles your screen size, CPU cores, and memory on load, then picks a
              rendering tier so the cockpit stays responsive — from workstations down to
              entry-level phones.
            </p>
            <table className="guide-table">
              <thead>
                <tr>
                  <th>Tier</th>
                  <th>Behaviour</th>
                  <th>Typical devices</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>HIGH</td>
                  <td>Detailed Earth mesh and dense star field.</td>
                  <td>Desktop GPUs, modern laptops</td>
                </tr>
                <tr>
                  <td>MEDIUM</td>
                  <td>Reduced effects and a shorter label range.</td>
                  <td>Tablets, mid-range laptops</td>
                </tr>
                <tr>
                  <td>LOW</td>
                  <td>Simpler geometry and fewer stars.</td>
                  <td>Phones, low-end hardware</td>
                </tr>
              </tbody>
            </table>
            <p className="guide-note">
              If the frame rate still drops, the renderer automatically steps the tier down —
              tracking keeps running, visual detail is trimmed.
            </p>
          </section>

          {/* 07 — Data sources */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">07 // LIVE DATA</span>
            <h2 className="guide-card__title">Where the numbers come from</h2>
            <Steps
              items={[
                <>CelesTrak supplies orbital elements for the SGP4 model. SatNOGS provides radio transmitter information.</>,
                <>NETRA checks a shared catalog every 30 minutes. If the download fails, it uses a saved copy or the bundled demo.</>,
                <>Open Data to inspect each release and find older elements. LIVE follows the current time. Each position is an estimate from the orbital elements.</>,
              ]}
            />
          </section>

          {/* 08 — Troubleshooting */}
          <section className="guide-card">
            <span className="guide-card__num hud-text">08 // TROUBLESHOOTING</span>
            <h2 className="guide-card__title">If something looks off</h2>
            <Steps
              items={[
                <><strong>2D map instead of the globe.</strong> If WebGL is unavailable, you can still search the map and select objects. Open Layers and choose Retry 3D to try again.</>,
                <><strong>Satellites without name labels.</strong> Tap a marker or enable Object names in Layers.</>,
                <><strong>Cached or demo elements.</strong> Use Data → Check snapshot to try the shared catalog again. If the provider is unavailable, NETRA keeps the last validated release.</>,
                <><strong>Frames turn choppy over time.</strong> Turn on Battery saver in Layers, hide object names or switch to the 2D map.</>,
              ]}
            />
          </section>
        </div>

        <Footer />
      </div>
    </div>
  )
}

# 🛰️ NETRA — ISRO Mission Control & Orbital Cockpit

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-00F0FF?style=for-the-badge&logo=github&logoColor=white)](https://pavandurgasaigupta.github.io/netra-isro/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![three.js](https://img.shields.io/badge/three.js-r185-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![satellite.js](https://img.shields.io/badge/SGP4-satellite.js-FF6B1A?style=flat-square)](https://github.com/shashwatak/satellite-js)

> **NETRA v3** — an educational orbital explorer. Open the India-centered cockpit, select a spacecraft, scrub mission time and inspect predicted passes over Bengaluru. The header identifies demo, cached and refreshed data.

**▶ Live: [pavandurgasaigupta.github.io/netra-isro](https://pavandurgasaigupta.github.io/netra-isro/)**

---

## ✨ What it does

### 🌍 Live 3D orbital cockpit
- Photoreal Earth (day/normal/specular/cloud textures) with an additive atmosphere shader, starfield, orbit planes and ground-station beam — rendered with **react-three-fiber**.
- A Web Worker runs **SGP4** (satellite.js) every 1.5 seconds of active viewing. The cockpit interpolates marker positions between ticks. The simulation clock controls prediction time, independently of catalog updates.
- Click any object: the camera flies to it, and a staged **dossier drawer** slides in — identity, kinematics (rolling odometer digits), ground-station look angles from ISTRAC Bengaluru, real radio transmitter profiles, and next-pass predictions.
- The selected path samples SGP4 over one period in Earth-fixed coordinates. Overview orbit rings and altitude scale are schematic. Layers controls names, rings, rotation and navigation constellations.

### ⏱ Mission time
- **Scrub the mission**: −10 m to +10 m steps, pause, or run the whole simulation at 1× / 10× / 60× — every orbit, trail, radar blip and telemetry readout follows the simulation clock.
- **Live dateline**: a bottom-edge timeline with a NOW marker and every DSSAM alert plotted as an event tick — draggable by pointer or keyboard (`role="slider"`).

### 📡 Orbital data and predictions
| Source | What it feeds |
| --- | --- |
| [CelesTrak GP API](https://celestrak.org/) (Dr. T.S. Kelso) | Selected Indian missions, ISS, up to 30 fragments per debris family and four navigation overlays (IRNSS, GPS, Galileo, BeiDou) |
| Mission clock | Simulated ISS coordinates and radar use the same orbital elements as the globe. Live-mode ISS region lookup uses WhereTheISS.at. |
| [SatNOGS DB](https://db.satnogs.org/) (Libre Space Foundation) | Real RF transmitter profiles — downlink frequencies, modes, baud rates — in the dossier |
| Client-side SGP4 | **Pass predictions** over ISTRAC Bengaluru (48 h horizon, coarse+refined scan): AOS → max elevation → LOS, with live countdowns |

### 🧭 Instrument interface (v2)
- **Direct launch** — opens immediately with a selectable 2D map and list if WebGL 2 is unavailable. A compact toolbar provides search, radar, telemetry and display options.
- **Radar-first navigation** — the sidebar is a live polar scope; your routes are contacts under a rotating sweep.
- **Page transitions as maneuvers**, kinetic hero choreography, Lenis-smooth landing scroll, orbit-band ticker — one motion grammar (GSAP + `@gsap/react`, `prefers-reduced-motion` respected).
- **A11y-first**: real buttons everywhere, `aria-pressed`/`aria-sort`/`aria-live`, single `h1` per page, keyboard-operable diagnostic rows/sort headers, ≥24 px hit areas, AA contrast tokens, ESC closes the drawer, error boundaries on every lazy route.

### How the catalog stays current

[Refresh orbital data](https://github.com/PavanDurgaSaiGupta/netra-isro/actions/workflows/orbits.yml) runs on GitHub Actions every two hours at minute 37 UTC. The job limits directory checks to once per hour, compares provider release times, fetches GP CSV once per group when needed, selects the newest epoch for each NORAD ID and tests SGP4 before publishing. It stops on HTTP errors, failed validation or a large unexpected drop in coverage. The [last good snapshot](https://github.com/PavanDurgaSaiGupta/netra-isro/tree/netra-data) remains available independently of Pages builds. Check the workflow logs before manually rerunning a failed job. Respect the [CelesTrak usage policy](https://celestrak.org/usage-policy.php).

The viewer checks the shared snapshot at startup, on reconnect and every 30 minutes while visible. Open **Data** in the cockpit to check manually. A failed request or release older than six hours shows a cached status. IndexedDB retains the latest validated snapshot when available. The bundled demo is the last fallback. A fresh download can contain older individual elements. The data panel flags epochs over 48 hours old and each dossier shows the reference time in UTC. Select **Last 48h only** to restrict the cockpit to recent elements. This filter uses wall time even when the mission clock is paused. Open an older entry to clear that filter and inspect the record.

For matching NORAD and international IDs, a new release retains a previous orbit if its epoch is newer and it still propagates. Each workflow run checks the public GitHub copy against the expected snapshot, propagates the tracked objects and reports the older IDs in the run summary. A mismatched file, a propagation failure or a release at least six hours old fails verification.

Use **Layers** to enable battery saver or switch to the 2D map. For device testing, open **Layers → Run 6s frame test** with battery saver off. Keep the tab visible. The test reports the 3D render loop's average FPS, the 95th percentile frame interval and the drawing buffer size locally. It does not measure GPU execution time directly. Check touch selection, zoom, resume and 3D recovery separately on Android Chrome and iPhone Safari.

## 🚀 Quick start

```bash
git clone https://github.com/PavanDurgaSaiGupta/netra-isro.git
cd netra-isro
npm install
npm run dev        # → http://localhost:5173/netra-isro/
```

```bash
npm run build      # typecheck + production bundle → dist/
npm run test:cockpit # after build, with Playwright Chromium installed or BROWSER_CHANNEL=chrome
npm run deploy     # build + publish dist/ to GitHub Pages (gh-pages branch)
npm test           # regression suite (OMM and TLE validation, SGP4, cache safeguards, IST clock)
npm run lint       # oxlint
```

## 🧱 Stack

React 19 · TypeScript · Vite 8 · react-three-fiber + three.js · satellite.js (SGP4) · GSAP + @gsap/react · Lenis · hand-built tokenized design system (BEM, no UI framework) · oxlint · GitHub Pages.

## 📁 Project structure

```
src/
├── services/        # catalog, snapshot, SGP4 worker, passes,
│                    # constellations, satnogs, issTrack — all keyless, cached, paced
├── context/         # SatelliteContext — propagation tick + simulation-time control
├── components/
│   ├── orbit/       # Earth, SatelliteMarker (plane-corrected trails), CameraController
│   ├── console/     # dossier drawer, telemetry, alerts feed, time controls, dateline
│   └── shell/       # radar nav, top bar, view boundary
├── views/           # landing · live tracking · catalog · debris · alerts · about
└── lib/motion.ts    # motion tokens + reduced-motion helpers
docs/specs/          # design contracts ("Living Instrument", START HERE 8)
```

## ⚠️ Disclaimer

Independent **educational** visualization — not an official ISRO service. Positions are SGP4-propagated estimates; seed elements, alerts and risk scenarios are illustrative, not operational guidance. Data courtesy of [CelesTrak](https://celestrak.org/), [WhereTheISS.at?](https://wheretheiss.at/) and [SatNOGS DB](https://db.satnogs.org/).

---

Built by [PavanDurgaSaiGupta](https://github.com/PavanDurgaSaiGupta) · ⭐ Star the repo if the mission console speaks to you.

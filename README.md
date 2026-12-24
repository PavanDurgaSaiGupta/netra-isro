# NETRA · India’s orbit, within reach

An independent, educational satellite tracking project with an interactive 3D cockpit, an orbital catalog and a mission clock.

[**Open the live project →**](https://pavandurgasaigupta.github.io/netra-isro/) · [**Go straight to the 3D cockpit →**](https://pavandurgasaigupta.github.io/netra-isro/tracking)

![NETRA orbital tracking cockpit showing Earth and tracked objects over India](public/images/netra-cockpit.png)

## Project preview

See the globe in [desktop view](public/images/netra-cockpit.png) or [mobile view](public/images/netra-mobile-cockpit.png). The [About page](https://pavandurgasaigupta.github.io/netra-isro/about) explains the project. Open **3D COCKPIT** in the navigation to explore it.

## Explore the cockpit

- **Track objects on a 3D globe.** Search by name or NORAD ID, select a spacecraft and inspect its orbital path and telemetry.
- **Follow mission time.** Pause, scrub and change the simulation rate while orbital positions and readouts update.
- **Inspect passes over Bengaluru.** View predicted rise, maximum elevation, set and countdown estimates.
- **Switch to 2D.** Use the clickable map when WebGL is unavailable, or enable Battery saver on the globe.
- **Check element freshness.** The data panel shows source and per-object epochs, with a filter for records updated within the past 48 hours.

## Screenshots

| 3D tracking cockpit | Mobile cockpit |
|:--:|:--:|
| ![Desktop NETRA 3D cockpit](public/images/netra-cockpit.png) | ![NETRA cockpit at a mobile screen size](public/images/netra-mobile-cockpit.png) |

[Launch the 3D cockpit](https://pavandurgasaigupta.github.io/netra-isro/tracking)

## Orbital data

The viewer reads a shared CelesTrak General Perturbations snapshot. A GitHub Actions workflow checks for new releases every two hours, publishes validated snapshots separately from the website, and verifies that the public file can propagate the tracked objects. GP directories are checked no more than once per hour. The viewer caches a validated copy in IndexedDB when the browser allows it.

Orbital element quality depends on the published source. An element’s epoch is the reference time for its orbital estimate. Old element epochs remain visible in the cockpit’s Data panel. The **Last 48h only** control filters by element epoch. A snapshot or download timestamp does not mean every element has a recent epoch.

NETRA calculates SGP4 positions in the browser with a Web Worker. Results are estimates for visualization and education. They are not operational tracking or collision avoidance advice.

## Run locally

Requires Node.js 22 or later.

```bash
git clone https://github.com/PavanDurgaSaiGupta/netra-isro.git
cd netra-isro
npm ci
npm run dev
```

For the repository’s GitHub Pages base path, open the local address Vite prints with `/netra-isro/`.

## Check changes

```bash
npm run lint
npx tsc -b --noEmit
npm test
npm run build
npm run test:cockpit
npm run test:mobile
```

The mobile suite emulates iPhone Safari and Android Chrome in browser engines on the test computer. Its render benchmark reports frame rate, 95th percentile frame time, slow frames and render size. For physical device testing, open **Layers → Run 6s frame test** on the phone.

## Built with

React · TypeScript · Vite · Three.js · React Three Fiber · satellite.js · SGP4 · Web Workers · Playwright

## Data and project links

- [CelesTrak GP data](https://celestrak.org/NORAD/elements/) provides the shared orbital elements. [Usage policy](https://celestrak.org/usage-policy.php).
- [SatNOGS DB](https://db.satnogs.org/) supplies radio profile information where available.
- [Orbital data refresh workflow](https://github.com/PavanDurgaSaiGupta/netra-isro/actions/workflows/orbits.yml) and [latest runs](https://github.com/PavanDurgaSaiGupta/netra-isro/actions/workflows/orbits.yml).

## About this project

NETRA is an independent educational visualization inspired by space situational awareness. It is not operated, endorsed or maintained by ISRO. Satellite positions are model estimates, and demo alerts or risk scenarios are illustrative.

## Topics

`isro` · `satellite-tracking` · `space-situational-awareness` · `orbital-mechanics` · `sgp4` · `threejs` · `react-three-fiber` · `typescript` · `webgl`

---

Made as an independent project by [PavanDurgaSaiGupta](https://github.com/PavanDurgaSaiGupta).

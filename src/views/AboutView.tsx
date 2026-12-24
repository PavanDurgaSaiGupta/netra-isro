import { Link } from 'react-router-dom'
import Footer from '../components/Footer'

const features=[
 {n:'01',name:'Earth-centered 3D cockpit',copy:'Explore Indian spacecraft and orbital debris on a textured globe. Select an object to inspect its orbit and telemetry.'},
 {n:'02',name:'Live orbital propagation',copy:'SGP4 calculations run in a background worker. Marker positions update smoothly as the mission clock advances.'},
 {n:'03',name:'Passes over Bengaluru',copy:'Inspect predicted visibility, elevation and timing for spacecraft passing the ISTRAC observer.'},
 {n:'04',name:'A cockpit for every screen',copy:'Touch friendly controls, a power saving mode, a six second frame test and an interactive 2D map keep the experience usable across devices.'},
]

export default function AboutView(){
 return <main className="about-showcase">
   <header className="about-showcase__hero">
     <span className="hud-text about-showcase__kicker">NETRA / 03 · INDEPENDENT SPACE TRACKING PROJECT</span>
     <h1>India’s orbit,<br/><em>within reach.</em></h1>
     <p>A student-built orbital explorer that turns satellite data into a cockpit you can actually explore.</p>
     <div className="about-showcase__actions">
       <Link className="about-showcase__primary" to="/tracking">Explore the 3D cockpit <span aria-hidden="true">↗</span></Link>
       <Link className="about-showcase__secondary" to="/guide">How the tracking works</Link>
     </div>
     <figure className="about-showcase__preview">
       <a href={import.meta.env.BASE_URL+'tracking'} aria-label="Open NETRA's live satellite tracking cockpit">
         <img src={import.meta.env.BASE_URL+'images/netra-cockpit-preview.webp'} alt="NETRA 3D satellite tracking cockpit showing Earth centered over India"/>
         <span className="about-showcase__image-label hud-text"><i/> LIVE COCKPIT PREVIEW</span>
         <span className="about-showcase__image-action">Open the cockpit <span aria-hidden="true">↗</span></span>
       </a>
       <figcaption>THE MAIN EXPERIENCE · INTERACTIVE SATELLITE TRACKING</figcaption>
     </figure>
   </header>
   <section className="about-showcase__features" aria-labelledby="about-features-title">
     <div className="about-showcase__section-head">
       <span className="hud-text">BUILT TO EXPLORE</span>
       <h2 id="about-features-title">Watch. Select. Understand.</h2>
     </div>
     {features.map(feature=><article className="about-showcase__feature" key={feature.n}>
       <span className="hud-text">{feature.n}</span><div><h3>{feature.name}</h3><p>{feature.copy}</p></div>
     </article>)}
   </section>
   <section className="about-showcase__data">
     <span className="hud-text">OPEN ORBITAL DATA · LOCAL SGP4 PROPAGATION</span>
     <p>NETRA uses CelesTrak General Perturbations data for its shared orbital snapshot. The scheduled GitHub workflow validates releases before publishing. The browser calculates predicted positions locally, and can fall back to a saved catalog or demo data if the shared catalog is unavailable.</p>
     <Link to="/tracking">See the tracking cockpit →</Link>
   </section>
   <aside className="about-showcase__note">An independent educational project. NETRA is not an official ISRO service. Orbital positions are model estimates and should not be used for operational decisions.</aside>
   <Footer/>
 </main>
}

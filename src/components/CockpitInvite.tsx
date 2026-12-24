import { useEffect,useRef,useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { prefersReducedMotion } from '../lib/motion'
import './cockpitInvite.css'

const key='netra-cockpit-invite-seen'

export default function CockpitInvite(){
  const location=useLocation()
  const [open,setOpen]=useState(false)
  const [declined,setDeclined]=useState(()=>localStorage.getItem(key)==='1')
  

  useEffect(()=>{
    if(location.pathname!=='/' && location.pathname!=='/overview')return
    let visited=false
    try{visited=localStorage.getItem(key)==='1'}catch{}
    const timer=window.setTimeout(()=>{setDeclined(visited);setOpen(!visited)},1400)
    return()=>window.clearTimeout(timer)
  },[location.pathname])

  const dialogRef=useRef<HTMLElement>(null)
  useEffect(()=>{
    if(!open)return
    const previousFocus=document.activeElement instanceof HTMLElement?document.activeElement:null
    const frame=requestAnimationFrame(()=>dialogRef.current?.focus())
    return()=>{cancelAnimationFrame(frame);previousFocus?.focus({preventScroll:true})}
  },[open])

  useEffect(()=>{
    if(!open)return
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    const close=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false)}
    window.addEventListener('keydown',close)
    return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',close)}
  },[open])

  function dismiss(){
    try{localStorage.setItem(key,'1')}catch{}
    setDeclined(true)
    setOpen(false)
  }

  if(location.pathname!=='/' && location.pathname!=='/overview')return null
  if(!open)return declined?<button className="cockpit-reopen" onClick={()=>setOpen(true)}>Explore 3D cockpit <span aria-hidden="true">↗</span></button>:null

  return <div className="cockpit-invite-backdrop" onClick={dismiss}>
    <section className="cockpit-invite" role="dialog" aria-modal="true" tabIndex={-1} ref={dialogRef} aria-labelledby="cockpit-invite-title"
      onClick={event=>event.stopPropagation()} data-reduced-motion={prefersReducedMotion()}>
      <button className="cockpit-invite__close" aria-label="Close invitation" onClick={dismiss}>×</button>
      <div className="cockpit-invite__preview">
        <img src={import.meta.env.BASE_URL+'textures/earth-day.jpg'} alt="Earth centered over India in NETRA's orbital tracking globe"/>
        <div className="cockpit-invite__orbit cockpit-invite__orbit--one"/>
        <div className="cockpit-invite__orbit cockpit-invite__orbit--two"/>
        <span className="cockpit-invite__marker cockpit-invite__marker--one"/>
        <span className="cockpit-invite__marker cockpit-invite__marker--two"/>
        <span className="cockpit-invite__preview-tag">NETRA / LIVE TRACKING</span>
        <span className="cockpit-invite__preview-label">01 — THE MAIN EXPERIENCE</span>
      </div>
      <div className="cockpit-invite__content">
        <span className="cockpit-invite__eyebrow"><i/> YOUR MISSION STARTS HERE</span>
        <h2 id="cockpit-invite-title">See what NETRA can do.</h2>
        <p>The interactive 3D cockpit is the heart of my project. Track Indian satellites around Earth, select a spacecraft and explore its orbit.</p>
        <Link className="cockpit-invite__launch" to="/tracking" onClick={dismiss}>
          Explore the 3D cockpit <span aria-hidden="true">↗</span>
        </Link>
        <button className="cockpit-invite__later" onClick={dismiss}>I’ll explore the overview first</button>
        <span className="cockpit-invite__note">TAKES JUST A MOMENT · NO SIGN IN</span>
      </div>
    </section>
  </div>
}

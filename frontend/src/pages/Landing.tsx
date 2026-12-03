import { Canvas, useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import type { Mesh, Group } from 'three'
import { ArrowRight, ArrowUpRight, BarChart3, Bolt, ChevronRight, CirclePlay, Leaf, Moon, ShieldCheck, Sparkles, Sun, Waves } from 'lucide-react'

function EnergyCore() {
  const group = useRef<Group>(null)
  const core = useRef<Mesh>(null)
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * .13
    if (core.current) core.current.rotation.y -= delta * .12
  })
  return <group ref={group}>
    <mesh ref={core}><icosahedronGeometry args={[1.02, 4]}/><meshPhysicalMaterial color="#86d2a1" roughness={.21} metalness={.12} transmission={.18} thickness={.8} clearcoat={1} clearcoatRoughness={.16}/></mesh>
    <mesh rotation={[.9, .2, -.35]}><torusGeometry args={[1.48, .012, 10, 160]}/><meshBasicMaterial color="#8fdbab" transparent opacity={.8}/></mesh>
    <mesh rotation={[.12, .6, .92]}><torusGeometry args={[1.27, .008, 8, 160]}/><meshBasicMaterial color="#d0b46e" transparent opacity={.72}/></mesh>
    <mesh position={[1.3,.72,.2]}><sphereGeometry args={[.075,24,24]}/><meshBasicMaterial color="#e9ca78"/></mesh>
    <mesh position={[-1.18,-.94,.2]}><sphereGeometry args={[.045,20,20]}/><meshBasicMaterial color="#79c991"/></mesh>
  </group>
}

export default function Landing({onEnter,theme,onThemeChange}:{onEnter:()=>void;theme:'baby'|'blue';onThemeChange:(value:'baby'|'blue')=>void}) {
  return <div className={'landing theme-'+theme}>
    <nav className="landing-nav"><a className="landing-brand" href="#"><span><Leaf size={19}/></span>ecotrack<small>ENERGY INTELLIGENCE</small></a><div className="landing-links"><a href="#platform">Platform</a><a href="#method">How it works</a><a href="#about">About the data</a></div><div className="landing-nav-actions"><button className="theme-toggle" title="Switch color theme" onClick={()=>onThemeChange(theme==='baby'?'blue':'baby')}>{theme==='baby'?<Moon size={16}/>:<Sun size={16}/>}<span>{theme==='baby'?'Blue theme':'Light theme'}</span></button><button className="landing-login" onClick={onEnter}>Open workspace <ArrowUpRight size={15}/></button></div></nav>
    <section className="landing-hero">
      <div className="hero-copy"><div className="hero-kicker"><i/> HOUSEHOLD ENERGY, MADE CLEAR</div><h1>See your energy<br/>in a <em>new light.</em></h1><p>Understand the patterns behind your electricity use. Explore historical demand, forecast what may come next, and make more informed choices at home.</p><div className="hero-actions"><button className="hero-primary" onClick={onEnter}>Explore your dashboard <ArrowRight size={16}/></button><a href="#method"><CirclePlay size={17}/> How EcoTrack works</a></div><div className="hero-proof"><span><ShieldCheck size={15}/> Transparent ML insights</span><i/><span><Leaf size={15}/> Built for mindful energy</span></div></div>
      <div className="hero-visual"><div className="visual-glow"/><div className="hero-canvas"><Canvas camera={{position:[0,0,4.2],fov:42}} dpr={[1,1.7]}><ambientLight intensity={1.6}/><pointLight position={[3,3,4]} intensity={23} color="#e2ffe5"/><pointLight position={[-3,-2,2]} intensity={12} color="#42a878"/><EnergyCore/></Canvas></div><div className="float-card card-demand"><span><Waves size={14}/> HOUSEHOLD DEMAND</span><b>Patterns, not guesswork</b><small>Explore your historical hourly profile</small></div><div className="float-card card-forecast"><span className="forecast-spark"><Sparkles size={14}/></span><div><small>MODEL OUTLOOK</small><b>Forecast the next day</b></div><ChevronRight size={15}/></div><div className="visual-caption">MEASURED HISTORY <i/> MACHINE LEARNING <i/> PRACTICAL INSIGHTS</div></div>
      <div className="hero-bottom"><span>DESIGNED TO HELP YOU</span><b>Understand consumption</b><b>Explore forecasts</b><b>Notice unusual readings</b><b>Model practical scenarios</b></div>
    </section>
    <section className="landing-section" id="platform"><div className="section-intro"><span className="hero-kicker">A MORE THOUGHTFUL ENERGY VIEW</span><h2>From raw readings<br/>to useful perspective.</h2><p>EcoTrack brings data, machine learning and clear visual design together in one local-first workspace.</p></div><div className="feature-grid"><article><span className="feature-icon"><BarChart3/></span><small>01 / UNDERSTAND</small><h3>Consumption analytics</h3><p>Explore hourly, daily and monthly patterns from measured household electricity readings.</p></article><article><span className="feature-icon"><Sparkles/></span><small>02 / LOOK AHEAD</small><h3>Demand forecasting</h3><p>Compare a saved regression model’s next-hour and next-day outlook with historical demand.</p></article><article><span className="feature-icon"><ShieldCheck/></span><small>03 / NOTICE</small><h3>Unusual readings</h3><p>Surface observations that differ from recent history and review the context for yourself.</p></article><article><span className="feature-icon"><Bolt/></span><small>04 / EXPLORE</small><h3>What-if scenarios</h3><p>Adjust a tariff and estimated reduction to see how a possible change affects cost.</p></article></div></section>
    <section className="landing-method" id="method"><div className="method-art"><div className="method-ring r-one"/><div className="method-ring r-two"/><div className="method-node"><Leaf size={39}/></div><span className="method-step s-one">01 <i/> CLEAN</span><span className="method-step s-two">02 <i/> LEARN</span><span className="method-step s-three">03 <i/> EXPLAIN</span></div><div className="method-copy"><span className="hero-kicker">BUILT ON REAL MEASUREMENTS</span><h2>Clear about what<br/>the model can tell you.</h2><p>EcoTrack processes the public UCI household power dataset, builds past-only time features, compares several regression approaches, and keeps the final test period out of model selection.</p><p>Every forecast is an estimate from one historical household. It can help explore patterns, but it is not a live meter or a guarantee of future usage.</p><button className="text-action" onClick={onEnter}>See the workspace <ArrowRight size={15}/></button></div></section>
    <section className="landing-cta" id="about"><div><span className="hero-kicker">YOUR ENERGY, IN CONTEXT</span><h2>Make room for<br/><em>better questions.</em></h2></div><button onClick={onEnter}>Open EcoTrack workspace <ArrowRight size={16}/></button><span className="cta-mark"><Leaf size={38}/></span></section>
    <footer className="landing-footer"><a className="landing-brand" href="#"><span><Leaf size={16}/></span>ecotrack</a><span>Educational household energy intelligence · UCI public data</span><span>Local-first · No paid AI services</span></footer>
  </div>
}

import { useEffect, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Activity, ArrowDownRight, ArrowUpRight, BatteryCharging, Bolt, ChevronDown, CircleHelp, Download, Leaf, Menu, Moon, Settings2, ShieldCheck, Sparkles, Sun, Waves } from 'lucide-react'
import Landing from './pages/Landing'
import DashboardViews from './pages/DashboardViews'
import './styles/product.css'
import './styles/theme.css'
import { API_BASE_URL, postJson, requestJson } from './services/api'

const API = API_BASE_URL
type Overview = { observations:number; start:string; end:string; latest_kw:number; mean_kw:number; peak_kw:number; tariff:number; estimated_hourly_cost:number }
type Point = { timestamp:string; power_kw:number; energy_kwh:number }
type Theme = 'baby' | 'blue'
type Health = { model_loaded:boolean; dataset_available:boolean }

function App() {
  const [overview, setOverview] = useState<Overview | null>(null)
  const [series, setSeries] = useState<Point[]>([])
  const [forecast, setForecast] = useState<Point[]>([])
  const [status, setStatus] = useState('Connecting…')
  const [busy, setBusy] = useState(false)
  const [nav, setNav] = useState('Overview')
  const [tariff, setTariff] = useState('0.25')
  const [error, setError] = useState('')
  const [showApp, setShowApp] = useState(false)
  const [rangeDays, setRangeDays] = useState(14)
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('ecotrack-theme') as Theme) || 'baby')
  const [showHelp, setShowHelp] = useState(false)
  useEffect(() => { localStorage.setItem('ecotrack-theme', theme) }, [theme])
  async function load() {
    setStatus('Connecting…')
    try {
      const hs = await requestJson<Health>('/health')
      if (!hs.dataset_available) throw new Error('Dataset unavailable. Confirm the UCI file is in dataset/raw, then run python -m ml.preprocess.')
      const [o, h, settings] = await Promise.all([
        requestJson<Overview>('/analytics/overview'),
        requestJson<Point[]>('/analytics/hourly?days=' + rangeDays),
        requestJson<{tariff:number}>('/settings'),
      ])
      setOverview(o); setSeries(h); setTariff(settings.tariff.toString()); setError('')
      setStatus(hs.model_loaded ? 'Connected · model ready' : 'Connected · model not trained')
    } catch(e) {
      const message = e instanceof Error ? e.message : 'EcoTrack could not connect to the backend.'
      setError(message)
      setStatus(message.startsWith('Backend is unreachable') ? 'Disconnected' : 'Connection issue')
    }
  }
  useEffect(()=>{void load()},[rangeDays])
  async function predict(hours=24) {
    setBusy(true); setError('')
    try { const data=await postJson<{forecast:Point[]}>('/forecast/generate',{hours}); setForecast(data.forecast); return data.forecast }
    catch(e) {setError(e instanceof Error?e.message:'Forecast failed.'); return []}
    finally {setBusy(false)}
  }
  async function saveTariff() {
    try { await requestJson('/settings',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({tariff:Number(tariff)})}); await load() }
    catch(e){setError(e instanceof Error?e.message:'Could not save tariff.')}
  }
  const chart = forecast.length ? [...series.slice(-36).map(x=>({time:new Date(x.timestamp).toLocaleString([], {weekday:'short',hour:'2-digit'}), measured:x.power_kw})),...forecast.map(x=>({time:new Date(x.timestamp).toLocaleString([], {weekday:'short',hour:'2-digit'}), forecast:x.power_kw}))] : series.slice(-48).map(x=>({time:new Date(x.timestamp).toLocaleString([], {weekday:'short',hour:'2-digit'}), measured:x.power_kw}))
  const value=(n?:number)=>n==null?'—':n.toFixed(2)
  if (!showApp) return <Landing theme={theme} onThemeChange={setTheme} onEnter={()=>setShowApp(true)}/>
  return <div className="shell" data-theme={theme}>
    <aside className="sidebar"><a className="brand" href="#"><span className="brand-icon"><Leaf size={20}/></span><span>eco<span className="brand-light">track</span><small>ENERGY INTELLIGENCE</small></span></a>
      <button className="workspace" onClick={()=>setNav('Overview')} title="Return to overview"><span className="workspace-icon">H</span><span>Home workspace<small>Personal energy</small></span><ChevronDown size={15}/></button>
      <div className="nav-label">WORKSPACE</div>{['Overview','Consumption','Forecasts','Anomalies','Optimization','Model Lab','Reports'].map((item,i)=><button key={item} className={'nav-item '+(nav===item?'selected':'')} onClick={()=>setNav(item)}>{[<Activity/>,<Waves/>,<Sparkles/>,<ShieldCheck/>,<Bolt/>,<Settings2/>,<Download/>][i]}{item}{item==='Anomalies'&&<span className="nav-dot"/>}</button>)}
      <div className="nav-label settings-label">PREFERENCES</div><button className="nav-item" onClick={()=>setNav('Settings')}><Settings2/>Settings</button>
      <div className="side-bottom"><div className="plan"><div className="plan-icon"><Sun size={18}/></div><strong>Your greener home</strong><p>Small shifts in energy habits make a difference over time.</p><button onClick={()=>setNav('Optimization')}>Explore insights <span>→</span></button></div><div className="profile"><div className="avatar">P</div><span>Personal account<small>Local demo workspace</small></span><Menu size={16}/></div></div>
    </aside>
    <main className="main"><header className="topbar"><div className="crumb">Workspace <span>/</span> <b>{nav}</b></div><div className="top-actions"><span className={'live '+(status==='Disconnected'?'offline':status==='Connecting…'?'connecting':'connected')}><i/> {status}</span><button className="icon-btn" title="Help and setup" onClick={()=>setShowHelp(true)}><CircleHelp size={18}/></button><button className="theme-toggle" title="Switch color theme" onClick={()=>setTheme(theme==='baby'?'blue':'baby')}>{theme==='baby'?<Moon size={16}/>:<Sun size={16}/>}<span>{theme==='baby'?'Blue theme':'Light theme'}</span></button><div className="avatar small">P</div></div></header>{error&&<div className="global-error" role="alert">{error}<button onClick={()=>{setError('');void load()}}>Retry connection</button></div>}
      {nav==='Overview'?<section className="content"><div className="welcome"><div><div className="eyebrow"><span className="spark">✳</span> YOUR HOUSEHOLD, IN FOCUS</div><h1>Good energy starts<br/>with <em>understanding.</em></h1><p className="intro">A clearer view of how your household uses electricity — and where small changes can make a difference.</p></div><div className="welcome-art"><div className="orb"><div className="orb-core"><Leaf size={39}/></div><span className="orbit o1"/><span className="orbit o2"/><i className="orb-dot d1"/><i className="orb-dot d2"/></div><div className="art-caption">POWERING A<br/><b>LIGHTER FOOTPRINT</b></div></div></div>
      <div className="section-heading"><div><h2>Your energy overview</h2><p>Historical readings from the UCI household dataset</p></div><label className="date-pill"><span className="status-pulse"/> DATASET <select aria-label="Chart date range" value={rangeDays} onChange={e=>setRangeDays(Number(e.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div>
      <div className="metrics"><article className="metric-card"><div className="metric-top"><span>MEAN POWER</span><span className="metric-icon green"><Waves size={17}/></span></div><strong>{value(overview?.mean_kw)} <small>kW</small></strong><p><span className="change"><ArrowDownRight size={14}/> Historical average</span></p><div className="microline"><i style={{height:'34%'}}/><i style={{height:'50%'}}/><i style={{height:'40%'}}/><i style={{height:'63%'}}/><i style={{height:'48%'}}/><i style={{height:'74%'}}/><i style={{height:'57%'}}/><i style={{height:'85%'}}/><i style={{height:'53%'}}/><i style={{height:'67%'}}/><i style={{height:'44%'}}/><i style={{height:'58%'}}/></div></article>
       <article className="metric-card"><div className="metric-top"><span>LATEST READING</span><span className="metric-icon blue"><Bolt size={17}/></span></div><strong>{value(overview?.latest_kw)} <small>kW</small></strong><p><span className="muted">Last available hourly value</span></p><div className="metric-foot"><span>Recorded</span><b>{overview?.end?new Date(overview.end).toLocaleDateString(): '—'}</b></div></article>
       <article className="metric-card"><div className="metric-top"><span>HISTORICAL PEAK</span><span className="metric-icon amber"><ArrowUpRight size={17}/></span></div><strong>{value(overview?.peak_kw)} <small>kW</small></strong><p><span className="muted">Highest hourly mean</span></p><div className="metric-foot"><span>Observations</span><b>{overview?.observations?.toLocaleString()??'—'}</b></div></article>
       <article className="metric-card"><div className="metric-top"><span>EST. COST / HOUR</span><span className="metric-icon violet"><BatteryCharging size={17}/></span></div><strong>{overview?new Intl.NumberFormat(undefined,{style:'currency',currency:'EUR'}).format(overview.estimated_hourly_cost):'—'}</strong><p><span className="muted">Using your configured tariff</span></p><div className="metric-foot"><span>Tariff</span><b>€{value(overview?.tariff)} / kWh</b></div></article></div>
      <div className="dashboard-grid"><article className="panel chart-panel"><div className="panel-heading"><div><h3>Consumption over time</h3><p>Hourly average active power <span className="help">ⓘ</span></p></div><div className="chart-legend"><span><i className="legend-measured"/> Measured</span>{forecast.length>0&&<span><i className="legend-forecast"/> Forecast</span>}<label className="range-label">Window <select className="range" aria-label="Overview chart window" value={rangeDays} onChange={e=>setRangeDays(Number(e.target.value))}><option value={7}>7 days</option><option value={14}>14 days</option><option value={30}>30 days</option><option value={90}>90 days</option></select></label></div></div><div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{top:12,right:9,left:-17,bottom:0}}><defs><linearGradient id="fillPower" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#55c88c" stopOpacity={.26}/><stop offset="95%" stopColor="#55c88c" stopOpacity={0}/></linearGradient><linearGradient id="fillForecast" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#92a6ea" stopOpacity={.20}/><stop offset="95%" stopColor="#92a6ea" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf1ec" vertical={false}/><XAxis dataKey="time" tickLine={false} axisLine={false} tick={{fontSize:10,fill:'#9ba69d'}} minTickGap={35}/><YAxis tickLine={false} axisLine={false} tick={{fontSize:10,fill:'#9ba69d'}}/><Tooltip contentStyle={{borderRadius:12,border:'1px solid #e7ece6',fontSize:12}}/><Area type="monotone" dataKey="measured" stroke="#36a971" strokeWidth={2} fill="url(#fillPower)" connectNulls/><Area type="monotone" dataKey="forecast" stroke="#7589d7" strokeWidth={2} strokeDasharray="5 4" fill="url(#fillForecast)" connectNulls/></AreaChart></ResponsiveContainer></div><div className="chart-note"><span className="info-dot">i</span> The source data is historical. This dataset does not represent a live smart meter.</div></article>
        <article className="panel forecast-panel"><div className="panel-heading"><div><div className="eyebrow mini">ML OUTLOOK</div><h3>Look ahead</h3><p>Forecast the next 24 hours</p></div><div className="forecast-icon"><Sparkles size={18}/></div></div><div className="forecast-visual"><div className="forecast-sun"><Sun size={24}/></div><div><span>NEXT 24 HOURS</span><strong>{forecast.length?forecast.reduce((s,x)=>s+x.power_kw,0).toFixed(1):'—'} <small>kWh</small></strong><p>{forecast.length?'Recursive model forecast':'Run a model forecast to see your outlook'}</p></div></div><button className="primary" onClick={()=>void predict()} disabled={busy}>{busy?'Generating forecast…':forecast.length?'Refresh forecast':'Generate 24-hour forecast'} <span>→</span></button><div className="forecast-foot"><ShieldCheck size={14}/> {status.includes('model ready')?'Model loaded from saved pipeline':'Forecast requires trained local model'}</div></article></div>
      <div className="bottom-grid"><article className="panel insight-panel"><div className="panel-heading"><div><div className="eyebrow mini">A SMALL OBSERVATION</div><h3>Build awareness, one hour at a time</h3></div><span className="insight-mark">✳</span></div><p>Compare similar days and hours to notice recurring patterns. Scheduling flexible tasks away from your own peak periods can help you better understand household demand.</p><a onClick={()=>setNav('Optimization')}>View optimization insights <span>→</span></a></article><article className="panel tariff-panel"><div className="panel-heading"><div><div className="eyebrow mini">PERSONALIZE</div><h3>Electricity tariff</h3></div><Settings2 size={18}/></div><p>Set a rate per kWh to estimate energy costs.</p><div className="tariff-form"><label>€<input value={tariff} onChange={e=>setTariff(e.target.value)} type="number" min="0" step=".01"/></label><span>per kWh</span><button onClick={saveTariff}>Save rate</button></div></article></div>
      <footer><span>© EcoTrack AI <i/> Built for more mindful energy use</span><a href={API+'/reports/export'}><Download size={14}/> Export dataset</a><span>UCI household sample · Model insights are estimates</span></footer>
      </section>:<DashboardViews page={nav} tariff={tariff} setTariff={setTariff} saveTariff={saveTariff} generateForecast={predict} forecast={forecast} busy={busy} error={setError} theme={theme} setTheme={setTheme}/>}
    </main>
    {showHelp&&<div className="modal-backdrop" role="presentation" onClick={()=>setShowHelp(false)}><section className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setShowHelp(false)} aria-label="Close help">×</button><span className="page-kicker">LOCAL SETUP</span><h2 id="help-title">Connect EcoTrack</h2><p>Start the API from the project root and keep it running while you use the dashboard.</p><code>python -m uvicorn backend.app:app --reload --host 127.0.0.1 --port 8000</code><p>Start the frontend in another PowerShell terminal with npm.cmd run dev. <a href={API+'/docs'} target="_blank">Open local API docs</a>.</p><button className="primary" onClick={()=>{setShowHelp(false);void load()}}>Check connection</button></section></div>}
  </div>
}
export default App

import { useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ArrowDownToLine, ArrowRight, Bolt, CircleAlert, Cpu, Download, Gauge, Moon, RefreshCw, Save, Sparkles, Sun } from 'lucide-react'
import { API_BASE_URL, postJson, requestJson } from '../services/api'

type Daily = { date:string; power_kw:number }
type Hourly = { timestamp:string; power_kw:number; reactive_power_kw:number|null; voltage:number|null; intensity:number|null; sub_metering_1:number|null; sub_metering_2:number|null; sub_metering_3:number|null }
type ForecastPoint = { timestamp:string; power_kw:number; energy_kwh:number }
type Anomaly = { timestamp:string; observed_kw:number; deviation_sigma:number; severity:string; explanation:string }
type Recommendation = { title:string; detail:string; basis:string }
type Performance = { selected_model:string; validation:Record<string,{mae:number;rmse:number;r2:number}>; test:{mae:number;rmse:number;r2:number}; cross_validation:{mae_mean:number;mae_std:number}; best_parameters:Record<string,unknown>; split_sizes:Record<string,number> }
type Props = {
  page:string; tariff:string; setTariff:(value:string)=>void; saveTariff:()=>Promise<void>
  generateForecast:(hours?:number)=>Promise<ForecastPoint[]>; forecast:ForecastPoint[]
  busy:boolean; error:(msg:string)=>void; theme:'baby'|'blue'; setTheme:(value:'baby'|'blue')=>void
}

function PageTitle({eyebrow,title,description}:{eyebrow:string;title:string;description:string}) {
  return <div className="page-title"><span>{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
}
function Card({children,className=''}:{children:ReactNode;className?:string}) {
  return <article className={'data-card '+className}>{children}</article>
}
function Loading({text='Loading measured data…'}:{text?:string}) {
  return <div className="loading-state"><span className="loading-ring"/>{text}</div>
}
function Empty({children}:{children:string}) { return <div className="empty-state">{children}</div> }

export default function DashboardViews(props:Props) {
  const [daily,setDaily]=useState<Daily[]>([])
  const [hourly,setHourly]=useState<Hourly[]>([])
  const [anomalies,setAnomalies]=useState<Anomaly[]>([])
  const [recommendations,setRecommendations]=useState<Recommendation[]>([])
  const [performance,setPerformance]=useState<Performance|null>(null)
  const [modelStatus,setModelStatus]=useState<{available:boolean;artifact:string}|null>(null)
  const [modelInfo,setModelInfo]=useState<Record<string,unknown>|null>(null)
  const [importance,setImportance]=useState<Array<{feature:string;importance_mean:number}>>([])
  const [loading,setLoading]=useState(true)
  const [rangeDays,setRangeDays]=useState(30)
  const [horizon,setHorizon]=useState(24)
  const [simUse,setSimUse]=useState(12)
  const [simCut,setSimCut]=useState(15)
  const [category,setCategory]=useState('Whole household')
  const [simulation,setSimulation]=useState<Record<string,number>|null>(null)
  const [history,setHistory]=useState<Array<{created_at:string;forecast_at:string;power_kw:number}>>([])
  const [training,setTraining]=useState(false)
  const [trainingMessage,setTrainingMessage]=useState('')
  const [anomalyBusy,setAnomalyBusy]=useState(false)

  useEffect(()=>{
    let alive=true
    setLoading(true)
    const load=async()=>{
      try {
        if(props.page==='Consumption'){
          const [d,h]=await Promise.all([
            requestJson<Daily[]>('/analytics/daily?days='+rangeDays),
            requestJson<Hourly[]>('/analytics/hourly?days='+rangeDays),
          ])
          if(alive){setDaily(d);setHourly(h)}
        } else if(props.page==='Anomalies'){
          const a=await requestJson<Anomaly[]>('/anomalies')
          if(alive)setAnomalies(a)
        } else if(props.page==='Optimization'){
          const r=await requestJson<Recommendation[]>('/optimization/recommendations')
          if(alive)setRecommendations(r)
        } else if(props.page==='Model Lab'){
          const s=await requestJson<{available:boolean;artifact:string}>('/model/status')
          if(alive)setModelStatus(s)
          if(s.available){
            const [p,m,f]=await Promise.all([
              requestJson<Performance>('/model/metrics'),
              requestJson<Record<string,unknown>>('/model/info'),
              requestJson<Array<{feature:string;importance_mean:number}>>('/model/importance'),
            ])
            if(alive){setPerformance(p);setModelInfo(m);setImportance(f)}
          } else if(alive){setPerformance(null);setModelInfo(null);setImportance([])}
        } else if(props.page==='Forecasts'){
          const h=await requestJson<Array<{created_at:string;forecast_at:string;power_kw:number}>>('/predict/history')
          if(alive)setHistory(h)
        }
      } catch(e) {
        props.error(e instanceof Error?e.message:'This page could not load its data.')
      } finally {if(alive)setLoading(false)}
    }
    void load()
    return ()=>{alive=false}
  },[props.page,rangeDays])

  async function simulate(){
    try {
      const value=await postJson<Record<string,number>>('/optimization/simulate',{kwh:simUse,reduction_percent:simCut,category})
      setSimulation(value)
    } catch(e){props.error(e instanceof Error?e.message:'Could not calculate this scenario.')}
  }
  async function detect(){
    setAnomalyBusy(true)
    try {const r=await postJson<{anomalies:Anomaly[]}>('/anomalies/detect',{});setAnomalies(r.anomalies)}
    catch(e){props.error(e instanceof Error?e.message:'Anomaly scan failed.')}
    finally{setAnomalyBusy(false)}
  }
  async function startTraining(){
    try {
      await postJson('/model/train',{})
      setTraining(true)
      setTrainingMessage('Training started. The chronological model comparison may take several minutes.')
      const poll=async()=>{
        try {
          const s=await requestJson<{status:string;message:string;selected_model?:string}>('/model/training-status')
          setTrainingMessage(s.message)
          if(s.status==='complete'){
            setTraining(false);setTrainingMessage('Training complete: '+(s.selected_model||'model saved'))
            const [p,m,f]=await Promise.all([
              requestJson<Performance>('/model/metrics'),
              requestJson<Record<string,unknown>>('/model/info'),
              requestJson<Array<{feature:string;importance_mean:number}>>('/model/importance'),
            ])
            setPerformance(p);setModelInfo(m);setImportance(f);setModelStatus({available:true,artifact:'model_pipeline.joblib'})
          } else if(s.status==='failed') setTraining(false)
          else window.setTimeout(poll,2500)
        } catch(e){setTraining(false);props.error(e instanceof Error?e.message:'Could not check training progress.')}
      }
      window.setTimeout(poll,1500)
    } catch(e){props.error(e instanceof Error?e.message:'Could not start model training.')}
  }

  if(props.page==='Consumption') return <section className="content feature-page">
    <PageTitle eyebrow="MEASURED DATA · UCI SAMPLE" title="Consumption" description="Explore measured household readings across time. This is historical data, not a live smart meter."/>
    <div className="filter-row"><span>Time window</span><select aria-label="Consumption time range" value={rangeDays} onChange={e=>setRangeDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={14}>Last 14 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option></select><a href={API_BASE_URL+'/reports/export?kind=hourly'}><Download size={14}/> Export filtered data</a></div>
    <div className="page-grid stats-row"><Card><small>HOURLY OBSERVATIONS</small><strong>{hourly.length.toLocaleString()}</strong><span>Selected period</span></Card><Card><small>DAILY VIEW</small><strong>{daily.length}</strong><span>Measured days in period</span></Card><Card><small>ACTIVE POWER</small><strong>{hourly.length?(hourly.reduce((s,x)=>s+x.power_kw,0)/hourly.length).toFixed(2)+' kW':'—'}</strong><span>Mean hourly power</span></Card></div>
    <Card className="wide-chart"><div className="data-card-heading"><div><h2>Daily mean power</h2><p>Calculated from actual hourly measurements</p></div></div>{loading?<Loading/>:<ResponsiveContainer width="100%" height={300}><AreaChart data={daily}><defs><linearGradient id="dailyFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#4e90dc" stopOpacity={.25}/><stop offset="95%" stopColor="#4e90dc" stopOpacity={0}/></linearGradient></defs><CartesianGrid stroke="#edf1ec" vertical={false}/><XAxis dataKey="date" tick={{fontSize:10}} minTickGap={30}/><YAxis tick={{fontSize:10}} unit=" kW"/><Tooltip/><Area dataKey="power_kw" name="Mean power (kW)" stroke="#397fc5" fill="url(#dailyFill)"/></AreaChart></ResponsiveContainer>}</Card>
    <Card className="wide-chart"><h2>Hourly power and voltage</h2><p>Daily summaries and secondary measurements are available in the downloadable CSV.</p>{loading?<Loading/>:<ResponsiveContainer width="100%" height={260}><LineChart data={hourly}><CartesianGrid stroke="#edf1ec" vertical={false}/><XAxis dataKey="timestamp" tick={{fontSize:9}} minTickGap={45}/><YAxis yAxisId="power" tick={{fontSize:10}}/><YAxis yAxisId="voltage" orientation="right" tick={{fontSize:10}}/><Tooltip/><Line yAxisId="power" dataKey="power_kw" name="Active power (kW)" stroke="#397fc5" dot={false}/><Line yAxisId="voltage" dataKey="voltage" name="Voltage (V)" stroke="#d0a35e" dot={false}/></LineChart></ResponsiveContainer>}</Card>
  </section>

  if(props.page==='Forecasts') return <ForecastPage {...props} horizon={horizon} setHorizon={setHorizon} history={history}/>

  if(props.page==='Anomalies') return <section className="content feature-page">
    <PageTitle eyebrow="UNUSUAL READING REVIEW" title="Anomaly monitor" description="Statistical flags invite review; they do not diagnose appliance faults or theft."/>
    <div className="page-actions"><span className="model-status">Screening: 30-day z-score · 2.5σ</span><button className="primary" onClick={detect} disabled={anomalyBusy}><RefreshCw size={14}/>{anomalyBusy?'Scanning readings…':'Run anomaly scan'}</button></div>
    <div className="page-grid stats-row"><Card><small>FLAGGED READINGS</small><strong>{anomalies.length}</strong><span>Recent 30-day window</span></Card><Card><small>SCREENING METHOD</small><strong>2.5σ</strong><span>Recent mean and standard deviation</span></Card><Card><small>INTERPRETATION</small><strong>Review</strong><span>Check reading context before acting</span></Card></div>
    <Card><div className="data-card-heading"><div><h2>Readings to review</h2><p>Unusual readings compared with the recent 30-day average</p></div><CircleAlert size={19}/></div>{loading?<Loading/>:anomalies.length?<div className="table-wrap"><table><thead><tr><th>Timestamp</th><th>Observed</th><th>Deviation</th><th>Priority</th><th>Context</th></tr></thead><tbody>{anomalies.map((a,i)=><tr key={i}><td>{new Date(a.timestamp).toLocaleString()}</td><td>{a.observed_kw.toFixed(3)} kW</td><td>{a.deviation_sigma.toFixed(2)}σ</td><td><span className={'severity '+a.severity}>{a.severity}</span></td><td>{a.explanation}</td></tr>)}</tbody></table></div>:<Empty>No recent readings crossed the screening threshold. You can run the scan again after updating the dataset.</Empty>}</Card>
  </section>

  if(props.page==='Optimization') return <section className="content feature-page">
    <PageTitle eyebrow="PRACTICAL ENERGY IDEAS" title="Optimization" description="Adjust household assumptions and estimate what a reduction could mean. Savings are estimates, not promises."/>
    {loading?<Loading/>:<div className="recommendation-list">{recommendations.map((x,i)=><Card key={i} className="recommendation-card"><span className="recommendation-index">0{i+1}</span><div><h2>{x.title}</h2><p>{x.detail}</p><small>BASED ON · {x.basis}</small></div><ArrowRight size={17}/></Card>)}</div>}
    <Card className="simulator"><div className="sim-controls"><span className="page-kicker"><Gauge size={15}/> SCENARIO SIMULATOR</span><h2>Try a reduction scenario</h2><p>Choose a baseline and savings assumption. The saved tariff is used in every estimate.</p><label>Usage category<select value={category} onChange={e=>setCategory(e.target.value)}><option>Whole household</option><option>Flexible appliance use</option><option>Overnight baseline</option></select></label><label>Daily usage estimate <strong>{simUse} kWh</strong></label><input aria-label="Daily usage estimate" type="range" min="1" max="60" value={simUse} onChange={e=>setSimUse(Number(e.target.value))}/><label>Usage reduction <strong>{simCut}%</strong></label><input aria-label="Usage reduction" type="range" min="0" max="50" value={simCut} onChange={e=>setSimCut(Number(e.target.value))}/><button className="primary" onClick={simulate}>Calculate savings <ArrowRight size={15}/></button></div><div className="sim-result"><small>ESTIMATED SAVINGS AT €{props.tariff}/kWh</small>{simulation?<><strong>{Number(simulation.daily_cost_savings).toFixed(2)} / day</strong><p>{Number(simulation.monthly_cost_savings).toFixed(2)} / month · {Number(simulation.yearly_cost_savings).toFixed(2)} / year</p><div className="sim-energy">Energy: {Number(simulation.daily_energy_savings_kwh).toFixed(2)} kWh/day · {Number(simulation.monthly_energy_savings_kwh).toFixed(1)} kWh/month · {Number(simulation.yearly_energy_savings_kwh).toFixed(0)} kWh/year</div></>:<><strong>—</strong><p>Run the scenario to see estimated daily, monthly, and yearly savings.</p></>}</div></Card>
  </section>

  if(props.page==='Model Lab') return <section className="content feature-page">
    <PageTitle eyebrow="EXPERIMENTS · CHRONOLOGICAL EVALUATION" title="Model Lab" description="Inspect real validation comparisons and held-out test performance. Scores are read from the saved evaluation artifacts."/>
    <div className="page-actions"><span className={'model-status '+(modelStatus?.available?'':'offline')}>{modelStatus?.available?'Saved pipeline available':'Model artifacts unavailable'}</span><button className="primary" onClick={startTraining} disabled={training}><Cpu size={14}/>{training?'Training…':'Train model'}</button></div>{trainingMessage&&<p className="training-message" aria-live="polite">{trainingMessage}</p>}
    {loading?<Loading/>:performance?<><div className="page-grid stats-row four"><Card><small>FINAL MODEL</small><strong className="text-stat">{performance.selected_model}</strong><span>Selected by validation MAE</span></Card><Card><small>HELD-OUT TEST MAE</small><strong>{performance.test.mae.toFixed(4)}</strong><span>kW · lower is better</span></Card><Card><small>HELD-OUT TEST RMSE</small><strong>{performance.test.rmse.toFixed(4)}</strong><span>kW · large errors weighted more</span></Card><Card><small>TEST R²</small><strong>{performance.test.r2.toFixed(4)}</strong><span>Coefficient of determination</span></Card></div>
    <Card><div className="data-card-heading"><div><h2>Validation model comparison</h2><p>Candidate selection used validation data; test remained held out.</p></div><Cpu size={18}/></div><div className="table-wrap"><table><thead><tr><th>Candidate</th><th>Validation MAE</th><th>RMSE</th><th>R²</th></tr></thead><tbody>{Object.entries(performance.validation).sort((a,b)=>a[1].mae-b[1].mae).map(([name,m])=><tr key={name}><td>{name}</td><td>{m.mae.toFixed(4)} kW</td><td>{m.rmse.toFixed(4)} kW</td><td>{m.r2.toFixed(4)}</td></tr>)}</tbody></table></div></Card>
    <div className="page-grid model-detail-grid"><Card><h2>Cross-validation and tuning</h2><p className="muted-copy">TimeSeriesSplit MAE {performance.cross_validation.mae_mean.toFixed(4)} ± {performance.cross_validation.mae_std.toFixed(4)} kW. Parameters: {JSON.stringify(performance.best_parameters)}</p><p className="muted-copy">Rows — train {performance.split_sizes.train.toLocaleString()}, validation {performance.split_sizes.validation.toLocaleString()}, test {performance.split_sizes.test.toLocaleString()}.</p><p className="muted-copy">Training date: {String(modelInfo?.trained_at||'—')}</p></Card><Card><h2>Top feature importance</h2>{importance.slice(0,8).map(x=><div className="importance-row" key={x.feature}><span>{x.feature}</span><div><i style={{width:(Math.max(0,x.importance_mean)/(Math.max(...importance.map(y=>Math.max(0,y.importance_mean)),.0001))*100)+'%'}}/></div><b>{x.importance_mean.toFixed(4)}</b></div>)}</Card></div>
    <Card><div className="data-card-heading"><div><h2>Held-out diagnostics</h2><p>Plots are generated by the training run from the actual chronological test partition.</p></div><a href={API_BASE_URL+'/reports/export?kind=metrics'} target="_blank">Open metrics JSON <ArrowRight size={14}/></a></div><div className="diagnostic-gallery"><img src={API_BASE_URL+'/model/diagnostics/actual_vs_predicted.png'} alt="Measured versus predicted test readings"/><img src={API_BASE_URL+'/model/diagnostics/residual_diagnostics.png'} alt="Held-out model residual diagnostics"/></div></Card></>:<Card className="empty-state"><Sparkles/><h2>Model artifacts have not been generated</h2><p>Use Train model to run chronological training on the supplied dataset. No scores are displayed until training completes.</p></Card>}</section>

  if(props.page==='Settings') return <section className="content feature-page">
    <PageTitle eyebrow="YOUR LOCAL WORKSPACE" title="Settings" description="Preferences are saved locally. EcoTrack does not use a cloud account or paid AI service."/>
    <Card><h2>Appearance</h2><p>Choose an application-wide blue theme. Your selection is saved in this browser.</p><div className="theme-options"><button className={props.theme==='baby'?'active':''} onClick={()=>props.setTheme('baby')}><Sun size={18}/><span><b>Baby Light</b><small>Soft sky blue and white</small></span></button><button className={props.theme==='blue'?'active':''} onClick={()=>props.setTheme('blue')}><Moon size={18}/><span><b>Modern Blue</b><small>Deeper navy and blue accents</small></span></button></div></Card>
    <Card className="settings-card"><div className="settings-icon"><Bolt/></div><div><h2>Electricity tariff</h2><p>Used to estimate energy costs and scenario savings. Enter your bill’s cost per kWh.</p><div className="tariff-form large"><label>€<input value={props.tariff} onChange={e=>props.setTariff(e.target.value)} type="number" min="0" step=".01"/></label><span>per kWh</span><button onClick={props.saveTariff}><Save size={14}/> Save tariff</button></div></div></Card>
    <Card><h2>Data and model</h2><div className="settings-row"><span>Dataset</span><b>UCI Individual Household Electric Power Consumption</b></div><div className="settings-row"><span>Source file</span><b>dataset/raw/household_power_consumption.txt</b></div><div className="settings-row"><span>Model artifact</span><b>models/model_pipeline.joblib</b></div><div className="settings-row"><span>API base URL</span><b>{API_BASE_URL}</b></div><div className="settings-row"><span>Data storage</span><b>Local CSV and SQLite</b></div></Card>
  </section>

  if(props.page==='Reports') return <section className="content feature-page">
    <PageTitle eyebrow="EXPORT AND DOCUMENT" title="Reports" description="Download measured data, anomaly results, and actual model evaluation artifacts."/>
    <div className="report-grid"><ReportCard icon={<ArrowDownToLine/>} title="Hourly dataset" description="Processed timestamps and measured household channels." href={API_BASE_URL+'/reports/export?kind=hourly'} label="Download CSV"/><ReportCard icon={<Cpu/>} title="Daily summary" description="Daily average active power for the full observed period." href={API_BASE_URL+'/reports/export?kind=daily'} label="Download CSV"/><ReportCard icon={<CircleAlert/>} title="Anomaly review" description="Latest statistical flags with timestamp and deviation." href={API_BASE_URL+'/reports/export?kind=anomalies'} label="Download CSV"/><ReportCard icon={<Sparkles/>} title="Model evaluation" description="Candidate metrics, temporal CV, tuning, and test scores." href={API_BASE_URL+'/reports/export?kind=metrics'} label="Open metrics JSON"/><Card><span className="report-symbol"><Download/></span><h2>Project documentation</h2><p>Technical workflow, API notes, user guide, and CA4 report template are included in the extracted project.</p></Card></div>
  </section>

  return <section className="content feature-page"><PageTitle eyebrow="ENERGY INTELLIGENCE" title={props.page} description="Choose a workspace tool from the navigation."/></section>
}

function ForecastPage(props:Props & {horizon:number;setHorizon:(n:number)=>void;history:Array<{created_at:string;forecast_at:string;power_kw:number}>}) {
  const generatedAt=useMemo(()=>props.forecast.length?new Date().toLocaleString():'', [props.forecast])
  return <section className="content feature-page">
    <PageTitle eyebrow="PERSISTED ML PIPELINE" title="Forecast studio" description="Generate a next-day or recursive 7-day estimate using the saved model. Longer horizons can accumulate error."/>
    <div className="filter-row"><label>Forecast horizon <select value={props.horizon} onChange={e=>props.setHorizon(Number(e.target.value))}><option value={24}>Next 24 hours</option><option value={168}>Next 7 days</option></select></label><span>Model output is a mean-power estimate for each one-hour interval.</span></div>
    <Card className="forecast-run-card"><div><span className="page-kicker"><Sparkles size={14}/> {props.horizon===24?'NEXT 24 HOURS':'NEXT 7 DAYS'}</span><h2>{props.forecast.length?props.forecast.reduce((s,p)=>s+p.energy_kwh,0).toFixed(2)+' kWh':'Generate a forecast from the saved model'}</h2><p>{generatedAt?'Generated '+generatedAt:'Actual model predictions are recorded in local history.'}</p></div><button className="primary" onClick={()=>props.generateForecast(props.horizon)} disabled={props.busy}><RefreshCw size={15}/>{props.busy?'Forecasting…':'Generate forecast'}</button></Card>
    {props.forecast.length>0&&<Card className="wide-chart"><div className="data-card-heading"><div><h2>Predicted hourly demand</h2><p>Predicted values · kW mean per one-hour interval</p></div><a href={API_BASE_URL+'/reports/export?kind=predictions'}><ArrowDownToLine size={15}/> Download forecast</a></div><ResponsiveContainer width="100%" height={300}><AreaChart data={props.forecast}><CartesianGrid stroke="#edf1ec" vertical={false}/><XAxis dataKey="timestamp" tick={{fontSize:9}} minTickGap={25}/><YAxis tick={{fontSize:10}} unit=" kW"/><Tooltip/><Area dataKey="power_kw" name="Forecast (kW)" stroke="#397fc5" fill="#dfeafb" fillOpacity={.8}/></AreaChart></ResponsiveContainer></Card>}
    <Card><h2>Recent prediction history</h2>{props.history.length?<div className="table-wrap"><table><thead><tr><th>Forecast time</th><th>Generated</th><th>Predicted power</th></tr></thead><tbody>{props.history.map((x,i)=><tr key={i}><td>{new Date(x.forecast_at).toLocaleString()}</td><td>{new Date(x.created_at+'Z').toLocaleString()}</td><td>{x.power_kw.toFixed(3)} kW</td></tr>)}</tbody></table></div>:<Empty>No forecasts yet. Generate one to record actual predictions here.</Empty>}</Card>
  </section>
}

function ReportCard({icon,title,description,href,label}:{icon:ReactNode;title:string;description:string;href:string;label:string}) {
  return <Card><span className="report-symbol">{icon}</span><h2>{title}</h2><p>{description}</p><a className="primary link-button" href={href} target={label.includes('JSON')?'_blank':undefined}>{label}<Download size={14}/></a></Card>
}

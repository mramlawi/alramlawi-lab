const pvCache=new Map()
const pvNames={synthetic:'Synthetic PV',actual:'Historical PV generation',forecast:'Day-ahead PV forecast'}
function fleetMW(date){
 // MaStR, October 2026 report, Fig. 5. Interpolate between published fleet totals.
 const refs=[42293,45207,48864,54509,60217,67801,83265,100773,118099,132726].map((mw,i)=>[i===9?Date.UTC(2026,10,1):Date.UTC(2018+i,0,1),mw])
 const t=Date.parse(date)
 for(let i=1;i<refs.length;i++){
  const [a,x]=refs[i-1],[b,y]=refs[i]
  if(t<=b)return x+(y-x)*(t-a)/(b-a)
 }
 return refs.at(-1)[1]
}
async function fetchPV(c){
 if(c.pvSource==='synthetic')return null
 const date=c.series?.date||c.delivery
 if(!date||date<'2018-10-01'||date>plusDay(berlinDay(Date.now()),1))throw Error('Choose a PV delivery date between October 2018 and tomorrow.')
 const monday=plusDay(date,-((new Date(date).getUTCDay()+6)%7)),mw=fleetMW(date),start=midnight(date),end=midnight(plusDay(date,1))
 const points=[]
 for(let s=start;s<end;s+=900){
  const label=berlinClock(s*1000),hour=+label.slice(0,2)+Number(label.slice(3))/60
  points.push({label,hour,utc:new Date(s*1000).toISOString(),price:hour<6?c.off:hour>=16&&hour<21?c.on:(c.on+c.off)/2})
 }
 async function values(id){
  const url='https://www.smard.de/app/chart_data/'+id+'/DE/'+id+'_DE_quarterhour_'+midnight(monday)*1000+'.json'
  let rows=pvCache.get(url)
  if(!rows||Date.now()-rows.time>900000){
   const res=await fetch(url,{signal:AbortSignal.timeout(14000),referrerPolicy:'no-referrer',credentials:'omit'})
   if(!res.ok)throw Error('SMARD HTTP '+res.status)
   const {series}=await res.json()
   rows={map:new Map(series),time:Date.now()}
   pvCache.set(url,rows)
  }
  return points.map(pt=>{
   const energy=rows.map.get(Date.parse(pt.utc))
   return Number.isFinite(energy)&&energy>=0?4*energy*c.solar/mw:null
  })
 }
 const [actual,forecast]=await Promise.all([4068,125].map(id=>values(id).catch(()=>null)))
 const selected=c.pvSource==='actual'?actual:forecast
 if(!selected||selected.some(v=>v==null))throw Error('No complete '+(c.pvSource==='actual'?'generation':'forecast')+' series for '+date+'. Try a completed historical day or choose another PV source.')
 const complete=[actual,forecast].every(series=>series&&series.every(Number.isFinite))
 return {points,date,mw,actual,forecast,selected,complete}
}
function pvLabel(c){
 return c.pvData?(c.pvSource==='actual'?'Scaled generation':'Scaled forecast')+' · '+c.pvData.date:'Synthetic PV'
}
function pvPanel(c){
 const d=c.pvData
 if(!d)return ''
 const sum=series=>series.reduce((s,x)=>s+x/4,0)
 const err=d.complete?d.actual.reduce((s,v,i)=>s+Math.abs(v-d.forecast[i]),0)/d.actual.length:null
 return `<section class="pvCompare"><div class=row><b>Solar profile · ${d.date}</b><span>${c.solar} kWp · Germany</span></div>
 <p>Dispatch uses ${c.pvSource==='actual'?'historical generation':'the day-ahead forecast'} scaled to your PV capacity.</p>
 ${d.complete?'<div class=pvStats><span>Generation <b>'+sum(d.actual).toFixed(2)+' kWh</b></span><span>Forecast <b>'+sum(d.forecast).toFixed(2)+' kWh</b></span><span>Mean absolute error <b>'+err.toFixed(3)+' kW</b></span></div>':'<p>Only the selected series is complete. Comparison unavailable.</p>'}
 <div class=legend id=pvKeys></div><div class=chart id=pvPlot></div>
 <details><summary>PV data and scaling</summary>German PV output from <a href="https://www.smard.de/home/datennutzung" target="_blank" rel="noopener">Bundesnetzagentur | SMARD.de</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>). Each 15-minute MWh value is multiplied by four, divided by estimated fleet capacity (${(d.mw/1000).toFixed(2)} GWp), and scaled to ${c.solar} kWp. Fleet capacity interpolates <a href="https://www.bundesnetzagentur.de/DE/Fachthemen/ElektrizitaetundGas/ErneuerbareEnergien/EE-Statistik/DL/EEStatistikMaStR.pdf?__blob=publicationFile&v=33" target="_blank" rel="noopener">MaStR totals, figure 5</a> through October 2026 and uses the October value thereafter. National generation includes estimates. This profile does not model site-specific weather, orientation or shading. Forecast errors compare the two scaled profiles, without re-running forecast dispatch against actual production.</details></section>`
}

const sampleDE={"license_info":"CC BY 4.0 (creativecommons.org/licenses/by/4.0) from Bundesnetzagentur | SMARD.de","unix_seconds":[1797202800,1797203700,1797204600,1797205500,1797206400,1797207300,1797208200,1797209100,1797210000,1797210900,1797211800,1797212700,1797213600,1797214500,1797215400,1797216300,1797217200,1797218100,1797219000,1797219900,1797220800,1797221700,1797222600,1797223500,1797224400,1797225300,1797226200,1797227100,1797228000,1797228900,1797229800,1797230700,1797231600,1797232500,1797233400,1797234300,1797235200,1797236100,1797237000,1797237900,1797238800,1797239700,1797240600,1797241500,1797242400,1797243300,1797244200,1797245100,1797246000,1797246900,1797247800,1797248700,1797249600,1797250500,1797251400,1797252300,1797253200,1797254100,1797255000,1797255900,1797256800,1797257700,1797258600,1797259500,1797260400,1797261300,1797262200,1797263100,1797264000,1797264900,1797265800,1797266700,1797267600,1797268500,1797269400,1797270300,1797271200,1797272100,1797273000,1797273900,1797274800,1797275700,1797276600,1797277500,1797278400,1797279300,1797280200,1797281100,1797282000,1797282900,1797283800,1797284700,1797285600,1797286500,1797287400,1797288300],"price":[179.62,175.38,170.39,164.24,172.78,168.98,166,164.99,163.4,160.06,160.14,159.3,160.66,154.39,157.04,157.06,158.81,157.99,154.05,164.63,154.4,150.18,160.76,172.25,152.22,186.18,213.62,226.68,225.35,250,285.58,267,252.54,252.02,245.32,244.99,256.62,255.43,260.57,253.34,257.54,249.39,254.2,251.3,253.75,257.27,256.92,246.29,227.13,250,232.11,230.77,219.9,212.78,209.63,205.15,215.88,209.75,210.22,205.1,216.33,213.67,211.9,210.13,207.85,208.64,210.19,200.01,244.91,223.17,223.31,220.07,219,204.66,204.34,200.88,204.05,200.01,200,185.39,181.59,171.6,167.34,159.29,178.74,172.78,171.32,157.46,172.36,168.56,167.6,157.84,167.69,158.08,149.57,132.28],"unit":"EUR / MWh","deprecated":false}
const marketCache=new Map(),tz='Europe/Berlin'
const berlinDay=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:tz})
const plusDay=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const berlinClock=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
function midnight(date){
 const utc=Date.parse(date)
 for(const h of [1,2])if(berlinClock(utc-h*3600000)==='00:00')return utc/1000-h*3600
 throw Error('Select a valid German delivery date.')
}
function priceSeries(payload,date){
 const start=midnight(date),end=midnight(plusDay(date,1))
 if(!/CC BY 4\.0/i.test(payload.license_info)||!/^EUR\/MWh$/i.test((payload.unit||'').replace(/\s/g,'')))throw Error('Unsupported price unit or data licence.')
 const ticks=payload.unix_seconds,prices=payload.price
 if(!Array.isArray(ticks)||!Array.isArray(prices)||ticks.length!==prices.length)throw Error('Unexpected price response.')
 const pairs=new Map()
 ticks.forEach((s,i)=>{if(s>=start&&s<end){if(pairs.has(s))throw Error('Duplicate market interval.');pairs.set(s,prices[i])}})
 const hourly=date<'2025-10-01'&&pairs.size===(end-start)/3600
 const points=[]
 for(let s=start;s<end;s+=900){
 const price=pairs.get(hourly?s-(s-start)%3600:s)
 if(!Number.isFinite(price))throw Error('No complete price series for '+date+'. Tomorrow’s auction may still be pending. Try an earlier day.')
 const label=berlinClock(s*1000),hour=+label.slice(0,2)+Number(label.slice(3))/60
 points.push({price,label,hour,utc:new Date(s*1000).toISOString()})
 }
 return {points,date,hourly}
}
async function loadPrices(c){
 if(c.source==='fixed')return null
 if(c.source==='sample')return {...priceSeries(sampleDE,'2026-12-14'),snapshot:true}
 let today=berlinDay(Date.now()),date=c.source==='today'?today:c.source==='tomorrow'?plusDay(today,1):c.delivery
 if(!date||date>plusDay(today,1))throw Error('Select a delivery date up to tomorrow.')
 if(marketCache.has(date)&&Date.now()-marketCache.get(date).fetched<900000)return marketCache.get(date)
 const monday=plusDay(date,-((new Date(date).getUTCDay()+6)%7))
 const freq=date<'2025-10-01'?'hour':'quarterhour'
 const path='https://www.smard.de/app/chart_data/4169/DE-LU/4169_DE-LU_'+freq+'_'+midnight(monday)*1000+'.json'
 const get=async url=>{
  const response=await fetch(url,{signal:AbortSignal.timeout(10000),credentials:'omit',referrerPolicy:'no-referrer'})
  if(!response.ok)throw Error('HTTP '+response.status)
  return response.json()
 }
 let result
 try{
  const {series}=await get(path)
  if(!Array.isArray(series))throw Error('Unavailable market series.')
  const point=priceSeries({unix_seconds:series.map(r=>r[0]/1000),price:series.map(r=>r[1]),unit:'EUR/MWh',license_info:'CC BY 4.0'},date)
  result={...point,direct:true}
 }catch{
  try{
   let url='https://api.energy-charts.info/price?bzn=DE-LU'
   if(date!==today)url+='&start='+midnight(date)+'&end='+(midnight(plusDay(date,1))-1)
   result=priceSeries(await get(url),date)
  }catch{
   throw Error('Could not load a complete DE–LU day for '+date+'. '+(date>today?'Tomorrow’s prices may not be published yet. ':'')+'Try a different date or select the saved market sample.')
  }
 }
 result.fetched=Date.now();marketCache.set(date,result)
 return result
}
function marketDay(c){
 const fixed=runDay({...c,mode:'tariff'}).rows
 const source=c.series?.points||c.pvData?.points||fixed.map((d,i)=>({hour:d.hour,price:d.price,label:clock(i)}))
 const eta=Math.sqrt(c.rte/100),lower=c.capacity*c.low/100,upper=c.capacity*c.high/100,origin=c.capacity*c.initial/100,goal=c.capacity*c.finalSOC/100
 const periods=source.map((pt,i)=>{
 const {load,pv}=fixed[i],net=load-pv
 // Solar serves demand first. Surplus can charge the battery or be curtailed.
 const pMin=Math.max(-c.power,net-c.importLimit),pMax=Math.min(c.power,Math.max(0,net)+c.exportLimit)
 if(pMin>pMax+1e-8)throw Error('Import limit cannot supply demand at '+pt.label+'. Increase the import limit or battery power.')
 const delta=p=>p>=0?-p/(4*eta):-p*eta/4
 return {...pt,load,pv,net,lo:delta(pMax),hi:delta(pMin)}
 })
 const N=periods.length,band=Array(N+1);band[N]=[goal,goal]
 const infeasible=()=>{throw Error('No feasible dispatch. Check final SOC, grid limits, battery power and capacity.')}
 for(let i=N-1;i>=0;i--){
 const q=periods[i],lo=Math.max(lower,band[i+1][0]-q.hi),hi=Math.min(upper,band[i+1][1]-q.lo)
 if(lo>hi+1e-8)infeasible()
 band[i]=[lo,hi]
 }
 if(origin<band[0][0]-1e-8||origin>band[0][1]+1e-8)infeasible()
 const power=d=>d>=0?-4*d/eta:-4*d*eta
 const ref=[origin]
 for(let i=0;i<N;i++){
 const q=periods[i],e=ref[i],wanted=q.hour<6?-c.power:q.net<0?q.net:q.hour>=16&&q.hour<21?Math.min(q.net,c.power):0
 const z=e-(wanted<0?wanted*eta:wanted/eta)/4
 ref.push(Math.max(band[i+1][0],e+q.lo,Math.min(z,band[i+1][1],e+q.hi)))
 }
 // Dynamic programming over energy states. Include the feasible reference
 // path and terminal bounds, so rounding cannot exclude the benchmark.
 const states=band.map(([low,high],i)=>{
 if(i===0)return [origin]
 if(i===N)return [goal]
 const pts=[low,high,ref[i]]
 for(let j=0;j<=400;j++){let v=lower+j*(upper-lower)/400;if(v>=low&&v<=high)pts.push(v)}
 return [...new Set(pts)].sort((a,b)=>a-b)
 })
 function solve(states){
 let costs=[0],parents=[]
 for(let i=0;i<N;i++){
 const q=periods[i],start=states[i],next=states[i+1],nextCost=new Float64Array(next.length).fill(Infinity),prev=new Int32Array(next.length)
 for(let j=0;j<start.length;j++){
 if(!Number.isFinite(costs[j]))continue
 for(let k=0;k<next.length;k++){
 const d=next[k]-start[j]
 if(d<q.lo-1e-9)continue
 if(d>q.hi+1e-9)break
 const p=power(d),exchange=Math.max(0,q.net-p)-Math.max(0,p-Math.max(0,q.net))
 const cost=costs[j]+(exchange*q.price+c.wear*Math.max(0,p))/4000
 if(cost<nextCost[k]){nextCost[k]=cost;prev[k]=j}
 }}
 costs=nextCost;parents.push(prev)
 }
 if(!Number.isFinite(costs[0]))infeasible()
 const optimal=[...ref]
 for(let i=N-1,k=0;i>=0;i--){k=parents[i][k];optimal[i]=states[i][k]}
 return optimal
 }
 let optimal=solve(states)
 // Preserve feasible schedules while refining near the best dispatch.
 for(const factor of [8,64,512]){
  const spacing=(upper-lower)/(400*factor)
  const fine=optimal.map((v,i)=>{
   if(!i||i===N)return [v]
   const [low,high]=band[i],pts=[low,high,ref[i],v]
   for(let j=-128;j<=128;j++){
    const z=v+spacing*j
    if(z>low&&z<high)pts.push(z)
   }
   return [...new Set(pts)].sort((a,b)=>a-b)
  })
  optimal=solve(fine)
 }
 function evaluate(path){
 const rows=periods.map((q,i)=>{
 const {load,pv,price,hour,net}=q,base=Math.max(0,net),p=power(path[i+1]-path[i]),charge=Math.max(0,-p)/4,discharge=Math.max(0,p)/4,grid=Math.max(0,net-p),out=Math.max(0,p-base),pvCharge=Math.min(4*charge,Math.max(0,-net)),spill=Math.max(0,-net-pvCharge)
 const purchase=grid*price/4000,sales=out*price/4000,wearCost=discharge*c.wear/1000
 return {hour,load,pv,base,grid,p,soc:path[i+1]*100/c.capacity,price,charge,discharge,loss:charge*(1-eta)+discharge*(1/eta-1),spill,baseCost:base*price/4000,cost:purchase-sales+wearCost,direct:Math.min(load,pv),pvCharge,used:pv-spill,request:p,out,purchase,sales,wearCost}
 })
 return {rows,total:k=>rows.reduce((s,r)=>s+r[k],0),peak:k=>Math.max(...rows.map(r=>r[k]))}
 }
 return {...evaluate(optimal),benchmark:evaluate(ref)}
}
function scenarioDay(c){
 if(c.mode==='arbitrage')return marketDay(c)
 if(!c.series)return runDay(c)

 const result=runDay(c)
 result.rows.forEach((r,i)=>{r.price=c.series.points[i].price;r.baseCost=r.price*r.base/4000;r.cost=r.price*r.grid/4000})
 return result
}
function stampInterval(i){return i>=daySteps?'24:00':((config.series||config.pvData)?.points[i].label||clock(i))+(daySteps===100&&i>=8&&i<16?(i<12?' CEST':' CET'):'')}
function marketInfo(c,r){
 const v=r.rows.map(x=>x.price),a=c.series,b=r.benchmark
 let html='<article class="marketInfo"><div class=row><b>'+(a?'DE–LU day-ahead · '+a.date+(a.snapshot?' · Saved sample':''):'Fixed time-of-use tariff')+'</b><strong>'+Math.min(...v).toFixed(2)+' to '+Math.max(...v).toFixed(2)+' €/MWh</strong></div>'
 if(a)html+='<p>'+v.length+' × 15 min · Berlin time'+(a.hourly?' · Hourly prices repeated across quarters':'')+' · Wholesale prices from <a target="_blank" rel="noopener" href="https://www.smard.de/">Bundesnetzagentur | SMARD.de</a>'+(a.direct?'':' via <a href="https://api.energy-charts.info/" target="_blank" rel="noopener">Fraunhofer ISE Energy-Charts</a>')+' · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></p>'
 if(b){
 const line=(n,u,f)=>'<tr><td>'+n+'</td>'+[b,r].map(x=>'<td>'+(u==='€'?euro(f(x)):fmt(f(x))+' '+u)+'</td>').join('')+'</tr>'
 html+='<h3>Daily dispatch comparison</h3><div class=table><table><tr><th>Metric</th><th>Time-of-use</th><th>Arbitrage</th></tr>'+
 line('Grid purchases','€',x=>x.total('purchase'))+line('Export revenue','€',x=>x.total('sales'))+line('Battery wear','€',x=>x.total('wearCost'))+line('Net cost','€',x=>x.total('cost'))+line('Savings vs no battery','€',x=>x.total('baseCost')-x.total('cost'))+line('AC discharged','kWh',x=>x.total('discharge'))+line('Equivalent cycles','EFC',x=>x.total('discharge')/Math.sqrt(c.rte/100)/c.capacity)+line('Closing SOC','%',x=>x.rows.at(-1).soc)+'</table></div><p>Both strategies use the same prices, grid limits and SOC endpoints. Time-of-use prioritizes overnight charging and evening load coverage, adjusting to reach the final SOC. Savings include avoided purchases and export revenue less battery wear.</p>'
 }
 return html+'</article>'
}

const priorRender=render,priorResize=window.onresize
$('nav').insertAdjacentHTML('beforeend','<button id=scenarios>Scenarios</button>')
$('#scenarios').onclick=()=>go(3)
$('.tools').insertAdjacentHTML('afterbegin','<button id=quickRun>▷ Simulate</button>')
$('#quickRun').onclick=()=>go(3)
$('#quickRun').insertAdjacentHTML('beforebegin','<button id=marketJump>Day-ahead</button>')
$('#marketJump').onclick=()=>{go(3);$('#marketPreset').click()}
document.head.insertAdjacentHTML('beforeend',`<style>
.sourceBox{background:#edf4ff;padding:11px;margin:12px 0;border-radius:10px}.sourceBox p{font-size:12px}.sourceBox label+label{margin-top:8px}.marketInfo{margin-bottom:16px}.marketInfo strong,.marketInfo a,#marketPreset{color:#2255ba}.marketInfo a{text-decoration:underline}#output .marketInfo table{margin-top:6px}#output .marketInfo td,#output .marketInfo th{padding:7px}#quickRun{color:#235ff1}.simlayout{display:grid;grid-template-columns:310px minmax(0,1fr);gap:18px;align-items:start;margin-bottom:32px}.simlayout article{padding:18px}.simlayout label{display:block;color:#526078;font-size:12px;min-width:0}.simlayout input,.simlayout select{display:block;margin-top:6px;width:100%;padding:8px;color:#18263c;font-size:14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.simlayout h3{margin:18px 0 11px;border-top:1px solid #e6ebf2;padding-top:16px;font-size:14px}.simlayout p{line-height:1.5}.simlayout .cards{gap:12px}.simlayout .cards article{padding:16px}.simlayout .num{font-size:clamp(20px,1.9vw,30px);margin-top:11px;letter-spacing:-.7px}.simlayout small{font-size:14px}.simlayout .row{flex-wrap:wrap}.simlayout .chart{height:245px}.simlayout .legend{flex-wrap:wrap;font-size:12px;color:#526078}.key{display:inline-flex;align-items:center;gap:6px}.simlayout .legend .line{display:inline-block}#output{min-width:0}#output article+article:not(.cards article){margin-top:16px}#output .cards article{margin-top:0}.simlayout .primary{width:100%;margin-top:16px}#simError{color:#a44920}.simlayout .tip{z-index:3}.simlayout details{margin-top:16px;line-height:1.55;font-size:13px;color:#526078}.simlayout summary{cursor:pointer;color:#235ff1}#runDesc{max-width:750px;line-height:1.45}#simForm{scroll-margin:20px}#output{scroll-margin:15px}.simlayout .label{font-size:13px}.simlayout th,.simlayout td{padding:11px}.simlayout .note{color:#9e4c0a;background:#fff5e3;padding:10px;border-radius:8px}
@media(max-width:1190px){.simlayout .cards{grid-template-columns:1fr 1fr}.bar{gap:20px}.heading{flex-wrap:wrap}}
@media(max-width:800px){nav{gap:0;justify-content:space-between;font-size:13px}.simlayout{display:block}#output{margin-top:16px}.simlayout .cards article{padding:12px}.simlayout .num{font-size:21px}}
</style>`)
let daySteps=96,priceJob=0
let config={pvSource:'synthetic',pvData:null,source:'fixed',delivery:berlinDay(Date.now()),finalSOC:50,importLimit:125,exportLimit:0,wear:12,series:null,mode:'peak',profile:'evening',capacity:200,power:100,initial:50,rte:92,low:10,high:95,load:22,solar:10,cap:10,off:80,on:220,cs:0,ce:5,ds:16,de:21,cRate:15,dRate:18}
const defaults={...config},modes={arbitrage:'Energy arbitrage',peak:'Peak shaving',solar:'PV self-consumption',tariff:'Time-of-use shifting',manual:'Custom schedule'},descriptions={arbitrage:'Optimize dispatch against known prices. Battery export is optional. Surplus PV stays on site or is curtailed.',
 peak:'Charge from excess PV and use spare import capacity from midnight to 06:00. Discharge to limit grid demand.',
 solar:'Charge only from surplus PV. Discharge to cover remaining site demand.',
 tariff:'Charge at night and from spare PV. Discharge during the high-price window to offset site demand.',
 manual:'Set one charge and one discharge window in whole hours. Discharge is limited to site demand.'}
const mainView={arbitrage:'battery',peak:'grid',solar:'site',manual:'schedule',tariff:'battery'}
let scenarioResult,view='grid',priceOpen=false
function builder(){
stopReplay()
let field=(k,label,min=0,max=1000000,step='any')=>`<label>${label}<input type=number name="${k}" min="${min}" max="${max}" step="${step}" required value="${config[k]}"></label>`
let pair=(a,b)=>'<div class=pair>'+a+b+'</div>'
let pick=(k,label,options)=>`<label>${label}<select name="${k}">${Object.entries(options).map(([v,n])=>'<option value="'+v+'" '+(v===config[k]?'selected':'')+'>'+n+'</option>').join('')}</select></label>`
app.innerHTML=`<div class="row heading"><div><h1>Operating scenarios</h1><p id=runDesc>Choose Energy arbitrage for DE–LU day-ahead dispatch. Choose synthetic PV or a scaled German solar profile. Site demand is simulated.</p></div><div class=tools><button id=marketPreset>Day-ahead prices</button><button id=simExport>↓ Export simulation</button></div></div>
<div class=simlayout><article><form id=simForm><div class=row><h2>Scenario setup</h2><button type=button class=link id=restore>Reset</button></div><br>
${pick('mode','Operating strategy',modes)}<p id=explain></p>
<div class=sourceBox>${pick('source','Electricity prices',{fixed:'Fixed time-of-use tariff',today:'DE–LU · Today',tomorrow:'DE–LU · Tomorrow',history:'DE–LU · Historical date',sample:'DE–LU · Saved 14 Dec 2026'})}
</div><div class=sourceBox>${pick('pvSource','PV data source',pvNames)}<p id=pvHelp></p></div><div><label id=dateBox>Delivery date<input type=date name=delivery required value="${config.delivery}" min=2018-10-01 max="${plusDay(berlinDay(Date.now()),1)}"></label><p id=priceHelp></p></div>
<fieldset id=arbInputs style="padding:0;border:0;margin:0">${pair(field('importLimit','Max import (kW)'),field('exportLimit','Max export (kW)'))}${pair(field('finalSOC','Final SOC (%)',0,100),field('wear','Wear (€/MWh out)'))}</fieldset>
<fieldset id=peakInputs style="padding:0;border:0;margin:12px 0">${field('cap','Grid import target (kW)')}</fieldset>
<fieldset id=manualInputs style="padding:0;border:0;margin:0">${pair(field('cs','Charge start (h)',0,23,1),field('ce','End (h)',0,24,1))}${pair(field('ds','Discharge start (h)',0,23,1),field('de','End (h)',0,24,1))}${pair(field('cRate','Charge (kW)'),field('dRate','Discharge (kW)'))}</fieldset>
<h3>Battery</h3>${pair(field('capacity','Capacity (kWh)',.01),field('power','Power limit (kW)',.01))}${pair(field('initial','Initial SOC (%)',0,100),field('rte','Round-trip η (%)',1,100))}${pair(field('low','Min SOC (%)',0,100),field('high','Max SOC (%)',0,100))}
<h3>Site & tariff</h3>${pick('profile','Demand profile',{evening:'Evening peak',office:'Office hours',flat:'Constant load'})}
${pair(field('load','Peak load (kW)'),field('solar','PV size (kWp)')) }<fieldset id=fixedBox style="padding:0;border:0;margin:0">${pair(field('off' ,'Low (€/MWh)',-10000),field('on','High (€/MWh)',-10000))}
<p>Low 00:00–06:00 · High 16:00–21:00<br>Other hours use the midpoint price.</p></fieldset><p id=simError role=alert></p><button class=primary>▷ Run scenario</button></form></article><section id=output></section></div>`
let f=$('#simForm'),previousMode=config.mode,previousPV=config.pvSource
$('#marketPreset').onclick=()=>{f.elements.mode.value='arbitrage';f.elements.source.value='today';if(f.elements.pvSource.value==='actual')f.elements.pvSource.value='forecast';f.dispatchEvent(new Event('input'));f.requestSubmit()}
function setup(){
let mode=f.elements.mode.value
if(mode!==previousMode&&mode==='arbitrage'&&f.elements.source.value==='fixed')f.elements.source.value='today'
previousMode=mode
const solarChoice=f.elements.pvSource.value
if(solarChoice!==previousPV){
 if(solarChoice==='actual'&&!['history','sample'].includes(f.elements.source.value)){
  f.elements.source.value='history';f.elements.delivery.value=plusDay(berlinDay(Date.now()),-1)
 }else if(solarChoice==='forecast'&&f.elements.source.value==='fixed')f.elements.source.value='today'
 previousPV=solarChoice
}
let src=f.elements.source.value
$('#pvHelp').textContent=solarChoice==='synthetic'?'Idealized solar curve from 06:00 to 18:00.':'SMARD Germany · scaled to site size. '+(solarChoice==='actual'?'Use a completed day.':'Forecast for the selected delivery day.')

$('#fixedBox').disabled=$('#fixedBox').hidden=src!=='fixed'
$('#arbInputs').disabled=$('#arbInputs').hidden=mode!=='arbitrage'
f.elements.delivery.disabled=$('#dateBox').hidden=src!=='history'&&!(src==='fixed'&&solarChoice!=='synthetic')
$('#priceHelp').textContent=src==='fixed'?'Use the rates below.':src==='sample'?'Saved real auction prices for 14 Dec 2026.':'German–Luxembourg wholesale market · Berlin time. Run to fetch prices.'+(mode!=='arbitrage'?' Prices affect costs only.':'')
$('#explain').textContent=descriptions[mode]
for(let k of ['peak','manual']){let el=$('#'+k+'Inputs');el.disabled=el.hidden=mode!==k}}
setup();f.oninput=()=>{priceJob++;stopReplay();$("#transport").hidden=true;setup();$('#simError').textContent='Run the scenario to apply changes.';$('#simExport').disabled=true;$('#output').style.opacity='.6';$('#output').hidden=false;$('#powerFlow').hidden=true}
$('#restore').onclick=()=>{config={...defaults};view='grid';priceOpen=false;builder()}
f.onsubmit=async e=>{
e.preventDefault()
let c={...config}
for(let [k,v] of new FormData(f))c[k]=typeof config[k]==='number'?Number(v):v
const id=++priceJob
stopReplay()
let err=m=>{$('#simError').textContent=m;$('#output').hidden=true;$('#simError').scrollIntoView({block:'center'});$('#simExport').disabled=true}
if(c.low>=c.high||c.initial<c.low||c.initial>c.high)return err('Set minimum SOC below maximum and initial SOC within these limits.')
if(c.source==='fixed'&&c.off>c.on)return err('Low tariff must be at or below high tariff.')
if(c.mode==='manual'){
let win=(h,a,b)=>a<b?h>=a&&h<b:h>=a||h<b
if(c.cs===c.ce||c.ds===c.de)return err('Each window needs different start and end times.')
for(let h=0;h<24;h++)if(win(h,c.cs,c.ce)&&win(h,c.ds,c.de))return err('Charge and discharge windows overlap.')}
if(c.mode==='arbitrage'&&(c.finalSOC<c.low||c.finalSOC>c.high))return err('Final SOC must lie inside the SOC limits.')
let ready
try{
 $('#output').hidden=true;$('#simExport').disabled=true;$('#simError').textContent='Loading profiles and calculating dispatch…'
 c.series=await loadPrices(c)
 c.pvData=await fetchPV(c)
 if(id!==priceJob||!f.isConnected)return
 ready=scenarioDay(c)
}catch(error){if(id===priceJob&&f.isConnected)err(error.message);return}
view=mainView[c.mode];priceOpen=c.mode==='tariff'||c.mode==='arbitrage'||!!c.series
config=c;$('#output').hidden=false;$('#simError').textContent='';$('#output').style.opacity='1';$('#simExport').disabled=false;displayScenario(ready);playDay();$('#replayCard').scrollIntoView({block:'start'})}
$('#simExport').onclick=()=>saveCSV('BESS-'+config.mode+'-'+(config.series?.date||config.pvData?.date||'fixed')+'-simulation',['delivery_date,utc_start,interval_start,pv_source,pv_size_kWp,scaled_generation_kW,scaled_forecast_kW,load_kW,pv_kW,baseline_grid_kW,grid_kW,battery_kW,end_soc_pct,price_EUR_MWh,charge_kWh,discharge_kWh,loss_kWh,curtailed_kW,baseline_EUR,net_cost_EUR,pv_direct_kW,pv_to_battery_kW,pv_used_kW,requested_battery_kW'+(config.mode==='arbitrage'?',export_kW,purchase_EUR,revenue_EUR,wear_EUR':''),...scenarioResult.rows.map((r,i)=>[config.series?.date||config.pvData?.date||'',(config.series||config.pvData)?.points[i].utc||'',stampInterval(i),config.pvSource,config.solar,config.pvData?.actual?.[i]??'',config.pvData?.forecast?.[i]??'',...Object.values(r).slice(1).map(v=>v.toFixed(7))].join(','))].join('\n'))
displayScenario()}
const euro=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n)
function displayScenario(ready){
stopReplay()
scenarioResult=ready||scenarioDay(config)
daySteps=scenarioResult.rows.length;positionDay=daySteps
foot.textContent='Simulation · '+daySteps+' intervals · Synthetic demand · '+pvLabel(config)+' · No live control'
let {rows,peak,total}=scenarioResult,c=config,last=rows.at(-1),miss=rows.filter(r=>r.grid>c.cap+.00001).length,base=total('baseCost'),cost=total('cost')
let cards=[['Peak import',fmt(peak('grid')),'kW',fmt(peak('base'))+' kW baseline'],['Grid energy',fmt(total('grid')/4),'kWh',fmt(total('base')/4)+' kWh baseline'],['Cost savings',euro(base-cost),'',euro(cost)+' grid cost'],['End SOC',fmt(last.soc),'%',c.initial+'% at start']]
const kwh=k=>fmt(total(k)/4)
if(c.mode==='solar')cards=[
 ['Available PV',kwh('pv'),'kWh',kwh('load')+' kWh site demand'],
 ['PV used on site',kwh('used'),'kWh',total('pv')>0?fmt(100*total('used')/total('pv'))+'% of available PV':'No PV generation'],
 ['Direct to load',kwh('direct'),'kWh',kwh('pvCharge')+' kWh to battery'],
 ['Curtailed PV',kwh('spill'),'kWh','Zero export']]
if(c.mode==='peak')cards=[cards[0],['Peak reduction',fmt(peak('base')-peak('grid')),'kW',c.cap+' kW target'],['Above target',miss*15,'min',fmt(Math.max(0,peak('grid')-c.cap))+' kW max excess'],cards[3]]
if(c.mode==='manual')cards=[['Charged',fmt(total('charge')),'kWh',fmt(rows.reduce((v,r)=>v+Math.max(0,-r.request)/4,0))+' kWh requested'],['Discharged',fmt(total('discharge')),'kWh',fmt(rows.reduce((v,r)=>v+Math.max(0,r.request)/4,0))+' kWh requested'],['Limited dispatch',rows.filter(r=>Math.abs(r.p-r.request)>1e-6).length*15,'min','Outside requested power'],cards[3]]
if(c.mode==='arbitrage')cards=[['Net savings',euro(base-cost),'','vs no battery'],['Extra savings',euro(scenarioResult.benchmark.total('cost')-cost),'','vs time-of-use'],['Export revenue',euro(total('sales')),'',fmt(total('out')/4)+' kWh exported'],['End SOC',fmt(last.soc),'%',c.initial+'% at start']]
$('#output').innerHTML=`${c.series||c.mode==='arbitrage'?marketInfo(c,scenarioResult):''}<section class=cards>${cards.map(([n,v,u,s])=>'<article><div class=label>'+n+'</div><div class=num>'+v+' <small>'+u+'</small></div><p>'+s+'</p></article>').join('')}</section>
<article id=replayCard><div class=row><h2>${modes[c.mode]}</h2><select id=simSeries aria-label="Scenario chart"><option value=grid>Grid demand</option><option value=battery>Battery power & SOC</option><option value=site>Site load & available PV</option>${c.mode==='manual'?'<option value=schedule>Scheduled vs actual</option>':''}<option value=price>Import tariff</option></select></div>${transportHTML}${flowWindow(c)}
<section id=batteryPanel><div class=row><b>Battery power & SOC</b><span id=nowMode></span></div><div class=legend id=batteryKeys></div><div class=chart id=batteryPlot></div></section>
<section id=contextPanel><div id=targetReadout></div><div class=legend id=keys></div><div class=chart id=simPlot></div></section>
<section id=modePanel hidden><div class=row><b id=modeTitle></b><span id=modeValue></span></div><div class=legend id=modeKeys></div><div class=chart id=modePlot></div><p id=modeHint></p></section>
<section id=tariffPanel hidden><div class=row><b>${c.series?'DE–LU · '+c.series.date+(c.series.snapshot?' · Saved':''):'Import tariff'}</b><strong id=currentRate></strong><button class=link id=closePrice aria-label="Close tariff chart">Close ×</button></div><div class=chart id=ratePlot></div></section>
${c.mode==='peak'?'<p>Site load is total demand before PV and battery supply. Both grid curves include PV.</p><p class="'+(miss?'note':'')+'">'+(miss?'Grid import exceeded the target for '+miss*15+' minutes. Peak excess was '+fmt(peak('grid')-c.cap)+' kW.':'Grid import stayed within the '+c.cap+' kW target all day.')+'</p>':''}</article>
${c.pvData?'<article>'+pvPanel(c)+'</article>':''}<article><h2>Daily energy balance</h2><div class=table><table><tr><th>Metric</th><th>Without battery</th><th>With battery</th></tr>${[[c.mode==='arbitrage'?'Net cost incl. wear':'Import cost',euro(base),euro(cost)],['PV curtailed',fmt(rows.reduce((s,r)=>s+Math.max(0,r.pv-r.load)/4,0)),fmt(total('spill')/4)],['Energy charged','—',fmt(total('charge'))],['Energy discharged','—',fmt(total('discharge'))],['Conversion losses','—',fmt(total('loss'))],['Stored energy change','—',fmt((last.soc-c.initial)*c.capacity/100)]].map(([n,b,a],i)=>'<tr><td>'+n+(i?' (kWh)':'')+'</td><td>'+b+'</td><td>'+a+'</td></tr>').join('')}</table></div>
<p>Savings compare one delivery day. A lower final SOC uses stored energy from before the day. A higher final SOC leaves energy for later.</p>
<details><summary>Model assumptions</summary>${c.mode==='arbitrage'?'The optimizer uses dynamic programming over 400 initial energy increments followed by three local refinements, including feasible benchmark states. It assumes perfect forecasts. Battery exports earn the import price. PV serves demand first. Equivalent cycles use DC discharge divided by rated energy. The no-battery reference assumes unconstrained imports.':'Grid export is disabled.'} Unused PV is curtailed. The same AC power limit applies in both directions. Each direction uses the square root of the round-trip efficiency. Positive battery power means discharge. Auxiliary loads, network fees, taxes and demand charges are excluded. ${c.mode==='arbitrage'?'Wear is a user-defined cost per AC MWh discharged. The final SOC is enforced.':'No wear cost or final SOC constraint is applied.'}</details></article>`
bindReplay()
$('#simSeries').value=view
$('#simSeries').onchange=e=>{
 if(e.target.value==='price'){priceOpen=true;e.target.value=view}
 else view=e.target.value
 plotScenario()
}
$('#closePrice').onclick=()=>{priceOpen=false;plotScenario()}
plotScenario()}
function plotScenario(){
if(!$('#simPlot'))return
$('#tariffPanel').hidden=!priceOpen
const extra=config.mode==='solar'?'allocation':null
const context=view==='battery'?mainView[config.mode]:view
$('#contextPanel').hidden=context==='battery'
$('#modePanel').hidden=!extra
$('#replayCard').classList.add('paired')
if(extra){
$('#modeTitle').textContent='Where the PV goes'
$('#modeHint').textContent='PV used on site includes direct consumption and AC power sent to the battery. The remaining PV is curtailed.'
}
const comparison=extra?drawPlot($('#modePlot'),extra):null
const pvPlot=config.pvData?drawPlot($('#pvPlot'),'solarCompare'):null
const primary=drawPlot($('#batteryPlot'),'battery')
const other=context==='battery'?null:drawPlot($('#simPlot'),context)
const secondary=priceOpen?drawPlot($('#ratePlot'),'price'):null
paintCursor=(t,soc)=>{
 primary(t,soc)
 if(pvPlot)pvPlot(t,soc)
 if(other)other(t,soc)
 const r=scenarioResult.rows[Math.min(daySteps-1,Math.floor(t))]
 $('#targetReadout').textContent=context==='grid'&&config.mode==='peak'?'Site load '+fmt(r.load)+' kW · Grid import '+fmt(r.grid)+' kW · Target '+fmt(config.cap)+' kW':context==='schedule'?'Negative = charge · Positive = discharge · Requested '+fmt(scenarioResult.rows[Math.min(daySteps-1,Math.floor(t))].request)+' kW':''
 if(comparison){
  comparison(t,soc)
  const kw=n=>fmt(n)+' kW'
  $('#modeValue').textContent='PV used '+kw(r.used)+' / '+kw(r.pv)
  if(config.mode==='solar')for(let k of ['direct','pvCharge','spill'])$('#flow'+k).textContent=kw(r[k])
 }
 if(secondary){
 secondary(t,soc)
 const row=scenarioResult.rows[Math.min(daySteps-1,Math.floor(t))]
 $('#currentRate').textContent=Number(row.price.toFixed(2))+' €/MWh'
 }
}
paintReplay()
}
function drawPlot(el,view){
const name=el.id,local=id=>el.querySelector('#'+name+id)
let a=scenarioResult.rows,w=el.clientWidth,h=el.clientHeight,W=w-80,H=h-48
let sets={solarCompare:[['actual','Generation','#00886d'],['forecast','Day-ahead forecast','#e18210']].filter(([key])=>config.pvData?.complete||config.pvSource===key),grid:[['base','Grid without battery','#587187'],['grid','Grid with battery','#235ff1']],battery:[['charging','Charge (kW)','#235ff1'],['discharging','Discharge (kW)','#c76708'],['soc','SOC (%)','#078462']],site:[['load','Site consumption','#235ff1'],['pv','Available PV','#e58b14']],allocation:[['direct','Direct to load','#079c78'],['pvCharge','To battery','#235ff1'],['spill','Curtailed','#e58b14']],schedule:[['p','Actual power','#235ff1'],['request','Requested power','#cc7821']],price:[['price','Import price','#7954de']]}[view].slice()
if(view==='grid'&&config.mode==='arbitrage')sets.push(['out','Grid export','#9b55d3'])
if(view==='grid'&&config.mode==='peak')sets.push(['load','Site load','#854ac5'],['cap','Import target','#d96108'])
let get=(i,k)=>view==='solarCompare'?config.pvData[k][i]:k==='cap'?config.cap:k==='charging'?Math.max(0,-a[i].p):k==='discharging'?Math.max(0,a[i].p):a[i][k],values=sets.flatMap(([k])=>k==='soc'?[]:a.map((_,i)=>get(i,k))),lo=Math.min(...values,0),hi=Math.max(...values,0)
if(view==='allocation')hi=scenarioResult.peak('pv')
if(hi===lo)hi=lo+1
let x=i=>46+W*i/daySteps,y=(v,k)=>14+H*(1-(k==='soc'?v/100:(v-lo)/(hi-lo))),unit=view==='price'?'€/MWh':'kW'
if(view!=='price')$(view==='battery'?'#batteryKeys':name==='modePlot'?'#modeKeys':'#keys').innerHTML=sets.map(([k,n,c])=>'<span class=key><span class=line style="color:'+c+'"></span>'+n+(view==='allocation'?'<b id="flow'+k+'"></b>':'')+'</span>').join('')+(view==='battery'||view==='allocation'?'':'<span class=end>'+unit+'</span>')
let s='',ticks=view==='price'?2:4
for(let j=0;j<=ticks;j++){
let cy=14+H*j/ticks
s+='<path d="M46 '+cy+'h'+W+'" stroke="#e1e7f1" stroke-dasharray="4 4"/><text x="39" text-anchor="end" y="'+(cy+4)+'">'+Number((hi-(hi-lo)*j/ticks).toFixed(2))+'</text>'
if(view==='battery')s+='<text x="'+(w-30)+'" y="'+(cy+4)+'">'+(100-j*25)+'%</text>'}
for(let j of [...Array(w<500?5:9)].map((_,i)=>Math.round(i*daySteps/(w<500?4:8))))s+='<text x="'+x(j)+'" y="'+(h-8)+'" text-anchor="middle">'+stampInterval(j)+'</text>'
let axes=s;s=''
if(view==='allocation'){
 a.forEach((r,i)=>{
  let floor=0
  for(const [k,n,color] of sets){
   const top=floor+r[k]
   if(r[k]>0)s+='<rect x="'+x(i)+'" y="'+y(top)+'" width="'+(W/daySteps+.1)+'" height="'+(y(floor)-y(top))+'" fill="'+color+'"/>'
   floor=top
  }
 })
}else for(let [k,n,c] of sets){
if(view==='battery'&&k!=='soc'){
 a.forEach((r,i)=>{
  const power=get(i,k)
  if(power>0)s+='<rect x="'+x(i)+'" y="'+y(power)+'" width="'+(W/daySteps+.1)+'" height="'+(y(0)-y(power))+'" fill="'+c+'" fill-opacity=".72"/>'
 })
 continue
}
let path=k==='soc'?'M46 '+y(config.initial,k):'M46 '+y(get(0,k),k)
a.forEach((r,i)=>path+=k==='soc'?' L'+x(i+1)+' '+y(r.soc,k):' V'+y(get(i,k),k)+' H'+x(i+1))
s+='<path d="'+path+'" stroke="'+c+'" stroke-width="'+(k==='cap'?1.7:2.6)+'" fill="none" stroke-linejoin="round" stroke-dasharray="'+(k==='cap'||k==='forecast'||k==='request'?'5 5':k==='load'&&view==='grid'?'3 4':'none')+'"/>'}
el.innerHTML='<svg fill="#647289" font-size="11">'+axes+'<defs><clipPath id='+name+'elapsed><rect id='+name+'elapsedWidth x="46" y="10" height="'+(H+8)+'"/></clipPath></defs><g opacity=".17">'+s+'</g><g clip-path="url(#'+name+'elapsed)">'+s+'</g><path id='+name+'playhead stroke="#1b355c" stroke-width="1.5"/><g id='+name+'spots></g><path id='+name+'marker stroke="#8290a4"/></svg><div class=tip hidden></div>'
const update=(t,soc)=>{
let px=x(t)
local('elapsedWidth').setAttribute('width',W*t/daySteps+1)
local('playhead').setAttribute('d',t===daySteps?'':'M'+px+' 10v'+(H+8))
local('spots').innerHTML=t===daySteps||view==='allocation'?'':sets.filter(([k])=>k!=='cap'&&(view!=='battery'||k==='soc'||get(Math.floor(t),k)>0)).map(([k,n,c])=>'<circle cx="'+px+'" cy="'+y(k==='soc'?soc:get(Math.floor(t),k),k)+'" r="5" stroke="white" stroke-width="2" fill="'+c+'"/>').join('')
}
el.onpointermove=e=>{let i=Math.max(0,Math.min(daySteps-1,Math.floor((e.clientX-el.getBoundingClientRect().left-46)/W*daySteps))),t=el.querySelector('.tip');t.hidden=false;t.style.left=Math.max(0,Math.min(w-184,x(i)+5))+'px';t.innerHTML=stampInterval(i)+' – '+stampInterval(i+1)+sets.map(([k,n])=>'<br>'+n+' '+fmt(get(i,k))+(view==='battery'?'':' '+unit)).join('');local('marker').setAttribute('d','M'+x(i)+' 14v'+H)}
el.onpointerleave=()=>{el.querySelector('.tip').hidden=true;local('marker').removeAttribute('d')}
return update}
const normalHead=$('.heading'),scenarioFoot='Synthetic site · No live control'
render=function(){
stopReplay()
normalHead.hidden=page===3
$('.demo').textContent=page===3?'Simulation':measured?'File data':'Simulated data'
$('.demo').classList.toggle('loaded',!!measured&&page!==3)
foot.textContent=page===3?scenarioFoot:measured?'Imported interval starts · Positive power indicates discharge · Gaps excluded.':oldFoot
if(page!==3)return priorRender()
document.querySelectorAll('nav button').forEach((b,i)=>b.className=i===3?'active':'')
builder()}
window.onresize=()=>page===3?plotScenario():priorResize()

let positionDay=96,frameID=0,rate=1,paintCursor=()=>{},lastFrame=0
const transportHTML=`<section id=transport>
<div class=playbar><button type=button id=playPause>▶ Replay</button><strong id=simTime>24:00</strong>
<input type=range id=scrub min=0 max=1440 step=1 value=1440 aria-label="Time of day">
<select id=playSpeed aria-label="Playback speed"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1">1×</option><option value="2">2×</option><option value="4">4×</option></select>
<button id=finishDay type=button>End ↦</button></div>
<div class=readings>
<div><span>Battery SOC</span><b id=nowSoc></b><div class=track><i id=socFill></i></div></div>
<div><span>Charge power</span><b id=nowCharge></b></div>
<div><span>Discharge power</span><b id=nowDischarge></b></div>
<div><span id=gridDirection>Grid import</span><b id=nowGrid></b></div>
<div><span>Site demand</span><b id=nowLoad></b></div>
<div><span>Available PV</span><b id=nowPV></b></div>
</div></section>`
document.head.insertAdjacentHTML('beforeend',`<style>
#batteryPanel{margin-top:14px}#batteryPlot{height:184px}#batteryKeys{margin:8px 0;gap:14px}#batteryKeys .key:nth-child(-n+2) .line{border-top-width:9px;width:11px}#nowCharge{color:#235ff1}#nowDischarge{color:#b85b05}#nowSoc{color:#078462}#nowMode{background:#edf2fa;padding:5px 12px;border-radius:20px;font-size:13px;font-weight:bold}#contextPanel{border-top:1px solid #e4e9f2;margin-top:8px}#targetReadout:not(:empty){margin-top:10px;font-size:13px;color:#42547a;font-weight:600}#modePanel{border-top:1px solid #e4e9f2;margin-top:8px;padding-top:12px}#modePlot{height:166px}#modeValue{font-size:13px;font-weight:600;color:#285bc1;font-variant-numeric:tabular-nums}#modeKeys{margin:10px 0 6px;gap:14px}#modeKeys b{color:#172845;font-variant-numeric:tabular-nums}#modeHint{font-size:12px}#replayCard{scroll-margin:12px}#tariffPanel{border-top:1px solid #e4e9f2;margin-top:8px;padding-top:10px}#currentRate{color:#7142c7;margin-left:auto;font-variant-numeric:tabular-nums}#ratePlot{height:142px}.paired #simPlot{height:190px}.paired #keys{margin:12px 0 6px}#simSeries{width:auto;max-width:100%;margin:0}#transport{margin-top:16px;border:1px solid #e1e9f5;background:#f7faff;border-radius:12px;padding:14px;font-variant-numeric:tabular-nums}
.playbar{display:flex;align-items:center;gap:12px}.playbar button{font-size:13px;padding:8px 10px;white-space:nowrap}#playPause{background:#235ff1;color:white;min-width:91px;border-color:#235ff1}#playPause:hover{background:#194bd2}#simTime{font-size:17px}#scrub{flex:1;min-width:50px;margin:0;padding:0;accent-color:#235ff1;height:24px}#playSpeed{width:auto;margin:0;font-size:13px}
.readings{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:14px;margin-top:16px}.readings span{color:#61708a;font-size:12px}.readings b{display:block;font-size:clamp(15px,1.3vw,20px);margin-top:5px;overflow-wrap:anywhere}.track{height:5px;background:#d6e5ec;border-radius:8px;margin-top:7px;overflow:hidden}.track i{display:block;height:100%;background:#0bac81}
@media(max-width:1050px){.readings{grid-template-columns:repeat(3,1fr)}.playbar{flex-wrap:wrap;gap:8px}#scrub{flex-basis:100%;order:5}#playSpeed{margin-left:auto}}
@media(max-width:500px){#transport{padding:10px}.playbar button,#playSpeed{padding:6px;font-size:12px}#playPause{min-width:72px}#simTime{font-size:14px}.readings{gap:9px}.readings span{font-size:11px}}
</style>`)
function paintReplay(){
 let t=positionDay,i=Math.min(daySteps-1,Math.floor(t)),rows=scenarioResult.rows,r=rows[i],start=i?rows[i-1].soc:config.initial,soc=start+(r.soc-start)*(t-i),minute=Math.floor(t*15)
 let time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
 if(config.series||config.pvData)time=t>=daySteps?'24:00':berlinClock(Date.parse((config.series||config.pvData).points[0].utc)+minute*60000)+(daySteps===100&&r.hour>=2&&r.hour<3?(i<12?' CEST':' CET'):'')
 $('#simTime').textContent=time
 $('#scrub').max=daySteps*15;$('#scrub').value=minute
 $('#scrub').setAttribute('aria-valuetext',time)
 $('#nowSoc').textContent=fmt(soc)+'%'
 $('#socFill').style.width=soc+'%'
 $('#gridDirection').textContent=r.out>1e-7?'Grid export':'Grid import'
 $('#nowMode').textContent=Math.abs(r.p)<1e-7?'Idle':r.p>0?'Discharging':'Charging'
 for(let [key,value] of [['Charge',Math.max(0,-r.p)],['Discharge',Math.max(0,r.p)],['Grid',r.out>1e-7?r.out:r.grid],['Load',r.load],['PV',r.pv]])$('#now'+key).textContent=fmt(value)+' kW'
 $('#playPause').textContent=frameID?'Ⅱ Pause':t>=daySteps?'▶ Replay':'▶ Play'
 updateFlow(r,soc,t)
 paintCursor(t,soc)
}
function stopReplay(){
 cancelAnimationFrame(frameID);frameID=0
}
function playDay(){
 stopReplay()
 if(positionDay>=daySteps)positionDay=0
 lastFrame=performance.now()
 function tick(now){
  positionDay=Math.min(daySteps,positionDay+Math.max(0,now-lastFrame)*rate/250)
  lastFrame=now
  frameID=positionDay<daySteps?requestAnimationFrame(tick):0
  paintReplay()
 }
 frameID=requestAnimationFrame(tick)
 paintReplay()
}
function bindReplay(){
 $('#playPause').onclick=()=>{if(frameID){stopReplay();paintReplay()}else playDay()}
 $('#finishDay').onclick=()=>{stopReplay();positionDay=daySteps;paintReplay()}
 $('#scrub').oninput=e=>{stopReplay();positionDay=+e.target.value/15;paintReplay()}
 $('#playSpeed').value=String(rate)
 $('#playSpeed').onchange=e=>rate=+e.target.value
}

const flowArt={
 sun:'<g id=daySun fill="#ffb331"><circle cx="35" cy="12" r="7"/><path d="M35 0v3M23 12h3M26 3l3 3M44 3l-3 3M44 12h4" stroke="#ffb331" stroke-width="2"/></g><path d="M24 33v11M12 45h24" stroke="#4c6484" stroke-width="3"/><path d="M8 16h31l6 20H2Z" fill="#3269c9" stroke="#164385" stroke-width="1.6"/><path d="M5 26h37M18 16l-3 20M29 16l3 20" fill="none" stroke="#c5e1fa"/>',
 grid:'<g fill="none" stroke="#536783" stroke-width="2" stroke-linejoin="round"><path d="M9 46 24 2l15 44M5 46h38M12 37l21-12H15l14-10H18M36 37 15 25M9 21l15-9 15 9H9v4M39 21v4M4 33l20-8 20 8H4v4M44 33v4"/></g>',
 cell:'<rect x="4" y="10" width="38" height="28" rx="5" stroke="#317868" stroke-width="2.6" fill="#fff"/><path d="M46 19v10" stroke="#317868" stroke-width="4"/><rect x="7" y="13" height="22" rx="2" width="16" id="stored" fill="#2ccb9d"/><path d="M25 14 17 26h6l-2 8 9-13h-6Z" fill="#0b5347"/>',
 load:'<path d="M3 43V20l14-8v10l13-8v9l12-6v26Z" fill="#d0def5" stroke="#4565a8" stroke-width="2"/><path d="M33 21V5h6v13" stroke="#4565a8" stroke-width="2" fill="#d0def5"/><path d="M8 31h6m4 0h6m4 0h8M8 38h6m4 0h6m4 0h8" stroke="#375bb3" stroke-width="3"/>'
}
function flowWindow(c){
 return `<section id=powerFlow><div class=row><b>Power flow</b><span id=flowContext></span></div>
 <div id=plantMap>
 ${['sun','grid','cell','load'].map((id,i)=>'<div class="asset asset'+i+'"><svg viewBox="0 0 48 48" aria-hidden="true">'+flowArt[id]+'</svg><div><span id="'+id+'Label"></span><b id="'+id+'Value"></b><small id="'+id+'Note"></small></div></div>').join('')}
 <svg id=flowLinks viewBox="0 0 240 180" preserveAspectRatio="none" aria-hidden="true">${['sun','grid','cell','load'].map((id,i)=>{
 const x=i<2?0:240,y=i%2?135:45
 return '<g id="link'+id+'"><path d="M'+x+' '+y+' L120 90" fill="none" stroke="#dae2ef" stroke-width="3"/><path id="pipe'+id+'" d="M'+x+' '+y+' L120 90" fill="none" stroke-width="3" stroke-linecap="round"/><g id="move'+id+'"><path d="M-7 -6 0 0 -7 6" fill="none" stroke="white" stroke-width="6"/><path d="M-7 -6 0 0 -7 6" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g></g>'}).join('')}</svg>
 <div class=bus>AC</div></div><div class=row><span class=flowSource>${pvLabel(c)}</span><span id=curtailNote></span></div></section>`
}
function updateFlow(r,soc,t){
 const val=n=>Number.isFinite(n)&&Math.abs(n)>1e-7&&Math.abs(n)<.05?'<0.05 kW':fmt(Math.abs(n))+' kW'
 const set=(id,v)=>{const a=document.getElementById(id);if(a.textContent!==v)a.textContent=v}
 const grid=r.grid-(r.out||0),used=r.pv-r.spill
 const values=[['sun','PV supplied',used,'Available '+val(r.pv),'#d68a08'],['grid',grid< -1e-7?'Grid export':'Grid import',grid,config.mode==='peak'?'Limit '+val(config.cap):r.price.toFixed(2)+' €/MWh','#8055cc'],['cell',r.p>1e-7?'Discharging':r.p< -1e-7?'Charging':'Battery idle',r.p,'SOC '+fmt(soc)+'%','#078563'],['load','Site load',-r.load,'PV direct '+val(r.direct),'#3265d5']]
 set('flowContext',config.mode==='manual'?'Requested '+(r.request<0?'charge ':r.request>0?'discharge ':'')+val(r.request):config.mode==='peak'?(grid>config.cap+1e-6?'Over target by '+val(grid-config.cap):'Target met'):(config.mode==='solar'?'PV used '+val(used):r.price.toFixed(2)+' €/MWh'))
 $('#stored').setAttribute('width',32*soc/100)
 $('#daySun').style.opacity=r.pv>.00001?1:.12
 values.forEach(([id,label,p,note,color],i)=>{
  set(id+'Label',label);set(id+'Value',val(p));set(id+'Note',note)
  const arrow=$('#move'+id),pipe=$('#pipe'+id),active=Math.abs(p)>1e-7
  pipe.style.stroke=active?color:'none'
  arrow.style.display=active?'':'none'
  if(!active)return
  const x=i<2?0:240,y=i%2?135:45,dx=120-x,dy=90-y
  const pos=.11+.60*(p>0?(t/3)%1:1-(t/3)%1)
  arrow.style.color=color
  arrow.setAttribute('transform','translate('+(x+dx*pos)+' '+(y+dy*pos)+') rotate('+(Math.atan2(dy,dx)*180/Math.PI+(p<0?180:0))+')')
 })
 set('curtailNote','PV curtailed '+val(r.spill))
}
document.head.insertAdjacentHTML('beforeend',`<style>
#powerFlow{margin:16px 0 12px;border:1px solid #dfe7ef;border-radius:14px;padding:12px;background:linear-gradient(140deg,#f6faff,#f6fcfb);container-type:inline-size}
#flowContext,.pvCompare .row span{color:#315491;font-size:13px;font-weight:600}#plantMap{height:184px;position:relative;display:grid;grid-template-columns:31% 38% 31%;grid-template-rows:1fr 1fr;align-items:center;margin-top:6px}
.asset{display:flex;align-items:center;gap:10px;border:1px solid #dfe8f2;background:white;border-radius:12px;padding:9px;min-width:0;box-shadow:0 2px 6px #24355b06;line-height:1.35;z-index:1}
.asset svg{width:26%;max-width:48px;flex-shrink:0}.asset b,.asset small,.asset span{display:block}.asset b{font-size:17px;font-variant-numeric:tabular-nums}.asset span,.asset small{font-size:12px;color:#52647d}.asset small{font-size:11px;letter-spacing:0;font-weight:400}.asset0{grid-area:1/1}.asset1{grid-area:2/1}.asset2{grid-area:1/3}.asset3{grid-area:2/3}
#flowLinks{position:absolute;width:38%;height:100%;left:31%;top:0}.bus{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:#193458;color:white;display:grid;place-items:center;border:4px solid white;box-shadow:0 0 0 1px #d6e0ed;width:46px;height:46px;border-radius:50%;font-weight:bold;font-size:13px}
.flowSource{font-size:12px;color:#516580}#curtailNote{font-size:12px;color:#80520e;text-align:center}.pvCompare{margin-top:14px;border-top:1px solid #dfe7ef;padding-top:14px}.pvStats{display:flex;gap:10px;flex-wrap:wrap;font-size:12px;margin:12px 0}.pvStats span{background:#edf4fe;padding:8px;border-radius:6px}#pvPlot{height:168px}#pvKeys{margin:10px 0}
@container(max-width:570px){.asset svg{width:25px}.asset{gap:4px;padding:6px}.asset b{font-size:14px}.asset small{font-size:10px}.asset span{font-size:11px}#plantMap{grid-template-columns:34% 32% 34%}#flowLinks{left:34%;width:32%}.bus{width:31px;height:31px;font-size:10px;border-width:2px}}
@container(max-width:420px){.asset{display:block;text-align:center;padding:5px 1px}.asset svg{width:29px;height:29px}.asset b{font-size:13px}#plantMap{height:222px}.asset small{font-size:10px}#flowContext{font-size:11px}}
</style>`)

const priorRender=render,priorResize=window.onresize
$('nav').insertAdjacentHTML('beforeend','<button id=scenarios>Scenarios</button>')
$('#scenarios').onclick=()=>go(3)
$('.tools').insertAdjacentHTML('afterbegin','<button id=quickRun>▷ Simulate</button>')
$('#quickRun').onclick=()=>go(3)
document.head.insertAdjacentHTML('beforeend',`<style>
#quickRun{color:#235ff1}.simlayout{display:grid;grid-template-columns:310px minmax(0,1fr);gap:18px;align-items:start;margin-bottom:32px}.simlayout article{padding:18px}.simlayout label{display:block;color:#526078;font-size:12px;min-width:0}.simlayout input,.simlayout select{display:block;margin-top:6px;width:100%;padding:8px;color:#18263c;font-size:14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.simlayout h3{margin:18px 0 11px;border-top:1px solid #e6ebf2;padding-top:16px;font-size:14px}.simlayout p{line-height:1.5}.simlayout .cards{gap:12px}.simlayout .cards article{padding:16px}.simlayout .num{font-size:clamp(20px,1.9vw,30px);margin-top:11px;letter-spacing:-.7px}.simlayout small{font-size:14px}.simlayout .row{flex-wrap:wrap}.simlayout .chart{height:245px}.simlayout .legend{flex-wrap:wrap;font-size:12px;color:#526078}.key{display:inline-flex;align-items:center;gap:6px}.simlayout .legend .line{display:inline-block}#output{min-width:0}#output article+article:not(.cards article){margin-top:16px}#output .cards article{margin-top:0}.simlayout .primary{width:100%;margin-top:16px}#simError{color:#a44920}.simlayout .tip{z-index:3}.simlayout details{margin-top:16px;line-height:1.55;font-size:13px;color:#526078}.simlayout summary{cursor:pointer;color:#235ff1}#runDesc{max-width:750px;line-height:1.45}#simForm{scroll-margin:20px}#output{scroll-margin:15px}.simlayout .label{font-size:13px}.simlayout th,.simlayout td{padding:11px}.simlayout .note{color:#9e4c0a;background:#fff5e3;padding:10px;border-radius:8px}
@media(max-width:1190px){.simlayout .cards{grid-template-columns:1fr 1fr}.bar{gap:20px}.heading{flex-wrap:wrap}}
@media(max-width:800px){nav{gap:0;justify-content:space-between;font-size:13px}.simlayout{display:block}#output{margin-top:16px}.simlayout .cards article{padding:12px}.simlayout .num{font-size:21px}}
</style>`)
let config={mode:'peak',profile:'evening',capacity:200,power:100,initial:50,rte:92,low:10,high:95,load:22,solar:10,cap:10,off:80,on:220,cs:0,ce:5,ds:16,de:21,cRate:15,dRate:18}
const defaults={...config},modes={peak:'Peak shaving',solar:'PV self-consumption',tariff:'Time-of-use shifting',manual:'Custom schedule'},descriptions={
 peak:'Charge from excess PV and use spare import capacity from midnight to 06:00. Discharge to limit grid demand.',
 solar:'Charge only from surplus PV. Discharge to cover remaining site demand.',
 tariff:'Charge at night and from spare PV. Discharge during the high-price window to offset site demand.',
 manual:'Set one charge and one discharge window in whole hours. Discharge is limited to site demand.'}
const mainView={peak:'grid',solar:'site',manual:'schedule',tariff:'battery'}
let scenarioResult,view='grid',priceOpen=false
function builder(){
stopReplay()
let field=(k,label,min=0,max=1000000,step='any')=>`<label>${label}<input type=number name="${k}" min="${min}" max="${max}" step="${step}" required value="${config[k]}"></label>`
let pair=(a,b)=>'<div class=pair>'+a+b+'</div>'
let pick=(k,label,options)=>`<label>${label}<select name="${k}">${Object.entries(options).map(([v,n])=>'<option value="'+v+'" '+(v===config[k]?'selected':'')+'>'+n+'</option>').join('')}</select></label>`
app.innerHTML=`<div class="row heading"><div><h1>Operating scenarios</h1><p id=runDesc>Simulate 24 hours in 15-minute steps with synthetic site demand and solar generation. No file needed.</p></div><button id=simExport>↓ Export simulation</button></div>
<div class=simlayout><article><form id=simForm><div class=row><h2>Scenario setup</h2><button type=button class=link id=restore>Reset</button></div><br>
${pick('mode','Operating strategy',modes)}<p id=explain></p>
<fieldset id=peakInputs style="padding:0;border:0;margin:12px 0">${field('cap','Grid import target (kW)')}</fieldset>
<fieldset id=manualInputs style="padding:0;border:0;margin:0">${pair(field('cs','Charge start (h)',0,23,1),field('ce','End (h)',0,24,1))}${pair(field('ds','Discharge start (h)',0,23,1),field('de','End (h)',0,24,1))}${pair(field('cRate','Charge (kW)'),field('dRate','Discharge (kW)'))}</fieldset>
<h3>Battery</h3>${pair(field('capacity','Capacity (kWh)',.01),field('power','Power limit (kW)',.01))}${pair(field('initial','Initial SOC (%)',0,100),field('rte','Round-trip η (%)',1,100))}${pair(field('low','Min SOC (%)',0,100),field('high','Max SOC (%)',0,100))}
<h3>Site & tariff</h3>${pick('profile','Demand profile',{evening:'Evening peak',office:'Office hours',flat:'Constant load'})}
${pair(field('load','Peak load (kW)'),field('solar','PV peak (kW)'))}${pair(field('off','Low (€/MWh)',-10000),field('on','High (€/MWh)',-10000))}
<p>Low 00:00–06:00 · High 16:00–21:00<br>Other hours use the midpoint price.</p><p id=simError role=alert></p><button class=primary>▷ Run scenario</button></form></article><section id=output></section></div>`
let f=$('#simForm')
function setup(){
let mode=f.elements.mode.value
$('#explain').textContent=descriptions[mode]
for(let k of ['peak','manual']){let el=$('#'+k+'Inputs');el.disabled=el.hidden=mode!==k}}
setup();f.oninput=()=>{stopReplay();$("#transport").hidden=true;setup();$('#simError').textContent='Run the scenario to apply changes.';$('#simExport').disabled=true;$('#output').style.opacity='.6'}
$('#restore').onclick=()=>{config={...defaults};view='grid';priceOpen=false;builder()}
f.onsubmit=e=>{
e.preventDefault()
let c={...config}
for(let [k,v] of new FormData(f))c[k]=typeof config[k]==='number'?Number(v):v
let err=m=>$('#simError').textContent=m
if(c.low>=c.high||c.initial<c.low||c.initial>c.high)return err('Set minimum SOC below maximum and initial SOC within these limits.')
if(c.off>c.on)return err('Low tariff must be at or below high tariff.')
if(c.mode==='manual'){
let win=(h,a,b)=>a<b?h>=a&&h<b:h>=a||h<b
if(c.cs===c.ce||c.ds===c.de)return err('Each window needs different start and end times.')
for(let h=0;h<24;h++)if(win(h,c.cs,c.ce)&&win(h,c.ds,c.de))return err('Charge and discharge windows overlap.')}
view=mainView[c.mode];priceOpen=c.mode==='tariff'
config=c;$('#simError').textContent='';$('#output').style.opacity='1';$('#simExport').disabled=false;displayScenario();playDay();$('#replayCard').scrollIntoView({block:'start'})}
$('#simExport').onclick=()=>saveCSV('BESS-'+config.mode+'-simulation',['interval_start,load_kW,pv_kW,baseline_grid_kW,grid_kW,battery_kW,end_soc_pct,price_EUR_MWh,charge_kWh,discharge_kWh,loss_kWh,curtailed_kW,baseline_EUR,cost_EUR,pv_direct_kW,pv_to_battery_kW,pv_used_kW,requested_battery_kW',...scenarioResult.rows.map((r,i)=>[clock(i),...Object.values(r).slice(1).map(v=>v.toFixed(7))].join(','))].join('\n'))
displayScenario()}
const euro=n=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR'}).format(n)
function displayScenario(){
stopReplay();positionDay=96;
scenarioResult=runDay(config)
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
$('#output').innerHTML=`<section class=cards>${cards.map(([n,v,u,s])=>'<article><div class=label>'+n+'</div><div class=num>'+v+' <small>'+u+'</small></div><p>'+s+'</p></article>').join('')}</section>
<article id=replayCard><div class=row><h2>${modes[c.mode]}</h2><select id=simSeries aria-label="Scenario chart"><option value=grid>Grid demand</option><option value=battery>Battery power & SOC</option><option value=site>Site load & available PV</option>${c.mode==='manual'?'<option value=schedule>Scheduled vs actual</option>':''}<option value=price>Import tariff</option></select></div>${transportHTML}
<section id=batteryPanel><div class=row><b>Battery power & SOC</b><span id=nowMode></span></div><div class=legend id=batteryKeys></div><div class=chart id=batteryPlot></div></section>
<section id=contextPanel><div id=targetReadout></div><div class=legend id=keys></div><div class=chart id=simPlot></div></section>
<section id=modePanel hidden><div class=row><b id=modeTitle></b><span id=modeValue></span></div><div class=legend id=modeKeys></div><div class=chart id=modePlot></div><p id=modeHint></p></section>
<section id=tariffPanel hidden><div class=row><b>Import tariff</b><strong id=currentRate></strong><button class=link id=closePrice aria-label="Close tariff chart">Close ×</button></div><div class=chart id=ratePlot></div></section>
${c.mode==='peak'?'<p>Site load is total demand before PV and battery supply. Both grid curves include PV.</p><p class="'+(miss?'note':'')+'">'+(miss?'Grid import exceeded the target for '+miss*15+' minutes. Peak excess was '+fmt(peak('grid')-c.cap)+' kW.':'Grid import stayed within the '+c.cap+' kW target all day.')+'</p>':''}</article>
<article><h2>Daily energy balance</h2><div class=table><table><tr><th>Metric</th><th>Without battery</th><th>With battery</th></tr>${[['Import cost',euro(base),euro(cost)],['PV curtailed',fmt(rows.reduce((s,r)=>s+Math.max(0,r.pv-r.load)/4,0)),fmt(total('spill')/4)],['Energy charged','—',fmt(total('charge'))],['Energy discharged','—',fmt(total('discharge'))],['Conversion losses','—',fmt(total('loss'))],['Stored energy change','—',fmt((last.soc-c.initial)*c.capacity/100)]].map(([n,b,a],i)=>'<tr><td>'+n+(i?' (kWh)':'')+'</td><td>'+b+'</td><td>'+a+'</td></tr>').join('')}</table></div>
<p>Savings compare one day of grid purchases. A lower final SOC uses stored energy from before the day. A higher final SOC leaves energy for later.</p>
<details><summary>Model assumptions</summary>Grid export is disabled. Unused PV is curtailed. The same AC power limit applies in both directions. Each direction uses the square root of the round-trip efficiency. Positive battery power means discharge. The model excludes auxiliary consumption, degradation, demand charges and taxes. Each run starts at the configured SOC, with no end-of-day SOC constraint.</details></article>`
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
const primary=drawPlot($('#batteryPlot'),'battery')
const other=context==='battery'?null:drawPlot($('#simPlot'),context)
const secondary=priceOpen?drawPlot($('#ratePlot'),'price'):null
paintCursor=(t,soc)=>{
 primary(t,soc)
 if(other)other(t,soc)
 const r=scenarioResult.rows[Math.min(95,Math.floor(t))]
 $('#targetReadout').textContent=context==='grid'&&config.mode==='peak'?'Site load '+fmt(r.load)+' kW · Grid import '+fmt(r.grid)+' kW · Target '+fmt(config.cap)+' kW':context==='schedule'?'Negative = charge · Positive = discharge · Requested '+fmt(scenarioResult.rows[Math.min(95,Math.floor(t))].request)+' kW':''
 if(comparison){
  comparison(t,soc)
  const kw=n=>fmt(n)+' kW'
  $('#modeValue').textContent='PV used '+kw(r.used)+' / '+kw(r.pv)
  if(config.mode==='solar')for(let k of ['direct','pvCharge','spill'])$('#flow'+k).textContent=kw(r[k])
 }
 if(secondary){
 secondary(t,soc)
 const row=scenarioResult.rows[Math.min(95,Math.floor(t))]
 $('#currentRate').textContent=Number(row.price.toFixed(2))+' €/MWh'
 }
}
paintReplay()
}
function drawPlot(el,view){
const name=el.id,local=id=>el.querySelector('#'+name+id)
let a=scenarioResult.rows,w=el.clientWidth,h=el.clientHeight,W=w-80,H=h-48
let sets={grid:[['base','Grid without battery','#587187'],['grid','Grid with battery','#235ff1']],battery:[['charging','Charge (kW)','#235ff1'],['discharging','Discharge (kW)','#c76708'],['soc','SOC (%)','#078462']],site:[['load','Site consumption','#235ff1'],['pv','Available PV','#e58b14']],allocation:[['direct','Direct to load','#079c78'],['pvCharge','To battery','#235ff1'],['spill','Curtailed','#e58b14']],schedule:[['p','Actual power','#235ff1'],['request','Requested power','#cc7821']],price:[['price','Import price','#7954de']]}[view].slice()
if(view==='grid'&&config.mode==='peak')sets.push(['load','Site load','#854ac5'],['cap','Import target','#d96108'])
let get=(i,k)=>k==='cap'?config.cap:k==='charging'?Math.max(0,-a[i].p):k==='discharging'?Math.max(0,a[i].p):a[i][k],values=sets.flatMap(([k])=>k==='soc'?[]:a.map((_,i)=>get(i,k))),lo=Math.min(...values,0),hi=Math.max(...values,0)
if(view==='allocation')hi=scenarioResult.peak('pv')
if(hi===lo)hi=lo+1
let x=i=>46+W*i/96,y=(v,k)=>14+H*(1-(k==='soc'?v/100:(v-lo)/(hi-lo))),unit=view==='price'?'€/MWh':'kW'
if(view!=='price')$(view==='battery'?'#batteryKeys':name==='modePlot'?'#modeKeys':'#keys').innerHTML=sets.map(([k,n,c])=>'<span class=key><span class=line style="color:'+c+'"></span>'+n+(view==='allocation'?'<b id="flow'+k+'"></b>':'')+'</span>').join('')+(view==='battery'||view==='allocation'?'':'<span class=end>'+unit+'</span>')
let s='',ticks=view==='price'?2:4
for(let j=0;j<=ticks;j++){
let cy=14+H*j/ticks
s+='<path d="M46 '+cy+'h'+W+'" stroke="#e1e7f1" stroke-dasharray="4 4"/><text x="39" text-anchor="end" y="'+(cy+4)+'">'+Number((hi-(hi-lo)*j/ticks).toFixed(2))+'</text>'
if(view==='battery')s+='<text x="'+(w-30)+'" y="'+(cy+4)+'">'+(100-j*25)+'%</text>'}
for(let j=0;j<=96;j+=w<500?24:12)s+='<text x="'+x(j)+'" y="'+(h-8)+'" text-anchor="middle">'+clock(j)+'</text>'
let axes=s;s=''
if(view==='allocation'){
 a.forEach((r,i)=>{
  let floor=0
  for(const [k,n,color] of sets){
   const top=floor+r[k]
   if(r[k]>0)s+='<rect x="'+x(i)+'" y="'+y(top)+'" width="'+(W/96+.1)+'" height="'+(y(floor)-y(top))+'" fill="'+color+'"/>'
   floor=top
  }
 })
}else for(let [k,n,c] of sets){
if(view==='battery'&&k!=='soc'){
 a.forEach((r,i)=>{
  const power=get(i,k)
  if(power>0)s+='<rect x="'+x(i)+'" y="'+y(power)+'" width="'+(W/96+.1)+'" height="'+(y(0)-y(power))+'" fill="'+c+'" fill-opacity=".72"/>'
 })
 continue
}
let path=k==='soc'?'M46 '+y(config.initial,k):'M46 '+y(get(0,k),k)
a.forEach((r,i)=>path+=k==='soc'?' L'+x(i+1)+' '+y(r.soc,k):' V'+y(get(i,k),k)+' H'+x(i+1))
s+='<path d="'+path+'" stroke="'+c+'" stroke-width="'+(k==='cap'?1.7:2.6)+'" fill="none" stroke-linejoin="round" stroke-dasharray="'+(k==='cap'||k==='request'?'5 5':k==='load'&&view==='grid'?'3 4':'none')+'"/>'}
el.innerHTML='<svg fill="#647289" font-size="11">'+axes+'<defs><clipPath id='+name+'elapsed><rect id='+name+'elapsedWidth x="46" y="10" height="'+(H+8)+'"/></clipPath></defs><g opacity=".17">'+s+'</g><g clip-path="url(#'+name+'elapsed)">'+s+'</g><path id='+name+'playhead stroke="#1b355c" stroke-width="1.5"/><g id='+name+'spots></g><path id='+name+'marker stroke="#8290a4"/></svg><div class=tip hidden></div>'
const update=(t,soc)=>{
let px=x(t)
local('elapsedWidth').setAttribute('width',W*t/96+1)
local('playhead').setAttribute('d',t===96?'':'M'+px+' 10v'+(H+8))
local('spots').innerHTML=t===96||view==='allocation'?'':sets.filter(([k])=>k!=='cap'&&(view!=='battery'||k==='soc'||get(Math.floor(t),k)>0)).map(([k,n,c])=>'<circle cx="'+px+'" cy="'+y(k==='soc'?soc:get(Math.floor(t),k),k)+'" r="5" stroke="white" stroke-width="2" fill="'+c+'"/>').join('')
}
el.onpointermove=e=>{let i=Math.max(0,Math.min(95,Math.floor((e.clientX-el.getBoundingClientRect().left-46)/W*96))),t=el.querySelector('.tip');t.hidden=false;t.style.left=Math.max(0,Math.min(w-184,x(i)+5))+'px';t.innerHTML=clock(i)+' – '+clock(i+1)+sets.map(([k,n])=>'<br>'+n+' '+fmt(get(i,k))+(view==='battery'?'':' '+unit)).join('');local('marker').setAttribute('d','M'+x(i)+' 14v'+H)}
el.onpointerleave=()=>{el.querySelector('.tip').hidden=true;local('marker').removeAttribute('d')}
return update}
const normalHead=$('.heading'),scenarioFoot='Synthetic scenarios · 96 intervals · Zero grid export · No live control'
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
<div><span>Grid import</span><b id=nowGrid></b></div>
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
 let t=positionDay,i=Math.min(95,Math.floor(t)),rows=scenarioResult.rows,r=rows[i],start=i?rows[i-1].soc:config.initial,soc=start+(r.soc-start)*(t-i),minute=Math.floor(t*15)
 let time=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0')
 $('#simTime').textContent=time
 $('#scrub').value=minute
 $('#scrub').setAttribute('aria-valuetext',time)
 $('#nowSoc').textContent=fmt(soc)+'%'
 $('#socFill').style.width=soc+'%'
 $('#nowMode').textContent=Math.abs(r.p)<1e-7?'Idle':r.p>0?'Discharging':'Charging'
 for(let [key,value] of [['Charge',Math.max(0,-r.p)],['Discharge',Math.max(0,r.p)],['Grid',r.grid],['Load',r.load],['PV',r.pv]])$('#now'+key).textContent=fmt(value)+' kW'
 $('#playPause').textContent=frameID?'Ⅱ Pause':t>=96?'▶ Replay':'▶ Play'
 paintCursor(t,soc)
}
function stopReplay(){
 cancelAnimationFrame(frameID);frameID=0
}
function playDay(){
 stopReplay()
 if(positionDay>=96)positionDay=0
 lastFrame=performance.now()
 function tick(now){
  positionDay=Math.min(96,positionDay+Math.max(0,now-lastFrame)*rate/250)
  lastFrame=now
  frameID=positionDay<96?requestAnimationFrame(tick):0
  paintReplay()
 }
 frameID=requestAnimationFrame(tick)
 paintReplay()
}
function bindReplay(){
 $('#playPause').onclick=()=>{if(frameID){stopReplay();paintReplay()}else playDay()}
 $('#finishDay').onclick=()=>{stopReplay();positionDay=96;paintReplay()}
 $('#scrub').oninput=e=>{stopReplay();positionDay=+e.target.value/15;paintReplay()}
 $('#playSpeed').value=String(rate)
 $('#playSpeed').onchange=e=>rate=+e.target.value
}

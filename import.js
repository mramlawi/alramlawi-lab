const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
function fail(msg){throw Error(msg)}
function csv(s){
s=s.replace(/^\uFEFF/,'').replace(/^sep=.\r?\n/i,'')
let first=s.split(/[\r\n]/)[0].replace(/"[^"]*"/g,''),sep=[';',',','\t'].sort((a,b)=>first.split(b).length-first.split(a).length)[0]
let rows=[],r=[],v='',q=false
for(let i=0;i<=s.length;i++){
let c=s[i]??'\n'
if(c==='"'){if(q&&s[i+1]==='"'){v+='"';i++}else q=!q}
else if(!q&&(c===sep||c==='\n'||c==='\r')){r.push(v.trim());v='';if(c!==sep){if(r.some(Boolean))rows.push(r);r=[]}}
else v+=c
}
if(q)fail('Unclosed quote in CSV.')
return rows
}
async function workbook(buf){
let view=new DataView(buf),u=i=>view.getUint16(i,true),l=i=>view.getUint32(i,true),z=new Map(),decode=b=>new TextDecoder().decode(b)
let end=buf.byteLength-22
while(end>=0&&l(end)!==0x06054b50)end--
if(end<0)fail('Choose an accessible .xlsx workbook or CSV file.')
for(let i=l(end+16),n=u(end+10);n--;){
let name=decode(buf.slice(i+46,i+46+u(i+28))),p=l(i+42),start=p+30+u(p+26)+u(p+28)
z.set(name,[start,l(i+20),u(i+10)])
i+=46+u(i+28)+u(i+30)+u(i+32)
}
async function xml(name){
if(!z.has(name))fail('Missing Excel worksheet or workbook.')
let [start,size,method]=z.get(name),stream=new Blob([buf.slice(start,start+size)]).stream()
if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
else if(method)fail('Unsupported Excel compression.')
let reader=stream.getReader(),chunks=[],total=0
while(true){let {done,value}=await reader.read();if(done)break
if((total+=value.length)>24000000){reader.cancel();fail('Sheet too large. Export a smaller date range as CSV.')}chunks.push(value)}
let s=await new Blob(chunks).text()
if(/<!DOCTYPE/i.test(s))fail('Unsupported XML.')
let doc=new DOMParser().parseFromString(s,'application/xml')
if(doc.querySelector('parsererror'))fail('Invalid Excel XML.')
return doc
}
let all=(d,t)=>Array.from(d.getElementsByTagNameNS('*',t)),book=await xml('xl/workbook.xml'),rel=await xml('xl/_rels/workbook.xml.rels'),texts=e=>all(e,'t').map(t=>t.textContent).join(''),shared=z.has('xl/sharedStrings.xml')?all(await xml('xl/sharedStrings.xml'),'si').map(texts):[]
let sheets=all(book,'sheet').map(e=>{let id=e.getAttribute('r:id')||Array.from(e.attributes).find(a=>a.localName==='id')?.value,target=all(rel,'Relationship').find(r=>r.getAttribute('Id')===id)?.getAttribute('Target')||''
return {name:e.getAttribute('name'),path:target.startsWith('/')?target.slice(1):'xl/'+target}}).filter(x=>x.path.includes('worksheets/'))
return {sheets,offset:['1','true'].includes(all(book,'workbookPr')[0]?.getAttribute('date1904'))?24107:25569,read:async i=>all(await xml(sheets[i].path),'row').map(row=>{
let r=[]
for(let c of all(row,'c')){
let addr=c.getAttribute('r')||'',idx=[...addr.replace(/\d/g,'')].reduce((n,a)=>26*n+a.charCodeAt(0)-64,0)-1
let t=c.getAttribute('t'),v=all(c,'v')[0]?.textContent??''
if(idx>16383)fail('Invalid column.')
r[idx<0?r.length:idx]=t==='s'?shared[+v]:t==='inlineStr'?texts(c):v
}return r}).filter(r=>r.some(v=>String(v).trim()))}
}
function stamp(raw,dt,offset){
let v=String(raw??'').trim(),date=String(dt??'').trim()
if(!v)return NaN
if(/^\d+(\.\d+)?$/.test(v)){
if(+v>1000&&+v<2958466)return Math.round((+v-offset)*86400000)
if(+v<=1&&date)return stamp('00:00',date,offset)+Math.round(+v*86400000)
}
if(date&&/^\d{1,2}:/.test(v)){
if(/^\d+(\.\d+)?$/.test(date))date=new Date(Math.round((+date-offset)*86400000)).toISOString().slice(0,10)
v=date+' '+v}
let m=v.match(/^(\d{4}-\d\d?-\d\d?|\d\d?\.\d\d?\.\d{4})[T ](\d\d?):(\d\d)(?::(\d\d)(?:\.\d+)?)?Z?$/)
if(!m)return NaN
let [y,mo,d]=(m[1].includes('.')?m[1].split('.').reverse():m[1].split('-')).map(Number),base=Date.UTC(y,mo-1,d)
if(new Date(base).getUTCDate()!==d||mo<1||mo>12||+m[2]>24||+m[3]>59||+(m[4]||0)>59||(+m[2]===24&&(+m[3]||+m[4])))return NaN
return base+(+m[2]*3600+60*m[3]+Number(m[4]||0))*1000
}
function parseRows(rows,map,offset,sign,unit,period,end){
let number=(v,i,k)=>{let s=String(v??'').trim().replace(/%$/,'').replace(',','.')
if(!s||!Number.isFinite(+s))fail('Check '+k+' in row '+(i+2)+'.');return +s}
let list=rows.slice(1).map((r,i)=>{
let time=stamp(r[map.time],r[map.date],offset)
if(!Number.isFinite(time)||Math.abs(time)>8640000000000000)fail('Check timestamp in row '+(i+2)+'. Use YYYY-MM-DD HH:mm or DD.MM.YYYY HH:mm.')
let power=number(r[map.power],i,'power')*unit*sign,o={time,power,mode:power>0?'Discharging':power<0?'Charging':'Idle'}
for(let k of ['soc','temp','price'])if(map[k]>=0)o[k]=number(r[map[k]],i,k)
if(o.soc<0||o.soc>100)fail('SOC must be 0–100% in row '+(i+2)+'.')
return o}).sort((a,b)=>a.time-b.time)
let gaps=new Map()
for(let i=1;i<list.length;i++){let gap=list[i].time-list[i-1].time;if(!gap)fail('Duplicate timestamps. Use one reading per interval.');gaps.set(gap,(gaps.get(gap)||0)+1)}
let step=period*60000||[...gaps].sort((a,b)=>b[1]-a[1])[0]?.[0]
if(!step||step>3600000||step<1000)fail('Select an interval of 1 second to 1 hour.')
if([...gaps.keys()].some(g=>g%step))fail('Irregular times. Check the interval or resample your readings.')
let days=new Map()
for(let r of list){
if(end)r.time-=step
let date=new Date(r.time).toISOString().slice(0,10)
if(!days.has(date))days.set(date,[])
let a=days.get(date),prev=a.at(-1),energy=r.power*step/3600000
r.charge=Math.max(0,-energy);r.discharge=Math.max(0,energy);r.loss=undefined
if(r.price!=null)r.cash=(prev?.cash||0)+energy*r.price/1000
a.push(r)}
return {days,step}
}
document.body.insertAdjacentHTML('beforeend',`<style>
dialog{border:none;border-radius:16px;padding:24px;width:min(760px,94vw);color:inherit;max-height:92vh}dialog::backdrop{background:#10214077}dialog label{font-size:13px;color:#51637d;min-width:0}dialog select,dialog input{width:100%;margin-top:5px;color:#142137}dialog .fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin:16px 0}#error{color:#b3432a;margin:12px 0}.tools{flex-wrap:wrap}#preview td,#preview th{max-width:220px;overflow:hidden;text-overflow:ellipsis;padding:9px}#preview{max-height:175px}button:disabled{opacity:.5;cursor:default}.loaded{background:#e2f7ef;color:#036b53}.loaded:before{background:#12a47c}.measure{margin-bottom:18px}.measure p{overflow-wrap:anywhere}.measure .chart{margin-top:18px}#days{max-width:145px}#pager{margin-top:12px}.measure .row{flex-wrap:wrap}
@media(max-width:980px){.heading{flex-direction:column;align-items:flex-start}}@media(max-width:550px){.tools{gap:6px}.tools button,.tools input,.tools select{font-size:12px;padding:8px}.measure .num{font-size:21px}}
</style><dialog id="importer"><div class=row><h2>Import measurements</h2><button id=closeDlg aria-label="Close">✕</button></div>
<p>Choose a CSV or Excel (.xlsx) file up to 15 MB. Data stays in this tab and clears on refresh.</p>
<p>Use a header row and one reading per interval. Timestamps use the clock shown in the file. Power is treated as the interval average.</p>
<div class=fields><label>Measurement file<input id=file type=file accept=".csv,.xlsx"></label><label id=sheetBox hidden>Worksheet<select id=sheet></select></label></div>
<button class=link id=sample>Download CSV template ↓</button><div id=mapping></div><div class=table id=preview></div>
<p id=error role=alert></p><div class=row><p id=summary></p><button class=primary id=applyData disabled>Load data</button></div></dialog>`)
day.insertAdjacentHTML('afterend','<select id=days aria-label="Measurement date" hidden></select><button id=resetData hidden>Use demo</button>')
document.head.insertAdjacentHTML('beforeend','<style>[hidden]{display:none!important}</style>')
let fileRows,bookObj,measured,prepared,chunk=0,request=0
const dialog=$('#importer'),fields={time:['Timestamp *',/timestamp|datetime|zeitstempel|intervalend|intervalstart|^time$|uhrzeit|^zeit$|recordtime|starttime/],date:['Separate date',/^date$|^datum$/],power:['Power *',/^(battery|bess|ac|active|wirk|net|grid|batteryactive|acactive)?(power|leistung|p)(kw|w|mw)?$|^pac(kw)?$|^powerkw$/],soc:['SOC (%)',/soc|stateofcharge|ladezustand/],temp:['Temperature (°C)',/temp/],price:['Price (€/MWh)',/price|preis/]}
function saveCSV(name,content){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type:'text/csv;charset=utf-8'}));a.download=name+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
$('#sample').onclick=()=>saveCSV('BESS-template','timestamp,power_kW,soc_pct,temp_C,price_EUR_MWh\n2026-12-14 08:00,-20,40,22,32\n2026-12-14 08:15,-20,42.4,22.4,35\n2026-12-14 08:30,0,44.8,22.5,50\n2026-12-14 08:45,16,44.8,23,89\n')
$('#importBtn').onclick=()=>dialog.showModal()
$('#closeDlg').onclick=()=>dialog.close()
function clearForm(){prepared=null;$('#applyData').disabled=true;for(let k of ['summary','mapping','preview','error'])$('#'+k).textContent=''}
function report(e){$('#error').textContent=e.message;$('#applyData').disabled=true;$('#summary').textContent=''}
function validate(){
try{
let map=Object.fromEntries(Object.keys(fields).map(k=>[k,+$('#m'+k).value])),idx=Object.values(map).filter(i=>i>=0)
if(map.time<0||map.power<0)fail('Select the timestamp and power columns.')
if(new Set(idx).size!==idx.length)fail('Assign each column only once.')
prepared=parseRows(fileRows,map,bookObj?.offset||25569,+$('#sign').value,+$('#unit').value,+$('#period').value,+$('#position').value)
$('#summary').textContent=(fileRows.length-1)+' readings · '+prepared.days.size+' day(s) · '+prepared.step/1000+' s intervals'
$('#error').textContent='';$('#applyData').disabled=false
}catch(e){report(e)}}
function showRows(rows){
if(rows.length<2)fail('Include column headers and at least one reading.')
let hdr=Array.from(rows[0],x=>String(x??'').trim()),norm=hdr.map(x=>x.toLowerCase().replace(/[^a-z]/g,''))
if(hdr.length>512)fail('Please select up to 512 columns.')
fileRows=rows
let select=(name,id,choices,chosen)=>'<label>'+name+'<select id="'+id+'">'+choices.map(([v,t])=>'<option value="'+v+'" '+(chosen==v?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select></label>'
let p=norm.find(x=>fields.power[1].test(x))||''
$('#mapping').innerHTML='<div class=fields>'+Object.entries(fields).map(([k,[name,re]])=>select(name,'m'+k,[[-1,'— Skip —'],...hdr.map((x,i)=>[i,x||'Column '+(i+1)])],norm.findIndex(x=>re.test(x)))).join('')+
select('Power unit','unit',[[1,'kW'],[.001,'W'],[1000,'MW']],p.endsWith('mw')?1000:p.endsWith('w')&&!p.endsWith('kw')?.001:1)+select('Positive power','sign',[[1,'Discharge'],[-1,'Charge']],1)+select('Timestamp marks','position',[[0,'Interval start'],[1,'Interval end']],norm.includes('intervalend')?1:0)+select('Interval','period',[[0,'Auto'],[1/60,'1 second'],[1,'1 minute'],[5,'5 minutes'],[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour']],0)+'</div>'
$('#preview').innerHTML='<table>'+rows.slice(0,4).map((r,i)=>'<tr>'+hdr.map((_,j)=>i?'<td>'+esc(r[j])+'</td>':'<th>'+esc(r[j])+'</th>').join('')+'</tr>').join('')+'</table>'
validate()}
$('#mapping').onchange=validate
$('#file').onchange=async e=>{
let f=e.target.files[0],id=++request;clearForm();bookObj=null;$('#sheetBox').hidden=true
if(!f)return
try{
if(f.size>15*1024*1024)fail('Select a file under 15 MB.')
if(/\.csv$/i.test(f.name)){let s=await f.text();if(id===request)showRows(csv(s));return}
if(!/\.xlsx$/i.test(f.name))fail('Save the file as .xlsx or .csv first.')
let b=await workbook(await f.arrayBuffer());if(id!==request)return
if(!b.sheets.length)fail('No worksheets found.')
bookObj=b;$('#sheetBox').hidden=false;$('#sheet').innerHTML=b.sheets.map((s,i)=>'<option value="'+i+'">'+esc(s.name)+'</option>').join('');$('#sheet').onchange()
}catch(e){if(id===request)report(e)}}
$('#sheet').onchange=async()=>{let id=++request;clearForm();try{let rows=await bookObj.read(+$('#sheet').value);if(id===request)showRows(rows)}catch(e){if(id===request)report(e)}}
const originalRender=render,originalChart=chart,originalExport=$('#download').onclick,sub=$('.heading p'),oldSub=sub.textContent,foot=$('footer'),oldFoot=foot.textContent
$('#applyData').onclick=()=>{
measured=prepared;measured.name=$('#file').files[0].name
$('#days').innerHTML=Array.from(measured.days.keys()).reverse().map(v=>'<option>'+v+'</option>').join('')
day.hidden=true;$('#days').hidden=$('#resetData').hidden=false;$('.demo').textContent='File data';$('.demo').classList.add('loaded');sub.textContent='Imported measurements · '+measured.name;sub.style.overflowWrap='anywhere'
foot.textContent='Interval starts in file time · Positive power indicates discharge · Energy uses sampled intervals only. Gaps are excluded.'
dialog.close();chunk=0;go(0)}
$('#days').onchange=()=>{chunk=0;render()}
$('#resetData').onclick=()=>{measured=null;day.hidden=false;$('#days').hidden=$('#resetData').hidden=true;$('.demo').textContent='Simulated data';$('.demo').classList.remove('loaded');sub.textContent=oldSub;foot.textContent=oldFoot;$('#file').value='';fileRows=bookObj=null;clearForm();$('#sheetBox').hidden=true;simulate();go(0)}
const tm=t=>new Date(t).toISOString().slice(11,19),val=n=>n==null?'—':Number(n.toFixed(3)).toString()
$('#download').onclick=()=>{
if(!measured)return originalExport()
let cols=['power','soc','temp','price','charge','discharge','cash'].filter(k=>data[0][k]!=null),labels={power:'power_kW',soc:'soc_pct',temp:'temp_C',price:'price_EUR_MWh',charge:'charge_kWh',discharge:'discharge_kWh',cash:'cumulative_EUR'}
saveCSV('BESS-measured-'+$('#days').value,['timestamp,'+cols.map(k=>labels[k]).join(','),...data.map(r=>[$('#days').value+' '+tm(r.time),...cols.map(k=>r[k])].join(','))].join('\n'))}
render=function(){
if(!measured)return originalRender()
data=measured.days.get($('#days').value)
let first=data[0],last=data.at(-1),step=measured.step,missing=(last.time-first.time)/step+1-data.length
$('h1').textContent=['System overview','Energy analytics','Activity log'][page]
document.querySelectorAll('nav button').forEach((b,i)=>b.className=i===page?'active':'')
let metrics=page===1?[['Energy charged',sum('charge'),'kWh','charge'],['Energy discharged',sum('discharge'),'kWh','discharge'],['Throughput',sum('charge')+sum('discharge'),'kWh','power'],['Net revenue',last.cash,'€','cash']]:[['State of charge',last.soc,'%','soc'],['Battery power',last.power,'kW','power'],['Temperature',last.temp,'°C','temp'],['Net revenue',last.cash,'€','cash']]
let options=Object.entries({power:'Battery power (kW)',soc:'State of charge (%)',temp:'Temperature (°C)',price:'Price (€/MWh)',cash:'Net revenue (€)',charge:'Charge (kWh)',discharge:'Discharge (kWh)'}).filter(([k])=>first[k]!=null)
let rows=data.filter(x=>page!==2||filter==='All modes'||filter===x.mode).reverse(),count=page===2?50:5
if(page!==2||chunk*50>=rows.length)chunk=0
app.innerHTML=(page===2?'':'<section class=cards>'+metrics.map(([n,v,u,k],i)=>`<article><div class=label>${n}</div><div class="row metric"><span class=num>${val(v)} <small>${v==null?'':u}</small></span>${v==null?'':spark(k,colors[i],i)}</div><p>${v==null?'Column unavailable':page===1||k==='cash'?'Selected date':tm(last.time)}</p></article>`).join('')+'</section><article class=measure><div class=row><h2>Measurement trends</h2><select id=series aria-label="Measurement">'+options.map(([k,n])=>'<option value="'+k+'" '+(k===(page===1?(last.cash!=null?'cash':'discharge'):'power')?'selected':'')+'>'+n+'</option>').join('')+'</select></div><p>'+data.length+' readings · '+step/1000+' s interval · '+tm(first.time)+' – '+tm(last.time)+(missing?' · '+missing+' missing intervals excluded':'')+'</p><div class=chart></div></article>')+
`<article><div class=row><h2>${page===2?'All intervals':'Recent activity'}</h2>${page===2?'<select id=mode aria-label="Filter by mode"><option>All modes</option><option>Charging</option><option>Discharging</option><option>Idle</option></select>':'<button class=link onclick="go(2)">View all →</button>'}</div><div class=table><table><tr><th>Start</th><th>Mode</th>${options.map(o=>'<th>'+o[1]+'</th>').join('')}</tr>${rows.slice(chunk*count,(chunk+1)*count).map(x=>'<tr><td>'+tm(x.time)+'</td><td>'+x.mode+'</td>'+options.map(([k])=>'<td>'+val(x[k])+'</td>').join('')+'</tr>').join('')}</table></div>${page===2?'<div class=row id=pager><button id=prev>Previous</button><span>'+rows.length+' readings · Page '+(chunk+1)+' / '+Math.max(1,Math.ceil(rows.length/count))+'</span><button id=next>Next</button></div>':''}</article>`
if(page===2){$('#mode').value=filter;$('#mode').onchange=e=>{filter=e.target.value;chunk=0;render()};$('#prev').disabled=!chunk;$('#next').disabled=(chunk+1)*count>=rows.length;for(let [id,d] of [['#prev',-1],['#next',1]])$(id).onclick=()=>{chunk+=d;render();scrollTo(0,0)}}
else{$('#series').onchange=chart;chart()}}
chart=function(){
if(!measured)return originalChart()
let el=$('.chart');if(!el)return
let k=$('#series').value,w=el.clientWidth-90,h=el.clientHeight-45,lo=Infinity,hi=-Infinity,start=data[0].time,span=data.at(-1).time-start||measured.step
for(let d of data){lo=Math.min(lo,d[k]);hi=Math.max(hi,d[k])}
if(lo===hi){lo--;hi++}
let X=t=>60+w*(t-start)/span,Y=v=>14+h*(hi-v)/(hi-lo),s='',path='',n=Math.min(data.length-1,Math.max(1,Math.floor(w/95)))
for(let i=0;i<=4;i++)s+='<path stroke="#e0e6ef" d="M60 '+(14+h*i/4)+'h'+w+'"/><text x="54" text-anchor="end" y="'+(18+h*i/4)+'">'+val(hi-(hi-lo)*i/4)+'</text>'
for(let i=0;i<=n;i++){let t=start+Math.round(span/1000*i/(n||1))*1000;s+='<text x="'+X(t)+'" y="'+(h+38)+'" text-anchor="middle">'+tm(t)+'</text>'}
let byTime=new Map()
data.forEach((d,i)=>{byTime.set(d.time,d);let x=X(d.time).toFixed(2),y=Y(d[k]).toFixed(2),gap=!i||d.time-data[i-1].time!==measured.step
path+=(gap?'M':'L')+x+' '+y
if(data.length<120||gap)s+='<circle cx="'+x+'" cy="'+y+'" r="3" fill="#2366f5"/>'})
el.innerHTML='<svg fill="#68768b" font-size="11">'+s+'<path d="'+path+'" stroke="#2366f5" stroke-width="2" fill="none"/><path id=cursor stroke="#8395b6"/></svg><div class=tip hidden></div>'
el.onpointermove=e=>{let t=start+Math.round(Math.max(0,Math.min(1,(e.clientX-el.getBoundingClientRect().left-60)/w))*span/measured.step)*measured.step,d=byTime.get(t),tip=$('.tip');tip.hidden=false;tip.style.left=Math.min(w-50,X(t)+6)+'px';tip.textContent=tm(t)+' · '+(d?val(d[k]):'Missing');$('#cursor').setAttribute('d','M'+X(t)+' 14v'+h)}
el.onpointerleave=()=>{$('.tip').hidden=true;$('#cursor').removeAttribute('d')}}
window.onresize=chart

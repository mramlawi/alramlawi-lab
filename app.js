const $=q=>document.querySelector(q),day=$('#day'),app=$('#app'),colors=['#2366f5','#0ab68a','#8a59ed','#eb9021'],icons=['M2 7h17v11H2zM22 10v5M6 10v5m4-5v5m4-5v5','M14 2 4 14h7l-1 8 10-13h-7z','M3 19a10 10 0 1 1 18 0M12 14l5-6M11 15h2','M4 10h12M4 14h12M20 6C11-3 2 13 11 20q5 3 9-2']
day.value=new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'})
let page=0,data=[],scale=1,hidden=[false,false],filter='All modes'
const fmt=n=>n.toFixed(1),sum=k=>data.reduce((s,d)=>s+d[k],0),clock=i=>String(Math.floor(i/4)).padStart(2,0)+':'+String(i%4*15).padStart(2,0)
function simulate(){
let seed=Date.parse(day.value)/86400000,energy=74,cash=0,eff=.96,noise=i=>Math.sin(seed*3+i*78.23)
data=Array.from({length:96},(_,i)=>{
let t=(i+.5)/4,pulse=(a,b,h)=>t<a||t>b?0:h*Math.sin(Math.PI*(t-a)/(b-a)),power=(-pulse(1,5,39)+pulse(6,10,35)-pulse(11,15,37)+pulse(16,21,30))*(1+.14*noise(i)+.08*Math.sin(i*1.8)+.045*noise(0))
if(Math.abs(power)<1)power=0
let charge=Math.max(0,-power)/4,discharge=Math.max(0,power)/4
energy+=charge*eff-discharge/eff
let price=69-pulse(0,6,40)+pulse(6,10,60)-pulse(10,16,54)+pulse(16,22,105)+noise(i)*5
cash+=power*price/4000
return {time:clock(i+1),mode:power>0?'Discharging':power<0?'Charging':'Idle',power,soc:energy/2,charge,discharge,price,cash,loss:charge*.04+discharge*(1/.96-1),temp:22+Math.abs(power)*.085+Math.sin(t/4-2),efficiency:100*eff*eff}
})}
function spark(key,c,j){
let vals=data.filter((_,i)=>i%Math.max(1,Math.ceil(data.length/100))===0||i===data.length-1).map(d=>d[key]),lo=Math.min(...vals),hi=Math.max(...vals),pts=vals.map((v,i)=>[100*i/Math.max(1,vals.length-1),hi===lo?20:37-32*(v-lo)/(hi-lo)]).join(' ')
return `<svg class=spark viewBox="0 0 100 44" preserveAspectRatio=none><defs><linearGradient id="g${j}" x2="0" y2="1"><stop stop-color="${c}" stop-opacity=".2"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><polygon points="0,44 ${pts} 100,44" fill="url(#g${j})"/><polyline points="${pts}" fill=none stroke="${c}" stroke-width="2" stroke-linejoin="round"/></svg>`}
function render(){
let d=data.at(-1),inE=sum('charge'),out=sum('discharge')
$('h1').textContent=['System overview','Energy analytics','Activity log'][page]
document.querySelectorAll('nav button').forEach((b,i)=>b.className=i===page?'active':'')
let metrics=page===1?[['Energy charged',fmt(inE),'kWh','AC input','charge'],['Energy discharged',fmt(out),'kWh','AC output','discharge'],['Energy losses',fmt(inE*.04+out*(1/.96-1)),'kWh','Conversion losses','loss'],['Net revenue','€'+d.cash.toFixed(2),'','Before fees and wear','cash']]:[['State of charge',fmt(d.soc),'% ',fmt(d.soc*2)+' / 200 kWh','soc'],['Battery power',fmt(d.power),' kW','Idle at day end','power'],['Round-trip efficiency',fmt(d.efficiency),'%','Model assumption','efficiency'],['Net revenue','€'+d.cash.toFixed(2),'','Daily trading result','cash']]
app.innerHTML=(page===2?'':`<section class=cards>${metrics.map(([name,v,u,n,k],j)=>`<article><div class=label><span class=ic style="--c:${colors[j]};--bg:${colors[j]}15"><svg width=21 height=21 viewBox="0 0 24 24" fill=none stroke=currentColor stroke-width=1.8 stroke-linejoin=round stroke-linecap=round><path d="${icons[j]}"/></svg></span>${name}</div><div class="row metric"><span class=num>${v}<small>${u}</small></span>${spark(k,colors[j],j)}</div><p>${n}</p></article>`).join('')}</section>
<section class=split><article><div class=row><h2>${page?'Price & revenue':'Power & SOC'}</h2><select id=interval aria-label="Chart interval"><option value=1>15 min</option><option value=2>30 min</option><option value=4>1 hour</option></select></div><div class=legend>${(page?['Market price','Net revenue']:['Battery power','State of charge']).map((n,i)=>`<button onclick="toggle(${i})"><span class=line style="color:${colors[i]}"></span>${n}</button>`).join('')}</div><div class=chart></div></article>
<article><div class=row><h2>${page?'Daily summary':'System status'}</h2>${page?'':'<span class=status>Online</span>'}</div>${page?'<br>':'<div class=machine>'+cabinet+'</div>'}
${(page?[['Opening SOC','37.0%'],['Closing SOC',fmt(d.soc)+'%'],['Peak discharge',fmt(Math.max(...data.map(x=>x.power)))+' kW'],['Peak charge',fmt(-Math.min(...data.map(x=>x.power)))+' kW'],['Sales','€'+data.reduce((s,x)=>s+x.discharge*x.price/1000,0).toFixed(2)],['Purchases','€'+data.reduce((s,x)=>s+x.charge*x.price/1000,0).toFixed(2)],['Highest price',fmt(Math.max(...data.map(x=>x.price)))+' €/MWh']]:[['Operating mode',d.mode],['Battery temperature',fmt(d.temp)+' °C'],['State of health','98.6%']]).map(([a,b])=>`<div class="row detail"><span class=muted>${a}</span><b>${b}</b></div>`).join('')}</article></section>`)+
`<article><div class=row><h2>${page===2?'All intervals':'Recent activity'}</h2>${page===2?'<select id=mode aria-label="Filter by mode"><option>All modes</option><option>Charging</option><option>Discharging</option><option>Idle</option></select>':'<button class=link onclick="go(2)">View all →</button>'}</div><div class=table><table><thead><tr>${['Interval end','Mode','Power (kW)','SOC (%)','Temperature (°C)','Price (€/MWh)','Net (€)'].map(n=>'<th>'+n+'</th>').join('')}</tr></thead><tbody>${data.filter(x=>page===2?filter==='All modes'||filter===x.mode:1).reverse().slice(0,page===2?96:5).map(x=>'<tr>'+[x.time,x.mode,fmt(x.power),fmt(x.soc),fmt(x.temp),fmt(x.price),(x.price*x.power/4000).toFixed(2)].map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</tbody></table></div></article>`
if(page===2){$('#mode').value=filter;$('#mode').onchange=e=>{filter=e.target.value;render()}}else{$('#interval').value=scale;$('#interval').onchange=e=>{scale=+e.target.value;chart()};chart()}}
function toggle(i){hidden[i]=!hidden[i];if(hidden.every(Boolean))hidden[1-i]=false;chart()}
function chart(){
let el=$('.chart');if(!el)return
document.querySelectorAll('.legend button').forEach((b,i)=>b.style.opacity=hidden[i]?.4:1)
let w=el.clientWidth,h=el.clientHeight,W=w-62,H=h-52,X=i=>32+W*i/96,Y=(v,j)=>22+H*(1-(page?(j?(v+10)/40:v/200):j?v/100:(v+60)/120))
let s='',units=page?['€/MWh','€']:['kW','%'],txt=(x,y,v,a='middle')=>`<text x="${x}" y="${y}" text-anchor="${a}" fill="#758296" font-size="11">${v}</text>`
s+=txt(0,10,units[0],'start')+txt(w,10,units[1],'end')
for(let i=0;i<=4;i++){let y=22+H*i/4;s+=`<path d="M32 ${y}h${W}" stroke="#dfe5ed" stroke-dasharray="${i===2?'0':'4 4'}"/>`+txt(24,y+4,page?200-i*50:60-i*30,'end')+txt(w-22,y+4,page?30-i*10:100-i*25,'start')}
for(let i=0;i<=96;i+=w<490?24:12)s+=txt(X(i),h-6,clock(i))
let points=[]
for(let i=0;i<96;i+=scale){let a=data.slice(i,i+scale);points.push([i+scale,a.reduce((s,d)=>s+(page?d.price:d.power),0)/scale,page?a.at(-1).cash:a.at(-1).soc])}
for(let j of [0,1])if(!hidden[j]){
let path='M'+[[0,page?data[0].price:0,page?0:37],...points].map(p=>X(p[0])+','+Y(p[j+1],j)).join(' L')
s+=`<path d="${path} L${X(96)},${Y(0,j)} L32,${Y(0,j)}Z" fill="${colors[j]}" opacity="${j?.045:.115}"/><path d="${path}" fill="none" stroke="${colors[j]}" stroke-width="2.6" stroke-linejoin="round"/>`}
el.innerHTML=`<svg>${s}<path id=cursor stroke="#8695ac" stroke-dasharray="3 3"/></svg><div class=tip hidden></div>`
el.onpointermove=e=>{let p=points[Math.max(0,Math.min(points.length-1,Math.round((e.clientX-el.getBoundingClientRect().left-32)/W*points.length)-1))],x=X(p[0]),t=$('.tip');$('#cursor').setAttribute('d','M'+x+' 22v'+H);t.hidden=false;t.style.left=Math.min(w-140,x+8)+'px';t.innerHTML=clock(p[0]-scale)+' – '+clock(p[0])+'<br>'+fmt(p[1])+' '+units[0]+'<br>'+fmt(p[2])+' '+units[1]}
el.onpointerleave=()=>{$('.tip').hidden=true;$('#cursor').removeAttribute('d')}}
function go(i){page=i;hidden=[false,false];filter='All modes';render();scrollTo(0,0)}
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>go(i))
day.onchange=()=>{if(day.value){simulate();render()}}
$('#download').onclick=()=>{let a=document.createElement('a');a.download='BESS-simulated-'+day.value+'.csv';a.href=URL.createObjectURL(new Blob(['date,interval_end,mode,power_kW,soc_pct,charge_kWh,discharge_kWh,price_EUR_MWh,cumulative_EUR,loss_kWh,temp_C,round_trip_pct\n'+data.map(d=>[day.value,...Object.values(d).map(v=>typeof v==='number'?v.toFixed(5):v)].join(',')).join('\n')],{type:'text/csv'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
window.onresize=chart;simulate();render()

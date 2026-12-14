function runDay(c){
 const eta=Math.sqrt(c.rte/100),min=c.capacity*c.low/100,max=c.capacity*c.high/100
 let energy=c.capacity*c.initial/100,rows=[]
 const pulse=(h,t,w)=>Math.exp(-((h-t)**2)/(2*w*w))
 const inWindow=(h,start,end)=>start<end?h>=start&&h<end:h>=start||h<end
 const timing=c.series?.points||c.pvData?.points
 for(let i=0;i<(timing?.length||96);i++){
  const h=(timing?.[i].hour??i/4)+.125, expensive=h>=16&&h<21,cheap=h<6,price=cheap?c.off:expensive?c.on:(c.on+c.off)/2
  const factor=c.profile==='flat'?1:c.profile==='office'?.18+.82*pulse(h,13,3.3):.24+.32*pulse(h,8,1.65)+.76*pulse(h,18,1.85)
  const load=c.load*factor,pv=c.pvData?.selected[i]??c.solar*Math.max(0,Math.sin((h-6)*Math.PI/12))**1.7,net=load-pv
  const base=Math.max(0,net)
  let request=0
  switch(c.mode){
   case 'peak':request=net>c.cap?net-c.cap:net<0?net:cheap?net-c.cap:0;break
   case 'solar':request=net;break
   case 'tariff':request=cheap?-c.power:net<0?net:expensive?net:0;break
   case 'manual':request=inWindow(h,c.cs,c.ce)?-c.cRate:inWindow(h,c.ds,c.de)?c.dRate:0
  }
  const p=request>0?Math.min(request,c.power,base,Math.max(0,(energy-min)*4*eta)):-Math.min(-request,c.power,Math.max(0,(max-energy)*4/eta))
  const charge=Math.max(0,-p)/4,discharge=Math.max(0,p)/4
  energy+=charge*eta-discharge/eta
  const grid=Math.max(0,net-p),spill=Math.max(0,p-net)
  rows.push({hour:timing?.[i].hour??i/4,load,pv,base,grid,p,soc:100*energy/c.capacity,price,charge,discharge,loss:charge*(1-eta)+discharge*(1/eta-1),spill,baseCost:base*price/4000,cost:grid*price/4000,
   direct:Math.min(load,pv),pvCharge:Math.max(0,pv-load-spill),used:pv-spill,request})
 }
 const total=k=>rows.reduce((s,d)=>s+d[k],0),peak=k=>Math.max(...rows.map(d=>d[k]))
 return {rows,peak,total}
}

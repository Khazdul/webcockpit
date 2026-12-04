import fs from 'node:fs';import {q,f,rect} from './r2lib.mjs';
const R3='/tmp/claude-1000/s/233577194273/scratchpad/r3/';
const names=fs.readdirSync(R3).filter(x=>x.endsWith('.json')).map(x=>x.replace('.json','')).sort();
console.log('run'.padEnd(34),'n   A med/p90   T med/p90  notText%  send->msg  msg->dom med/p90  dom->T med/p90  key->wire  key->T-45  commits/send(45ms)  first-commit damage kinds');
for(const n of names){const d=JSON.parse(fs.readFileSync(R3+n+'.json','utf8'));const br=!!d.marks;const ff=d.mode==='firefox';const p=d.marks?.pane;
 const main=d.all.filter(c=>c[1]===d.main);const off=br?d.marks.msg.length-d.sends.length:0;
 const holds=(c)=>!br||c[2].some(s=>{const [x,y,w,h]=rect(s,p[4]);return ff?(x===0&&y===0&&w>=3000):(x<(p[0]+p[2])*p[4]-20);});
 const A=[],T=[],sm=[],md=[],dt=[],kw=[],kt=[],nc=[];let nt=0;const kinds={};
 for(let i=1;i<d.sends.length;i++){const t=d.sends[i],until=d.sends[i+1]??t+600;const msg=br?d.marks.msg[i+off]-d.midnight:t,dom=br?d.marks.dom[i+off]-d.midnight:t;
  const cs=main.filter(c=>c[0]>=dom&&c[0]<until);if(!cs.length)continue;A.push(cs[0][0]-t);if(!holds(cs[0]))nt++;const k=cs[0][2].join(';');kinds[k]=(kinds[k]??0)+1;
  nc.push(cs.filter(c=>c[0]<dom+45).length);
  const tc=cs.find(holds);if(tc){T.push(tc[0]-t);dt.push(tc[0]-dom);if(d.enter?.[i]&&d.injects?.[i])kt.push(tc[0]-d.enter[i]-(t-d.injects[i][1]));}
  if(br){sm.push(msg-t);md.push(dom-msg);}
  if(d.enter?.[i]&&d.injects?.[i])kw.push(d.injects[i][1]-d.enter[i]);}
 const h={};for(const x of nc)h[Math.min(x,4)]=(h[Math.min(x,4)]??0)+1;
 console.log(n.padEnd(34),String(A.length).padStart(3),f(q(A,.5)),'/',f(q(A,.9)),' ',f(q(T,.5)),'/',f(q(T,.9)),' ',f(nt/A.length*100,5),'   ',f(q(sm,.5)),'   ',f(q(md,.5)),'/',f(q(md,.9)),'   ',f(q(dt,.5)),'/',f(q(dt,.9)),'  ',f(q(kw,.5)),' ',f(q(kt,.5)),'/',f(q(kt,.9)),'  ',JSON.stringify(h),' ',Object.entries(kinds).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+'×'+v).join('  '));}

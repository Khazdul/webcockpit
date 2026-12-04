import fs from 'node:fs';import {R,load,q,f,sends,rect} from './r2lib.mjs';
// Rule A: first commit at/after the DOM mark. Rule T: first commit at/after the DOM mark whose damage can hold the text:
//  Firefox: a whole-window damage (0,0,3456,2114) = a main-thread paint (r2keys.mjs); with the weather on a content-area damage cannot be told from a weather frame.
//  Chromium: damage that overlaps the .wc-output rect.
const names=fs.readdirSync(R).filter(x=>x.endsWith('.json')&&/firefox|chromium/.test(x)).map(x=>x.replace('.json','')).sort();
console.log('run'.padEnd(26),'n   A med/p90   T med/p90   firstNotText%  dom med  T-dom med/p90  noT');
for(const n of names){const d=load(n);const ff=d.mode==='firefox';const p=d.marks.pane;const out=[p[0]*p[4],p[1]*p[4],p[2]*p[4],p[3]*p[4]];
 const holds=(c)=>c[2].some(s=>{const [x,y,w,h]=rect(s,p[4]);return ff?(x===0&&y===0&&w>=3000):(x<out[0]+out[2]-20);});
 const A=[],T=[],dm=[],td=[];let nt=0,noT=0;const ss=sends(d).slice(1);
 for(const s of ss){const cs=s.cs.filter(c=>c[0]>=s.dom);if(!cs.length)continue;A.push(cs[0][0]-s.t);dm.push(s.dom-s.t);if(!holds(cs[0]))nt++;const t=cs.find(holds);if(t){T.push(t[0]-s.t);td.push(t[0]-s.dom);}else noT++;}
 console.log(n.padEnd(26),String(A.length).padStart(3),f(q(A,.5)),'/',f(q(A,.9)),' ',f(q(T,.5)),'/',f(q(T,.9)),'  ',f(nt/A.length*100,6),'    ',f(q(dm,.5)),'  ',f(q(td,.5)),'/',f(q(td,.9)),'  ',noT);}

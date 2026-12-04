import {load,q,f,sends} from './r2lib.mjs';
// 1. After Enter (the echo: a main-thread paint, no map): first commit of any kind and first whole-window commit.
for(const n of ['J1_cmd_firefox0','V_cmd_firefox0P','VQ_quiet_cmd_firefox0P','J1_cmd_firefox','VQ_quiet_cmd_firefoxP']){const d=load(n);const main=d.all.filter(c=>c[1]===d.main);const a=[],w=[];
 for(let i=1;i<d.sends.length;i++){const e=d.enter[i];const cs=main.filter(c=>c[0]>=e&&c[0]<d.sends[i]);if(cs[0])a.push(cs[0][0]-e);const ww=cs.find(c=>c[2].some(s=>s.startsWith('0,0,')));if(ww)w.push(ww[0]-e);}
 console.log(n.padEnd(24),`Enter -> first commit med ${f(q(a,.5))} p90 ${f(q(a,.9))} | Enter -> first whole-window commit n ${w.length} med ${f(q(w,.5))} p90 ${f(q(w,.9))}`);}
// 2. tt++ sawtooth
for(const D of [36,38,40,42,44,46,48,50]){const d=load(`T_fixed${D}_kitty`);const v=sends(d).slice(1).map(s=>s.cs[0]?.[0]-s.t).filter(Number.isFinite);const lo=v.filter(x=>x<7.5).length;
 const pred=(per,off)=>1.6+(per-((D+off)%per));console.log(`fixed ${D}: med ${f(q(v,.5))} p10 ${f(q(v,.1))} p90 ${f(q(v,.9))}  model(10.24,+0.4) ${f(pred(10.24,0.4))}  model(10.15,+0.9) ${f(pred(10.15,0.9))}`);}
for(const n of ['J1_cmd_kitty','J2_cmd_kitty','U_unprompted_kitty','C_cost_kitty']){const d=load(n);const v=sends(d).slice(1).map(s=>s.cs[0]?.[0]-s.t).filter(Number.isFinite);const h=Array(8).fill(0);for(const x of v)h[Math.min(7,Math.floor(x/2))]++;console.log(n.padEnd(20),`med ${f(q(v,.5))} p90 ${f(q(v,.9))} p99 ${f(q(v,.99))} max ${f(Math.max(...v))}  >12ms ${(v.filter(x=>x>12).length/v.length*100).toFixed(0)}%  hist2ms ${h.join(' ')}`);}
// 3. pause: last 10 sends
for(const c of ['kitty','mudlet','firefox','firefox0','chromium']){const d=load('P_pause_'+c);const ss=sends(d);const last=ss.slice(-10);
 console.log(c.padEnd(9),'after 20 s quiet (rule A):',last.map(s=>{const cs=d.marks?s.cs.filter(x=>x[0]>=s.dom):s.cs;return cs[0]?(cs[0][0]-s.t).toFixed(0):'-';}).join(' '), d.marks?' send->dom: '+last.map(s=>(s.dom-s.t).toFixed(0)).join(' '):'');}

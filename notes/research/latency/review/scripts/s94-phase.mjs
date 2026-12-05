// node phase.mjs <dump.json>: are the text commits on a fixed grid (the screen's refresh)? Scans the period for the tightest phase.
import fs from 'node:fs';
const d=JSON.parse(fs.readFileSync(process.argv[2]));
const first=[];d.sends.forEach((t,i)=>{if(!i)return;const c=d.all.find(c=>c[1]===d.main&&c[0]>=t+2&&c[0]<t+60);if(c)first.push([t,c[0]])});
let best=[0,0];const R0=1000/Number(process.argv[3]||60);for(let P=R0*0.985;P<=R0*1.015;P+=R0*0.00002){let sx=0,sy=0;for(const [,c] of first){const a=2*Math.PI*(c%P)/P;sx+=Math.cos(a);sy+=Math.sin(a)}const r=Math.hypot(sx,sy)/first.length;if(r>best[1])best=[P,r]}
console.log(process.argv[2].split('/').pop(),'n',first.length,'best period',best[0].toFixed(3),'ms  concentration',best[1].toFixed(2),'(1 = every commit on the grid, ~0.1 = none)');
if(best[1]>0.5){const P=best[0];// latency against where in the period the reply arrived
 const ph0=first.map(([,c])=>c%P).sort((a,b)=>a-b)[Math.floor(first.length/2)];
 const rows=first.map(([t,c])=>[((t-ph0)%P+P)%P,c-t]).sort((a,b)=>a[0]-b[0]);const q=Math.floor(rows.length/4);
 for(let k=0;k<4;k++){const s=rows.slice(k*q,(k+1)*q);console.log(`  arrived ${s[0][0].toFixed(1)}-${s[s.length-1][0].toFixed(1)} ms after a grid point: median latency ${s.map(x=>x[1]).sort((a,b)=>a-b)[Math.floor(s.length/2)].toFixed(1)}`)}}

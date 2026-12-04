import {files,load,q,fmt} from './lib.mjs';
for(const f of files().filter(f=>/firefox|chromium/.test(f))){const d=load(f);const c=d.commits;const t0=d.sends[0],t1=d.sends[d.sends.length-1]+500;
 const per=new Map();for(const x of c){const s=Math.floor((x-t0)/1000);per.set(s,(per.get(s)??0)+1);}
 const run=[],idle=[];const last=Math.floor((c[c.length-1]-t0)/1000);for(let s=0;s<=last;s++){const n=per.get(s)??0;(s*1000<t1-t0?run:idle).push(n);}
 const st=(v)=>v.length?`med ${String(q(v,.5).toFixed(0)).padStart(3)} p90 ${String(q(v,.9).toFixed(0)).padStart(3)} max ${String(Math.max(...v)).padStart(4)} >65/s: ${v.filter(x=>x>65).length}/${v.length}s`:'-';
 console.log(f.replace('.json','').padEnd(28),'commits/s during sends:',st(run),'| idle:',st(idle));
 if(/E_quiet.*firefox0/.test(f)) console.log('    idle per second: '+idle.join(' '));
}

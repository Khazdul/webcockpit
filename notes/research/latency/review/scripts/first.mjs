import {files,load,q,analyse,fmt} from './lib.mjs';
const by={};
for(const f of files()){const d=load(f);const a=analyse(d);const x=a[0];const cl=f.replace(/.*_(\w+)\.json/,'$1');const loop=/cmd/.test(f);
 const v=x.first-x.t;const rest=a.slice(1).filter(y=>y.first!==undefined).map(y=>y.first-y.t);
 (by[cl]??=[]).push(`${v.toFixed(0)}${loop?'k':'u'}(${q(rest,.5).toFixed(0)})`);}
for(const [k,v] of Object.entries(by))console.log(k.padEnd(10),'first send after the 17 s warm-up, ms (k = after a key, u = unprompted; in brackets the median of the rest):',v.join('  '));

// node tab.mjs <r7 txt> : one line per run: name, S2 median/p90, domOut, watts, client CPU, awake state
import fs from 'node:fs';
const rows=[];let cur=null;
for(const l of fs.readFileSync(process.argv[2],'utf8').split('\n')){
  if(/^[Mm]\d+[a-z]?_/.test(l)){cur={name:l.trim()};rows.push(cur);continue}
  if(!cur)continue;let m;
  if((m=l.match(/^\s+S2\s+([\d.]+) \/\s*([\d.]+).*?(?:domOut\s+([\d.]+))?$/)))Object.assign(cur,{med:+m[1],p90:+m[2],dom:m[3]});
  if((m=l.match(/package\s+([\d.]+) W\s+client CPU\s+([\d.]+) %.*pictures\s+([\d.]+)/)))Object.assign(cur,{w:m[1],cpu:m[2],pic:m[3]});
  if((m=l.match(/"awake":(\{.*?\}),"crossOriginIsolated/)))cur.awake=m[1].replace(/"variant":\{[^}]*\},?/,'').slice(0,110);
  if((m=l.match(/"awake":\{"running":\[([^\]]*)\]/)))cur.running=m[1];
  if(/INVALID/.test(l))cur.inv=1;
}
const g={};
for(const r of rows){const m=r.name.match(/^([Mm]\w+?)_r(\d)_(.*)$/);const k=m?m[3]:r.name;(g[k]??=[]).push(r)}
for(const k of Object.keys(g).sort())console.log(k.padEnd(34),g[k].map(r=>`${r.med?.toFixed(1)} / ${r.p90?.toFixed(1)} dom ${r.dom??'-'} ${r.w} W cpu ${r.cpu}%${r.inv?' INVALID':''} [${r.running??''}]`).join('  |  '));

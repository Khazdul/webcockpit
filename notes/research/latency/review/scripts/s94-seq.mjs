// node seq.mjs <dump.json>: per send, the commits within 45 ms after it: ms after the send and the damage kind (W whole window, C content area, o other); and the DOM mark.
import fs from 'node:fs';
const d=JSON.parse(fs.readFileSync(process.argv[2]));const off=d.marks.msg.length-d.sends.length;
const kind=(c)=>c[2].map(s=>{const [x,y,w,h]=s.split(',').map(Number);return x===0&&y===0&&w>=3000?'W':(w>=3000?'C':`o(${s})`)}).join('+');
const pat={};const rows=[];
d.sends.forEach((t,i)=>{if(!i)return;const cs=d.all.filter(c=>c[0]>=t&&c[0]<t+45);const dom=(d.marks.domOut?.[i+off]??NaN)-t;const p=cs.map(kind).join(' ');pat[p]=(pat[p]||0)+1;rows.push(`dom ${dom.toFixed(1)}  `+cs.map(c=>`${(c[0]-t).toFixed(1)}${kind(c)}`).join('  '))});
console.log(rows.slice(5,17).join('\n'));console.log(pat);
const med=a=>{a=a.filter(Number.isFinite).sort((x,y)=>x-y);return a.length?a[Math.floor(a.length/2)].toFixed(1):'-'};
for(const k of ['W','C']){const first=[];d.sends.forEach((t,i)=>{if(!i)return;const c=d.all.find(c=>c[0]>=t&&c[0]<t+45&&kind(c)===k);first.push(c?c[0]-t:NaN)});console.log('first',k,'median',med(first),'n',first.filter(Number.isFinite).length)}

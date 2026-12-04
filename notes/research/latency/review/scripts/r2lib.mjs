import fs from 'node:fs';
export const R='/tmp/claude-1000/s/233577194273/scratchpad/r2/';
export const load=(n)=>JSON.parse(fs.readFileSync(R+n+'.json','utf8'));
export const q=(a,p)=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y);const h=(s.length-1)*p;const lo=Math.floor(h),hi=Math.ceil(h);return s[lo]+(s[hi]-s[lo])*(h-lo);};
export const f=(x,w=5)=>(Number.isFinite(x)?x.toFixed(1):'-').padStart(w);
// rect "x,y,w,h" (optionally s: prefix = surface coords) -> buffer px
export const rect=(s,dpr=2)=>{const sc=s.startsWith('s:');const [x,y,w,h]=s.replace('s:','').split(',').map(Number);return sc?[x*dpr,y*dpr,w*dpr,h*dpr]:[x,y,w,h];};
// per send: msg, dom (index pairing), commits of main surface after send until next send, with rects
export function sends(d){const off=d.marks?d.marks.msg.length-d.sends.length:0;const main=d.all.filter(c=>c[1]===d.main);let ci=0;
 return d.sends.map((t,i)=>{const until=d.sends[i+1]??t+600;const msg=d.marks?d.marks.msg[i+off]-d.midnight:undefined,dom=d.marks?d.marks.dom[i+off]-d.midnight:undefined;
  while(ci<main.length&&main[ci][0]<t)ci++;const cs=[];for(let j=ci;j<main.length&&main[j][0]<until;j++)cs.push(main[j]);
  return {i,t,msg,dom,cs,until,prev:ci>0?main[ci-1]:null};});}

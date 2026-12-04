import fs from 'node:fs';
export const S='/tmp/claude-1000/s/233577194273/scratchpad';
export const files=()=>fs.readdirSync(S).filter(f=>/^(rep|mud)-.*json$/.test(f)).sort();
export const load=(f)=>JSON.parse(fs.readFileSync(S+'/'+f,'utf8'));
// authors' quantile
export const qa=(a,p)=>a.length?[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.floor(a.length*p))]:NaN;
// linear interpolated quantile
export const q=(a,p)=>{if(!a.length)return NaN;const s=[...a].sort((x,y)=>x-y);const h=(s.length-1)*p;const lo=Math.floor(h),hi=Math.ceil(h);return s[lo]+(s[hi]-s[lo])*(h-lo);};
let seed=12345;export const rnd=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
export function boot(a,stat,B=2000,block=1){const n=a.length;const r=[];for(let b=0;b<B;b++){const s=[];while(s.length<n){const i=Math.floor(rnd()*n);for(let j=0;j<block&&s.length<n;j++)s.push(a[(i+j)%n]);}r.push(stat(s));}r.sort((x,y)=>x-y);return [r[Math.floor(B*0.025)],r[Math.floor(B*0.975)]];}
// per-send analysis replicating the authors
export function analyse(d){const {sends,commits:ct,dones,marks,midnight}=d;const end=sends[sends.length-1]+ (600);const out=[];let ci=0;
 const pick=(a,t,until)=>a?.map(x=>x-midnight).find(x=>x>=t&&x<until);
 const msgs=marks?.msg.map(x=>x-midnight), doms=marks?.dom.map(x=>x-midnight);
 for(let i=0;i<sends.length;i++){const t=sends[i];const until=sends[i+1]??end;let from=t;let msg,dom;
  if(marks){msg=msgs.find(x=>x>=t&&x<until);dom=doms.find(x=>x>=t&&x<until);if(dom!==undefined)from=dom;}
  while(ci<ct.length&&ct[ci]<from)ci++;
  const after=[];for(let j=ci;j<ct.length&&ct[j]<until;j++)after.push(ct[j]);
  // previous commit before 'from'
  const prev=ci>0?ct[ci-1]:NaN;
  // commits between send and from
  out.push({i,t,msg,dom,from,after,prev,first:after[0],until});}
 return out;}
export const fmt=(x,w=6,p=1)=>(Number.isFinite(x)?x.toFixed(p):'  -').padStart(w);

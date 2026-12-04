import {load,q,f,sends} from './r2lib.mjs';
for(const n of ['U_unprompted_mudlet','J1_cmd_mudlet','U_unprompted_kitty']){const d=load(n);const pat={};const big=[],firstBig=[];
 for(const s of sends(d).slice(1)){const cs=s.cs.filter(c=>c[0]<s.t+45);const k=cs.map(c=>{const a=c[2].map(r=>r.replace('s:','').split(',').map(Number)).reduce((m,r)=>m+r[2]*r[3],0);return (a>200000?'BIG':a>0?'small':'none')+'@'+Math.round((c[0]-s.t)/5)*5;}).join(' | ');pat[k]=(pat[k]??0)+1;
  const b=cs.find(c=>c[2].map(r=>r.replace('s:','').split(',').map(Number)).reduce((m,r)=>m+r[2]*r[3],0)>200000);if(b)big.push(b[0]-s.t);}
 console.log(n,'first commit with large damage: n',big.length,'med',f(q(big,.5)),'p90',f(q(big,.9)));for(const [k,v] of Object.entries(pat).sort((a,b)=>b[1]-a[1]).slice(0,5))console.log('   ',v,k);
 console.log('   sample rects',JSON.stringify(sends(d)[5].cs.slice(0,3).map(c=>c[2])).slice(0,400));}

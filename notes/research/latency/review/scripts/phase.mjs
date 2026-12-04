import {files,load,q,analyse,fmt} from './lib.mjs';
// phase of each first commit relative to the latest frame-callback 'done' (the compositor's frame tick as the client sees it)
for(const f of files().filter(f=>/firefox\.|chromium/.test(f))){const d=load(f);const a=analyse(d).filter(x=>x.first!==undefined);
 const dn=d.dones;let j=0;const ph=[],gapd=[];
 // done intervals in the send window
 const t0=d.sends[0],t1=d.sends[d.sends.length-1];const iv=[];for(let i=1;i<dn.length;i++)if(dn[i]>t0&&dn[i]<t1)iv.push(dn[i]-dn[i-1]);
 for(const x of a){while(j<dn.length&&dn[j]<=x.first)j++;if(j===0)continue;const p=x.first-dn[j-1];if(p<40){ph.push(p);} if(j<dn.length)gapd.push(dn[j]-x.first);}
 const h=Array(9).fill(0);for(const p of ph)h[Math.min(8,Math.floor(p/2))]++;
 console.log(f.replace('.json','').padEnd(28),`done interval med ${fmt(q(iv,.5),5)} p10 ${fmt(q(iv,.1),5)} p90 ${fmt(q(iv,.9),5)} | commit phase after last done (2 ms bins 0..16+): ${h.join(' ')} | commit->next done med ${fmt(q(gapd,.5),5)} p10 ${fmt(q(gapd,.1),5)} p90 ${fmt(q(gapd,.9),5)}`);
}

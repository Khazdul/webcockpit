import {files,load,q,analyse,fmt} from './lib.mjs';
for(const f of files().filter(f=>/firefox|chromium/.test(f))){const d=load(f);const m=d.marks.msg.map(x=>x-d.midnight),dm=d.marks.dom.map(x=>x-d.midnight);const s=d.sends;
 // true pairing by index: the page saw 7 messages before the first measured send (login). offset = msg.length - sends.length
 const off=m.length-s.length;const lat=s.map((t,i)=>m[i+off]-t);const dl=s.map((t,i)=>dm[i+off]-t);
 const bad=lat.map((x,i)=>[i,x,dl[i]]).filter(x=>x[1]>20||x[1]<0||!Number.isFinite(x[2])||x[2]>40);
 console.log(f.replace('.json','').padEnd(28),`index pairing: send->msg med ${fmt(q(lat,.5),5)} max ${fmt(Math.max(...lat),7)} | send->dom max ${fmt(Math.max(...dl.filter(Number.isFinite)),7)} NaN dom ${dl.filter(x=>!Number.isFinite(x)).length} | odd: ${bad.map(x=>`#${x[0]} msg+${x[1].toFixed(0)} dom+${Number.isFinite(x[2])?x[2].toFixed(0):'NaN'}`).join(', ')}`);
 if(bad.length){for(const [i] of bad.slice(0,6)){const t=s[i];const cs=d.commits.filter(c=>c>t-50&&c<t+800).map(c=>(c-t).toFixed(0));console.log(`     #${i}: next send at +${((s[i+1]??NaN)-t).toFixed(0)}; commits rel. send: ${cs.join(' ')}`);}}
}

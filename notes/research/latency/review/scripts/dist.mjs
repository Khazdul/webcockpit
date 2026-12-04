import {files,load,q,analyse,fmt} from './lib.mjs';
const pat=new RegExp(process.argv[2]??'.');const bw=Number(process.argv[3]??2);
for(const f of files().filter(f=>pat.test(f))){const d=load(f);const a=analyse(d);const v=a.filter(x=>x.first!==undefined).map(x=>x.first-x.t);
 const h={};for(const x of v){const b=Math.min(Math.floor(x/bw),Math.floor(40/bw));h[b]=(h[b]??0)+1;}
 console.log('\n'+f);
 console.log(' hist('+bw+'ms): '+Array.from({length:Math.floor(40/bw)+1},(_,b)=>`${b*bw}:${h[b]??0}`).join(' '));
 // rolling median blocks of 25
 const blocks=[];for(let i=0;i<v.length;i+=25)blocks.push(q(v.slice(i,i+25),.5).toFixed(1));
 console.log(' median per 25 sends: '+blocks.join(' '));
 // time since previous commit before 'from'
 const pv=a.filter(x=>x.first!==undefined).map(x=>x.from-x.prev);
 console.log(' from - prev commit: p10 '+fmt(q(pv,.1))+' med '+fmt(q(pv,.5))+' p90 '+fmt(q(pv,.9)));
 if(d.marks){const dc=a.filter(x=>x.first!==undefined&&x.dom!==undefined).map(x=>x.first-x.dom);
  const fr=(t)=>(dc.filter(x=>x<t).length/dc.length*100).toFixed(1)+'%';
  console.log(' dom->commit: <0.5 '+fr(.5)+' <1 '+fr(1)+' <2 '+fr(2)+' <3 '+fr(3)+'  med '+fmt(q(dc,.5)));
  const hh={};for(const x of dc){const b=Math.min(Math.floor(x/bw),Math.floor(40/bw));hh[b]=(hh[b]??0)+1;}
  console.log(' dom->commit hist: '+Array.from({length:Math.floor(40/bw)+1},(_,b)=>`${b*bw}:${hh[b]??0}`).join(' '));
  // second commit after dom
  const s2=a.filter(x=>x.after.length>1).map(x=>x.after[1]-x.t);console.log(' send->2nd commit after dom: med '+fmt(q(s2,.5))+' p90 '+fmt(q(s2,.9)));
  const nodom=a.filter(x=>x.dom===undefined).length, nomsg=a.filter(x=>x.msg===undefined).length;console.log(' sends without dom mark '+nodom+' without msg '+nomsg);
  const md=a.filter(x=>x.dom!==undefined&&x.msg!==undefined).map(x=>x.dom-x.msg);const sm=a.filter(x=>x.msg!==undefined).map(x=>x.msg-x.t);
  console.log(' send->msg: p10 '+fmt(q(sm,.1))+' med '+fmt(q(sm,.5))+' p90 '+fmt(q(sm,.9))+' max '+fmt(Math.max(...sm))+'   msg->dom: min '+fmt(Math.min(...md))+' p10 '+fmt(q(md,.1))+' med '+fmt(q(md,.5))+' p90 '+fmt(q(md,.9))+' max '+fmt(Math.max(...md))+'  frac<0.3ms '+(md.filter(x=>x<.3).length/md.length).toFixed(2));
 }
}

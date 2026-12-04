import {files,load,q,analyse,fmt} from './lib.mjs';
// offsets of 1st, 2nd, 3rd commit after send (native clients) and commit->done
for(const f of files().filter(f=>/kitty|tmux|mudlet/.test(f))){const d=load(f);const a=analyse(d);
 const loop=/cmd/.test(f);
 const k=(n)=>a.filter(x=>x.after.length>n&&x.after[n]-x.t<200).map(x=>x.after[n]-x.t);
 const s=(v)=>`n ${String(v.length).padStart(3)} p10 ${fmt(q(v,.1),5)} med ${fmt(q(v,.5),5)} p90 ${fmt(q(v,.9),5)}`;
 // commit -> first done after it
 let di=0;const cd=[];for(const x of a){if(x.first===undefined)continue;while(di<d.dones.length&&d.dones[di]<x.first)di++;if(di<d.dones.length)cd.push(d.dones[di]-x.first);}
 console.log(f.replace('.json','').padEnd(26),'c1',s(k(0)),'| c2',s(k(1)),'| c3',s(k(2)),'| commit->done',s(cd));
 const big=a.filter(x=>x.first-x.t>20).map(x=>`#${x.i}:${(x.first-x.t).toFixed(0)}`);console.log('    >20ms: '+big.join(' '));
}

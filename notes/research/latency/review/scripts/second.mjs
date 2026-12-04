import {files,load,q,analyse,fmt} from './lib.mjs';
const pat=new RegExp(process.argv[2]??'firefox|chromium');
for(const f of files().filter(f=>pat.test(f))){const d=load(f);const a=analyse(d).filter(x=>x.first!==undefined&&x.dom!==undefined);
 // classify by dom->first commit: early (<3ms) vs rest; for each, gap to next commit and number of commits within 45 ms of dom
 const g=(sel)=>{const s=a.filter(sel);const n45=s.map(x=>x.after.filter(c=>c-x.dom<45).length);const gap=s.filter(x=>x.after.length>1).map(x=>x.after[1]-x.after[0]);
  const h={};for(const n of n45)h[Math.min(n,6)]=(h[Math.min(n,6)]??0)+1;return `n ${String(s.length).padStart(3)} commits<45ms {${Object.entries(h).map(([k,v])=>k+':'+v).join(' ')}} gap1->2 p10 ${fmt(q(gap,.1),5)} med ${fmt(q(gap,.5),5)} p90 ${fmt(q(gap,.9),6)}`;};
 console.log(f.replace('.json','').padEnd(30));
 console.log('   dom->c <3ms : '+g(x=>x.first-x.dom<3));
 console.log('   3..9 ms     : '+g(x=>x.first-x.dom>=3&&x.first-x.dom<9));
 console.log('   >=9 ms      : '+g(x=>x.first-x.dom>=9));
 // background state: commits in the 150 ms before send
 const busy=(x)=>d.commits.filter(c=>c<x.t&&c>x.t-150).length;
 const lo=a.filter(x=>busy(x)<=3).map(x=>x.first-x.t),hi=a.filter(x=>busy(x)>3).map(x=>x.first-x.t);
 console.log(`   by page activity 150 ms before send: quiet(<=3 commits) n ${lo.length} med ${fmt(q(lo,.5))} p90 ${fmt(q(lo,.9))} | animating n ${hi.length} med ${fmt(q(hi,.5))} p90 ${fmt(q(hi,.9))}`);
}

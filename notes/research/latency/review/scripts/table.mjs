import {files,load,q,qa,boot,analyse,fmt} from './lib.mjs';
console.log('run'.padEnd(34),'n   med [95% CI]          p90 [95% CI]          p99    max    authMed authP90  half1 half2 med');
for(const f of files()){const d=load(f);const a=analyse(d);const v=a.filter(x=>x.first!==undefined).map(x=>x.first-x.t);
 const m=q(v,.5),p9=q(v,.9);const cm=boot(v,s=>q(s,.5)),c9=boot(v,s=>q(s,.9));
 const h1=v.slice(0,v.length>>1),h2=v.slice(v.length>>1);
 console.log(f.replace(/\.json/,'').padEnd(34),String(v.length).padStart(3),fmt(m),`[${fmt(cm[0],5)},${fmt(cm[1],5)}]`,fmt(p9),`[${fmt(c9[0],5)},${fmt(c9[1],5)}]`,fmt(q(v,.99)),fmt(Math.max(...v)),fmt(qa(v,.5)),fmt(qa(v,.9)),fmt(q(h1,.5)),fmt(q(h2,.5)));}

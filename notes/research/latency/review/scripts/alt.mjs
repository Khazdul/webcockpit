import {files,load,q,boot,analyse,fmt} from './lib.mjs';
// Estimators: A = authors (first commit >= dom). B = first commit >= dom+2.5 ms (a commit sooner than the fastest clean pipeline cannot hold the text).
// C = first commit >= dom+3.5. Block bootstrap (blocks of 20 consecutive sends) for CIs.
const est=(d,floor)=>analyse(d).map(x=>{const base=x.dom??x.t;const c=x.after.find(c=>c>=base+ (x.dom!==undefined?floor:0));return c===undefined?NaN:c-x.t;}).filter(Number.isFinite);
const S=(v)=>{const m=q(v,.5),p=q(v,.9);const cm=boot(v,s=>q(s,.5),1500,20),cp=boot(v,s=>q(s,.9),1500,20);return `${fmt(m,5)} [${fmt(cm[0],4)},${fmt(cm[1],4)}] /${fmt(p,5)} [${fmt(cp[0],4)},${fmt(cp[1],4)}] p99 ${fmt(q(v,.99),5)}`;};
console.log('run'.padEnd(30),'A authors: med [CI] / p90 [CI] p99'.padEnd(52),'| B floor 2.5 ms'.padEnd(52),'| C floor 3.5 ms (med/p90)');
for(const f of files()){const d=load(f);const A=est(d,0);
 if(!d.marks){console.log(f.replace('.json','').padEnd(30),S(A));continue;}
 const B=est(d,2.5),C=est(d,3.5);
 console.log(f.replace('.json','').padEnd(30),S(A),'|',S(B),'|',fmt(q(C,.5),5),'/',fmt(q(C,.9),5),' n',B.length);}

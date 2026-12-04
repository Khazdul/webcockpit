import {files,load,q,boot,analyse,fmt,rnd} from './lib.mjs';
const est=(f,floor=0,skip=1)=>{const d=load(f);return analyse(d).slice(skip).map(x=>{const base=x.dom??x.t;const c=x.after.find(c=>c>=base+(x.dom!==undefined?floor:0));return c===undefined?NaN:c-x.t;}).filter(Number.isFinite);};
const G={
 'kitty unprompted (B,M)':['rep-B_unprompted_kitty.json','mud-M_unprompted_kitty.json'],
 'kitty stream100':['rep-D_stream100_kitty.json'],
 'kitty cmd40 (5 runs)':['rep-A1_cmd40_kitty.json','rep-A2_cmd40_kitty.json','rep-A3_cmd40_kitty.json','mud-M1_cmd40_kitty.json','mud-M2_cmd40_kitty.json'],
 'kitty cmd150':['rep-C_cmd150_kitty.json'],
 'mudlet unprompted':['mud-M_unprompted_mudlet.json'],'mudlet stream100':['mud-M_stream100_mudlet.json'],'mudlet cmd40 (2)':['mud-M1_cmd40_mudlet.json','mud-M2_cmd40_mudlet.json'],'mudlet cmd150':['mud-M_cmd150_mudlet.json'],
 'firefox0 unprompted':['rep-B_unprompted_firefox0.json'],'firefox0 stream100':['rep-D_stream100_firefox0.json'],'firefox0 cmd40 (2)':['rep-A1_cmd40_firefox0.json','rep-A2_cmd40_firefox0.json'],'firefox0 cmd150':['rep-C_cmd150_firefox0.json'],'firefox0 quiet cmd40':['rep-E_quiet_cmd40_firefox0.json'],
 'firefox unprompted':['rep-B_unprompted_firefox.json'],'firefox stream100':['rep-D_stream100_firefox.json'],'firefox cmd40 (2)':['rep-A1_cmd40_firefox.json','rep-A2_cmd40_firefox.json'],'firefox cmd150':['rep-C_cmd150_firefox.json'],'firefox quiet cmd40':['rep-E_quiet_cmd40_firefox.json'],
 'chromium unprompted':['rep-B_unprompted_chromium.json'],'chromium stream100':['rep-D_stream100_chromium.json'],'chromium cmd40 (2)':['rep-A1_cmd40_chromium.json','rep-A2_cmd40_chromium.json'],'chromium cmd150':['rep-C_cmd150_chromium.json'],'chromium quiet cmd40':['rep-E_quiet_cmd40_chromium.json'],
 'chromiumF cmd40 (2)':['rep-A1_cmd40_chromiumF.json','rep-A2_cmd40_chromiumF.json'],
};
// block bootstrap over concatenated runs (blocks of 20 within the concatenation)
const ci=(v,p)=>boot(v,s=>q(s,p),1500,20);
const cell=(v)=>{const a=ci(v,.5),b=ci(v,.9),c=ci(v,.99);return `${fmt(q(v,.5),5)} [${fmt(a[0],4)},${fmt(a[1],4)}] | ${fmt(q(v,.9),5)} [${fmt(b[0],4)},${fmt(b[1],4)}] | ${fmt(q(v,.99),5)} [${fmt(c[0],4)},${fmt(c[1],4)}] | ${fmt(Math.max(...v),5)}`;};
console.log('condition'.padEnd(26),'n    A: med [95%] | p90 [95%] | p99 [95%] | max'.padEnd(72),' || B (floor 2.5): same');
const R={};
for(const [k,fs] of Object.entries(G)){const A=fs.flatMap(f=>est(f,0));const B=fs.flatMap(f=>est(f,2.5));R[k]={A,B};
 const br=/firefox|chromium/.test(k);console.log(k.padEnd(26),String(A.length).padStart(4),cell(A),br?' || '+cell(B):'');}
// differences of medians / p90 between conditions, block bootstrap independent resampling
const diff=(x,y,p)=>{const r=[];for(let b=0;b<1500;b++){const rs=(a)=>{const n=a.length,s=[];while(s.length<n){const i=Math.floor(rnd()*n);for(let j=0;j<20&&s.length<n;j++)s.push(a[(i+j)%n]);}return s;};r.push(q(rs(x),p)-q(rs(y),p));}r.sort((a,b)=>a-b);return `${fmt(q(x,p)-q(y,p),5)} [${fmt(r[37],5)},${fmt(r[1462],5)}]`;};
console.log('\nDifferences (first minus second): median diff [95%], p90 diff [95%]');
const D=[['firefox0 unprompted','kitty unprompted (B,M)','A'],['mudlet unprompted','kitty unprompted (B,M)','A'],['firefox0 unprompted','mudlet unprompted','A'],['firefox0 stream100','kitty stream100','A'],['mudlet stream100','kitty stream100','A'],['firefox0 stream100','mudlet stream100','A'],
 ['firefox0 cmd40 (2)','mudlet cmd40 (2)','A'],['firefox0 cmd150','mudlet cmd150','A'],
 ['firefox unprompted','firefox0 unprompted','A'],['firefox unprompted','firefox0 unprompted','B'],['firefox cmd40 (2)','firefox0 cmd40 (2)','A'],['firefox cmd40 (2)','firefox0 cmd40 (2)','B'],
 ['firefox cmd40 (2)','chromium cmd40 (2)','A'],['firefox cmd40 (2)','chromium cmd40 (2)','B'],['firefox unprompted','chromium unprompted','A'],['firefox unprompted','chromium unprompted','B'],
 ['chromium cmd40 (2)','chromiumF cmd40 (2)','A'],['chromium cmd40 (2)','chromiumF cmd40 (2)','B'],
 ['firefox cmd40 (2)','firefox quiet cmd40','A'],['firefox cmd40 (2)','firefox quiet cmd40','B'],['chromium cmd40 (2)','chromium quiet cmd40','A'],['chromium cmd40 (2)','chromium quiet cmd40','B']];
for(const [x,y,e] of D){const X=R[x][/firefox|chromium/.test(x)?e:'A'],Y=R[y][/firefox|chromium/.test(y)?e:'A'];console.log(`${(x+' - '+y).padEnd(52)} est ${e}: med ${diff(X,Y,.5)}  p90 ${diff(X,Y,.9)}`);}

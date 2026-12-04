import {files,load,q,analyse,fmt} from './lib.mjs';
// Is there a free-running tick in the client? Rayleigh statistic of consecutive first-commit differences modulo P.
for(const f of files().filter(f=>/(unprompted|stream100)_(kitty|mudlet|firefox0)/.test(f))){const d=load(f);const a=analyse(d).filter(x=>x.first!==undefined).slice(1);
 const c=a.map(x=>x.first), s=a.map(x=>x.t);
 const ray=(v,P)=>{let re=0,im=0,n=0;for(let i=1;i<v.length;i++){const dt=v[i]-v[i-1];if(dt>700)continue;const ph=2*Math.PI*dt/P;re+=Math.cos(ph);im+=Math.sin(ph);n++;}return Math.hypot(re,im)/n;};
 let best=[0,0];const row=[];for(let P=5;P<=20.0001;P+=0.002){const r=ray(c,P);if(r>best[0])best=[r,P];}
 let bs=[0,0];for(let P=5;P<=20.0001;P+=0.002){const r=ray(s,P);if(r>bs[0])bs=[r,P];}
 console.log(f.replace('.json','').padEnd(28),`commit diffs: best R ${best[0].toFixed(2)} at P ${best[1].toFixed(3)} ms | send diffs (control): best R ${bs[0].toFixed(2)} at ${bs[1].toFixed(3)}  (n ${c.length}; R for noise ~ ${(2/Math.sqrt(c.length)).toFixed(2)})`);
 // top 5 periods for commits
 const all=[];for(let P=5;P<=20.0001;P+=0.002)all.push([ray(c,P),P]);all.sort((x,y)=>y[0]-x[0]);const top=[];for(const [r,P] of all){if(top.every(t=>Math.abs(t[1]-P)>0.05))top.push([r,P]);if(top.length>=5)break;}
 console.log('     top periods: '+top.map(([r,P])=>`${P.toFixed(3)}:${r.toFixed(2)}`).join('  '));
}

import {load,q,f} from './r2lib.mjs';
// What does a main-thread-only paint (the typed 'l' in the input line) look like on the wire?
for(const n of ['VQ_quiet_cmd_firefox0P','VQ_quiet_cmd_firefoxP','VQ_quiet_cmd_chromium']){const d=load(n);const main=d.all.filter(c=>c[1]===d.main);const pat={};const lat=[];
 for(let i=0;i<d.sends.length;i++){const k=d.keys[i*4];const enter=d.keys[i*4+2];// commits between 'l' down and Enter down
  const cs=main.filter(c=>c[0]>=k&&c[0]<enter);const key=`gap l->Enter ${Math.round((enter-k))}ms: `+cs.map(c=>`${c[2].join(';')}@${Math.round(c[0]-k)}`).join(' | ');pat[key]=(pat[key]??0)+1;
  // commits from Enter to send
  }
 console.log(n);for(const [k,v] of Object.entries(pat).sort((a,b)=>b[1]-a[1]).slice(0,5))console.log('   ',v,k);
 const pat2={};for(let i=0;i<d.sends.length;i++){const enter=d.keys[i*4+2];const cs=main.filter(c=>c[0]>=enter&&c[0]<d.sends[i]);const key=cs.map(c=>`${c[2].join(';')}@${Math.round((c[0]-enter)/4)*4}`).join(' | ');pat2[key]=(pat2[key]??0)+1;}
 console.log('  Enter -> send:');for(const [k,v] of Object.entries(pat2).sort((a,b)=>b[1]-a[1]).slice(0,6))console.log('   ',v,k);
}

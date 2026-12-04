import {load,q,f,sends} from './r2lib.mjs';
for(const n of ['V_cmd_firefoxP','V_cmd_firefox0P','VQ_quiet_cmd_firefoxP','VQ_quiet_cmd_firefox0P','VQ_quiet_cmd_chromium','J1_cmd_chromium','U_unprompted_chromium','CQ_cost_quiet_firefox','CQ_cost_quiet_firefox0','U_unprompted_firefox']){
 const d=load(n);console.log(n,'paint marks',d.marks.paint?.length,'pane',JSON.stringify(d.marks.pane),'main',d.main);
 if(d.marks.paint?.length)console.log('   paint sample',JSON.stringify(d.marks.paint.slice(100,104)));
 const ss=sends(d);const pat={};for(const s of ss.slice(1)){const k=s.cs.filter(c=>c[0]>=s.dom&&c[0]<s.dom+45).map(c=>`${c[2].join(';')||'none'}@${Math.round(c[0]-s.dom)}`).map(x=>x.replace(/@(\d+)/,(m,a)=>'@'+(a<3?'<3':a<9?'3-8':a<14?'9-13':a<25?'14-24':'25+'))).join(' | ');pat[k]=(pat[k]??0)+1;}
 for(const [k,v] of Object.entries(pat).sort((a,b)=>b[1]-a[1]).slice(0,7))console.log('   ',String(v).padStart(3),k);
}

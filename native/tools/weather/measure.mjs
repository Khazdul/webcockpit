// steps: how unlike each change between pictures is to the next one (0: even; over about 0.15 is seen as steps), and the largest change against the mean. Night and very still films give higher figures with nothing to see. node measure.mjs <film.mp4 …>
import {execFile} from 'node:child_process';
const W=720,H=450,n=W*H;
const read=(f,vf)=>new Promise(ok=>execFile('ffmpeg',['-loglevel','error','-i',f,'-vf',vf,'-f','rawvideo','-pix_fmt','gray','-'],{encoding:'buffer',maxBuffer:2**31-1},(e,b)=>ok(b)));
await Promise.all(process.argv.slice(2).map(async f=>{
 const b=await read(f,`scale=${W}:${H}:flags=area`),N=Math.floor(b.length/n),d=[];
 for(let i=2;i<N;i+=2){let s=0;for(let k=0;k<n;k++)s+=Math.abs(b[i*n+k]-b[(i-2)*n+k]);d.push(s/n);}
 const mean=d.reduce((a,x)=>a+x,0)/d.length;let j=0;for(let i=1;i<d.length;i++)j+=Math.abs(d[i]-d[i-1]);
 console.log(`${f.padEnd(12)} steps ${(j/d.length/mean).toFixed(3)}  largest/mean ${(Math.max(...d)/mean).toFixed(1)}`);}));

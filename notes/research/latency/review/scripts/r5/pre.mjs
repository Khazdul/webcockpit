// loop runs: commits between the key and the reply, and after the reply; domOut - msg
import { names, load, perSend, q, f, covers } from './lib.mjs';
const [block, filt = ''] = process.argv.slice(2);
for (const n of names(block)) { if (!n.includes(filt)) continue; const d = load(block, n); if (!d.marks || !d.injects?.length) continue;
  const main = d.all.filter((c) => c[1] === d.main); const cov = covers(d);
  let pre = 0, preCov = 0, post = [], k = 0, waits = [], lagS = [];
  const ps = perSend(d);
  for (const s of ps) { const key = d.enter?.[s.i] ?? d.injects[s.i][0]; const a = main.filter((c) => c[0] >= key - 1 && c[0] < s.t); pre += a.length; preCov += a.filter(cov).length; post.push(s.cs.filter((c) => c[0] >= s.dout + 1.5 && c[0] < 60 && c[1]).length); waits.push(s.t - key); const c = s.cs.find((c) => c[0] >= s.dout + 1.5 && c[1]); if (c) lagS.push(c[0] - s.dout); k++; }
  console.log(n.padEnd(62), `key->reply ${f(q(waits, .5))} | commits key..reply per send ${(pre / k).toFixed(2)} (covering output ${(preCov / k).toFixed(2)}) | covering commits after dout per send: ${JSON.stringify(post.reduce((o, x) => (o[x] = (o[x] || 0) + 1, o), {}))} | dout-msg ${f(q(ps.map((s) => s.dout - s.msg), .5))} | commit-dout med ${f(q(lagS, .5))}`);
}

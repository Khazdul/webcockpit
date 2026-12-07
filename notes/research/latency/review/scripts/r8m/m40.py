# r8 (stage 97, M40): idle watts, CPU, pictures and the q verify fields per state.
#   cd ~/.cache/webcockpit-latency/s97 && python3 -I m40.py m40-r1-f0.txt m40-r2-f0.txt m40-r1-ff.txt m40-r2-ff.txt m40b-r1.txt m40b-r2.txt
import re,sys,json,collections
rows=collections.defaultdict(list)
for f in sys.argv[1:]:
    t=open(f).read()
    for part in t.split('\n## ')[1:]:
        lab=part.split('\n')[0]
        st=lab.split()[-2:]
        m=re.search(r'cost idle +(\d+) s: package ([\d.]+) W.*?client CPU ([\d.]+) %  pictures ([\d.]+)',part)
        ms=re.search(r'cost sends +(\d+) s: package ([\d.]+) W.*?client CPU ([\d.]+) %',part)
        ve=re.search(r'verify\(end\)=(\{.*?\})  \{',part) or re.search(r'verify\(end\)=(.*)',part)
        q='-'
        if ve:
            mq=re.search(r'"q":(\{[^}]*\}[^}]*\})',part[part.find('verify(end)'):])
            q=mq.group(1)[:200] if mq else '-'
        rows[' '.join(st)].append((f.split('.')[0], m.group(2) if m else '-', m.group(3) if m else '-', m.group(4) if m else '-', m.group(1) if m else '-', ms.group(2) if ms else '-', q))
for k,v in rows.items():
    print('##',k)
    for r in v: print('  ',r[0],'idleW',r[1],'cpu',r[2],'pics',r[3],'idle_s',r[4],'sendsW',r[5]); print('     q',r[6])

import re,sys
d=[];out=[]
for line in open(sys.argv[1],encoding='latin1'):
    m=re.match(r'\[\s*([\d:.]+)\].*wl_surface#17\.(damage_buffer|commit)\((.*)\)',line)
    if not m: continue
    if m.group(2)=='commit':
        out.append((m.group(1),list(d))); d=[]
    else: d.append(m.group(3).replace(' ',''))
for t,dd in out[60:110]: print(t,' '.join(dd)[:160])

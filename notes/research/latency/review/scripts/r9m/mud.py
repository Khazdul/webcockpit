import json,glob,statistics as st,sys
def q(a,p):
    a=sorted(a); 
    if not a: return float('nan')
    i=(len(a)-1)*p; lo=int(i); hi=min(lo+1,len(a)-1); return a[lo]+(a[hi]-a[lo])*(i-lo)
for f in sorted(glob.glob('/home/ole/.cache/webcockpit-latency/s97/m41-*/*_mmapper.json'))+sorted(glob.glob('/home/ole/.cache/webcockpit-latency/s97/m41-*/*mudlet*direct*.json')):
    d=json.load(open(f)); main=d['main']; s=d['sends']
    al=[c for c in d['all'] if c[1]==main]
    first=[];textf=[];notext=0;blinkfirst=0
    for i,t in enumerate(s):
        nxt=s[i+1] if i+1<len(s) else t+2000
        cs=[c for c in al if t<c[0]<nxt]
        if not cs: continue
        first.append(cs[0][0]-t)
        tx=[c for c in cs if any(b.startswith('0,214,') for b in c[2])] if 'mudlet' in f else cs
        if tx: textf.append(tx[0][0]-t)
        if tx and tx[0] is not cs[0]: blinkfirst+=1
    # drop the first send like the method
    fs=first[1:]; ts=textf[1:]
    print(f.split('/')[-1][:-5].replace('m41-',''), 'n',len(fs),'first med %.2f p90 %.2f'%(q(fs,.5),q(fs,.9)),'text med %.2f p90 %.2f'%(q(ts,.5),q(ts,.9)),'first!=text',blinkfirst, 'reported', '%.2f'%q(d['first'][1:],.5) if d.get('first') else '')

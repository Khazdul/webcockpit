# r10: per run of M42, the state line before it, INVALID/NOTE remarks, Mudlet's text-area damage, commits per send.
import re, glob, os, sys, collections
S = os.path.expanduser('~/.cache/webcockpit-latency/s98')
for f in sorted(glob.glob(S + '/m42-?-r?.txt')):
    cur = None; st = None; profs = collections.Counter(); bats = collections.Counter(); rem = []
    for l in open(f):
        m = re.match(r'# \d\d:\d\d:\d\d locked=(\S+) .*bat=(.*?) profile=(\S+) governor=\S+ epp=(\S+) platform=(\S+)', l)
        if m:
            profs[(m[1], m[3], m[4], m[5])] += 1; bats[m[2]] += 1; continue
        if l.startswith('## '): cur = l[3:].strip(); continue
        if 'INVALID' in l or 'NOTE' in l: rem.append((cur, l.strip()[:120]))
        if cur and 'mudlet' in cur and l.strip().startswith('damage:'):
            ta = re.findall(r'\[0, 214, (\d+), (\d+)\]×(\d+)', l); print('  ', cur, 'text', ta)
        if cur and l.strip().startswith('commits per send'): pass
    print(os.path.basename(f), dict(profs), dict(bats))
    for r in rem: print('   ', r)

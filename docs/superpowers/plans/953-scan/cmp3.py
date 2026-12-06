import json,sys,collections
def load(p):
    d={}
    for l in open(p):
        r=json.loads(l); k=tuple(r.get(x) for x in ('legs','g','a','b','t','T','idx','w')); d[k]=r
    return d
A=load(sys.argv[1]); B=load(sys.argv[2])
c=collections.Counter(); ex=collections.defaultdict(list)
for k,a in A.items():
    b=B[k]
    ea='err' in a or 'throw' in a; eb='err' in b or 'throw' in b
    if 'throw' in b: c['THROW']+=1; ex['THROW'].append((k,b['throw'][:120]))
    if ea and eb: c['both-refused']+=1; continue
    if not ea and eb: c['planned->refused']+=1; ex['p->r'].append(k); continue
    if ea and not eb: c['refused->planned']+=1; continue
    if b['j']<a['j']: c['fewer']+=1; ex['fewer'].append((k,a['j'],b['j']))
    elif b['j']>a['j']: c['more']+=1; ex['more'].append((k,a['j'],b['j']))
    elif a.get('dbl') is not None and b.get('dbl') is not None and b['dbl']<a['dbl']: c['same j, fewer dbl']+=1; ex['fdbl'].append((k,a['dbl'],b['dbl']))
    elif a.get('dbl') is not None and b.get('dbl') is not None and b['dbl']>a['dbl']: c['same j, more dbl']+=1
    if not b['ff'] or b['st']>0: c['BAD']+=1; ex['BAD'].append(k)
    if a==b: c['equal']+=1
print(dict(c))
for n,v in ex.items():
    for x in v[:int(sys.argv[3]) if len(sys.argv)>3 else 4]: print(n,x)

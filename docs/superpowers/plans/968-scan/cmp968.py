import json,sys,collections
OUT={'same','j','j2','re','sk','ff','st','grid','fbL','sdL','err','throw','dbl','stable','dif'}
def load(p):
    d={}
    for l in open(p):
        r=json.loads(l); k=tuple(sorted((x,json.dumps(v)) for x,v in r.items() if x not in OUT)); d[k]=r
    return d
A=load(sys.argv[1]); B=load(sys.argv[2]); n=int(sys.argv[3]) if len(sys.argv)>3 else 3
c=collections.Counter(); ex=collections.defaultdict(list)
c['layouts']=len(A)
for k,a in A.items():
    b=B.get(k)
    if b is None: c['MISSING']+=1; continue
    if 'throw' in b: c['THROW']+=1; ex['THROW'].append(dict(k))
    ea='err' in a; eb='err' in b
    if ea and eb: c['both-refused']+=1; continue
    if ea!=eb: c['refused<->planned '+('p->r' if eb else 'r->p')]+=1; ex['refchange'].append(dict(k)); continue
    if a==b: c['equal']+=1; continue
    tag=[]
    if b['j']>a['j']: tag.append('more j')
    if b['j']<a['j']: tag.append('FEWER j')
    if b['re']!=a['re']: tag.append('re %s'%('up' if b['re']>a['re'] else 'DOWN'))
    if a.get('same')!=b.get('same'): tag.append('table kept->relaid' if a.get('same') else 'table relaid->kept')
    t=', '.join(tag) or 'other'
    c[t]+=1; ex[t].append((dict(k),{x:a.get(x) for x in ('j','re','same')},{x:b.get(x) for x in ('j','re','same')}))
for k,b in B.items():
    if 'err' not in b and (not b['ff'] or b['st']>0 or not b['grid']): c['BAD rule']+=1; ex['BAD'].append(dict(k))
for k,a in A.items():
    if 'err' not in a and (not a['ff'] or a['st']>0 or not a['grid']): c['bad prod']+=1
print(dict(c))
for t,v in ex.items():
    for x in v[:n]: print(' ',t,x)

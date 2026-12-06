import json,sys,collections
def load(p):
    d={}
    for l in open(p):
        r=json.loads(l); k=tuple(r.get(x) for x in ('legs','g','a','b','t','T','idx','w')); d[k]=r
    return d
A=load(sys.argv[1]); B=load(sys.argv[2])
fewer=[];bad=[];diff=0
for k,a in A.items():
    b=B.get(k)
    if b is None: continue
    if 'err' in a or 'throw' in a or 'err' in b or 'throw' in b:
        if a.get('throw') or b.get('throw'): bad.append((k,a,b))
        continue
    if b['j']<a['j']: fewer.append((k,a['j'],b['j']))
    if not b['ff'] or b['st']>0: bad.append((k,b))
    if a!=b: diff+=1
print('diff',diff,'fewer',len(fewer),'bad',len(bad))
c=collections.Counter((k[0],k[1]) for k,_,_ in fewer); print(c)
for f in fewer[:40]: print(f)
for x in bad[:20]: print('BAD',x)

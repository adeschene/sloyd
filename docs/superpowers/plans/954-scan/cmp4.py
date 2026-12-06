import json,sys,collections
# cmp4.py A.jsonl B.jsonl [n] [--one: one-action run, sk is real]  -- cmp3 plus width flags (fbL/sdL: the distinct mortise longs on rails 0-1 and 2-3).
def load(p):
    d={}
    for l in open(p):
        r=json.loads(l); k=tuple(r.get(x) for x in ('legs','g','a','b','t','T','idx','w')); d[k]=r
    return d
args=[x for x in sys.argv[1:] if not x.startswith('--')]; ONE='--one' in sys.argv
A=load(args[0]); B=load(args[1]); n=int(args[2]) if len(args)>2 else 4
c=collections.Counter(); ex=collections.defaultdict(list)
def mn(v): return min(v) if v else None
def width_cmp(a,b):
    nar=wid=False
    for f in ('fbL','sdL'):
        x,y=mn(a.get(f) or []),mn(b.get(f) or [])
        if x is None or y is None: continue
        if y<x-1e-9: nar=True
        if y>x+1e-9: wid=True
    return nar,wid
for k,a in A.items():
    b=B.get(k)
    if b is None: c['missing']+=1; continue
    ea='err' in a or 'throw' in a; eb='err' in b or 'throw' in b
    if 'throw' in b: c['THROW']+=1; ex['THROW'].append((k,b['throw'][:120]))
    if ea and eb: c['both-refused']+=1; continue
    if not ea and eb: c['planned->refused']+=1; ex['p->r'].append(k); continue
    if ea and not eb: c['refused->planned']+=1; continue
    if not b['ff'] or b['st']>0: c['BAD']+=1; ex['BAD'].append(k)
    if b.get('grid') is False and a.get('grid') is not False: c['OFFGRID']+=1; ex['OFFGRID'].append(k)
    strip=lambda r:{x:y for x,y in r.items() if x!='dbl'}
    if strip(a)==strip(b): c['equal']+=1; continue
    if ONE and a.get('sk',1)==0: c['JOINED-ALL-TODAY-CHANGED']+=1; ex['jat'].append((k,a.get('fbL'),a.get('sdL'),b.get('fbL'),b.get('sdL'),a['j'],b['j']))
    if b['j']<a['j']: c['fewer']+=1; ex['fewer'].append((k,a['j'],b['j'])); continue
    if b['j']>a['j']: c['more']+=1; ex['more'].append((k,a['j'],b['j'],a.get('fbL'),a.get('sdL'),b.get('fbL'),b.get('sdL'))); continue
    if a.get('rc') is not None and b.get('rc') is not None and a['rc']!=b['rc']: c['same j, DIFFERENT RAILS']+=1; ex['rails'].append((k,a['rc'],b['rc'])); continue
    nar,wid=width_cmp(a,b)
    if nar and wid: c['same j, mixed widths']+=1; ex['mixw'].append((k,a.get('fbL'),a.get('sdL'),b.get('fbL'),b.get('sdL')))
    elif nar: c['same j, NARROWER']+=1; ex['nar'].append((k,a.get('fbL'),a.get('sdL'),b.get('fbL'),b.get('sdL')))
    elif wid: c['same j, wider']+=1; ex['wid'].append((k,a.get('fbL'),a.get('sdL'),b.get('fbL'),b.get('sdL')))
    else: c['same j, other diff']+=1; ex['oth'].append((k,))
print(dict(c))
for name,v in ex.items():
    for x in v[:n]: print(name,x)

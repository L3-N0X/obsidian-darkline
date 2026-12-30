# inkcheck.py <pdf> <want.json>: compares saved ink with where the pen was, in page points
import re,sys,json,subprocess
t=subprocess.run(["qpdf","--qdf","--object-streams=disable",sys.argv[1],"-"],capture_output=True).stdout.decode("latin1"); want=json.load(open(sys.argv[2])); got=[]
tall=float(re.search(r'/MediaBox \[\s*\S+\s+\S+\s+\S+\s+(\S+)',t)[1]) # the first page's height
for o in re.split(r'\nendobj',t):
    if '/Subtype /Ink' not in o: continue
    n=[float(x) for x in re.findall(r'-?\d+\.?\d*',re.search(r'/InkList \[(.*?)\n  \]',o,re.S)[1])]; got.append([(x,tall-y) for x,y in zip(n[::2],n[1::2])])
got=got[-len(want):] # the file may have had ink before
print("strokes",len(got),"of",len(want))
for g,w in zip(got,want):
    lo,hi=sorted((w["from"][1],w["to"][1])); x0=w["from"][0]
    out=max(max(abs(x-x0) for x,_ in g),max(max(lo-y,y-hi,0) for _,y in g)); back=sum(max(0,a[1]-b[1]) for a,b in zip(g,g[1:]))
    print("PASS" if out*w["zoom"]<3 and back*w["zoom"]<3 else "FAIL",f"zoom {w['zoom']} points {len(g)} off by {out*w['zoom']:.1f} px, runs back {back*w['zoom']:.1f} px, end short {abs(g[-1][1]-w['to'][1])*w['zoom']:.1f} px")

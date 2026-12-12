import json, urllib.request, sys, time, subprocess
import os
SID=os.environ['SAFARI_SID']  # safaridriver のセッション ID
B=f"http://localhost:4723/session/{SID}"
def req(m,p,d=None):
    r=urllib.request.Request(B+p,method=m,data=json.dumps(d).encode() if d is not None else None,headers={'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r,timeout=120).read())["value"]
def js(s,*a): return req("POST","/execute/sync",{"script":s,"args":list(a)})
def go(u): return req("POST","/url",{"url":u})
def shot(name): subprocess.run(["xcrun","simctl","io","booted","screenshot",f"/tmp/{name}.png"],capture_output=True)
def el(sel): return req("POST","/element",{"using":"css selector","value":sel})
def tap(x,y,hold=60):
    req("POST","/actions",{"actions":[{"type":"pointer","id":"f1","parameters":{"pointerType":"touch"},"actions":[
        {"type":"pointerMove","duration":0,"x":int(x),"y":int(y)},{"type":"pointerDown","button":0},{"type":"pause","duration":hold},{"type":"pointerUp","button":0}]}]})
def tapsel(sel,hold=60):
    r=js("const r=document.querySelector(arguments[0]).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]",sel)
    tap(r[0],r[1],hold)

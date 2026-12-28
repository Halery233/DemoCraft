from studio import convert, build_plan, normalize_skybox_id
s='76561198000000001'
m=dict(demoFilePath='fixture.dem',tickrate=64,tickCount=12000,mapName='de_mirage',
       rounds=[dict(number=1,startTick=1,endTick=11000,freezetimeEndTick=700)],
       kills=[dict(killerSteamId=s,killerName='A',victimName='B',victimSteamId=str(int(s)+i),
                   tick=t,roundNumber=1,killerSide=2,victimSide=3) for i,t in enumerate([3000,3400],1)])
job,=convert(m,s,victim=True)
plan=build_plan(job)

assert normalize_skybox_id('cartoon1')=='cartoon1'
assert [x.perspective.value for x in plan.segments]==['killer','victim','victim']
assert plan.segments[0].anchor_ticks==[3000,3400]
assert not list(convert(m,s,minimum=3))
for mode,id64 in [('kill_compilation',s),('death_compilation',str(int(s)+1))]:
    dto,=convert(m,id64,mode)
    assert build_plan(dto).segments[0].target_steamid64==id64

import tempfile, threading, json, subprocess, sys
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path
class Capture(BaseHTTPRequestHandler):
    def do_POST(self):
        self.server.payload=json.loads(self.rfile.read(int(self.headers['Content-Length'])))
        self.server.route=self.path
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'[]')

with tempfile.TemporaryDirectory() as d, HTTPServer(('127.0.0.1',0),Capture) as server:
    demo=Path(d)/'sample.dem'
    demo.touch()
    f=demo.with_suffix('.json')
    f.write_text(json.dumps(dict(m,demoFilePath=str(demo))))
    server.timeout=5
    thread=threading.Thread(target=server.handle_request,daemon=True)
    thread.start()
    subprocess.run([sys.executable,'studio.py',s,str(f),'--victim','--skybox','cartoon1','--record','--port',str(server.server_port)],check=True)
    thread.join()
    assert server.route=='/api/recording/queue'
    assert server.payload['skybox']=={'id':'cartoon1'}
    assert server.payload['requests'][0]['options']['enable_victim_pov']
print('PASS')

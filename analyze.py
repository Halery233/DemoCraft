import json, sys
from pathlib import Path
from collections import Counter
from dataclasses import asdict
from studio import convert, build_plan, normalize_skybox_id
from app.demo_parser import DemoAnalyzer, TICK_RATE
from app.recording.api import QueueRecordingRequest
from demoparser2 import DemoParser

def analyze(file,steam):
    parsed=next(iter(DemoAnalyzer(file).analyze_multi_players([steam]).values()))
    meta=parsed.match_meta
    raw=DemoParser(str(file)).parse_event('player_death',player=['team_num'])
    sides={(t,str(v)):(a,b) for t,v,a,b in zip(raw['tick'],raw['user_steamid'],raw['attacker_team_num'],raw['user_team_num'])}
    rounds, kills=[],[]
    for r in parsed.timeline['rounds']:
        rounds.append(dict(number=r['round'],startTick=r['round_start_tick'],endTick=r['round_end_tick']))
        for e in r['events']:
            if e['type'] not in ('death','kill') or not e.get('recordable'): continue
            a,b=sides[e['tick'],str(e['victim_steamid'])]
            kills.append(dict(roundNumber=r['round'],tick=e['tick'],killerSide=a,victimSide=b,
                killerSlot=e.get('attacker_spec_slot'),victimSlot=e.get('victim_spec_slot'),killerName=e['attacker_name'],killerSteamId=str(e['attacker_steamid']),
                victimName=e['victim_name'],victimSteamId=str(e['victim_steamid']),
                weaponName=e['weapon'],isHeadshot=e['headshot']))
    m=dict(mapName=meta.map_name,demoFilePath=str(file),tickrate=TICK_RATE,tickCount=meta.demo_end_tick,
           rounds=rounds,kills=kills,allPlayers=meta.all_players)
    print(meta.map_name,len(rounds),meta.target_kills,meta.target_deaths,Counter(c.category for c in parsed.clips),flush=True)
    return m,parsed

def run(folder,steam,sky):
    out=Path('runs')/steam
    out.mkdir(parents=True,exist_ok=True)
    jobs=[]
    for file in sorted(folder.resolve().glob('*.dem')):
        m,result=analyze(file,steam)
        for ext,obj in [('match',m),('analysis',asdict(result))]:
            (out/(file.stem+'.'+ext+'.json')).write_text(json.dumps(obj),encoding='utf8')
        native={t for c in result.clips if c.category=='highlight' for t in c.kill_ticks}
        for job in convert(m,steam,minimum=1,victim=True):
            if len(job.events)>=2 or any(e.tick in native for e in job.events):
                jobs.append(job)
    queue=QueueRecordingRequest(requests=jobs,skybox={'id':normalize_skybox_id(sky)})
    (out/'queue.json').write_text(queue.model_dump_json(exclude_none=True),encoding='utf8')
    plans=[dict(build_plan(j).model_dump(mode='json'),map_name=j.demo.map_name) for j in jobs]
    (out/'plans.json').write_text(json.dumps(plans,indent=2),encoding='utf8')
    from export_video import export_video
    export_video(plans,out)
    print(len(jobs),Counter(s['perspective'] for p in plans for s in p['segments']))

if __name__=='__main__':
    folder,steam,sky=sys.argv[1:]
    if not steam.isdecimal() or len(steam)!=17: raise ValueError('SteamID64 required')
    run(Path(folder),steam,sky)

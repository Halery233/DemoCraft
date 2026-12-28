from pathlib import Path
import argparse, json, sys, uuid, urllib.request
from collections import defaultdict

root = Path(__file__).resolve().parent
sys.path[:0] = [str(root/'insight/backend')]
from app.recording.models import RecordingRequestDTO
from app.recording.plan_builder import build_plan
from app.skybox_vpk import normalize_skybox_id


def convert(m, steam, mode='highlight', minimum=2, victim=False):
    rounds = sorted(m['rounds'], key=lambda r:r['number'])
    last = rounds[-1]
    if m['tickrate'] <= 0 or m['tickCount'] <= 0:
        raise ValueError('Invalid demo timing')
    demo = dict(all_players=m.get('allPlayers',[]),demo_path=m['demoFilePath'], demo_filename=Path(m['demoFilePath']).name,
                map_name=m['mapName'], tick_rate=m['tickrate'], first_tick=0,
                demo_end_tick=m['tickCount'], final_round=last['number'],
                final_round_start_tick=last['startTick'], final_round_end_tick=last['endTick'])
    windows = [dict(round=r['number'], round_start_tick=r['startTick'],
                    freeze_end_tick=r.get('freezetimeEndTick'), round_end_tick=r['endTick'])
               for r in rounds]
    groups = defaultdict(list)
    death = mode == 'death_compilation'
    for k in sorted(m['kills'], key=lambda k:k['tick']):
        if k['killerSide'] == k['victimSide'] or k['killerSteamId'] == k['victimSteamId']:
            continue
        def player(role):
            return dict(spec_slot=k.get(role+'Slot'),name=k[role+'Name'], steamid64=str(k[role+'SteamId']))
        killer, dead = player('killer'), player('victim')
        who = dead if death else killer
        if who['steamid64'] != steam:
            continue
        groups[k['roundNumber'] if mode=='highlight' else 0].append(dict(
            event_type='death' if death else 'kill', tick=k['tick'], round=k['roundNumber'],
            killer=killer, victim=dead, target_player=who, perspective='victim' if death else 'killer',
            weapon=k.get('weaponName',''), headshot=k.get('isHeadshot',False)))
    for events in groups.values():
        if mode=='highlight' and len(events)<minimum:
            continue
        yield RecordingRequestDTO(request_id=str(uuid.uuid4()), request_type=mode,
            source_type='death' if death else 'kill', demo=demo, events=events, rounds=windows,
            target_player=events[0]['target_player'], options=dict(enable_victim_pov=victim and not death))


def main():
    p=argparse.ArgumentParser()
    p.add_argument('steam')
    p.add_argument('matches', nargs='+', type=Path)
    p.add_argument('--mode',choices=['highlight','kill_compilation','death_compilation'],default='highlight')
    p.add_argument('--minimum',type=int,default=2)
    p.add_argument('--victim',action='store_true')
    p.add_argument('--skybox',default='default')
    p.add_argument('--record',action='store_true')
    p.add_argument('--port',type=int,default=19871)
    a=p.parse_args()
    sky=normalize_skybox_id(a.skybox)
    jobs=[job for f in a.matches for job in convert(json.loads(f.read_text(encoding='utf-8-sig')),a.steam,a.mode,a.minimum,a.victim)]
    if not 1<=len(jobs)<=100:
        p.error('Expected 1..100 recording requests, got '+str(len(jobs)))
    for job in jobs:
        path=Path(job.demo.demo_path)
        if not path.is_file() or path.suffix.lower()!='.dem':
            p.error('Missing demo: '+str(path))
    if not a.record:
        print(json.dumps(dict(skybox=sky,plans=[build_plan(j).model_dump(mode='json') for j in jobs]),indent=2))
        return
    payload=dict(requests=[j.model_dump(mode='json') for j in jobs],skybox=dict(id=sky))
    req=urllib.request.Request(f'http://127.0.0.1:{a.port}/api/recording/queue',
        json.dumps(payload).encode(),{'Content-Type':'application/json'})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req,timeout=86400) as response:
        print(response.read().decode())


if __name__=='__main__':
    main()

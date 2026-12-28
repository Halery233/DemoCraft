from collections import defaultdict
from pathlib import Path
import json

def export_video(plans,out):
    groups=defaultdict(list)
    rows=['地图,回合,视角,起始Tick,结束Tick,时长秒,观战槽位']
    for p in plans:
        path=p['demo_path']
        seq=groups[path]
        for s in p['segments']:
            if s['disabled']: continue
            start,end=s['start_tick'],s['end_tick']
            if not 0<=start<end<=s['safe_end_tick'] or not all(start<=t<=end for t in s['anchor_ticks']):
                raise ValueError(s)
            cam=dict(tick=start,playerSteamId=s['target_steamid64'],playerName=s['target_player_name'])
            seq.append(dict(number=len(seq)+1,startTick=start,endTick=end,showXRay=False,
                showAssists=True,showOnlyDeathNotices=True,playersOptions=[],playerCameras=[cam],
                cameras=[],playerVoicesEnabled=False,recordAudio=True,deathNoticesDuration=6))
            rows.append(','.join(map(str,[p['map_name'],s['round'],'本人' if s['perspective']=='killer' else '受害者',start,end,round((end-start)/p['tick_rate'],2),s['target_spec_slot']])))
    for path,seq in groups.items():
        if not seq: continue
        config=dict(demoPath=path,trueView=False,concatenateSequences=True,sequences=seq,outputFolderPath=str(out.resolve()))
        (out/(Path(path).stem+'.video.json')).write_text(json.dumps(config,indent=2),encoding='utf8')
    (out/'clips.csv').write_text('\n'.join(rows),encoding='utf-8-sig')

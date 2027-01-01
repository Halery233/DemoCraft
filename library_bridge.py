"""Read a CSDM match projection from stdin. Only plan; never launch OBS or CS2."""
import json,os,socket,sys,uuid,shutil,hashlib
from pathlib import Path
from datetime import datetime,timezone
from batch import data,reconcile,QueueRecordingRequest,Visual,PRESETS,studio,write_plan
from checkpoints import save

def _library_root():
    return Path(os.environ['CS2_STUDIO_LIBRARY']) if os.environ.get('CS2_STUDIO_LIBRARY') else studio.root/'runs'/'library'

def _rosters_root():
    return Path(os.environ['CS2_STUDIO_DATA'])/'rosters' if os.environ.get('CS2_STUDIO_DATA') else studio.root/'runs'/'rosters'

def _config_path():
    return Path(os.environ.get('APPDATA',''))/'CS2 Insight Agent/data/cs2-insight.config.json'

def _read_config():
    cfg_path=_config_path()
    if cfg_path.is_file():
        try:
            return json.loads(cfg_path.read_text(encoding='utf8'))
        except (OSError,ValueError):
            return {}
    return {}

def check_env():
    cfg_path=_config_path()
    cfg=_read_config()
    cs2_path=str(cfg.get('cs2_path') or '')
    ffmpeg_path=str(cfg.get('ffmpeg_path') or '')
    obs=cfg.get('obs') if isinstance(cfg.get('obs'),dict) else {}
    obs_host=str(obs.get('host') or cfg.get('obs_host') or '127.0.0.1')
    obs_port=int(obs.get('port') or cfg.get('obs_port') or 4455)
    obs_path=str(obs.get('obs_path') or cfg.get('obs_path') or '')
    obs_configured=bool((obs_path and Path(obs_path).is_file()) or obs.get('obs_config_verified'))
    tools_dir=studio.root/'insight'/'tools'
    required_tools=['demo-terminal-phase.exe','demo-sky-handle-rewriter.exe','demo-input-hud-track.exe']
    missing_tools=[name for name in required_tools if not (tools_dir/name).is_file()]
    mapfx_dir=studio.root/'runs'/'runtime'/'mapfx'
    mapfx_ready=mapfx_dir.is_dir() and any(mapfx_dir.iterdir())
    return dict(
        configExists=cfg_path.is_file(),
        cs2Ready=bool(cs2_path and Path(cs2_path).exists()),
        cs2Path=cs2_path,
        ffmpegReady=bool(ffmpeg_path and Path(ffmpeg_path).is_file()),
        ffmpegPath=ffmpeg_path,
        obsConfigured=obs_configured,
        obsAddress=f'{obs_host}:{obs_port}',
        toolsReady=len(missing_tools)==0,
        missingTools=missing_tools,
        mapfxReady=mapfx_ready,
    )

def _probe_framemeld_info(ffmpeg_path_str):
    if not ffmpeg_path_str:
        return dict(framemeldAvailable=False, framemeldVersion='', framemeldSharpenAvailable=False)
    ff = Path(ffmpeg_path_str)
    if not ff.is_file():
        return dict(framemeldAvailable=False, framemeldVersion='', framemeldSharpenAvailable=False)
    try:
        from app.framemeld import probe_framemeld, supports_independent_sharpen
        cap = probe_framemeld(ff)
        return dict(
            framemeldAvailable=cap is not None,
            framemeldVersion=(cap.version if cap else ''),
            framemeldSharpenAvailable=bool(supports_independent_sharpen(cap)),
        )
    except Exception:
        return dict(framemeldAvailable=False, framemeldVersion='', framemeldSharpenAvailable=False)

def get_config():
    cfg=_read_config()
    obs=cfg.get('obs') if isinstance(cfg.get('obs'),dict) else {}
    default_videos=str(Path.home()/'Videos')
    ffmpeg_path=str(cfg.get('ffmpeg_path') or '')
    fm=_probe_framemeld_info(ffmpeg_path)
    return dict(
        cs2Path=str(cfg.get('cs2_path') or ''),
        cs2ExtraLaunchArgs=str(cfg.get('cs2_extra_launch_args') or '-fullscreen'),
        ffmpegPath=ffmpeg_path,
        framemeldAvailable=fm['framemeldAvailable'],
        framemeldVersion=fm['framemeldVersion'],
        framemeldSharpenAvailable=fm['framemeldSharpenAvailable'],
        montageEncoder=str(cfg.get('montage_encoder') or 'libx264'),
        recordingOutputDir=str(cfg.get('recording_output_dir') or default_videos),
        montageExportDir=str(cfg.get('montage_export_dir') or ''),
        obsPath=str(obs.get('obs_path') or ''),
        obsHost=str(obs.get('host') or '127.0.0.1'),
        obsPort=int(obs.get('port') or 4455),
        hasObsPassword=bool(obs.get('password')),
        obsGameScene=str(cfg.get('obs_game_scene_name') or 'CS2 Insight Recording'),
        obsBlackScene=str(cfg.get('obs_black_scene_name') or 'CS2 Insight Black'),
        obsVerified=bool(obs.get('obs_config_verified')),
    )

def save_config(payload):
    cfg_path=_config_path()
    cfg=_read_config()
    obs=dict(cfg.get('obs')) if isinstance(cfg.get('obs'),dict) else {}
    if 'cs2Path' in payload:
        cfg['cs2_path']=str(payload['cs2Path'] or '').strip()
    if 'cs2ExtraLaunchArgs' in payload:
        cfg['cs2_extra_launch_args']=str(payload['cs2ExtraLaunchArgs'] or '').strip()
    if 'ffmpegPath' in payload:
        cfg['ffmpeg_path']=str(payload['ffmpegPath'] or '').strip()
    if 'montageEncoder' in payload:
        cfg['montage_encoder']=str(payload['montageEncoder'] or 'libx264').strip()
    if 'recordingOutputDir' in payload:
        cfg['recording_output_dir']=str(payload['recordingOutputDir'] or '').strip()
    if 'montageExportDir' in payload:
        cfg['montage_export_dir']=str(payload['montageExportDir'] or '').strip()
    if 'obsPath' in payload:
        obs['obs_path']=str(payload['obsPath'] or '').strip()
    if 'obsHost' in payload:
        obs['host']=str(payload['obsHost'] or '127.0.0.1').strip()
    if 'obsPort' in payload:
        try:
            obs['port']=max(1,min(65535,int(payload['obsPort'])))
        except (TypeError,ValueError):
            obs['port']=4455
    if payload.get('obsPassword'):
        obs['password']=str(payload['obsPassword'])
    if 'obsGameScene' in payload:
        cfg['obs_game_scene_name']=str(payload['obsGameScene'] or 'CS2 Insight Recording').strip()
    if 'obsBlackScene' in payload:
        cfg['obs_black_scene_name']=str(payload['obsBlackScene'] or 'CS2 Insight Black').strip()
    cfg['obs']=obs
    cfg_path.parent.mkdir(parents=True,exist_ok=True)
    save(cfg_path,cfg)
    return get_config()

def test_obs(payload):
    cfg=_read_config()
    obs=cfg.get('obs') if isinstance(cfg.get('obs'),dict) else {}
    host=str(payload.get('obsHost') or obs.get('host') or '127.0.0.1').strip()
    try:
        port=int(payload.get('obsPort') or obs.get('port') or 4455)
    except (TypeError,ValueError):
        port=4455
    try:
        with socket.create_connection((host,port),timeout=2.0):
            return dict(ok=True,address=f'{host}:{port}')
    except OSError as exc:
        return dict(ok=False,address=f'{host}:{port}',error=str(exc))

def calibrate_obs():
    from app.env_utils import OBSConfig
    from app.obs_config_center import calibrate
    cfg=_read_config()
    obs=cfg.get('obs') if isinstance(cfg.get('obs'),dict) else {}
    obs_cfg=OBSConfig(
        host=str(obs.get('host') or '127.0.0.1'),
        port=int(obs.get('port') or 4455),
        password=str(obs.get('password') or ''),
        obs_path=str(obs.get('obs_path') or ''),
    )
    try:
        result=calibrate(obs_cfg)
        return dict(
            ok=True,
            changed=list(result.get('changed') or []),
            alreadyOk=list(result.get('already_ok') or []),
        )
    except Exception as exc:
        return dict(ok=False,changed=[],alreadyOk=[],error=str(exc))

def update_job(payload):
    job_id=str(payload['jobId'])
    uuid.UUID(job_id)
    folder=_library_root()/job_id
    if not folder.is_dir():
        return dict(error='not-found')
    summary=json.loads((folder/'summary.json').read_bytes())
    source=QueueRecordingRequest.model_validate_json((folder/'queue.json').read_bytes())
    requests=list(source.requests)
    remove_id=payload.get('removeRequestId')
    if remove_id:
        requests=[req for req in requests if req.request_id!=remove_id]
        if not requests:
            return dict(error='no-clips')
    preset=payload.get('preset') or summary.get('preset') or 'clean'
    if preset not in PRESETS:
        preset='clean'
    prev_settings=json.loads((folder/'settings.json').read_bytes()) if (folder/'settings.json').is_file() else {}
    overrides=payload.get('visualOverrides')
    if remove_id and overrides is None:
        overrides=prev_settings
    visual=build_visual(dict(preset=preset,visualOverrides=overrides))
    queue=QueueRecordingRequest(requests=requests)
    visual.apply(queue)
    save(folder/'settings.json',visual.model_dump())
    plan_changed=(
        bool(prev_settings.get('victim',False))!=bool(visual.victim)
        or float(prev_settings.get('victim_pre',3.0))!=float(visual.victim_pre)
        or float(prev_settings.get('victim_post',1.5))!=float(visual.victim_post)
        or bool(prev_settings.get('victim_interleave',False))!=bool(visual.victim_interleave)
        or float(prev_settings.get('before',3.0))!=float(visual.before)
        or float(prev_settings.get('after',2.0))!=float(visual.after)
    )
    if payload.get('fast') and not remove_id and not plan_changed:
        save(folder/'queue.json',queue.model_dump(mode='json'))
        summary.update(preset=preset)
        save(folder/'summary.json',summary)
        return summary
    check=run_check(visual,(j.demo.map_name for j in requests))
    save(folder/'preflight.json',check)
    plans=write_plan(queue,visual,folder)
    reconcile(queue,folder,data/"recording_results")
    clips=[s for p in plans for s in p['segments'] if not s['disabled']]
    summary.update(
        total=len(requests),
        segments=len(clips),
        seconds=round(sum((s['end_tick']-s['start_tick'])/p['tick_rate'] for p in plans for s in p['segments'] if not s['disabled']),2),
        errors=check['errors'],
        preset=preset,
        maps=list(dict.fromkeys(j.demo.map_name for j in requests)),
    )
    save(folder/'summary.json',summary)
    return summary

def populate_slots(match,demo):
    from demoparser2 import DemoParser
    from app.features.demo_analysis.player_roster import _spec_player_id_offset
    ticks=sorted({k['tick'] for k in match['kills']})
    if not ticks: return
    stat=demo.stat()
    key=hashlib.sha256(f'v2:{demo.resolve()}:{stat.st_size}:{stat.st_mtime_ns}:{ticks}'.encode()).hexdigest()
    cache=_rosters_root()
    cache.mkdir(parents=True,exist_ok=True)
    path=cache/(key+'.json')
    if path.exists():
        rows=json.loads(path.read_bytes())
    else:
        parser=DemoParser(str(demo))
        if parser.parse_header()['map_name']!=match['mapName']:
            raise ValueError('Demo map differs from database')
        rows=parser.parse_ticks(['user_id','name','team_num'],ticks=ticks)
        save(path,rows)
    players={}
    slots={}
    offset=_spec_player_id_offset(demo,[n for n in rows['user_id'] if n is not None])
    for t,sid,name,uid,team in zip(*(rows[k] for k in ('tick','steamid','name','user_id','team_num'))):
        if not sid or uid is None: continue
        sid=str(sid)
        slots[t,sid]=uid+offset
        players.setdefault(sid,dict(name=name,steamid64=sid,team_num=team,spec_slot=uid+offset))
    match['allPlayers']=list(players.values())
    for k in match['kills']:
        for role in ('killer','victim'):
            k[role+'Slot']=slots.get((k['tick'],str(k[role+'SteamId'])))

def run_check(visual,maps):
    try:
        return visual.check(maps)
    except (ValueError,RuntimeError,OSError) as exc:
        return dict(errors=[str(exc)],template_entries={},lighting=[])

def build_visual(payload):
    settings=dict(PRESETS[payload['preset']])
    overrides=payload.get('visualOverrides')
    if isinstance(overrides,dict):
        for key,value in overrides.items():
            if value is not None:
                settings[key]=value
    return Visual.model_validate(settings)

def create(payload):
    visual=build_visual(payload)
    if payload.get('checkOnly'):
        maps=list(dict.fromkeys(match['mapName'] for match in payload['matches']))
        check=run_check(visual,maps)
        return dict(id='',total=0,segments=0,seconds=0,errors=check['errors'],
            preset=payload['preset'],steamId=payload['steamId'],maps=maps)
    jobs=[]
    items=payload.get('items')
    if isinstance(items,list) and items:
        for item in items:
            match=item['match']
            demo=Path(match['demoFilePath'])
            if not demo.is_file() or demo.suffix.lower()!='.dem':
                raise FileNotFoundError(demo)
            populate_slots(match,demo)
            item_mode=item.get('mode') or 'highlight'
            item_rounds=set(item['rounds']) if item.get('rounds') else None
            if item_rounds is not None:
                match=dict(match,kills=[k for k in match.get('kills',[]) if k.get('roundNumber') in item_rounds])
            for job in studio.convert(match,item['steamId'],mode=item_mode,minimum=item['minimum'],victim=item['victim']):
                jobs.append(job)
    else:
        mode=payload.get('mode') or 'highlight'
        selected_rounds=set(payload['rounds']) if payload.get('rounds') else None
        for match in payload['matches']:
            demo=Path(match['demoFilePath'])
            if not demo.is_file() or demo.suffix.lower()!='.dem':
                raise FileNotFoundError(demo)
            populate_slots(match,demo)
            for job in studio.convert(match,payload['steamId'],mode=mode,minimum=payload['minimum'],victim=payload['victim']):
                if selected_rounds is not None and mode=='highlight' and job.events[0].round not in selected_rounds:
                    continue
                jobs.append(job)
    if not jobs: return dict(error='no-clips')
    if len(jobs)>100: return dict(error='queue-limit')
    queue=QueueRecordingRequest(requests=jobs)
    visual.apply(queue)
    check=run_check(visual,(j.demo.map_name for j in jobs))
    folder=_library_root()/str(uuid.uuid4())
    folder.mkdir(parents=True)
    try:
        save(folder/'settings.json',visual.model_dump())
        save(folder/'preflight.json',check)
        plans=write_plan(queue,visual,folder)
        reconcile(queue,folder,data/"recording_results")
        clips=[s for p in plans for s in p['segments'] if not s['disabled']]
        summary=dict(id=folder.name,total=len(jobs),segments=len(clips),
            seconds=round(sum((s['end_tick']-s['start_tick'])/p['tick_rate'] for p in plans for s in p['segments'] if not s['disabled']),2),
            errors=check['errors'],preset=payload['preset'],steamId=payload['steamId'],
            maps=list(dict.fromkeys(j.demo.map_name for j in jobs)),player=jobs[0].target_player.name,
            createdAt=datetime.now(timezone.utc).isoformat())
        save(folder/'state.json',dict(phase='ready'))
        save(folder/'summary.json',summary)
        return summary
    except Exception:
        shutil.rmtree(folder)
        raise

def probe_media(payload):
    import subprocess
    raw_path = str(payload.get('filePath') or '').strip()
    if not raw_path:
        return dict(ok=False, error='Empty file path')
    target = Path(raw_path)
    if not target.is_file():
        return dict(ok=False, error='File not found')
    cfg = _read_config()
    ff_raw = str(cfg.get('ffmpeg_path') or '').strip()
    ffprobe = Path(ff_raw).with_name('ffprobe.exe') if ff_raw else Path('ffprobe')
    try:
        raw = subprocess.check_output(
            [str(ffprobe), '-v', 'error', '-show_entries', 'stream=codec_type,width,height:format=duration', '-of', 'json', str(target)],
            timeout=20,
        )
        info = json.loads(raw)
        streams = info.get('streams') or []
        video = next((s for s in streams if s.get('codec_type') == 'video'), None)
        audio = next((s for s in streams if s.get('codec_type') == 'audio'), None)
        duration = float((info.get('format') or {}).get('duration') or 0)
        if duration <= 0:
            return dict(ok=False, error='Unable to determine media duration')
        return dict(
            ok=True,
            path=str(target.resolve()),
            name=target.name,
            kind='video' if video else 'audio',
            durationSec=round(duration, 3),
            width=int(video.get('width') or 0) if video else 0,
            height=int(video.get('height') or 0) if video else 0,
            hasAudio=bool(audio),
            bytes=target.stat().st_size,
        )
    except Exception as exc:
        return dict(ok=False, error=str(exc))

if __name__=='__main__':
    payload=json.load(sys.stdin)
    action=payload.get('action')
    if action=='check-env':
        print(json.dumps(check_env()))
    elif action=='get-config':
        print(json.dumps(get_config()))
    elif action=='save-config':
        print(json.dumps(save_config(payload)))
    elif action=='test-obs':
        print(json.dumps(test_obs(payload)))
    elif action=='calibrate-obs':
        print(json.dumps(calibrate_obs()))
    elif action=='update-job':
        print(json.dumps(update_job(payload)))
    elif action=='probe-media':
        print(json.dumps(probe_media(payload)))
    else:
        print(json.dumps(create(payload)))


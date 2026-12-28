"""Persistent recording sessions. Control messages are scoped to one worker invocation."""
import argparse,json,os,subprocess,threading,uuid
import logging
from pathlib import Path
from single import data,record,QueueRecordingRequest,studio
from checkpoints import save,reconcile,valid
from visuals import Visual
from app.recording.api import recording_abort

LIBRARY=Path(os.environ['CS2_STUDIO_LIBRARY']) if os.environ.get('CS2_STUDIO_LIBRARY') else studio.root/'runs'/'library'

def _format_error(exc):
    detail=getattr(exc,'detail',None)
    if isinstance(detail,dict):
        params=detail.get('params')
        if isinstance(params,dict) and params.get('err'):
            return str(params['err'])
        msg=detail.get('message') or detail.get('detail') or detail.get('code')
        if msg:
            return str(msg)
    if detail:
        return str(detail)
    text=str(exc).strip()
    return f'{type(exc).__name__}: {text}' if text else type(exc).__name__

def read(path):
    return json.loads(path.read_bytes())

def describe(path,kind,markers=()):
    cfg=Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json'
    probe=Path(read(cfg)['ffmpeg_path']).with_name('ffprobe.exe')
    raw=subprocess.check_output([probe,'-v','error','-show_entries','stream=codec_type,width,height:format=duration','-of','json',path],timeout=20)
    info=json.loads(raw)
    video=next(s for s in info['streams'] if s['codec_type']=='video')
    return dict(path=str(path.resolve()),name=path.name,kind=kind,seconds=float(info['format']['duration']),
                width=video['width'],height=video['height'],bytes=path.stat().st_size,
                kills=sum(m.get('kind')=='kill' and m.get('perspective')=='killer' for m in markers))

def _export_dir(folder):
    try:
        cfg=read(Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json')
        custom=str(cfg.get('montage_export_dir') or '').strip()
        if custom:
            p=Path(custom)
            p.mkdir(parents=True,exist_ok=True)
            return p
    except (OSError,ValueError,KeyError):
        pass
    return folder

def index_media(folder,results,probe=describe):
    items=[]
    for r in results:
        if not valid(r): continue
        path=Path(r['output_path'])
        try:
            item=probe(path,'clip',r.get('kill_markers',[]))
            items.append(dict(item,requestId=r['request_id']))
        except (OSError,ValueError,StopIteration,KeyError,subprocess.SubprocessError):
            continue
    seen_exports=set()
    export_candidates=[]
    exports_manifest=folder/'exports.json'
    if exports_manifest.is_file():
        try:
            for p_str in read(exports_manifest):
                p=Path(p_str)
                if p.is_file() and str(p.resolve()) not in seen_exports:
                    seen_exports.add(str(p.resolve()))
                    export_candidates.append(p)
        except (OSError,ValueError):
            pass
    for name in ('highlights.mp4','quick-cut.mp4','keys-overlay.mp4'):
        path=folder/name
        if path.is_file() and str(path.resolve()) not in seen_exports:
            seen_exports.add(str(path.resolve()))
            export_candidates.append(path)
    for path in export_candidates:
        try:
            movie=probe(path,'montage')
            movie['kills']=sum(item.get('kills',0) for item in items if item['kind']=='clip')
            items.append(movie)
        except (OSError,ValueError,StopIteration,KeyError,subprocess.SubprocessError):
            continue
    save(folder/'media.json',items)
    return items

def _record_export_path(folder,target):
    manifest=folder/'exports.json'
    existing=[]
    if manifest.is_file():
        try:
            existing=[p for p in read(manifest) if Path(p).is_file()]
        except (OSError,ValueError):
            existing=[]
    resolved=str(target.resolve())
    existing=[p for p in existing if str(Path(p).resolve())!=resolved]
    existing.insert(0,resolved)
    save(manifest,existing)

def worker(folder,token,recorder=record,abort=recording_abort,probe=describe,receipts=None):
    receipts=receipts or data/'recording_results'
    state=folder/'state.json'
    control=folder/('control-'+token+'.json')
    def update(phase,**extra):
        save(state,dict(phase=phase,**extra))
    def command():
        return read(control)['action'] if control.exists() else None
    update('checking')
    try:
        source=QueueRecordingRequest.model_validate_json((folder/'queue.json').read_bytes())
        visual=Visual.model_validate_json((folder/'settings.json').read_bytes())
        queue=QueueRecordingRequest(requests=source.requests)
        visual.apply(queue)
        if queue.model_dump()!=source.model_dump(): raise ValueError('Preset or queue changed')
        done,todo=reconcile(queue,folder,receipts)
        if todo and not command():
            check=visual.check(j.demo.map_name for j in todo)
            save(folder/'preflight.json',check)
            if check['errors']: raise ValueError('Missing recording resources')
            if any(not Path(j.demo.demo_path).is_file() for j in todo): raise FileNotFoundError('Demo missing')
            if any(not e.killer.spec_slot or (j.options.enable_victim_pov and not e.victim.spec_slot)
                   for j in todo for e in j.events): raise ValueError('Missing spectator slot')
            stop=threading.Event()
            def watch():
                previous=0
                while not stop.wait(.4):
                    if command() in ('pause','cancel'):
                        abort()
                    # Insight emits a separate receipt as each request finishes.
                    current=sum(1 for _ in receipts.glob('*.json'))
                    if current!=previous:
                        reconcile(queue,folder,receipts)
                        previous=current
            monitor=threading.Thread(target=watch,daemon=True)
            update('recording')
            monitor.start()
            try:
                if not command():
                    recorder(queue.model_copy(update={'requests':todo},deep=True),folder/('attempt-'+token+'.json'))
            finally:
                stop.set()
                monitor.join()
                done,todo=reconcile(queue,folder,receipts)
                items=index_media(folder,done,probe)
        else:
            items=index_media(folder,done,probe)
        if command()=='cancel': update('cancelled')
        elif todo and command()=='pause': update('paused')
        elif todo: update('failed',error='Incomplete recordings')
        elif len([x for x in items if x['kind']=='clip'])!=len(done): update('failed',error='Invalid media')
        else: update('completed')
    except Exception as exc:
        update('failed',error=_format_error(exc))
        raise

def export(folder,quick=False,transition='fade',transition_seconds=0.35,clip_order=None,transitions_list=None):
    from montage import compose
    from batch import ordered
    state=folder/'state.json'
    save(state,dict(phase='exporting'))
    try:
        queue=QueueRecordingRequest.model_validate_json((folder/'queue.json').read_bytes())
        results=read(folder/'results.json')
        out_dir=_export_dir(folder)
        summary=read(folder/'summary.json') if (folder/'summary.json').is_file() else {}
        prefix=(summary.get('maps',[folder.name[:8]])[0] if summary.get('maps') else folder.name[:8])
        filename=(f'{prefix}_quick-cut.mp4' if quick else f'{prefix}_highlights.mp4') if out_dir!=folder else ('quick-cut.mp4' if quick else 'highlights.mp4')
        target=out_dir/filename
        temp=out_dir/('render-'+uuid.uuid4().hex+'.mp4')
        if clip_order:
            lookup={row['request_id']:row for row in results if valid(row)}
            paths=[Path(lookup[rid]['output_path']) for rid in clip_order if rid in lookup]
            if not paths:
                paths=ordered(queue,results)
        else:
            paths=ordered(queue,results)
        if quick:
            from highlights import cut
            lookup={row['request_id']:row for row in results}
            req_ids=clip_order if clip_order else [j.request_id for j in queue.requests]
            cut([lookup[rid] for rid in req_ids if rid in lookup],temp)
            temp.with_suffix('.timeline.json').replace(target.with_suffix('.timeline.json'))
        else:
            compose(paths,temp,transition=transition,seconds=transition_seconds,transitions_list=transitions_list)
        temp.replace(target)
        _record_export_path(folder,target)
        index_media(folder,results)
        save(state,dict(phase='completed'))
    except Exception as exc:
        save(state,dict(phase='failed',error=_format_error(exc)))
        raise

def keys_overlay(folder,clip_request_id=None):
    from keys_preview import stamp
    from visuals import input_tracks
    state=folder/'state.json'
    save(state,dict(phase='exporting'))
    try:
        queue=QueueRecordingRequest.model_validate_json((folder/'queue.json').read_bytes())
        results=read(folder/'results.json')
        valid_results=[r for r in results if valid(r)]
        if not valid_results:
            raise ValueError('No recorded clips')
        result=next((r for r in valid_results if clip_request_id and r.get('request_id')==clip_request_id),valid_results[0])
        seg=result['planned_segments'][0]
        marker=next((m for m in result.get('kill_markers',[]) if m.get('kind')=='kill'),result['kill_markers'][0])
        job=next(j for j in queue.requests if j.request_id==result['request_id'])
        rate=job.demo.tick_rate
        start=marker['tick']-round(marker['video_sec']*rate)
        end=start+round(result['recorded_clip_duration_sec']*rate)
        segment=dict(seg,start_tick=start,end_tick=end,disabled=False)
        track,=input_tracks([dict(demo_path=job.demo.demo_path,tick_rate=rate,request_id=result['request_id'],segments=[segment])])
        lines=['''[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Key,Arial,29,&H00FFFFFF,&H00FFFFFF,&H90171310,&H00000000,-1,0,0,0,100,100,0,0,3,9,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text''']
        keys=[('A','A'),('W','W'),('S','S'),('D','D'),('crouch','CTRL'),('jump','SPACE'),('fire','FIRE')]
        for i,(key,label) in enumerate(keys):
            cur_state=None
            prev=start
            for tick,pressed in track['changes']+[(end,[])]:
                new=key in pressed
                if new==cur_state and tick!=end:
                    continue
                if cur_state is not None and tick>prev:
                    color=r'{\1c&H101820&\3c&H56E7FF&\3a&H00&}' if cur_state else ''
                    lines.append(fr'Dialogue: 0,{stamp((prev-start)/rate)},{stamp((tick-start)/rate)},Key,,0,0,0,,{{\pos({[676,746,816,886,995,1140,1270][i]},986)}}{color} {label} ')
                cur_state,prev=new,tick
        out_dir=_export_dir(folder)
        target=out_dir/'keys-overlay.mp4'
        temp=out_dir/('keys-'+uuid.uuid4().hex+'.mp4')
        ass=temp.with_suffix('.ass')
        ass.write_text('\n'.join(lines),encoding='utf8')
        ff=read(Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json')['ffmpeg_path']
        try:
            subprocess.run([ff,'-y','-loglevel','error','-i',result['output_path'],'-vf','ass='+ass.name,'-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','copy',temp.name],cwd=out_dir,check=True)
            temp.replace(target)
        finally:
            ass.unlink(missing_ok=True)
            temp.unlink(missing_ok=True)
        _record_export_path(folder,target)
        index_media(folder,results)
        save(state,dict(phase='completed'))
    except Exception as exc:
        save(state,dict(phase='failed',error=_format_error(exc)))
        raise

def create_edit(folder):
    import asyncio
    from litecut import build
    from batch import ordered
    state=folder/'state.json'
    save(state,dict(phase='exporting'))
    try:
        queue=QueueRecordingRequest.model_validate_json((folder/'queue.json').read_bytes())
        results=read(folder/'results.json')
        ordered(queue,results)
        lookup={r['request_id']:r for r in results}
        info=asyncio.run(build([lookup[j.request_id] for j in queue.requests],folder))
        index=folder/'edits.json'
        edits=read(index) if index.exists() else []
        save(index,[info,*edits])
        save(state,dict(phase='completed'))
    except Exception as exc:
        save(state,dict(phase='failed',error=_format_error(exc)))
        raise

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('job',type=uuid.UUID)
    parser.add_argument('token',type=uuid.UUID)
    parser.add_argument('--export',action='store_true')
    parser.add_argument('--quick-cut',action='store_true')
    parser.add_argument('--litecut',action='store_true')
    parser.add_argument('--keys-overlay',action='store_true')
    parser.add_argument('--transition',choices=['none','fade','flash','dip_black'],default='fade')
    parser.add_argument('--transition-seconds',type=float,default=0.35)
    parser.add_argument('--clip-request-id',default=None)
    parser.add_argument('--clip-order-json',default=None)
    parser.add_argument('--transitions-json',default=None)
    args=parser.parse_args()
    if args.litecut:
        create_edit(LIBRARY/str(args.job))
        raise SystemExit
    if args.keys_overlay:
        keys_overlay(LIBRARY/str(args.job),args.clip_request_id)
        raise SystemExit
    if args.export or args.quick_cut:
        clip_order=json.loads(args.clip_order_json) if args.clip_order_json else None
        transitions_list=json.loads(args.transitions_json) if args.transitions_json else None
        export(LIBRARY/str(args.job),args.quick_cut,transition=args.transition,transition_seconds=args.transition_seconds,clip_order=clip_order,transitions_list=transitions_list)
        raise SystemExit
    folder = LIBRARY / str(args.job)
    logging.basicConfig(
        filename=folder / f'worker-{args.token}.log',
        encoding='utf-8',
        level=logging.INFO,
        format='%(asctime)s %(levelname)s %(name)s %(message)s',
    )
    try:
        worker(folder, str(args.token))
    except Exception:
        logging.exception('Studio recording worker failed')
        raise

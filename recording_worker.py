"""Persistent recording sessions. Control messages are scoped to one worker invocation."""
import argparse,json,os,subprocess,threading,time,uuid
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

def _export_target(folder,target):
    """A project replaces only its own earlier export; any other file of that name stays and this one is numbered."""
    manifest=folder/'exports.json'
    try:
        own={Path(p).resolve() for p in read(manifest)} if manifest.is_file() else set()
    except (OSError,ValueError):
        own=set()
    free=target
    number=2
    while free.exists() and free.resolve() not in own:
        free=target.with_name(f'{target.stem} ({number}){target.suffix}')
        number+=1
    return free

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

def _extract_attempt_error(attempt_file):
    if not attempt_file.is_file():
        return None
    try:
        rows = read(attempt_file)
    except (OSError, ValueError):
        return None
    if isinstance(rows, list):
        for row in rows:
            if isinstance(row, dict) and not row.get('success') and row.get('error'):
                err = str(row['error']).strip()
                if 'WinError 5' in err or '拒绝访问' in err or 'Access is denied' in err:
                    return f'{err}（检测到权限/反作弊拦截：请先完全退出 FACEIT Anti-Cheat / 5E / 完美等反作弊客户端后重试）'
                return err
    return None

def finish_at(started,first,now,finished,left):
    """Expected end in epoch milliseconds. The first clip includes the game's start, so later ones set the pace."""
    pace=(now-first)/(finished-1) if finished>1 else now-started
    return round((now+pace*left)*1000)

def worker(folder,token,recorder=record,abort=recording_abort,probe=describe,receipts=None,only=None):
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
        if only:
            if all(j.request_id!=only for j in queue.requests): raise ValueError('Unknown request')
            todo=[j for j in todo if j.request_id==only]
        if todo and not command():
            check=visual.check(j.demo.map_name for j in todo)
            save(folder/'preflight.json',check)
            if check['errors']: raise ValueError('Missing recording resources')
            if any(not Path(j.demo.demo_path).is_file() for j in todo): raise FileNotFoundError('Demo missing')
            if any(not e.killer.spec_slot or (j.options.enable_victim_pov and not e.victim.spec_slot)
                   for j in todo for e in j.events): raise ValueError('Missing spectator slot')
            stop=threading.Event()
            started=time.time()
            before=len(done)
            planned=len(todo)
            def watch():
                previous=0
                finished=0
                first=started
                while not stop.wait(.4):
                    if command() in ('pause','cancel'):
                        abort()
                    # Insight emits a separate receipt as each request finishes.
                    current=sum(1 for _ in receipts.glob('*.json'))
                    if current!=previous:
                        count=len(reconcile(queue,folder,receipts)[0])-before
                        previous=current
                        if count>finished:
                            now=time.time()
                            if not finished: first=now
                            finished=count
                            if finished<planned:
                                update('recording',finishAt=finish_at(started,first,now,finished,planned-finished))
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
            done,todo=reconcile(queue,folder,receipts)
            items=index_media(folder,done,probe)
        if command()=='cancel': update('cancelled')
        elif todo and command()=='pause': update('paused')
        # The chosen clip is saved and the others still wait for their turn.
        elif only and todo and all(j.request_id!=only for j in todo): update('paused')
        elif todo:
            detail=_extract_attempt_error(folder/('attempt-'+token+'.json'))
            update('failed',error=detail or 'Incomplete recordings')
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
        target=_export_target(folder,out_dir/filename)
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

def _apply_framemeld_svp_blur(
    ff,
    src_path,
    dst_path,
    strength='medium',
    encoder='auto',
    encoder_tier='quality',
    sharpen_enabled=False,
    sharpen_amount=0.15,
    on_frame_progress=None,
    cancel_event=None,
):
    blur_map = {
        'light': '0.6',
        'medium': '0.95',
        'strong': '1.3',
    }
    blur_amount = blur_map.get(str(strength or 'medium'), '0.95')
    codec = encoder if encoder in ('h264_nvenc', 'h264_amf', 'h264_qsv', 'libx264') else 'h264'
    quality = '15' if encoder_tier != 'fast' else '21'
    sharpen_val = f'{max(0.1, min(0.3, float(sharpen_amount or 0.18))):.2f}' if sharpen_enabled else '0'
    cmd = [
        str(ff), '-framemeld', '-y', '-hide_banner', '-loglevel', 'error',
        '-i', str(src_path),
        '--interpolation-method', 'svp',
        '--interpolate-fps', '240',
        '--deduplicate-method', 'old',
        '--blur-output-fps', '60',
        '--blur-amount', blur_amount,
        '--final-sharpen', sharpen_val,
        '-c:v', codec,
        '-cq', quality,
        '-c:a', 'copy',
        str(dst_path),
    ]
    def progress(fraction, *_):
        if on_frame_progress is not None:
            on_frame_progress(fraction)

    _run_postprocess(cmd, dst_path, 'blending', 180, 7200, cancel_event, progress)


def _run_postprocess(cmd, output, stage, stall_seconds, timeout, cancel_event=None, progress=None):
    from app.features.lite_cut.ffmpeg_runtime import run_ffmpeg_process
    result = run_ffmpeg_process(
        cmd, timeout=timeout, stall_timeout=stall_seconds, cancel_event=cancel_event,
        progress_callback=progress, progress_stage=stage,
        watch_output=str(output), parse_stdout=stage == 'blending',
    )
    if result.returncode:
        tail = (result.stderr or result.stdout or '').strip()[-500:]
        raise RuntimeError(f'{stage} (exit {result.returncode}) {tail}')


def _remux_container(ff, src_mp4, dst_path, container, cancel_event=None):
    cmd = [
        str(ff), '-y', '-loglevel', 'error',
        '-i', str(src_mp4),
        '-c', 'copy',
    ]
    if container in ('mp4', 'mov'):
        cmd.extend(['-movflags', '+faststart'])
    cmd.append(str(dst_path))
    _run_postprocess(cmd, dst_path, 'remuxing', 120, 3600, cancel_event)

def _drop_silent_linked_audio_clips(body, ff):
    from app.video_composer import probe_video_audio_summary, resolve_ffprobe_binary
    tracks = body.get('tracks') if isinstance(body, dict) else None
    if not isinstance(tracks, list):
        return
    ffprobe = resolve_ffprobe_binary(ff)
    cache = {}
    for track in tracks:
        if not isinstance(track, dict) or track.get('type') != 'audio':
            continue
        clips = track.get('clips')
        if not isinstance(clips, list):
            continue
        kept = []
        for clip in clips:
            meta = clip.get('meta') if isinstance(clip, dict) and isinstance(clip.get('meta'), dict) else {}
            if not meta.get('linked_from_video'):
                kept.append(clip)
                continue
            fp_str = str(clip.get('file_path') or '').strip()
            if not fp_str:
                continue
            if fp_str not in cache:
                try:
                    info = probe_video_audio_summary(Path(fp_str), ffprobe)
                    cache[fp_str] = bool(info.get('has_audio'))
                except Exception:
                    cache[fp_str] = True
            if cache[fp_str]:
                kept.append(clip)
        track['clips'] = kept

class ExportCancellation:
    def __init__(self, folder, token):
        self.control = folder / f'control-{token}.json' if token else None

    def is_set(self):
        return bool(self.control and self.control.is_file() and read(self.control).get('action') == 'cancel')


def litecut_render(folder, project_file, token=None):
    from app.features.lite_cut.ffmpeg_runtime import raise_if_cancelled
    import time
    from app.features.lite_cut.project_codec import serialize_project_body
    from app.features.lite_cut.render_pipeline import export_lite_cut_project
    folder = Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    state = folder / 'state.json'
    started_at = time.monotonic()
    cancel_event = ExportCancellation(folder, token)
    save(state, dict(phase='exporting', progress=0, stageMessage='preparing', elapsedSeconds=0.0))
    try:
        raise_if_cancelled(cancel_event)
        cfg = read(Path(os.environ['APPDATA']) / 'CS2 Insight Agent/data/cs2-insight.config.json')
        ff = Path(cfg['ffmpeg_path'])
        if not ff.is_file():
            raise FileNotFoundError(f'FFmpeg not found: {ff}')
        os.environ['PATH'] = str(ff.parent) + os.pathsep + os.environ.get('PATH', '')
        raw_body = read(Path(project_file))
        post_cfg = raw_body.pop('_democraft_post', None) if isinstance(raw_body, dict) else None
        svp_blur = bool(isinstance(post_cfg, dict) and (post_cfg.get('svpBlurEnabled') or post_cfg.get('ffmpegBlendEnabled')))
        svp_blur_strength = str(post_cfg.get('svpBlurStrength') or post_cfg.get('ffmpegBlendStrength') or 'medium') if isinstance(post_cfg, dict) else 'medium'
        svp_sharpen_enabled = bool(isinstance(post_cfg, dict) and post_cfg.get('sharpenEnabled'))
        svp_sharpen_amount = float(post_cfg.get('sharpenAmount') or 0.15) if isinstance(post_cfg, dict) else 0.15
        raw_format = str(post_cfg.get('outputFormat') or 'mp4').strip().lower().lstrip('.') if isinstance(post_cfg, dict) else 'mp4'
        output_format = raw_format if raw_format in ('mp4', 'mov', 'mkv') else 'mp4'
        body = serialize_project_body(raw_body)
        _drop_silent_linked_audio_clips(body, ff)
        out_dir = _export_dir(folder)
        out_cfg = body.get('output') if isinstance(body.get('output'), dict) else {}
        requested_name = str(out_cfg.get('filename') or '').strip()
        if requested_name:
            base_name = Path(requested_name).name
            lower_name = base_name.lower()
            for ext in ('.mp4', '.mov', '.mkv', '.avi', '.webm'):
                if lower_name.endswith(ext):
                    base_name = base_name[:-len(ext)]
                    break
            base_name = base_name.strip() or 'democraft_montage'
            safe_name = f'{base_name}.{output_format}'
        else:
            summary = read(folder / 'summary.json') if (folder / 'summary.json').is_file() else {}
            prefix = (summary.get('maps', [folder.name[:8]])[0] if summary.get('maps') else folder.name[:8])
            stamp = time.strftime('%H%M%S')
            safe_name = f'{prefix}_edit_{stamp}.{output_format}'
        target = _export_target(folder, out_dir / safe_name)
        temp = out_dir / ('litecut-render-' + uuid.uuid4().hex + '.mp4')
        blended_temp = out_dir / ('litecut-blend-' + uuid.uuid4().hex + '.mp4')
        remux_temp = out_dir / ('litecut-remux-' + uuid.uuid4().hex + f'.{output_format}')
        encoder = str(out_cfg.get('encoder') or cfg.get('montage_encoder') or 'auto')
        encoder_tier = str(out_cfg.get('encoder_tier') or 'quality')
        use_framemeld = bool(out_cfg.get('framemeld_enabled'))
        use_svp_blur = svp_blur and not use_framemeld
        last_write = [0.0]

        def on_progress(progress, stage='encoding', detail=None):
            now = time.monotonic()
            scale = 68.0 if use_svp_blur else 98.0
            pct = max(0, min(98, int(round(float(progress) * scale))))
            if now - last_write[0] >= 0.25 or pct >= int(scale):
                last_write[0] = now
                elapsed = round(now - started_at, 1)
                save(state, dict(phase='exporting', progress=pct, stageMessage=str(stage or 'encoding'), elapsedSeconds=elapsed))

        def on_svp_progress(frac):
            now = time.monotonic()
            pct = max(70, min(98, int(round(70.0 + float(frac) * 28.0))))
            if now - last_write[0] >= 0.25 or pct >= 98:
                last_write[0] = now
                elapsed = round(now - started_at, 1)
                save(state, dict(phase='exporting', progress=pct, stageMessage='blending', elapsedSeconds=elapsed))

        try:
            export_lite_cut_project(
                ffmpeg_bin=ff,
                project_body=body,
                clip_path_by_id={},
                output_path_str=str(temp.resolve()),
                montage_encoder=encoder,
                progress_callback=on_progress,
                cancel_event=cancel_event,
            )
            final_mp4 = temp
            if use_svp_blur:
                save(state, dict(phase='exporting', progress=70, stageMessage='blending', elapsedSeconds=round(time.monotonic() - started_at, 1)))
                _apply_framemeld_svp_blur(
                    ff,
                    temp,
                    blended_temp,
                    strength=svp_blur_strength,
                    encoder=encoder,
                    encoder_tier=encoder_tier,
                    sharpen_enabled=svp_sharpen_enabled,
                    sharpen_amount=svp_sharpen_amount,
                    on_frame_progress=on_svp_progress,
                    cancel_event=cancel_event,
                )
                final_mp4 = blended_temp
            if output_format != 'mp4':
                save(state, dict(phase='exporting', progress=99, stageMessage='remuxing', elapsedSeconds=round(time.monotonic() - started_at, 1)))
                _remux_container(ff, final_mp4, remux_temp, output_format, cancel_event)
                final_mp4 = remux_temp
            raise_if_cancelled(cancel_event)
            final_mp4.replace(target)
        finally:
            temp.unlink(missing_ok=True)
            blended_temp.unlink(missing_ok=True)
            remux_temp.unlink(missing_ok=True)
        _record_export_path(folder, target)
        if (folder / 'results.json').is_file():
            results = read(folder / 'results.json')
            index_media(folder, results)
        elapsed_total = round(time.monotonic() - started_at, 1)
        save(state, dict(phase='completed', progress=100, lastExportPath=str(target.resolve()), elapsedSeconds=elapsed_total))
    except Exception as exc:
        if getattr(exc, 'code', None) == 'MONTAGE_EXPORT_CANCELLED':
            save(state, dict(phase='cancelled', elapsedSeconds=round(time.monotonic() - started_at, 1)))
            return
        save(state, dict(phase='failed', error=_format_error(exc)))
        raise

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('job',type=uuid.UUID)
    parser.add_argument('token',type=uuid.UUID)
    parser.add_argument('--export',action='store_true')
    parser.add_argument('--quick-cut',action='store_true')
    parser.add_argument('--litecut',action='store_true')
    parser.add_argument('--litecut-render',action='store_true')
    parser.add_argument('--project-file',default=None)
    parser.add_argument('--folder',default=None)
    parser.add_argument('--keys-overlay',action='store_true')
    parser.add_argument('--transition',choices=['none','fade','flash','dip_black'],default='fade')
    parser.add_argument('--transition-seconds',type=float,default=0.35)
    parser.add_argument('--clip-request-id',default=None)
    parser.add_argument('--only-request',default=None)
    parser.add_argument('--clip-order-json',default=None)
    parser.add_argument('--transitions-json',default=None)
    args=parser.parse_args()
    if args.litecut_render:
        render_folder = Path(args.folder) if args.folder else (LIBRARY/str(args.job))
        litecut_render(render_folder, args.project_file or str(render_folder/'timeline-project.json'), str(args.token))
        raise SystemExit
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
        worker(folder, str(args.token), only=args.only_request)
    except Exception:
        logging.exception('Studio recording worker failed')
        raise

"""Plan by default. Only --record starts CS2; --finish uses saved results."""
import argparse,json,uuid
from pathlib import Path
from single import record, QueueRecordingRequest, studio
from export_video import export_video
from montage import compose
from single import data
from checkpoints import execute,reconcile,valid
from visuals import Visual,PRESETS,input_tracks

def choose(source,maps,rounds,minimum,pov,sky):
    jobs=[]
    for job in source.requests:
        if maps and job.demo.map_name not in maps: continue
        if not job.events or len(job.events)<minimum: continue
        if rounds and job.events[0].round not in rounds: continue
        if not Path(job.demo.demo_path).is_file(): raise FileNotFoundError(job.demo.demo_path)
        copy=job.model_copy(deep=True)
        copy.request_id=str(uuid.uuid4())
        copy.options.enable_victim_pov=pov
        jobs.append(copy)
    if not jobs: raise ValueError('No matching clips')
    return QueueRecordingRequest(requests=jobs,skybox={'id':studio.normalize_skybox_id(sky)})

def ordered(queue,results):
    found={r['request_id']:r for r in results}
    if len(found)!=len(results): raise ValueError('Duplicate result IDs')
    paths=[]
    for job in queue.requests:
        r=found.get(job.request_id,{})
        path=Path(r.get('output_path') or '')
        if not valid(r):
            raise ValueError('Missing or failed recording: '+job.request_id)
        paths.append(path)
    return paths

def write_plan(queue,visual,folder):
    plans=[]
    for job in queue.requests:
        plan=studio.build_plan(job)
        if not any(not s.disabled for s in plan.segments): raise ValueError(job.request_id)
        plans.append(dict(plan.model_dump(mode='json'),map_name=job.demo.map_name))
    if visual.keys:
        tracks=input_tracks(plans)
        (folder/'keys.json').write_text(json.dumps(tracks),encoding='utf8')
    export_video(plans,folder)
    (folder/'queue.json').write_text(queue.model_dump_json(exclude_none=True),encoding='utf8')
    (folder/'plans.json').write_text(json.dumps(plans),encoding='utf8')
    return plans

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('queue',type=Path)
    p.add_argument('--map',action='append')
    p.add_argument('--round',action='append',type=int)
    p.add_argument('--minimum',type=int,default=1)
    p.add_argument('--victim',action='store_true')
    preset=p.add_mutually_exclusive_group()
    preset.add_argument('--preset',choices=list(PRESETS),default='clean')
    preset.add_argument('--settings',type=Path)
    p.add_argument('--skybox',choices=['default','cartoon1'])
    p.add_argument('--transition',choices=['none','fade','flash','dip_black'],default='fade')
    mode=p.add_mutually_exclusive_group()
    mode.add_argument('--record',action='store_true')
    mode.add_argument('--finish',type=Path)
    p.add_argument('--resume',action='store_true',help='Read an existing batch queue, add --record to retry missing requests')
    p.add_argument('--quick-cut',action='store_true',help='Trim around primary kills and overlay a kill counter')
    args=p.parse_args()
    receipts=data/'recording_results'
    source=QueueRecordingRequest.model_validate_json(args.queue.read_bytes())
    if args.resume:
        if args.finish: p.error('Choose either --resume or --finish')
        folder=args.queue.parent
        visual=Visual.model_validate_json((folder/'settings.json').read_bytes())
        queue=QueueRecordingRequest(requests=source.requests)
        visual.apply(queue)
        if queue.model_dump()!=source.model_dump(): p.error('Saved queue and preset do not match')
        done,todo=reconcile(queue,folder,receipts)
        print(len(done),'complete,',len(todo),'remaining')
        if not args.record: return
        if todo:
            check=visual.check(j.demo.map_name for j in todo)
            if check['errors']: p.error(str(check['errors']))
            if any(not Path(j.demo.demo_path).is_file() for j in todo): p.error('Missing demo')
        results=execute(queue,folder,receipts,record)
    elif args.finish:
        queue=source
        results=json.loads(args.finish.read_text(encoding='utf8'))
        folder=args.finish.parent
    else:
        settings=json.loads(args.settings.read_text(encoding='utf-8-sig')) if args.settings else PRESETS[args.preset].copy()
        if args.skybox: settings['skybox']=args.skybox
        visual=Visual.model_validate(settings)
        queue=choose(source,args.map,args.round,args.minimum,args.victim,visual.skybox)
        visual.apply(queue)
        check=visual.check(j.demo.map_name for j in queue.requests)
        folder=args.queue.parent/('batch-'+uuid.uuid4().hex[:10])
        folder.mkdir()
        print(folder,flush=True)
        (folder/'settings.json').write_text(visual.model_dump_json(indent=2),encoding='utf8')
        (folder/'preflight.json').write_text(json.dumps(check,ensure_ascii=False,indent=2),encoding='utf8')
        for error in check['errors']: print(error)
        if args.record and check['errors']: p.error('Recording blocked by preflight')
        plans=write_plan(queue,visual,folder)
        print(len(plans),'jobs',sum(len(p['segments']) for p in plans),'segments')
        reconcile(queue,folder,receipts)
        if not args.record: return
        results=execute(queue,folder,receipts,record)
    paths=ordered(queue,results)
    if args.quick_cut:
        from highlights import cut
        by_id={r['request_id']:r for r in results}
        cut([by_id[j.request_id] for j in queue.requests],folder/'quick-cut.mp4')
    else:
        compose(paths,folder/'highlights.mp4',args.transition)

if __name__=='__main__': main()

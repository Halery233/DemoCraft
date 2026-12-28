"""Create native linked LiteCut projects from ordered Studio recording receipts."""
import asyncio,json,os,subprocess,tempfile,uuid
from pathlib import Path
from recording_worker import read,save,valid
from app.features.lite_cut.project_file import (build_linked_project_document,decode_linked_project_document,
    encode_linked_project_document,import_linked_project_document)
from app.features.lite_cut.project_codec import serialize_project_body
from app.features.lite_cut.asset_executor import probe_linked_asset
from app.features.lite_cut.dependencies import build_lite_cut_services
from app.features.lite_cut.db import LiteCutDB
from app.features.lite_cut.render_pipeline import export_lite_cut_project

def ffmpeg():
    ff=Path(read(Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json')['ffmpeg_path'])
    if not ff.is_file(): raise FileNotFoundError(ff)
    os.environ['PATH']=str(ff.parent)+os.pathsep+os.environ['PATH']
    return ff

async def create(results,folder):
    ff=ffmpeg()
    folder=folder.resolve()
    folder.mkdir(exist_ok=True,parents=True)
    project=folder/'Studio.litecut'
    if project.exists(): raise FileExistsError(project)
    video,audio,marks,labels,assets=[],[],[],[],[]
    offset=0
    for i,r in enumerate(results,1):
        if not valid(r): raise ValueError('Missing source')
        src=Path(r['output_path']).resolve()
        facts=await probe_linked_asset(str(src))
        duration=facts['duration_sec']
        if not duration: raise ValueError('Unknown clip duration')
        timing=dict(source_type='file',timeline_start=offset,trim_in=0,trim_out=duration)
        assets.append(dict(facts,file_path=str(src),origin_metadata=dict(clip_id=r['request_id'],kill_markers=r.get('kill_markers',[]))))
        video.append(dict(timing,id=f'video-{i}',file_path=str(src),muted=True,meta=dict(kind='video',duration_sec=duration)))
        if facts.get('audio_codec_name'):
            sound=folder/f'Game-{i:03}.m4a'
            subprocess.run([ff,'-nostdin','-loglevel','error','-n','-i',src,'-map','0:a:0','-vn','-c:a','aac','-b:a','192k',sound],check=True)
            audio_facts=await probe_linked_asset(str(sound))
            assets.append(dict(audio_facts,file_path=str(sound)))
            audio.append(dict(timing,id=f'audio-{i}',file_path=str(sound),meta=dict(kind='audio',duration_sec=audio_facts['duration_sec'])))
        hits=sorted({float(m['video_sec']) for m in r.get('kill_markers',[]) if m.get('kind')=='kill' and m.get('perspective')=='killer' and 0<=float(m['video_sec'])<duration})
        for k,t in enumerate(hits):
            label=f'{k+1:02} KILL'+('S' if k else '')
            marks.append(dict(id=f'm-{i}-{k}',label=label,time_sec=offset+t,color='#FFD252'))
            length=min(0.9,(hits[k+1] if k+1<len(hits) else duration)-t)
            if length>=.13 and len(labels)<32:
                labels.append(dict(id=f't-{i}-{k}',type='text',meta={'studio_kill_label':True},timeline_start=offset+t,duration=length,
                    text=dict(content=label,font_size=36,font_weight=700,fill_color='#FFD252'),
                    transform=dict(x=.5,y=.65,width=.2,height=.08)))
        offset+=duration
    if len(marks)>500: raise ValueError('LiteCut allows 500 markers per project; split this batch')
    if not video: raise ValueError('Empty timeline')
    body=serialize_project_body(dict(schema_version=3,output=dict(width=1920,height=1080,fps=60),
        tracks=[dict(id='v1',type='video',label='V1',name='回放画面',clips=video),
                dict(id='a1',type='audio',label='A1',name='游戏原声',clips=audio)],markers=marks,overlays=labels))
    doc=build_linked_project_document(dict(name='CS2 Studio Highlights',body=body),assets,{})
    payload=encode_linked_project_document(doc)
    decode_linked_project_document(payload)
    with project.open('xb') as f:f.write(payload)
    return project

async def reopen(project):
    ffmpeg()
    doc=decode_linked_project_document(project.read_bytes())
    with tempfile.TemporaryDirectory(dir=project.parent,ignore_cleanup_errors=True) as tmp:
        db=LiteCutDB(Path(tmp)/'verify.db')
        await db.init_tables()
        result=await import_linked_project_document(doc,build_lite_cut_services(db))
        if result['offline_asset_count']: raise ValueError('Offline or changed source')
        restored=await db.get_project(int(result['id']))
        return restored['body']

def render(body,output):
    if output.exists(): raise FileExistsError(output)
    return export_lite_cut_project(ffmpeg_bin=ffmpeg(),project_body=body,clip_path_by_id={},
        output_path_str=str(output.resolve()),montage_encoder='libx264')

async def build(results,base,preview=False):
    folder=base/('edit-'+uuid.uuid4().hex[:12])
    project=await create(results,folder)
    print(project,flush=True)
    body=await reopen(project)
    info=dict(path=str(project),tracks=[len(t['clips']) for t in body['tracks']],markers=len(body['markers']),labels=len(body['overlays']))
    save(folder/'verified.json',info)
    if preview: render(body,folder/'preview.mp4')
    return info

if __name__=='__main__':
    import sys
    results=[]
    for name in sys.argv[2:]:
        raw=read(Path(name))
        results.extend(raw if isinstance(raw,list) else [raw])
    print(asyncio.run(build(results,Path(sys.argv[1]).resolve(),True)))

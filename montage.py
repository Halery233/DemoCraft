import json,sys,os,subprocess
from pathlib import Path
import studio
from app.video_composer import compose_montage

def compose(files,output,transition="fade",seconds=0.35,transitions_list=None):
    settings=Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json'
    ff=Path(json.loads(settings.read_text(encoding='utf8'))['ffmpeg_path'])
    if output.exists() or not files or not all(f.is_file() for f in files):
        raise ValueError('Need existing source clips and a new output path')
    ids=list(range(1,len(files)+1))
    if isinstance(transitions_list,list):
        transitions={}
        for idx,cid in enumerate(ids[:-1]):
            t=transitions_list[idx] if idx<len(transitions_list) else transition
            if t and t!='none':
                transitions[str(cid)]=dict(type=t,duration=seconds)
    else:
        transitions={} if transition=='none' else {str(i):dict(type=transition,duration=seconds) for i in ids[:-1]}
    compose_montage(clip_row_ids=ids,transitions=transitions,ffmpeg_bin=ff,clip_paths=files,intro_path=None,outro_path=None,bgm_path=None,output_path=output)
    subprocess.run([ff.with_name('ffprobe.exe'),'-v','error','-show_entries','stream=codec_name,width,height:format=duration',output],check=True)

if __name__=='__main__':
    compose([Path(x).resolve() for x in sys.argv[2:]],Path(sys.argv[1]).resolve())


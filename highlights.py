"""Cut OBS results around kill markers; use a shared 60 fps edit timeline."""
import json,math,os,subprocess,sys,tempfile
from pathlib import Path
from keys_preview import stamp

def windows(times,duration,lead=1.75,tail=1.10):
    spans=[]
    for t in sorted(set(times)):
        if not 0<=t<duration: raise ValueError('Invalid kill marker')
        a,b=max(0,t-lead),min(t+tail,duration)
        if spans and a-spans[-1][1]<0.65:
            spans[-1][1]=b
            spans[-1][2].append(t)
        else: spans.append([a,b,[t]])
    return spans

def cut(results,output):
    output=Path(output).resolve()
    if output.exists(): raise FileExistsError(output)
    config=Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json'
    ff=Path(json.loads(config.read_text(encoding='utf8'))['ffmpeg_path'])
    cmd=[ff,'-nostdin','-loglevel','error','-n']
    graph=[]
    timeline=[]
    frames=0
    captions=["""[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: K,Arial,39,&H00FFFFFF,&H00FFFFFF,&H0018130F,&H6618130F,-1,0,0,0,100,100,1,0,1,2,1,5,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"""]
    for r in results:
        src=Path(r['output_path']).resolve()
        if not r['success'] or not src.is_file(): raise ValueError('Incomplete recording')
        duration=float(subprocess.check_output([ff.with_name('ffprobe.exe'),'-v','error','-show_entries','format=duration','-of','csv=p=0',src]))
        times=[m['video_sec'] for m in r['kill_markers'] if m['kind']=='kill' and m['perspective']=='killer']
        if not times: raise ValueError('No primary kill markers for '+src.name)
        count=0
        for start,end,hits in windows(times,duration):
            i=len(timeline)
            n=round((end-start)*60)
            length=n/60
            cmd.extend(['-ss',str(start),'-t',str(length),'-i',str(src)])
            graph.extend([f'[{i}:v]fps=60,scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p,tpad=stop_mode=clone:stop_duration=0.1,trim=end_frame={n},setpts=PTS-STARTPTS[v{i}]',
                f'[{i}:a:0]aresample=48000,aformat=channel_layouts=stereo,apad,atrim=duration={length},asetpts=PTS-STARTPTS,afade=in:d=0.025,afade=out:st={length-.04}:d=0.04[a{i}]'])
            marks=[frames/60+t-start for t in hits]
            timeline.append(dict(source=src.name,start=start,frames=n,offset=frames/60,marks=marks))
            frames+=n
            for k,t in enumerate(marks):
                count+=1
                stop=min(t+1,frames/60,marks[k+1] if k+1<len(marks) else frames/60)
                if stop-t<0.11: continue
                captions.append(fr'Dialogue: 0,{stamp(t)},{stamp(stop)},K,,0,0,0,,{{\move(960,730,960,701,0,170)\fad(30,175)\fscx125\fscy125\t(0,140,\fscx100\fscy100)\1c&H53DBFF&}}{count:02} {{\1c&HFFFFFF&\fs27}}KILL{"S" if count>1 else ""}')
    graph.append(''.join(f'[v{i}][a{i}]' for i in range(len(timeline)))+f'concat=n={len(timeline)}:v=1:a=1[v][a];[v]ass=fx.ass[video]')
    with tempfile.TemporaryDirectory(dir=output.parent) as tmp:
        (Path(tmp)/'fx.ass').write_text('\n'.join(captions),encoding='utf8')
        movie=Path(tmp)/'edit.mp4'
        subprocess.run(cmd+['-filter_complex_threads','3','-filter_complex',';'.join(graph),'-map','[video]','-map','[a]','-c:v','libx264','-preset','veryfast','-crf','18','-c:a','aac','-movflags','+faststart',movie],cwd=tmp,check=True)
        movie.rename(output)
    output.with_suffix('.timeline.json').write_text(json.dumps(timeline,indent=2),encoding='utf8')

if __name__=='__main__':
    results=[]
    for file in sys.argv[2:]:
        obj=json.loads(Path(file).read_text(encoding='utf8'))
        results.extend(obj if isinstance(obj,list) else [obj])
    cut(results,sys.argv[1])


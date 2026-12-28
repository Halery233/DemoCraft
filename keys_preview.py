"""Render one continuous OBS segment using its own kill marker as sync point."""
import json,sys,os,subprocess
from pathlib import Path
import single
from visuals import input_tracks

def stamp(sec):
    n=max(0,round(sec*100))
    return f'{n//360000}:{n//6000%60:02}:{n//100%60:02}.{n%100:02}'

def overlay(folder,output):
    result=json.loads((folder/'single-result.json').read_text(encoding='utf8'))[0]
    seg,=result['planned_segments']
    marker=result['kill_markers'][0]
    jobs=json.loads((folder/'queue.json').read_text(encoding='utf8'))['requests']
    job,=[j for j in jobs if j['target_player']['steamid64']==seg['target_steamid64'] and marker['tick'] in [e['tick'] for e in j['events']] and j['demo']['map_name'] in result['output_filename']]
    rate=job['demo']['tick_rate']
    start=marker['tick']-round(marker['video_sec']*rate)
    end=start+round(result['recorded_clip_duration_sec']*rate)
    segment=dict(seg,start_tick=start,end_tick=end,disabled=False)
    track,=input_tracks([dict(demo_path=job['demo']['demo_path'],tick_rate=rate,request_id=result['request_id'],segments=[segment])])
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
        state=None
        for tick,pressed in track['changes']+[(end,[])]:
            new=key in pressed
            if new==state and tick!=end:continue
            if state is not None and tick>prev:
                color=r'{\1c&H101820&\3c&H56E7FF&\3a&H00&}' if state else ''
                lines.append(fr'Dialogue: 0,{stamp((prev-start)/rate)},{stamp((tick-start)/rate)},Key,,0,0,0,,{{\pos({[676,746,816,886,995,1140,1270][i]},986)}}{color} {label} ')
            state,prev=new,tick
    ass=output.with_suffix('.ass')
    ass.write_text('\n'.join(lines),encoding='utf8')
    ff=json.loads((Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json').read_text(encoding='utf8'))['ffmpeg_path']
    subprocess.run([ff,'-n','-loglevel','error','-i',result['output_path'],'-vf','ass='+ass.name,'-c:v','libx264','-preset','veryfast','-crf','18','-pix_fmt','yuv420p','-c:a','copy',output.name],cwd=output.parent,check=True)
if __name__=='__main__':overlay(Path(sys.argv[1]),Path(sys.argv[2]))

"""Validated, portable visual settings. Never accept console text or OBS credentials."""
import json,os,re
from pathlib import Path
from typing import Literal
from pydantic import BaseModel,ConfigDict,Field,field_validator
import studio
from app.skybox_vpk import CHROMA_SKYBOX_IDS,SKYBOX_IDS,compose_recording_skybox_vpk,read_inline_vpk
from app.map_material_vpk import compose_recording_map_material_vpk
from app.mapfx_scene import compose_scene,parse_scene
from app.weather_effects import normalize_weather_effect_id,visual_layer_console_commands

ROOT=Path(__file__).resolve().parent
POV=ROOT/'insight/pov'
_LEGACY_TO_SCENE={
    'rain':'fx2.rain.wet.100',
    'snow':'fx2.snow.snow.010',
    'night_storm':'fx2.night_storm.wet.101',
    'downpour':'fx2.rain.wet.200',
    'thunderstorm':'fx2.night_storm.wet.202',
    'sleet':'fx2.rain.wet.110',
    'blizzard':'fx2.snow.snow.020',
    'thundersnow':'fx2.night_storm.wet.222',
}
PRESETS={
    'clean':{},
    'aurora':dict(skybox='cartoon1',flash=0.35),
    'pov':dict(hud='pov',keys=False,stats=False,radar=True),
    'tactical':dict(hud='spectator',xray=True,radar=True,trajectory=True),
    'reflection':dict(material='waxed_reflection'),
    'rain':dict(weather='rain'),
    'winter':dict(weather='snow'),
    'storm':dict(weather='night_storm'),
}

class Visual(BaseModel):
    model_config=ConfigDict(extra='forbid',strict=True,allow_inf_nan=False)
    skybox:str='default'
    material:Literal['default','waxed_reflection','waxed_reflection_strong','snow_ground']='default'
    weather:str='default'
    crosshair:Literal['default','white','green','cyan','yellow','none']='default'
    hud:Literal['clean','spectator','pov']='clean'
    keys:bool=False
    keys_position:Literal['bottom_center','minimap_below','weapon_right']='bottom_center'
    keys_audio:bool=False
    stats:bool=False
    radar:bool=False
    radar_mode:int=Field(default=0,ge=-1,le=1)
    teamcounter_numeric:bool=False
    xray:bool=False
    trajectory:bool=False
    voice:Literal['all','team','enemy','mute']='mute'
    flash:float=Field(default=1.0,ge=0,le=1)
    resolution:str='native'
    before:float=Field(default=3.,ge=0,le=5)
    after:float=Field(default=2.,ge=0.5,le=10)
    fov:int=Field(default=0,ge=0,le=130)
    viewmodel_fov_68:bool=False
    third_person:bool=False
    hide_clan_tags:bool=True
    tv_nochat:bool=True
    persistent_killfeed:bool=False
    victim:bool=False
    victim_pre:float=Field(default=3.,ge=0,le=5)
    victim_post:float=Field(default=1.5,ge=0.5,le=5)
    victim_interleave:bool=False

    @field_validator('skybox')
    @classmethod
    def _validate_skybox(cls,value:str)->str:
        normalized=str(value or 'default').strip().lower()
        if normalized not in SKYBOX_IDS:
            raise ValueError(f'Unsupported skybox: {value}')
        return normalized

    @field_validator('weather')
    @classmethod
    def _validate_weather(cls,value:str)->str:
        return normalize_weather_effect_id(value)

    @field_validator('resolution')
    @classmethod
    def _validate_resolution(cls,value:str)->str:
        if value=='native':
            return value
        match=re.fullmatch(r'(\d+)x(\d+)',value)
        if not match:
            raise ValueError('Resolution must be native or WxH')
        w,h=int(match.group(1)),int(match.group(2))
        if not (640<=w<=7680 and 480<=h<=4320):
            raise ValueError('Resolution out of supported range')
        return f'{w}x{h}'

    def apply(self,queue):
        pov=self.hud=='pov'
        if pov and self.flash!=1:
            raise ValueError('POV HUD requires full flash opacity')
        if self.stats and not (pov or self.keys or self.voice!='mute'):
            raise ValueError('Combat stats require the recording HUD')
        warm=dict(cl_draw_only_deathnotices=self.hud=='clean',spec_show_xray=int(self.xray),
            hide_grenade_trajectory_pip=not self.trajectory,spectator_flashbang_opacity=self.flash,
            hide_clan_tags=self.hide_clan_tags,tv_nochat=self.tv_nochat,
            persistent_killfeed=self.persistent_killfeed,viewmodel_fov_68=self.viewmodel_fov_68,
            third_person_camera=self.third_person)
        if self.crosshair!='default':
            warm['anyhud']=dict(version=2,coordinateSpace='travel',enabled=True,
                defaultVisible=True,crosshairPreset=self.crosshair,components={})
        if self.fov>0:
            warm.update(apply_fov=True,fov_cs_debug=self.fov)
        if self.resolution!='native':
            w,h=map(int,self.resolution.split('x'))
            ratio=w/h
            if abs(ratio-4/3)<0.08:
                aspect='4:3'
            elif abs(ratio-16/10)<0.08:
                aspect='16:10'
            else:
                aspect='16:9'
            warm.update(resolution_width=w,resolution_height=h,aspect_ratio=aspect)
        queue.warmup=warm
        effective_radar = self.radar_mode if self.radar else -1
        queue.pov_hud=dict(
            enabled=pov,
            voice_mode=self.voice,
            input_hud_enabled=self.keys,
            input_hud_position=self.keys_position,
            input_audio_enabled=self.keys_audio,
            combat_stats_hud_enabled=self.stats,
            radar_mode=effective_radar,
            teamcounter_numeric=self.teamcounter_numeric,
        )
        queue.skybox={'id':self.skybox}
        queue.weather={'id':self.weather}
        queue.map_material={'id':self.material}
        for job in queue.requests:
            job.options.highlight_pre_sec=self.before
            job.options.highlight_post_sec=self.after
            if getattr(job.options,'recording_mode',None)!='death_compilation':
                job.options.enable_victim_pov=self.victim
                job.options.victim_pov_pre_sec=self.victim_pre
                job.options.victim_pov_post_sec=self.victim_post
                job.options.interleave_pov_pairs=self.victim_interleave

    def check(self,maps):
        errors=[]
        assets=None
        needs_mapfx=(self.material!='default' or self.weather!='default' or self.skybox in CHROMA_SKYBOX_IDS)
        if needs_mapfx:
            from app.mapfx_assets import resource_root,MapFxError
            try:
                path=Path(os.environ['APPDATA'])/'CS2 Insight Agent/data/cs2-insight.config.json'
                cs2_path = os.environ.get('DEMOCRAFT_CS2_PATH')
                if cs2_path is None:
                    cs2_path = json.loads(path.read_text(encoding='utf8'))['cs2_path']
                assets=resource_root(cs2_path)
            except (OSError,MapFxError,KeyError,ValueError) as exc:
                errors.append('MapFX: '+str(exc))
        base=None
        if self.hud=='pov' or self.keys or self.voice!='mute':
            name='pov_voice_template.vpk' if self.hud=='pov' else 'pov_advanced_playback_template.vpk'
            base=(POV/name).read_bytes()
            read_inline_vpk(base)
        if self.keys and not (ROOT/'insight/tools/demo-input-hud-track.exe').is_file():
            errors.append('Missing input HUD extractor')
        entries={}
        for m in sorted(set(maps)):
            data=base
            try:
                if assets and self.weather!='default':
                    weather=assets/'weather_effects'
                    scene=parse_scene(self.weather)
                    if scene is not None:
                        data=compose_scene(weather,scene,m,data)
                    elif self.weather in _LEGACY_TO_SCENE and (weather/'scene_v2').is_dir():
                        data=compose_scene(weather,parse_scene(_LEGACY_TO_SCENE[self.weather]),m,data)
                    elif self.weather=='rain':
                        from app.weather_particle_vpk import compose_rain_particle_override_vpk
                        data=compose_recording_map_material_vpk(assets_dir=assets/'map_materials',material_id='rain_puddles',map_name=m,base_vpk_bytes=data)
                        data=compose_rain_particle_override_vpk(assets_dir=weather/'rain_particles',map_name=m,base_vpk_bytes=data).vpk_bytes
                    else:
                        from app.snow_vpk import compose_snow_vpk
                        from app.night_storm_vpk import compose_night_storm_vpk
                        build=compose_snow_vpk if self.weather=='snow' else compose_night_storm_vpk
                        data=build(assets_dir=weather/self.weather,map_name=m,base_vpk_bytes=data)
                if self.material!='default' and assets:
                    data=compose_recording_map_material_vpk(assets_dir=assets/'map_materials',material_id=self.material,map_name=m,base_vpk_bytes=data)
                if self.skybox!='default':
                    if self.skybox in CHROMA_SKYBOX_IDS and assets:
                        if not ((assets/'chroma_main_maps').is_dir() and (assets/'chroma_skybox_children').is_dir()):
                            raise ValueError('MapFX chroma assets missing')
                    data=compose_recording_skybox_vpk(builtin_assets_dir=POV/'skyboxes',skybox_id=self.skybox,map_name=m,base_vpk_bytes=data)
                entries[m]=len(read_inline_vpk(data)) if data else 0
            except Exception as exc:
                errors.append(f'{m}: {exc}')
        return dict(errors=errors,template_entries=entries,lighting=visual_layer_console_commands(
            map_material_id=self.material,weather_effect_id=self.weather))

def input_tracks(plans):
    from app.input_command import load_input_report,extract_player_input_track
    tracks=[]
    reports={}
    for p in plans:
        path=p['demo_path']
        if path not in reports:
            reports[path]=load_input_report(path)
        for s in p['segments']:
            if s['disabled']: continue
            frames=extract_player_input_track(reports[path],steamid=s['target_steamid64'],
                player_name=s['target_player_name'],start_tick=s['start_tick'],end_tick=s['end_tick'],
                max_frames=s['end_tick']-s['start_tick']+1)
            changes=[]
            for frame in frames:
                keys=[k for k,v in frame.items() if k!='tick' and v]
                if not changes or changes[-1][1]!=keys: changes.append([frame['tick'],keys])
            tracks.append(dict(request=p['request_id'],segment=s['segment_index'],steam=s['target_steamid64'],
                start=s['start_tick'],end=s['end_tick'],rate=p['tick_rate'],changes=changes))
    return tracks

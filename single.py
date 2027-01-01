import os,sys,json,asyncio,hashlib,uuid
import socket
import subprocess
import time
from pathlib import Path
out=Path('runs/76561198863589023').resolve()
data=Path(__file__).resolve().parent/'runs'/'runtime'
data.mkdir(exist_ok=True)
os.environ.update(CS2_INSIGHT_DATA_DIR=str(data),CS2_INSIGHT_PORT='19937')
import studio
os.environ.setdefault('CS2_INSIGHT_INPUT_EXTRACTOR',str(studio.root/'insight/tools/demo-input-hud-track.exe'))
from app.skybox_vpk import compose_recording_skybox_vpk,read_inline_vpk,MAP_SKY_MATERIAL_PATHS
from app.recording.api import QueueRecordingRequest
from app.cs2_config_backup import is_restore_required
from app.env_utils import detect_obs_path
from app.recording.executor.obs_client import OBSClient, OBSRecordError
from app.recording.api import execute_recording_queue
import uvicorn

def snapshot(cfg):
    root=Path(cfg['cs2_path']).parents[2]
    import winreg
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER,r'Software\Valve\Steam') as key:
        userdata=Path(winreg.QueryValueEx(key,'SteamPath')[0])/'userdata'
    files=list(userdata.glob('*/730/local/cfg/*.vcfg'))+[root/'csgo/gameinfo.gi']
    return {str(p):hashlib.sha256(p.read_bytes()).hexdigest() for p in files if p.exists()}

async def run(queue,result_path):
    from app.main import app
    from fastapi import FastAPI
    from app.api.gsi import router
    gsi=FastAPI()
    gsi.include_router(router)
    assert '/api/gsi/cs2' in gsi.openapi()['paths']
    server=uvicorn.Server(uvicorn.Config(gsi,host='127.0.0.1',port=19937,access_log=False))
    async with app.router.lifespan_context(app):
        task=asyncio.create_task(server.serve())
        try:
            while not server.started:
                if task.done(): return await task
                await asyncio.sleep(.1)
            result=await execute_recording_queue(queue,None)
            result_path.write_text(json.dumps(result,default=str),encoding='utf8')
            return result
        finally:
            server.should_exit=True
            await task

def ensure_obs(config):
    """Start the configured local OBS if necessary without rewriting OBS settings."""
    from app.obs_bootstrap import _default_process_checker

    def listening():
        try:
            with socket.create_connection((config.host, config.port), timeout=0.5):
                return True
        except OSError:
            return False

    if listening():
        return
    saved = Path(config.obs_path or "")
    executable = saved if saved.is_file() else Path(detect_obs_path() or "")
    if not executable.is_file():
        raise FileNotFoundError("OBS executable unavailable")
    if not _default_process_checker(str(executable)):
        startup = subprocess.STARTUPINFO()
        startup.dwFlags |= subprocess.STARTF_USESHOWWINDOW
        startup.wShowWindow = subprocess.SW_HIDE
        try:
            subprocess.Popen(
                [str(executable), "--minimize-to-tray"],
                cwd=executable.parent,
                startupinfo=startup,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
        except OSError as error:
            if getattr(error, "winerror", None) != 740:
                raise
            # Use the normal Windows shell launch when OBS requires elevation.
            os.startfile(str(executable), "open", "--minimize-to-tray", str(executable.parent), 0)
    deadline = time.monotonic() + 25
    while time.monotonic() < deadline:
        if listening():
            return
        time.sleep(0.5)
    raise RuntimeError("OBS WebSocket did not become ready")


def record(queue,result_path):
    origin=Path(os.environ['APPDATA'])/'CS2 Insight Agent/data'
    file='cs2-insight.config.json'
    cfg=json.loads((origin/file).read_text(encoding='utf8'))
    if 'DEMOCRAFT_CS2_PATH' in os.environ:
        cfg['cs2_path'] = os.environ['DEMOCRAFT_CS2_PATH']
        if not Path(cfg['cs2_path']).is_file():
            raise FileNotFoundError('CS2 executable not found')
    if cfg['obs']['host'] not in ('localhost','127.0.0.1') or is_restore_required():
        raise RuntimeError('Check local OBS host and pending restore state')
    for base in (origin,out/'runtime'):
        state=base/'.cs2_config_backup/recording_state.json'
        if state.exists() and json.loads(state.read_text(encoding='utf8'))['status']!='recorded':
            raise RuntimeError('Check previous recording state: '+str(state))
    settings={k:cfg[k] for k in ['cs2_path','ffmpeg_path','obs_game_scene_name','obs_black_scene_name'] if k in cfg}
    settings['experimental']=dict(cfg.get('experimental') or {},pov_enabled=True)
    if 'cs2_extra_launch_args' in cfg:
        settings['cs2_extra_launch_args']=cfg['cs2_extra_launch_args']
    if 'montage_encoder' in cfg:
        settings['montage_encoder']=cfg['montage_encoder']
    settings['obs']=dict(cfg['obs'],password='')
    (data/file).write_text(json.dumps(settings),encoding='utf8')
    queue.obs=cfg['obs']
    from app.env_utils import OBSConfig
    obs_config=OBSConfig(**cfg['obs'])
    ensure_obs(obs_config)
    obs=OBSClient(obs_config)
    obs.connect()
    try:
        # The transport can accept clients before OBS initializes its outputs.
        for attempt in range(12):
            try:
                active = obs.get_record_status()['outputActive']
                break
            except OBSRecordError:
                if attempt == 11:
                    raise
                time.sleep(0.5)
        if active:
            raise RuntimeError('OBS already recording')
        rec_dir=str(cfg.get('recording_output_dir') or '').strip()
        if rec_dir:
            target_dir=Path(rec_dir).resolve()
            target_dir.mkdir(parents=True,exist_ok=True)
            from obswebsocket import requests as obs_requests
            set_dir_req=getattr(obs_requests,'SetRecordDirectory',None)
            if set_dir_req is not None and getattr(obs,'_ws',None) is not None:
                obs._ws.call(set_dir_req(recordDirectory=str(target_dir)))
        if cfg['obs_game_scene_name'] not in obs.get_scene_names(): raise RuntimeError('Missing OBS scene')
        before=snapshot(cfg)
        (result_path.with_suffix('.before.json')).write_text(json.dumps(before))
        try: result=asyncio.run(run(queue,result_path))
        finally:
            after=snapshot(cfg)
            if before!=after or is_restore_required() or obs.get_record_status()['outputActive']:
                raise RuntimeError('Check game settings and OBS before continuing')
        return result
    finally: obs.disconnect()

if __name__=='__main__':
    raw=json.loads((out/'queue.json').read_text(encoding='utf8'))
    for m in sorted({j['demo']['map_name'] for j in raw['requests']}):
        v=compose_recording_skybox_vpk(builtin_assets_dir=Path('insight/pov/skyboxes'),skybox_id='cartoon1',map_name=m)
        assert set(MAP_SKY_MATERIAL_PATHS[m])<=set(read_inline_vpk(v))
        print(m,len(v))
    j=next(j for j in raw['requests'] if j['demo']['map_name']=='de_inferno' and j['events'][0]['round']==15)
    j['options']['enable_victim_pov']=False
    j['request_id']=str(uuid.uuid4())
    queue=QueueRecordingRequest(requests=[j],skybox=raw['skybox'])
    assert len(studio.build_plan(queue.requests[0]).segments)==1
    if '--record' not in sys.argv: sys.exit()
    record(queue,out/'single-result.json')

from pathlib import Path
import os,socket,secrets,tempfile,subprocess,sys
root=Path(__file__).resolve().parent
project=root/'upstream'
pg=project/'static/postgres/bin'
env=dict(os.environ,CS2_STUDIO_ROOT=str(root),STUDIO_TEST_PLAYER=sys.argv[1],STUDIO_TEST_PASSWORD=secrets.token_hex(24))
env['PATH']=str(project/'node_modules/.bin')+os.pathsep+env['PATH']
with socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    port=sock.getsockname()[1]
env['STUDIO_TEST_PORT']=str(port)
with tempfile.TemporaryDirectory(dir=root/'runs',ignore_cleanup_errors=True) as tmp:
    pw=Path(tmp)/'password'
    pw.write_text(env['STUDIO_TEST_PASSWORD'])
    cluster=Path(tmp)/'pg'
    subprocess.run([pg/'initdb.exe','-D',cluster,'-U','studio_test','--encoding=UTF8','--locale=C','--auth=scram-sha-256','--pwfile',pw],check=True)
    pw.unlink()
    ctl=[pg/'pg_ctl.exe','-D',cluster,'-w']
    subprocess.run(ctl+['-l',Path(tmp)/'pg.log','-o',f'-p {port} -h 127.0.0.1','start'],check=True)
    try:
        subprocess.run([project/'node_modules/.bin/vp.cmd','test','run','src/server/handlers/renderer-process/video/studio-handler.test.ts'],cwd=project,env=env,check=True)
    finally:
        subprocess.run(ctl+['stop','-m','fast'],check=True)

import single
from app import mapfx_download as fx

if __name__=='__main__':
    if fx.status('')['status']!='ready':
        fx.run_install(lambda *args: print(*args,flush=True))
    print(fx.status('',check_updates=True))

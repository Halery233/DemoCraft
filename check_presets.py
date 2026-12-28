import single,json
from visuals import Visual,PRESETS
from pathlib import Path
def check(folder):
    maps=sorted({r['demo']['map_name'] for r in json.loads((folder/'queue.json').read_bytes())['requests']})
    report={}
    for key,args in PRESETS.items():
        visual=Visual(**args)
        row=report[key]=dict(settings=visual.model_dump(),maps={})
        for m in maps:
            try: item=visual.check([m])
            except (ValueError,RuntimeError,OSError) as exc: item={'errors':[str(exc)]}
            row['maps'][m]=item
            print(key,m,item.get('template_entries'),item['errors'],flush=True)
    (folder/'preset-matrix.json').write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
if __name__=='__main__':
    import sys
    check(Path(sys.argv[1]))

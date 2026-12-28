"""Reconcile Insight per-request receipts with batch results after interruptions."""
from pathlib import Path
import json,uuid
import time

def save(path,obj):
    temp=path.with_name('.'+uuid.uuid4().hex+'.tmp')
    temp.write_text(json.dumps(obj,ensure_ascii=False,indent=2,default=str),encoding='utf8')
    try:
        for attempt in range(8):
            try:
                temp.replace(path)
                break
            except PermissionError:
                if attempt == 7:
                    raise
                time.sleep(0.04 * (attempt + 1))
    finally:
        if temp.exists():
            temp.unlink(missing_ok=True)

def valid(r):
    path=Path(r.get('output_path') or '')
    return r.get('success') is True and path.is_file() and path.stat().st_size>0 and all(
        s.get('status')=='ok' for s in (r.get('segment_results') or r.get('segments') or []))

def reconcile(queue,folder,receipts):
    ids=[j.request_id for j in queue.requests]
    if len(set(ids))!=len(ids): raise ValueError('Duplicate request ID')
    found={}
    files=[folder/'results.json',*sorted(folder.glob('attempt-*.json')),*sorted(receipts.glob('*.json'))]
    for path in files:
        if path.name.endswith('.before.json') or not path.is_file(): continue
        try: obj=json.loads(path.read_bytes())
        except (ValueError,OSError): continue
        for r in obj if isinstance(obj,list) else [obj]:
            if not isinstance(r,dict):continue
            key=r.get('request_id')
            if key in ids and key not in found and valid(r): found[key]=r
    done=[found[i] for i in ids if i in found]
    todo=[j for j in queue.requests if j.request_id not in found]
    save(folder/'results.json',done)
    save(folder/'progress.json',dict(total=len(ids),completed=len(done),remaining=[j.request_id for j in todo]))
    return done,todo

def execute(queue,folder,receipts,recorder):
    done,todo=reconcile(queue,folder,receipts)
    if todo:
        attempt=folder/('attempt-'+uuid.uuid4().hex+'.json')
        try:
            recorder(queue.model_copy(update={'requests':todo},deep=True),attempt)
        finally:
            done,todo=reconcile(queue,folder,receipts)
    if todo: raise RuntimeError(f'{len(todo)} missing recordings, check progress.json')
    return done

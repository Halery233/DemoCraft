"""Attach a prior single-perspective recording to its matching analysis."""
import sys,uuid
from pathlib import Path
from recording_worker import read,save,LIBRARY,index_media,QueueRecordingRequest,Visual,valid

def recover(analysis):
    result,=read(analysis/'single-result.json')
    if not valid(result): raise ValueError('No complete recording')
    seg,=result['planned_segments']
    if seg['perspective']!='killer': raise ValueError('Expected a primary clip')
    original=QueueRecordingRequest.model_validate_json((analysis/'queue.json').read_bytes())
    job,=[j for j in original.requests if j.target_player.steamid64==seg['target_steamid64']
          and j.demo.map_name in result['output_filename'] and
          [e.tick for e in j.events]==seg['anchor_ticks']]
    job.options.enable_victim_pov=False
    job.request_id=str(uuid.UUID(result['request_id']))
    folder=LIBRARY/job.request_id
    folder.mkdir(parents=True,exist_ok=True)
    if (folder/'summary.json').exists(): return folder
    visual=Visual(skybox=original.skybox['id'])
    queue=QueueRecordingRequest(requests=[job])
    visual.apply(queue)
    media=index_media(folder,[result])
    if not media: raise ValueError('Recording probe failed')
    save(folder/'queue.json',queue.model_dump(mode='json',exclude_none=True))
    save(folder/'settings.json',visual.model_dump())
    save(folder/'results.json',[result])
    save(folder/'state.json',dict(phase='completed'))
    save(folder/'progress.json',dict(total=1,completed=1,remaining=[]))
    save(folder/'summary.json',dict(id=job.request_id,total=1,segments=1,seconds=media[0]['seconds'],
         steamId=job.target_player.steamid64,preset='imported',errors=[]))
    return folder

if __name__=='__main__': print(recover(Path(sys.argv[1])))

from batch import choose,ordered,QueueRecordingRequest
from studio import convert
import unittest,tempfile
from pathlib import Path

class Batch(unittest.TestCase):
    def setUp(self):
        tmp=tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.files=[Path(tmp.name)/f'{i}.dem' for i in range(2)]
        jobs=[]
        for i,file in enumerate(self.files):
            file.write_bytes(b'test')
            match=dict(demoFilePath=str(file),mapName='map'+str(i),tickrate=64,tickCount=5000,
                rounds=[dict(number=1,startTick=1,endTick=4000)],
                kills=[dict(roundNumber=1,tick=1000+t,killerSide=2,victimSide=3,killerSteamId='1',
                killerName='a',victimSteamId=str(t+2),victimName='b') for t in range(i+2)])
            jobs.extend(convert(match,'1'))
        self.q=QueueRecordingRequest(requests=jobs)
        self.r=[dict(request_id=j.request_id,success=True,output_path=str(f)) for j,f in zip(jobs,self.files)]
    def test_remove_request_preserves_saved_visuals(self):
        import json,uuid
        from unittest.mock import patch
        from library_bridge import update_job,save
        root=self.files[0].parent
        folder=root/str(uuid.uuid4())
        folder.mkdir()
        save(folder/'summary.json',dict(preset='clean'))
        save(folder/'queue.json',self.q.model_dump(mode='json'))
        saved=dict(skybox='cartoon5',resolution='1920x1080',hud='spectator',before=4.0)
        save(folder/'settings.json',saved)
        with patch('library_bridge._library_root',return_value=root), \
             patch('library_bridge.run_check',return_value={'errors':[]}), \
             patch('library_bridge.reconcile'), patch('library_bridge.write_plan',return_value=[]) as write:
            result=update_job(dict(jobId=folder.name,removeRequestId=self.q.requests[0].request_id))
        self.assertEqual(result['total'],1)
        self.assertEqual(write.call_args.args[0].requests[0].request_id,self.q.requests[1].request_id)
        current=json.loads((folder/'settings.json').read_bytes())
        self.assertEqual({key:current[key] for key in saved},saved)
    def test_record_control(self):
        from recording_worker import worker,read,save,Visual
        from threading import Event
        directory=self.files[0].parent
        for job in self.q.requests:
            for e in job.events:e.killer.spec_slot=2
        visual=Visual()
        visual.apply(self.q)
        save(directory/'queue.json',self.q.model_dump(mode='json'))
        save(directory/'settings.json',visual.model_dump())
        opts=dict(receipts=directory/'receipts',probe=lambda path,kind,marks:dict(kind=kind))
        halted=Event()
        def simulate(q,path):
            save(path,self.r[:1])
            save(directory/'control-first.json',dict(action='pause'))
            self.assertTrue(halted.wait(4))
        worker(directory,'first',simulate,halted.set,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'paused')
        self.assertEqual(read(directory/'progress.json')['completed'],1)
        def resume(q,path):
            self.assertEqual([j.request_id for j in q.requests],[self.r[1]['request_id']])
            save(path,self.r[1:])
        worker(directory,'second',resume,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'completed')
        self.assertEqual(len(read(directory/'media.json')),2)
        self.files[1].unlink()
        save(directory/'control-last.json',dict(action='cancel'))
        worker(directory,'last',lambda *_:self.fail('should not record'),**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'cancelled')
        self.assertEqual(len(read(directory/'media.json')),1)

    def test_record_one_request(self):
        from recording_worker import worker,read,save,Visual
        directory=self.files[0].parent
        for job in self.q.requests:
            for e in job.events:e.killer.spec_slot=2
        visual=Visual()
        visual.apply(self.q)
        save(directory/'queue.json',self.q.model_dump(mode='json'))
        save(directory/'settings.json',visual.model_dump())
        opts=dict(receipts=directory/'receipts',probe=lambda path,kind,marks:dict(kind=kind))
        first,second=[row['request_id'] for row in self.r]
        def fail(q,path):
            save(path,[dict(request_id=j.request_id,success=False,error='Lost '+j.request_id) for j in q.requests])
        worker(directory,'a',fail,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'failed')
        self.assertEqual(read(directory/'progress.json')['failures'],{first:'Lost '+first,second:'Lost '+second})
        def one(q,path):
            self.assertEqual([j.request_id for j in q.requests],[second])
            save(path,self.r[1:])
        worker(directory,'b',one,only=second,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'paused')
        self.assertEqual(read(directory/'progress.json')['remaining'],[first])
        self.assertEqual(read(directory/'progress.json')['failures'],{first:'Lost '+first})
        # A finished clip is never recorded again.
        worker(directory,'c',lambda *_:self.fail('should not record'),only=second,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'paused')
        self.assertRaises(ValueError,worker,directory,'d',fail,only='missing',**opts)
        worker(directory,'e',lambda q,path:save(path,self.r[:1]),only=first,**opts)
        self.assertEqual(read(directory/'state.json')['phase'],'completed')
        self.assertEqual(read(directory/'progress.json')['failures'],{})
    def test_export_keeps_files_of_others(self):
        from recording_worker import _export_target,_record_export_path
        root=self.files[0].parent
        first,second=root/'first',root/'second'
        first.mkdir()
        second.mkdir()
        target=root/'de_inferno_montage.mp4'
        self.assertEqual(_export_target(first,target),target)
        target.write_bytes(b'video')
        _record_export_path(first,target)
        self.assertEqual(_export_target(first,target),target)
        numbered=_export_target(second,target)
        self.assertEqual(numbered.name,'de_inferno_montage (2).mp4')
        numbered.write_bytes(b'video')
        _record_export_path(second,numbered)
        self.assertEqual(_export_target(second,target),numbered)
        self.assertEqual(_export_target(root,target).name,'de_inferno_montage (3).mp4')
    def test_finish_estimate(self):
        from recording_worker import finish_at
        self.assertEqual(finish_at(100,160,160,1,2),280000)
        self.assertEqual(finish_at(100,160,200,3,2),240000)
    def test_resume(self):
        from checkpoints import execute,save
        folder=self.files[0].parent
        reports=folder/'receipts'
        reports.mkdir()
        def interrupt(queue,path):
            save(reports/'first.json',self.r[0])
            raise InterruptedError()
        self.assertRaises(InterruptedError,execute,self.q,folder,reports,interrupt)
        def retry(queue,path):
            self.assertEqual([j.request_id for j in queue.requests],[self.r[1]['request_id']])
            save(path,self.r[1:])
        self.assertEqual(execute(self.q,folder,reports,retry),self.r)
        self.assertEqual(execute(self.q,folder,reports,None),self.r)
    def test_removed_clip_stays_removed(self):
        from checkpoints import execute,reconcile,save
        folder=self.files[0].parent
        reports=folder/'receipts'
        reports.mkdir()
        save(reports/'first.json',self.r[0])
        save(folder/'removed-clips.json',[self.r[0]['request_id']])
        done,todo=reconcile(self.q,folder,reports)
        self.assertEqual(done,[])
        self.assertEqual([j.request_id for j in todo],[self.r[1]['request_id']])
        self.assertEqual(execute(self.q,folder,reports,lambda queue,path:save(path,self.r[1:])),self.r[1:])
        self.assertTrue(self.files[0].is_file())
    def test_rhythm(self):
        from highlights import windows
        self.assertEqual(len(windows([2,5,8,18],20)),2)
        self.assertEqual(windows([.1,1.8],2)[0][:2],[0,2])
        self.assertRaises(ValueError,windows,[3],2)
    def test_order(self):
        self.assertEqual(ordered(self.q,self.r[::-1]),self.files)
    def test_reject(self):
        for bad in [self.r[:1],self.r*2,[self.r[0],dict(self.r[1],success=False)]]:
            self.assertRaises(ValueError,ordered,self.q,bad)
        self.files[0].unlink()
        self.assertRaises(ValueError,ordered,self.q,self.r)
    def test_filter(self):
        q=choose(self.q,['map1'],[1],3,True,'cartoon1')
        self.assertEqual(len(q.requests),1)
        self.assertTrue(q.requests[0].options.enable_victim_pov)
        self.assertFalse(self.q.requests[1].options.enable_victim_pov)
        self.assertRaises(ValueError,choose,self.q,None,[2],1,False,'default')

if __name__=='__main__': unittest.main()

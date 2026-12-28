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

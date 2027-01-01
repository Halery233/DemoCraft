"""Exercise the export watchdog without starting a game, recorder or real render."""
import json
import os
from pathlib import Path
import sys
import tempfile
import threading
import time
import unittest
from unittest.mock import patch

from recording_worker import ExportCancellation, _record_export_path, _run_postprocess, litecut_render, read, save
from app.montage_exceptions import MontageComposerError


class ExportRuntime(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)
        self.output = self.folder / 'temp.mp4'

    def invoke(self, script, stall=0.5, timeout=5, cancel=None, callback=None):
        _run_postprocess(
            [sys.executable, '-u', '-c', script, str(self.output)], self.output,
            'blending', stall, timeout, cancel, callback,
        )

    def test_stall_preserves_diagnostic(self):
        start = time.monotonic()
        with self.assertRaisesRegex(RuntimeError, 'stuck[\\s\\S]*no output progress'):
            self.invoke("import time,sys; print('stuck',file=sys.stderr); time.sleep(15)")
        self.assertLess(time.monotonic() - start, 5)

    def test_file_growth_keeps_silent_remux_alive(self):
        self.invoke("import time,sys\nwith open(sys.argv[1],'wb',buffering=0) as f:\n"
                    " for i in range(10): f.write(b'x'); time.sleep(0.15)", stall=0.8)
        self.assertEqual(self.output.read_bytes(), b'x' * 10)

    def test_frame_progress_and_overall_limit(self):
        frames = []
        with self.assertRaisesRegex(RuntimeError, 'hard timeout'):
            self.invoke("import time\nfor i in range(100): print('Frame: %d/100' % i); time.sleep(.1)",
                        stall=2, timeout=1, callback=lambda f, *_: frames.append(f))
        self.assertGreater(len(frames), 1)

    def test_cancel_running_process(self):
        cancel = threading.Event()
        timer = threading.Timer(0.4, cancel.set)
        timer.start()
        self.addCleanup(timer.cancel)
        with self.assertRaisesRegex(MontageComposerError, 'MONTAGE_EXPORT_CANCELLED'):
            self.invoke('import time; time.sleep(15)', stall=5, cancel=cancel)

    def test_cancel_before_publish_keeps_original_and_allows_retry(self):
        config = self.folder / 'CS2 Insight Agent/data/cs2-insight.config.json'
        config.parent.mkdir(parents=True)
        config.write_text(json.dumps({'ffmpeg_path': sys.executable}))
        project = self.folder / 'project.json'
        save(project, {'output': {'filename': 'final'}})
        target = self.folder / 'final.mp4'
        target.write_bytes(b'original')
        _record_export_path(self.folder, target)

        def render(**kwargs):
            Path(kwargs['output_path_str']).write_bytes(b'new')
            save(self.folder / 'control-first.json', {'action': 'cancel'})

        with patch.dict(os.environ, APPDATA=str(self.folder)), \
             patch('app.features.lite_cut.project_codec.serialize_project_body', side_effect=lambda body: body), \
             patch('app.features.lite_cut.render_pipeline.export_lite_cut_project', side_effect=render):
            litecut_render(self.folder, project, 'first')
            self.assertEqual(read(self.folder / 'state.json')['phase'], 'cancelled')
            self.assertEqual(target.read_bytes(), b'original')
            self.assertFalse(list(self.folder.glob('litecut-*.mp4')))
            self.assertFalse(ExportCancellation(self.folder, 'second').is_set())
            litecut_render(self.folder, project, 'second')
            self.assertEqual(read(self.folder / 'state.json')['phase'], 'completed')
            self.assertEqual(target.read_bytes(), b'new')

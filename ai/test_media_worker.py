import asyncio
import io
import json
import os
import subprocess
import threading
import unittest
import wave
from pathlib import Path
from unittest.mock import patch
from ai.processors.media_processor import decode_audio, MediaUnavailable, MediaTimeout, _run
from ai.services.conversion_worker import ConversionWorker, ConversionBusy, ConversionTimeout


def wav(seconds=1):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as out:
        out.setnchannels(1); out.setsampwidth(2); out.setframerate(16000)
        out.writeframes(b'\0\0' * int(16000 * seconds))
    return buf.getvalue()


class MediaTests(unittest.TestCase):
    def test_decode_and_cleanup(self):
        paths = []
        def run(args):
            paths.append(Path(args[-1]))
            self.assertIn('file,pipe', args)
            self.assertIn('wav', args)
            if '-show_entries' in args:
                self.assertEqual(paths[-1].read_bytes(), b'fixture')
                return json.dumps({'streams':[{'duration':'1'}]}).encode()
            paths[-1].write_bytes(wav())
            return b''
        with patch('ai.processors.media_processor._run', side_effect=run):
            self.assertEqual(decode_audio(b'fixture', '../untrusted.wav'), (wav(), 1))
        self.assertTrue(all(not p.exists() for p in paths))

    def test_mp4_audio_only_and_missing_audio(self):
        commands = []
        def run(args):
            commands.append(args)
            self.assertIn('mov', args)
            if '-show_entries' in args:
                return b'{"streams":[{"duration":"1"}]}'
            self.assertIn('-vn', args)
            self.assertIn('0:a:0', args)
            Path(args[-1]).write_bytes(wav())
            return b''
        with patch('ai.processors.media_processor._run', side_effect=run):
            self.assertEqual(decode_audio(b'fixture', 'lecture.mp4'), (wav(), 1))
        self.assertEqual(len(commands), 2)
        with patch('ai.processors.media_processor._run', return_value=b'{"streams":[]}') as call:
            with self.assertRaises(ValueError): decode_audio(b'fixture', 'silent.mp4')
            self.assertEqual(call.call_count, 1)

    def test_invalid_probe_and_duration(self):
        for info in ({'streams':[]}, {'streams':[{'duration':'601'}]}, {'streams':[{'duration':'nan'}]}):
            with patch('ai.processors.media_processor._run', return_value=json.dumps(info).encode()) as run:
                with self.assertRaises(ValueError): decode_audio(b'x', 'input.wav')
                self.assertEqual(run.call_count, 1)

    def test_missing_dependency_and_timeout(self):
        for exc, expected in ((FileNotFoundError(), MediaUnavailable), (subprocess.TimeoutExpired('ffmpeg',1), MediaTimeout)):
            with patch('ai.processors.media_processor.subprocess.run', side_effect=exc):
                with self.assertRaises(expected): _run(['ffmpeg'])

    def test_actual_decoded_duration_is_checked(self):
        def run(args):
            if '-show_entries' in args: return b'{"streams":[{"duration":"1"}]}'
            Path(args[-1]).write_bytes(wav(3)); return b''
        with patch('ai.processors.media_processor._run', side_effect=run):
            with self.assertRaises(ValueError): decode_audio(b'x', 'input.mp3')


class WorkerTests(unittest.IsolatedAsyncioTestCase):
    async def test_timeout_retains_capacity_and_releases_after_completion(self):
        worker = ConversionWorker(); started = threading.Event(); release = threading.Event()
        def job():
            started.set(); release.wait(3); return 'late'
        try:
            with self.assertRaises(ConversionTimeout): await worker.run(job, timeout=.05)
            self.assertTrue(started.is_set())
            with self.assertRaises(ConversionBusy): await worker.run(lambda: 'other', timeout=1)
            release.set()
            for _ in range(100):
                try:
                    self.assertEqual(await worker.run(lambda:'fresh', timeout=1), 'fresh'); break
                except ConversionBusy: await asyncio.sleep(.01)
            else: self.fail('Worker never released')
        finally:
            release.set(); worker._pool.shutdown(wait=True)

    async def test_cancel_retains_capacity(self):
        worker = ConversionWorker(); started = threading.Event(); release = threading.Event()
        def job(): started.set(); release.wait(3)
        try:
            task = asyncio.create_task(worker.run(job, timeout=2))
            for _ in range(100):
                if started.is_set(): break
                await asyncio.sleep(.01)
            self.assertTrue(started.is_set()); task.cancel()
            with self.assertRaises(asyncio.CancelledError): await task
            with self.assertRaises(ConversionBusy): await worker.run(lambda:None, timeout=1)
        finally:
            release.set(); worker._pool.shutdown(wait=True)


class DispatchTests(unittest.IsolatedAsyncioTestCase):
    async def test_document_dispatch_and_transcript_preservation(self):
        from ai.services import conversion_service as service
        from unittest.mock import AsyncMock
        data = {'language':'en','plainText':'notes','sections':[{'sectionId':'s1','title':'T','text':'N'}], 'warnings':[]}
        transcript = {'text':'raw','segments':[{'segmentId':'segment-1','startSeconds':0,'endSeconds':1,'text':'raw'}]}
        with patch.object(service,'extractPDF',return_value=[{'source':'page','text':'document'}]), patch.object(service,'extractPPTX',return_value=[{'source':'slide','text':'slides'}]), patch.object(service,'decode_audio',return_value=(b'wav',1)), patch.object(service,'transcribeTranscript',return_value=transcript), patch.object(service,'extractConcepts',AsyncMock(side_effect=lambda _:dict(data))):
            for name,mime in [('x.pdf','application/pdf'),('x.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation')]:
                self.assertEqual(await service.convertMaterial(b'x',name,mime),data)
            self.assertEqual((await service.convertMaterial(b'x','x.wav','audio/wav'))['transcript'],transcript)
            self.assertEqual((await service.convertMaterial(b'x','x.mp4','video/mp4'))['transcript'],transcript)
            with self.assertRaises(ValueError): await service.convertMaterial(b'x','x.mp4','audio/wav')

    async def test_file_limit_is_shared(self):
        from ai.services import conversion_service as service
        with patch.dict(os.environ, {'AI_MAX_FILE_BYTES':'2'}):
            self.assertEqual(service.file_limit(),2)
            with self.assertRaises(ValueError): await service.convertMaterial(b'abc','x.pdf','application/pdf')

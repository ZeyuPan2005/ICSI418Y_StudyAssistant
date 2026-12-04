import os
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, Mock
from ai.processors.audio_provider import configuration, normalize, local_transcript

class AudioProviderTests(unittest.TestCase):
    def test_default_and_explicit_config(self):
        self.assertEqual(configuration({})[:3], ('api', 'auto', 'base'))
        self.assertEqual(configuration({'AUDIO_TRANSCRIPTION_PROVIDER':'local', 'LOCAL_WHISPER_DEVICE':'cpu'})[:3], ('local','cpu','base'))
        for env in ({'AUDIO_TRANSCRIPTION_PROVIDER':'bad'}, {'AUDIO_API_KEY':'x'}, {'AUDIO_API_BASE_URL':'https://example.test'}, {'AUDIO_API_TIMEOUT_SECONDS':'nan'}, {'LOCAL_WHISPER_DEVICE':'bad'}):
            with self.assertRaises(ValueError): configuration(env)
    def test_normalized_timestamps(self):
        self.assertEqual(normalize(' text '), {'text':'text','segments':[]})
        self.assertEqual(normalize('hello', [{'start':0.25,'end':1.5,'text':' hello '}])['segments'][0], {'segmentId':'segment-1','startSeconds':0.25,'endSeconds':1.5,'text':'hello'})
        for start,end in ((-1,2),(2,1),(0,float('nan'))):
            with self.assertRaises(ValueError): normalize('x',[{'start':start,'end':end,'text':'x'}])
    def test_local_cpu_cuda_and_cleanup(self):
        for available,device in ((False,'cpu'),(True,'cuda')):
            paths=[]
            def transcribe(path, **kwargs):
                paths.append(Path(path)); self.assertEqual(Path(path).read_bytes(),b'audio')
                self.assertEqual(kwargs, {'fp16':available})
                return {'text':'hi','segments':[{'start':0,'end':1,'text':'hi'}]}
            model=SimpleNamespace(transcribe=transcribe)
            with patch.dict(sys.modules, {'torch':SimpleNamespace(cuda=SimpleNamespace(is_available=lambda:available))}), patch('ai.processors.audio_provider._load_model',return_value=model) as load:
                self.assertEqual(local_transcript(b'audio','lecture.wav','auto','base')['text'],'hi')
                load.assert_called_once_with('base',device)
            self.assertFalse(paths[0].exists())
    def test_cuda_unavailable(self):
        with patch.dict(sys.modules, {'torch':SimpleNamespace(cuda=SimpleNamespace(is_available=lambda:False))}):
            with self.assertRaises(RuntimeError): local_transcript(b'audio','lecture.wav','cuda','base')


class RemoteAdapterTests(unittest.TestCase):
    def test_remote_credentials_are_separate_and_text_only(self):
        from ai.processors import audio_processor as audio
        factory = Mock()
        factory.return_value.audio.transcriptions.create.return_value = SimpleNamespace(text='lecture')
        with patch.dict(os.environ, {'OPENAI_API_KEY':'text-key','OPENAI_BASE_URL':'https://text.example.test/v1','AUDIO_API_KEY':'audio-key','AUDIO_API_BASE_URL':'https://audio.example.test/v1','AUDIO_API_MODEL':'custom-audio'}, clear=True), patch.object(audio,'OpenAI',factory), patch.object(audio,'_client_instance',None), patch.object(audio,'_client_config',None):
            self.assertEqual(audio.transcribeTranscript(b'audio','lecture.wav'),{'text':'lecture','segments':[]})
            factory.assert_called_once_with(api_key='audio-key',base_url='https://audio.example.test/v1',timeout=30.0,max_retries=0)
            self.assertEqual(factory.return_value.audio.transcriptions.create.call_args.kwargs['model'],'custom-audio')
    def test_http_local_is_gated_until_worker_integration(self):
        from ai.processors import audio_processor as audio
        with patch.dict(os.environ, {'AUDIO_TRANSCRIPTION_PROVIDER':'local'}, clear=True), patch.object(audio,'local_transcript') as local:
            with self.assertRaises(RuntimeError): audio.transcribeAudio(b'audio','lecture.wav')
            local.assert_not_called()

if __name__ == '__main__': unittest.main()

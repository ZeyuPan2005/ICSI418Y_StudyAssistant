import os
from io import BytesIO
from openai import OpenAI
from .audio_provider import configuration, local_transcript, normalize

_client_instance = None
_client_config = None

def _client():
    global _client_instance, _client_config
    _, _, _, audio_key, audio_url, timeout = configuration()
    key = audio_key or os.getenv('OPENAI_API_KEY')
    url = audio_url or os.getenv('OPENAI_BASE_URL')
    if not key:
        raise RuntimeError('AI provider is not configured')
    config = (key, url, timeout)
    if _client_instance is None or _client_config != config:
        options = {'api_key': key, 'timeout': timeout, 'max_retries': 0}
        if url:
            options['base_url'] = url
        _client_instance = OpenAI(**options)
        _client_config = config
    return _client_instance


def transcribeTranscript(fileBytes, filename):
    provider, device, model, *_ = configuration()
    if provider == 'local':
        return local_transcript(fileBytes, filename, device, model)
    audioFile = BytesIO(fileBytes)
    audioFile.name = filename
    transcript = _client().audio.transcriptions.create(
        model=os.getenv('AUDIO_API_MODEL', os.getenv('OPENAI_AUDIO_MODEL', 'whisper-1')), file=audioFile)
    return normalize(getattr(transcript, 'text', '') or '')


def transcribeAudio(fileBytes, filename):
    # Preserve the existing Concept Service contract.
    if configuration()[0] == 'local':
        raise RuntimeError('Local provider is not enabled for HTTP conversion until worker admission is integrated')
    transcript = transcribeTranscript(fileBytes, filename)
    return [{'source': 'audio_transcript', 'text': transcript['text']}]

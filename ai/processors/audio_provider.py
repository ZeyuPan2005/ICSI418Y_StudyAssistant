"""AutoNote transcription adapter: reuse device selection and fp16 inference.
No model import, download, or external request at module import time.
"""
import math
import os
import tempfile
from pathlib import Path
from functools import lru_cache
from threading import Lock


def configuration(env=None):
    env = os.environ if env is None else env
    provider = env.get('AUDIO_TRANSCRIPTION_PROVIDER', 'api')
    if provider not in ('api', 'local'):
        raise ValueError('Invalid audio transcription provider')
    device = env.get('LOCAL_WHISPER_DEVICE', 'auto')
    if device not in ('auto', 'cpu', 'cuda'):
        raise ValueError('Invalid local Whisper device')
    model = env.get('LOCAL_WHISPER_MODEL', 'base')
    if model not in ('tiny', 'base', 'small', 'medium', 'large', 'turbo', 'large-v2', 'large-v3', 'tiny.en', 'base.en', 'small.en', 'medium.en'):
        raise ValueError('Invalid local Whisper model')
    key, url = env.get('AUDIO_API_KEY'), env.get('AUDIO_API_BASE_URL')
    if provider == 'api' and bool(key) != bool(url):
        raise ValueError('Audio API key and base URL must be configured together')
    timeout = float(env.get('AUDIO_API_TIMEOUT_SECONDS', env.get('OPENAI_TIMEOUT_SECONDS', '30')))
    if not math.isfinite(timeout) or timeout <= 0:
        raise ValueError('Invalid audio API timeout')
    return provider, device, model, key, url, timeout


def normalize(text, segments=()):
    if not isinstance(text, str) or not text.strip():
        raise ValueError('Audio transcription returned no usable content.')
    rows = []
    previous = 0.0
    for segment in segments:
        start, end = segment['start'], segment['end']
        content = segment['text']
        if (type(start) not in (int, float) or type(end) not in (int, float)
                or not math.isfinite(start) or not math.isfinite(end)
                or start < previous or end < start or not isinstance(content, str)):
            raise ValueError('Invalid transcript segment')
        previous = start
        if content.strip():
            rows.append({'segmentId': f'segment-{len(rows)+1}', 'startSeconds': start,
                         'endSeconds': end, 'text': content.strip()})
    return {'text': text.strip(), 'segments': rows}


@lru_cache(maxsize=1)
def _load_model(model, device):
    import whisper
    return whisper.load_model(model, device=device)


_local_lock = Lock()


def local_transcript(file_bytes, filename, device, model):
    # Adapt AutoNote recordAPI_helper.check_device/load_whisper/transcribe_audio.
    # Use a private temporary directory, not its shared output file.
    import torch
    available = torch.cuda.is_available()
    actual = ('cuda' if available else 'cpu') if device == 'auto' else device
    if actual == 'cuda' and not available:
        raise RuntimeError('CUDA is not available')
    suffix = Path(filename).suffix.lower()
    if suffix not in ('.wav', '.mp3'):
        raise ValueError('Unsupported local audio format')
    with tempfile.TemporaryDirectory(prefix='study-audio-') as folder:
        source = Path(folder) / ('input' + suffix)
        source.write_bytes(file_bytes)
        with _local_lock:
            result = _load_model(model, actual).transcribe(str(source), fp16=actual == 'cuda')
    return normalize(result['text'], result.get('segments', []))

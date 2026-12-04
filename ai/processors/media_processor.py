"""Bounded local media decoding; no shell, downloads, or user paths."""
import json
import math
import os
import subprocess
import tempfile
from pathlib import Path


class MediaUnavailable(RuntimeError):
    pass


class MediaTimeout(TimeoutError):
    pass


def positive(name, default):
    value = float(os.getenv(name, str(default)))
    if not math.isfinite(value) or value <= 0:
        raise ValueError('Invalid media configuration')
    return value


def _run(args):
    try:
        result = subprocess.run(args, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                stderr=subprocess.DEVNULL, timeout=positive('AI_MEDIA_SUBPROCESS_TIMEOUT_SECONDS', 30),
                                check=False)
    except OSError:
        raise MediaUnavailable('Media tools unavailable') from None
    except subprocess.TimeoutExpired:
        raise MediaTimeout('Media tool timed out') from None
    if result.returncode:
        raise ValueError('Invalid or undecodable media')
    return result.stdout


def decode_audio(file_bytes, filename):
    suffix = Path(filename).suffix.lower()
    if suffix not in ('.wav', '.mp3', '.mp4'):
        raise ValueError('Unsupported media')
    demuxer = {'.wav': 'wav', '.mp3': 'mp3', '.mp4': 'mov'}[suffix]
    limit = min(positive('AI_MEDIA_MAX_DURATION_SECONDS', 600), 600)
    byte_limit = 25 * 1024 * 1024
    with tempfile.TemporaryDirectory(prefix='study-media-') as folder:
        source, target = Path(folder) / ('input' + suffix), Path(folder) / 'audio.wav'
        source.write_bytes(file_bytes)
        probe = _run([os.getenv('FFPROBE_PATH', 'ffprobe'), '-v', 'error', '-protocol_whitelist', 'file,pipe', '-f', demuxer, '-select_streams', 'a:0',
                      '-show_entries', 'stream=index,duration:format=duration', '-of', 'json', str(source)])
        try:
            info = json.loads(probe)
            if not info['streams']:
                raise ValueError('No audio stream')
            stream = info['streams'][0]
            duration = float(stream.get('duration', info.get('format', {}).get('duration')))
        except (KeyError, IndexError, TypeError, ValueError):
            raise ValueError('Missing usable audio duration') from None
        if not math.isfinite(duration) or duration <= 0 or duration > limit:
            raise ValueError('Media duration exceeds supported bounds')
        # Decode at most limit + 1 second; validate the actual decoded duration.
        _run([os.getenv('FFMPEG_PATH', 'ffmpeg'), '-nostdin', '-v', 'error', '-xerror', '-protocol_whitelist', 'file,pipe', '-f', demuxer, '-i', str(source),
              '-map', '0:a:0', '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le',
              '-t', str(limit + 1), '-fs', str(byte_limit), '-y', str(target)])
        import wave
        try:
            if target.stat().st_size > byte_limit:
                raise ValueError('Decoded media too large')
            with wave.open(str(target), 'rb') as audio:
                actual = audio.getnframes() / audio.getframerate()
            if not 0 < actual <= limit or abs(actual - duration) > 1:
                raise ValueError('Decoded duration outside supported bounds')
            return target.read_bytes(), actual
        except (OSError, EOFError, wave.Error):
            raise ValueError('Invalid decoded audio') from None

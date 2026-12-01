import os
from io import BytesIO
from openai import OpenAI

_client_instance = None
def _client():
    global _client_instance
    if _client_instance is None:
        key = os.getenv("OPENAI_API_KEY")
        if not key: raise RuntimeError("AI provider is not configured")
        options = {"api_key": key, "timeout": float(os.getenv("OPENAI_TIMEOUT_SECONDS", "30")), "max_retries": 0}
        base_url = os.getenv("OPENAI_BASE_URL")
        if base_url:
            options["base_url"] = base_url
        _client_instance = OpenAI(**options)
    return _client_instance

def transcribeAudio(fileBytes, filename):
    audioFile = BytesIO(fileBytes)
    audioFile.name = filename
    transcript = _client().audio.transcriptions.create(model=os.getenv("OPENAI_AUDIO_MODEL", "whisper-1"), file=audioFile)
    text = (getattr(transcript, "text", "") or "").strip()
    if not text: raise ValueError("Audio transcription returned no usable content.")
    return [{"source": "audio_transcript", "text": text}]

# Private AI service — M5 final release

FastAPI receives protected internal HTTP calls from Express. It extracts PDF/PPTX text, decodes MP3/WAV/MP4 audio with FFmpeg, transcribes via local Whisper or a configured remote audio provider, extracts concepts and generates regular or targeted quiz candidates through a remote text LLM. Express validates responses, enforces user authorization, stores records and grades deterministically. MP4 visual content is not analyzed.

## Setup and configuration

Use the [root setup guide](../README.md#run-the-local-services-windows). `req.txt` lists base dependencies only; it is not a complete local Whisper environment. In Windows Conda use Python 3.11 and the root guide's dependency commands. Local mode additionally needs PyTorch and openai-whisper; FFmpeg and FFprobe are required for both media provider modes. Use compatible CPU or GPU PyTorch; CUDA is optional, and explicit CUDA mode requires an available GPU. First Whisper use may download weights. Do not install dependencies from `legacy/AutoNote`.

Copy the root `.env.example` to ignored `.env` and replace placeholders privately. Never commit keys.

| Variable | Meaning |
| --- | --- |
| `AI_INTERNAL_SERVICE_KEY` | Matching private key shared with Express |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | Authorized text provider key and optional compatible endpoint |
| `OPENAI_CONCEPT_MODEL`, `OPENAI_QUIZ_MODEL` | Provider-supported text models |
| `OPENAI_TIMEOUT_SECONDS` | Text API timeout |
| `AUDIO_TRANSCRIPTION_PROVIDER` | `local` or `api`; root template and launcher select local, adapter default is api |
| `LOCAL_WHISPER_DEVICE`, `LOCAL_WHISPER_MODEL` | auto/cpu/cuda and supported model (base recommended for verified local setup) |
| `AUDIO_API_KEY`, `AUDIO_API_BASE_URL` | Optional separate remote audio credentials; configure together or fall back to text provider settings |
| `AUDIO_API_MODEL`, `OPENAI_AUDIO_MODEL` | Remote transcription model override; default whisper-1 |
| `AUDIO_API_TIMEOUT_SECONDS` | Optional remote audio timeout |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Optional executable paths, otherwise PATH lookup |
| `AI_CONVERSION_TIMEOUT_SECONDS` | Python conversion response budget; root example 180 s |

Local mode returns authentic timestamp segments when available; remote text-only mode does not fabricate them. Both modes still require the configured remote text provider for concept and quiz generation. The remote audio route was not reverified in final live acceptance.

## Run and test

From repository root, with the configured environment active:

```bat
python -m uvicorn ai.main:app --host 127.0.0.1 --port 8001
```

`GET /internal/health` is a reachability check; it does not prove provider availability. `POST /internal/v1/convert` and `/internal/v1/generate-quiz` require the matching internal key. Do not expose Python to browsers or public networks. The bounded conversion worker permits one active blocking job per process; a response timeout does not cancel underlying blocking work.

```bat
python -m unittest ai.test_model_configuration ai.test_practice_generation ai.test_audio_provider ai.test_media_worker ai.test_conversion_http scripts.test_start_local -v
```

The functional baseline passed 24 AI tests plus 4 launcher tests; tests use isolated/mocked providers and do not establish real model accuracy. See [media integration](../docs/m5/MEDIA_CONVERSION_INTEGRATION.md), [internal HTTP contract](../docs/m5/AI_CONVERSION_AND_INTERNAL_HTTP_CONTRACT.md) and [final evidence](../docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md).

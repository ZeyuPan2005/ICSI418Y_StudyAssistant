# Study Assistant — Deployment and Operations Guide

ICSI 418Y · Team 01 | Team acceptance application commit: `4b1df5ad54460b7e04d23c4bdf9ac65b1c8a5f46`; stable pre-redesign fallback: `v1.0.1-m5` (`7e3e9d2`); functional regression baseline: `a160a71`. This guide describes local course-project deployment, not a production hosting procedure. Windows CUDA was exercised by the developer; macOS instructions are a proposed reproducible path awaiting teammate verification. No credentials are included.

## 1. Choose a deployment profile

| Profile | Services | Prerequisites | Evidence |
| --- | --- | --- | --- |
| Legacy Demo | Vite only, port 5176 | Node/npm; fictional fixtures | Windows browser tests; no real AI or MongoDB |
| Full CPU | Three React apps, Express, FastAPI | MongoDB transactions, remote text LLM, FFmpeg/FFprobe, CPU PyTorch/Whisper | CPU path implemented; macOS and full CPU acceptance pending |
| Full CUDA | Same five services | NVIDIA CUDA-compatible PyTorch, Whisper and media tools, MongoDB, text provider | Windows developer-reported live acceptance |
| Full remote audio | Same five services | MongoDB, text and audio provider, FFmpeg/FFprobe | Remote audio not reverified in final live acceptance |

The AI service accepts PDF/PPTX and MP3/WAV/MP4. MP4 uses the first audio stream, not video frames. Local transcription does not make concept extraction or quiz generation offline. Do not use private student records or recordings without permission; extracted text can be transmitted to a configured external provider.

## 2. Source and prerequisites

Clone the authorized course repository and pin the review version. If the repository is private, obtain read access first.

```sh
git clone https://github.com/ZeyuPan2005/ICSI418Y_StudyAssistant.git
cd ICSI418Y_StudyAssistant
git checkout --detach 4b1df5ad54460b7e04d23c4bdf9ac65b1c8a5f46
git rev-parse --short HEAD
```

Expected application baseline: `4b1df5a`. The updated guide is on main after that application commit; keep this guide available while testing the pinned code. Alternatively test current main after confirming only documentation differs, and record its exact SHA. Use the eventual final submission tag after team acceptance. For fixes, create a separate branch rather than editing the detached commit.

Install Git, a compatible Node.js version (22.12+; project tested on 24.15.0), npm, and native-architecture Conda with Python 3.11. On Windows use Anaconda Prompt; on macOS use Terminal (zsh or bash). Check `node --version`, `npm --version`, `conda --version`, `git --version`. On macOS run `uname -m` and `sw_vers`: arm64 normally indicates Apple Silicon; x86_64 may be Intel or Rosetta. Prefer native architecture. Install the platform-specific Conda distribution from its official provider. If `conda activate` is unavailable in a new shell, initialize the relevant shell using the Conda installer guidance and reopen Terminal.

## 3. Install dependencies

From repository root, both platforms:

```sh
conda create -n icsi418y python=3.11
conda activate icsi418y
conda install -c conda-forge fastapi uvicorn python-multipart python-dotenv openai pymupdf python-pptx pydantic ffmpeg
cd server
npm ci
cd ../client
npm ci
cd ..
```

`ai/req.txt` is a base dependency list, not the complete local Whisper environment. Do not install legacy AutoNote dependencies. Do not mix Conda and pip indiscriminately; if a solver fails, record OS/architecture and error, then use a compatible environment following official [PyTorch](https://pytorch.org/get-started/locally/) and [Whisper](https://github.com/openai/whisper) guidance. Package resolution is not guaranteed on older Intel macOS releases. Preserve the Node lock files. Do not run `npm audit fix --force` during acceptance.

### Windows CUDA (optional)

The previously verified environment used PyTorch 2.13.0, CUDA 12.8, Whisper 20250625, FFmpeg 9.1 and RTX 4060 Laptop GPU. This is evidence, not a universal hardware requirement. Verify driver compatibility before attempting the following Conda solve:

```bat
conda install -c conda-forge pytorch-gpu cuda-version=12.8 openai-whisper --freeze-installed --dry-run
conda install -c conda-forge pytorch-gpu cuda-version=12.8 openai-whisper --freeze-installed
python -c "import torch, whisper; print(torch.__version__, torch.cuda.is_available()); print(torch.ones(1, device='cuda'))"
```

If CUDA is unavailable, use CPU or a configured remote audio provider instead. Do not run the CUDA command on macOS.

### macOS / Windows CPU (optional)

```sh
conda install -c conda-forge pytorch openai-whisper --dry-run
conda install -c conda-forge pytorch openai-whisper
python -c "import torch, whisper; print(torch.__version__); print(torch.ones(1, device='cpu'))"
```

Set `LOCAL_WHISPER_DEVICE=cpu`. The current adapter accepts only `auto`, `cpu`, `cuda`; `auto` chooses CUDA if available, otherwise CPU. Apple MPS acceleration is not supported by this application. First local transcription may download model weights and be slower than subsequent requests. Remote audio profile does not require torch/whisper.

For every full profile verify:

```sh
python -c "import fastapi, uvicorn, dotenv, openai, fitz, pptx, pydantic; print('Base imports OK')"
ffmpeg -version
ffprobe -version
```

## 4. Configure MongoDB and protected storage

Use an authorized Atlas database or transaction-capable replica set. Conversion finalization and quiz submission use MongoDB transactions; a standalone mongod is not an equivalent deployment. Configure a database user with only necessary privileges (including indexes and writes), network access for the current client IP, and a valid URI. Do not disable TLS checks or open access to all IPs for convenience. Use an isolated database per member, e.g. `study_assistant_dev_member_a`; never run seeds against a shared production or demo database without authorization.

MongoDB stores application records, while Express stores original file bytes separately. Each isolated database must have its own protected file root. Sharing a database across separate machines with different local file roots breaks material retrieval. For a common team demo use one backend plus its matching database and storage; current local-only bindings do not provide remote multi-device access.

macOS:

```sh
mkdir -p "$HOME/study-assistant-storage"
chmod 700 "$HOME/study-assistant-storage"
printf '%s\n' "$HOME/study-assistant-storage"
```

Windows (Anaconda Prompt):

```bat
mkdir "%USERPROFILE%\study-assistant-storage"
echo %USERPROFILE%\study-assistant-storage
```

Use the printed **absolute** path in `MATERIAL_STORAGE_ROOT`, outside the repository. Do not enter a literal `$HOME`, `~` or `%USERPROFILE%` in dotenv files. Windows forward slashes are convenient. Restrict file access to the local operator. Preserve an existing storage root; moving it without migrating bytes can break stored file references. Back up database and files together; restoration is not verified. If unset, current runtime uses temporary storage, unsuitable for durable deployment.

## 5. Configuration files

From root, create copies only if absent. Windows: `copy .env.example .env` and `copy server\.env.example server\.env`. macOS: `cp .env.example .env` and `cp server/.env.example server/.env`. Never overwrite existing working configuration without a private backup. On macOS optionally restrict access with `chmod 600 .env server/.env`. Verify Git ignores both: `git check-ignore .env server/.env`.

Generate one random internal secret locally (`python -c "import secrets; print(secrets.token_hex(32))"`) and place the same value in both files, privately. Never share output in logs or messages. Environment variables inherited by the processes override dotenv values; check for stale overrides without printing secrets. Do not place any private credential in `VITE_*` variables or frontend files.

### Root `.env` (Python only)

```dotenv
AI_INTERNAL_SERVICE_KEY=REPLACE_WITH_PRIVATE_MATCHING_VALUE
OPENAI_API_KEY=REPLACE_WITH_AUTHORIZED_TEXT_KEY
# OPENAI_BASE_URL=https://your-authorized-provider.example/v1
OPENAI_CONCEPT_MODEL=gpt-4o-mini
OPENAI_QUIZ_MODEL=gpt-4o-mini
OPENAI_TIMEOUT_SECONDS=120
AUDIO_TRANSCRIPTION_PROVIDER=local
LOCAL_WHISPER_DEVICE=cpu
LOCAL_WHISPER_MODEL=base
AI_CONVERSION_TIMEOUT_SECONDS=180
```

Replace placeholders and choose model IDs supported by your actual provider. The model names are examples, not a guarantee that any particular provider offers them. Windows CUDA profile changes device to `cuda`; remote audio changes provider to `api`.

| Optional variable | Purpose / default |
| --- | --- |
| `AUDIO_API_KEY`, `AUDIO_API_BASE_URL` | Configure both for a distinct remote audio provider; otherwise fall back to text provider credentials |
| `AUDIO_API_MODEL`, `OPENAI_AUDIO_MODEL` | Remote model override; default whisper-1 |
| `AUDIO_API_TIMEOUT_SECONDS` | Remote audio timeout in seconds, falls back to text timeout |
| `FFMPEG_PATH`, `FFPROBE_PATH` | Executable paths; default PATH lookup (Whisper also needs ffmpeg on PATH) |
| `AI_MEDIA_MAX_DURATION_SECONDS` | Maximum media duration, capped at 600 s |
| `AI_MEDIA_SUBPROCESS_TIMEOUT_SECONDS` | Per media subprocess timeout, default 30 s |
| `AI_MAX_FILE_BYTES` | Conversion input size limit; default 25 MiB |

### `server/.env` (Express only)

```dotenv
MONGO_URI=REPLACE_WITH_AUTHORIZED_MONGODB_URI
MONGO_DB_NAME=study_assistant_dev_member_a
SEED_DEVELOPMENT_DATA=true
AI_INTERNAL_SERVICE_KEY=REPLACE_WITH_PRIVATE_MATCHING_VALUE
AI_INTERNAL_BASE_URL=http://127.0.0.1:8001
AI_INTERNAL_TIMEOUT_MS=190000
MATERIAL_PROCESSING_LEASE_MS=210000
MATERIAL_STORAGE_ROOT=/absolute/path/to/protected/storage
AUTH_LEGACY_ENABLED=false
STUDENT_PUBLIC_ORIGIN=http://localhost:5173
TEACHER_PUBLIC_ORIGIN=http://localhost:5174
ADMIN_PUBLIC_ORIGIN=http://localhost:5175
PORT=9000
NODE_ENV=development
```

`SEED_DEVELOPMENT_DATA=true` is only for a new isolated fictional-data database; disable after initialization. `AUTH_LEGACY_ENABLED=false` is for dedicated apps, not old legacy real-mode migration. Demo fixture mode does not need the server. Optional Mongo settings: `MONGO_SERVER_SELECTION_TIMEOUT_MS` (5000), `MONGO_MAX_POOL_SIZE` (10). `MATERIAL_MAX_BYTES` defaults to 25 MiB, cannot exceed that cap. `JSON_BODY_LIMIT` defaults to 1mb. Keep AI and Express upload limits consistent. File extensions and MIME types are validated; one or more valid course topics are mandatory.

Timeout relationship: Python conversion budget (seconds × 1000) < Express HTTP timeout (milliseconds) < processing lease (milliseconds); keep at least 10,000 ms between Express timeout and lease. Start with 180/190000/210000. CPU or first model download may exceed the budget; use short audio initially. If adjustment is justified, update all three consistently and record the configuration. A timeout does not cancel a blocking worker; do not repeatedly hammer Retry.

## 6. Initialize fictional users and Admin

On a new isolated database the first Express start creates indexes and, with seed enabled, fictional data. Student: `student@example.test` / `student-pass`; Teacher: `teacher@example.test` / `teacher-pass`. Never use these credentials for an internet-facing deployment. Seed is not a reset and existing identities may conflict; do not delete records to resolve conflicts without authorization.

For Admin, temporarily add to `server/.env` (use a unique test email and private password of 12–128 characters):

```dotenv
BOOTSTRAP_ADMIN=true
ADMIN_BOOTSTRAP_EMAIL=admin@example.test
ADMIN_BOOTSTRAP_DISPLAY_NAME=Demo Admin
ADMIN_BOOTSTRAP_PASSWORD=REPLACE_WITH_PRIVATE_PASSWORD
```

From `server/` run `node database/bootstrap-admin.js`. Expected: `Admin account provisioned.` or `Existing Admin account preserved.` This does not reset passwords or promote existing non-Admin accounts. Remove all four bootstrap settings after execution. Disable seed after first successful startup; preserve the database. Admin can create/manage accounts, courses, topics and memberships. Public Student signup does not grant course access; Admin must assign membership. A course needs at least one active topic before upload.

## 7. Start and stop the application

### Windows unified launcher

With `icsi418y` active, dependencies installed, matching keys, valid configuration and ports free, from root:

```bat
scripts\start-local.bat --check-only
scripts\start-local.bat
```

Launcher is Windows-only and requires the named Conda environment. It does not install dependencies, bootstrap Admin, migrate files or reset databases. It checks reachability but not business behavior. If interrupted, stop all spawned consoles before retrying.

### macOS / manual Windows startup

Open five terminal tabs. Each starts in the repository root (change into the repo explicitly first in each tab). Start in order and wait for each service to be reachable.

Terminal 1 (root):

```sh
conda activate icsi418y
python -m uvicorn ai.main:app --host 127.0.0.1 --port 8001
```

Terminal 2 (from root):

```sh
cd server
node server.js
```

Terminal 3 (from root):

```sh
cd client
npm run dev:student
```

Terminal 4 (from root):

```sh
cd client
npm run dev:teacher
```

Terminal 5 (from root):

```sh
cd client
npm run dev:admin
```

| Service | Address | Boundary |
| --- | --- | --- |
| Student | http://localhost:5173 | Student session |
| Teacher | http://localhost:5174 | Teacher session |
| Admin | http://localhost:5175 | Admin session |
| Express | http://127.0.0.1:9000 | Authorized REST, persistence, grading |
| FastAPI | http://127.0.0.1:8001 | Private internal calls only |

Use `localhost` for browser origins (not `127.0.0.1`); Vite proxies `/api` to Express. Do not change the ports or bind to `0.0.0.0` as a quick workaround. Stop with Ctrl+C in each terminal; stop frontend then Express then Python. Restart requires fresh sign-in (sessions are process-local). Do not terminate during conversion or submission unless testing recovery intentionally.

For no-credential Demo, install client dependencies and run `npm run dev:demo` from `client/`, open http://localhost:5176. It is fixture-only; no real upload, AI or database verification.

## 8. Verify deployment

From a separate terminal (Windows may use `curl.exe`):

```sh
curl http://127.0.0.1:8001/internal/health
curl http://127.0.0.1:9000/internal/health
```

Expected AI `{"status":"healthy"}`; Express reports status ok, database connected for full persistent deployment. `memory` is not the persistent profile. Health responses do not prove authenticated calls or provider availability.

Use fictional data and one small PDF with readable text. Sign into Admin and verify accounts/course/topic/membership; sign into Student and Teacher independently; upload PDF with selected topic, process, verify notes, generate ten questions, test incomplete submission, complete quiz with at least one wrong answer, verify score/feedback and targeted practice, check Teacher review, create/edit/remove deadline, restart and verify persisted records/files. For media profile test a short authorized MP3 or WAV; for MP4 verify audio-only result; local provider should show authentic timestamp segments when returned. Record actual outcome and timing, not assumed passes. The separate teammate checklist contains acceptance fields. No benchmark or NFR certification is implied.

## 9. Regression and troubleshooting

Use an isolated terminal without live credentials/Atlas overrides for regression; tests use mocks/memory. Stop the running five services before browser tests. From root:

```sh
python -m unittest ai.test_model_configuration ai.test_practice_generation ai.test_audio_provider ai.test_media_worker ai.test_conversion_http scripts.test_start_local -v
cd server
npm test
cd ../client
npm test
npm run build:student
npm run build:teacher
npm run build:admin
npm run build:demo
npm run test:browser
npm run test:apps
```

Browser tests default to installed Edge. Alternatively configure `BROWSER_PATH` to an installed Chromium executable, e.g. on macOS `export BROWSER_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'` if that exact path exists. Browser automation on macOS remains unverified. No live provider calls should be made by regression tests.

| Symptom | Check / response |
| --- | --- |
| Conda solver fails | Record architecture, OS and dependency error; use supported package builds, no CUDA on Mac |
| Port occupied | Stop existing process; macOS `lsof -nP -iTCP:8001 -sTCP:LISTEN` (substitute port), Windows `netstat -ano`; identify before stopping |
| AI 401 / conversion failure | Check matching internal keys in the two files and inherited overrides; restart both; retry same stored material |
| Login 401/403 / CORS | Correct localhost origin and role app; sign in again after restart; do not disable authorization |
| 404 course/result | Check membership, active course/account, correct role; do not bypass isolation |
| 413/415/422 upload or AI validation | Check file <=25 MiB, matching MIME, readable content, selected topic, provider output schema; 422 can also mean malformed/invalid AI output |
| 503 / 504 | Check AI service, provider access/quota, matching keys, model names, worker availability and timeout order; allow current blocking job to finish |
| Media failure | FFmpeg/FFprobe on PATH, supported audio stream, <=600 s and valid file; first use model download; choose short sample |
| Mongo connection/index/transaction error | URI, IP access, privileges, unique conflicts, transaction-capable topology; never silently switch to memory |
| Old original file missing | Verify matching database and original storage root; do not reseed or reset blindly |

## 10. Security and production boundaries

Express owns role/course authorization, session/CSRF/Origin checks, persistent data and deterministic grading. FastAPI is private and returns candidates. Browsers never receive the internal service key. Do not expose the development ports to the internet, publish real environment files, use genuine student content without authorization, or use historical AutoNote as runtime. No production TLS/reverse proxy, persistent session store, external shared file storage, disaster recovery, multi-user load verification or independent security audit has been delivered. Separate localhost origins are not a hostile-machine isolation boundary. Remote provider content handling and costs require owner approval. NFR-01–04 remain unverified (03 partial); 05/06 reported pass. macOS and remote audio profiles are not certified by the Windows evidence.

See [current architecture](CURRENT_ARCHITECTURE.md), [AI configuration](../ai/README.md), [backend](../server/README.md), [frontend](../client/README.md), [final evidence](m5/FINAL_ACCEPTANCE_EVIDENCE.md), and [known issues](KNOWN_ISSUES.md). The final demo/report must name the actual tested release after the UI work.

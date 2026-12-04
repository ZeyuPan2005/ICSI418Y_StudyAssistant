# Study Assistant

ICSI 418Y Software Engineering team project. Study Assistant supports lecture materials, study quizzes, feedback, upcoming deadlines, targeted practice, and teacher review.

## Project status — Milestone 5 candidate

- Three independent React applications (Student, Teacher, Admin) share one Express API and a private FastAPI AI service. The legacy Demo remains separate.
- Core workflows: course and account management, material upload/conversion/retry, structured notes and transcripts, regular quizzes, targeted practice, teacher result review and deadlines.
- PDF/PPTX extraction and MP3/WAV/MP4 audio processing are supported. MP4 visual content is not analyzed. Local Whisper can provide timestamps; a text-only API provider cannot.
- At checkpoint `a160a71`, local logs report 145 automated tests, 13 browser scenarios (8 Demo, 5 real HTTP with simulated AI), and four builds passed. The developer reported successful live workflows including all five formats and service restart; the final [acceptance evidence](docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md) distinguishes manual observations from automated results and lists remaining NFR and acceptance checks. This is not a claim that all original acceptance criteria or NFRs are verified.
- Historical AD-01–04 and earlier milestone reports remain historical references. See [M5 implementation documents](docs/m5/) and [media integration](docs/m5/MEDIA_CONVERSION_INTEGRATION.md) for current design; earlier role guides may describe older checkpoints.

## Repository layout

| Path | Purpose |
| --- | --- |
| [client/](client/) | Runnable React/Vite Demo and Real API client |
| [server/](server/README.md) | Node/Express integration server with Auth/Course/Deadline, Materials and Quiz boundaries |
| [docs/](docs/README.md) | Role-first onboarding, HTTP/AI/persistence contracts, requirements and design references |
| [legacy/](legacy/README.md) | Historical AutoNote experiments; **not** the approved Python AI service |
| [.gitignore](.gitignore) | Ignore environment files and generated artifacts |

### Who reads what?

| Responsibility | First document |
| --- | --- |
| **All five** | [docs/README.md](docs/README.md), [team roles](docs/team/TEAM_ASSIGNMENTS.md), [acceptance](docs/requirements/ACCEPTANCE_MATRIX.md), [public HTTP agreement](docs/contracts/HTTP_API.md) |
| **Frontend** | [Frontend guide](docs/frontend/README.md) |
| **Database** | [Database guide](docs/database/README.md) |
| **Backend A — Express/Auth/Deadlines** | [Backend A guide](docs/backend/express/README.md) |
| **Backend B — Materials/Python AI** | [Backend B guide](docs/backend/ai/README.md) |
| **Backend C — Quiz/Grading/Results** | [Backend C guide](docs/backend/learning/README.md) |

The central cross-service agreement is [Express ↔ Python AI HTTP protocol](docs/backend/ai/PYTHON_HTTP_PROTOCOL.md). The [decision register](docs/team/DECISIONS.md) separates selected architectural choices from proposed transport details.

## Run the local services (Windows)

Use Node.js 22.12+, npm, Python 3.11 and a Conda environment named `icsi418y`. Install Node dependencies with `npm ci` separately in `server/` and `client/`.

From Anaconda Prompt, create/activate the Python environment if not already present:

```bat
conda create -n icsi418y python=3.11
conda activate icsi418y
conda install -c conda-forge fastapi uvicorn python-multipart python-dotenv openai pymupdf python-pptx pydantic
```

For the verified GPU transcription configuration, the developer installed the following after a dry run (the exact solver result can vary):

```bat
conda install -c conda-forge pytorch-gpu cuda-version=12.8 openai-whisper --freeze-installed --dry-run
conda install -c conda-forge pytorch-gpu cuda-version=12.8 openai-whisper --freeze-installed
```

The verified Windows environment used PyTorch 2.13.0, CUDA 12.8, Whisper 20250625, FFmpeg 9.1 and RTX 4060 Laptop GPU. CPU mode can use a suitable CPU PyTorch installation instead. FFmpeg and FFprobe must be available on PATH. Verify actual CUDA computation before setting `LOCAL_WHISPER_DEVICE=cuda`. First Whisper use may download model weights. Local transcription does not make text-generation offline.

Copy `.env.example` to root `.env` and `server/.env.example` to `server/.env`; replace placeholders with authorized local credentials. Use the **same** private internal key for both. Provider base URL and model IDs must be supported by your authorized provider. Do not publish real keys or Conda exports containing environment variables. Preserve the existing material storage path if upgrading: moving it without migrating files can break old uploads. For a fresh deployment set a durable protected `MATERIAL_STORAGE_ROOT` outside the repository rather than relying on the OS temp directory.

For local development only, initialize the fictional seed accounts with `SEED_DEVELOPMENT_DATA=true`; Admin is explicitly provisioned with `node database/bootstrap-admin.js` from `server/` using the opt-in and credential variables in [server README](server/README.md). Clear bootstrap secrets afterward. Never seed or bootstrap against an unintended database.

### Unified local startup

From the repository root with `icsi418y` active and all five ports free:

```bat
scripts\start-local.bat --check-only
scripts\start-local.bat
```

The launcher checks configuration, dependencies and ports, passes one matching internal key to both processes, then opens separate service consoles. It does not install dependencies, bootstrap Admin, migrate files, or clear databases. For this verified configuration, set `AI_CONVERSION_TIMEOUT_SECONDS=180` in root `.env` and `AI_INTERNAL_TIMEOUT_MS=190000`, `MATERIAL_PROCESSING_LEASE_MS=210000` in `server/.env` (or set all three in the launch terminal). Python budget is seconds, Express and lease are milliseconds; lease must exceed Express timeout by at least 10000 ms. An explicitly inherited key takes precedence over both files; otherwise mismatched file keys stop startup. Inherited environment variables take precedence over file values. Startup reachability does not prove API authentication, provider availability or database durability. Stop each console with Ctrl+C. If startup fails, inspect and stop remaining consoles before retrying.

| Application | URL |
| --- | --- |
| Student | http://localhost:5173 |
| Teacher | http://localhost:5174 |
| Admin | http://localhost:5175 |
| Express | http://127.0.0.1:9000 |
| Private AI | http://127.0.0.1:8001 |

Manual startup remains supported: from root run `python -m uvicorn ai.main:app --host 127.0.0.1 --port 8001`; from `server/` run `node server.js`; from `client/` run `npm run dev:student`, `npm run dev:teacher`, and `npm run dev:admin` in separate terminals. Configure identical `AI_INTERNAL_SERVICE_KEY` values before starting. For fictional development seed sign-in, use `student@example.test` / `student-pass` and `teacher@example.test` / `teacher-pass` only in the isolated seeded database. Admin requires explicit bootstrap and a locally chosen password (minimum 12 characters); see server README. Assign additional test accounts through Admin before learning workflows. The legacy Demo runs separately with `npm run dev:demo` (5176); it does not use real AI or Atlas.

### Regression tests

Run from root `python -m unittest ai.test_model_configuration ai.test_practice_generation ai.test_audio_provider ai.test_media_worker ai.test_conversion_http scripts.test_start_local -v`. Run `npm test` in both Node directories. In `client/`, build all four targets (`build:student`, `build:teacher`, `build:admin`, `build:demo`) and run `npm run test:browser` and `npm run test:apps` with the development frontend ports free. Browser tests default to Edge; `BROWSER_PATH` can select another Chromium executable. These tests do not establish live AI quality, Atlas durability or NFR measurement.

## Development collaboration

1. Read [role ownership](docs/team/TEAM_ASSIGNMENTS.md) and your role guide; agree the interface details marked OPEN before integration.
2. Create a task-focused branch; prefer small Pull Requests and review by another team member.
3. Preserve Demo behavior while implementing real API-backed flows. Never fall back to Demo identities, simulated grades or fixtures when a real API fails.
4. Backend A owns shared Express configuration/security; Backend B owns private Python AI processing and Material routes; Backend C owns Quiz/Attempt/Result workflows; Database owns the persistence boundary; Frontend consumes Express only.
5. Run and report relevant tests, plus real end-to-end evidence for every story marked Complete. Document limitations and individual contributions.
6. Do not commit model/API keys, service-to-service secrets, authentic student recordings/answers, local environment files or generated artifacts.

**Security:** Historical [AutoNote](legacy/AutoNote/README.md) is experimental and must not be executed or imported as the current Python service without separate review. See the [security audit](docs/archive/AUTONOTE_IMPORT_REVIEW.md); historical exposed credentials may still require revocation/rotation.

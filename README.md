# Study Assistant

**ICSI 418Y Software Engineering · Team 01 · Milestone 5**

Study Assistant helps students turn lecture materials into notes, quizzes and targeted practice, while teachers manage course resources, deadlines and review submitted results. Administrators manage accounts, courses, topics and memberships.

**Deployment:** [Windows and macOS setup guide](docs/DEPLOYMENT.md) · [Team deployment verification checklist](docs/TEAM_DEPLOYMENT_CHECKLIST.md). Windows has developer-reported live evidence; macOS remains unverified until team acceptance.

## Current team acceptance candidate

- Current application candidate: [`4b1df5a`](https://github.com/ZeyuPan2005/ICSI418Y_StudyAssistant/commit/4b1df5ad54460b7e04d23c4bdf9ac65b1c8a5f46) (December 4, 2026). The latest main includes the redesigned UI and subsequent documentation updates. Use the [deployment guide](docs/DEPLOYMENT.md) to test this exact application commit; final team acceptance and submission tag are pending.
- Published functional release: [`v1.0.0-m5`](https://github.com/ZeyuPan2005/ICSI418Y_StudyAssistant/tree/v1.0.0-m5), commit `dd1c3c8` (December 4, 2026).
- Functional regression baseline: `a160a71`; documentation-only changes through `v1.0.1-m5` (`7e3e9d2`) and the initial deployment guide (`d8b3489`) did not change application code. The subsequent frontend redesign changes the presentation layer; its verification is tracked separately.
- Original MVP: **7/7 user stories (100%), 21/21 acceptance criteria**, supported by automated evidence and developer-reported live checks. All five critical use cases have passing evidence. This is not independent certification.
- NFRs: 2 reported passes, 4 Unverified (including partially verified security). See [final evidence](docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md).

## Features

| Role | Core workflows |
| --- | --- |
| Student | Upload/read materials, view notes and transcripts, generate ten-question quizzes, submit answers, review feedback, targeted practice, upcoming deadlines |
| Teacher | Upload/read course materials, manage assigned course topics and deadlines, review submitted results and answers |
| Admin | Create/manage Student and Teacher accounts, courses, topics and memberships; archive/restore or revoke/restore where supported |

PDF and PPTX use document extraction. MP3, WAV and MP4 use audio decoding and transcription; MP4 visual content is not analyzed. Local Whisper can provide timestamps; the remote text-only transcription path does not. Text generation uses a configured remote LLM. Admin, MP4 and local transcription are extensions, not additional original MVP stories.

### Redesigned workspaces

The three role-specific applications share a visual system with Light, Dark and System appearance modes (stored separately by browser origin). Student has an improved materials and learning workspace, quiz question navigation and progress, and result/targeted-practice feedback. Teacher has course-management shortcuts and submitted-result review. Admin has a list-first user view, on-demand creation form, and name/email and role filters limited to the currently loaded page. Responsive layouts, visible keyboard focus and failure feedback are retained; full device and accessibility certification is not claimed.

## System architecture

```mermaid
flowchart LR
    S[Student React] --> E[Express API]
    T[Teacher React] --> E
    A[Admin React] --> E
    E --> M[(MongoDB)]
    E --> F[Protected file storage]
    E --> P[Private FastAPI]
    P --> W[FFmpeg / Whisper or audio API]
    P --> L[Remote text LLM]
```

Express owns authorization, sessions, persistence, quiz validation and deterministic grading. Python returns conversion and quiz candidates; it does not serve browsers or write MongoDB. See [as-built architecture](docs/CURRENT_ARCHITECTURE.md).

## Run the local services (Windows)

For the full cross-platform procedure, including macOS manual startup, isolated MongoDB/storage, and troubleshooting, see the [deployment guide](docs/DEPLOYMENT.md).

Use Node.js 22.12+, npm, Python 3.11 and a Conda environment named `icsi418y`. Install Node dependencies with `npm ci` separately in `server/` and `client/`.

For the full five-service workflow, obtain authorized MongoDB and text-generation provider credentials. For a no-credentials walkthrough, see [Demo mode](client/README.md#legacy-demo).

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

The GPU installation is optional if using remote transcription; CPU local mode still needs PyTorch and Whisper. FFmpeg/FFprobe are required for media processing with either provider. See [AI service configuration](ai/README.md).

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

### Regression commands

Run from root `python -m unittest ai.test_model_configuration ai.test_practice_generation ai.test_audio_provider ai.test_media_worker ai.test_conversion_http scripts.test_start_local -v`. Run `npm test` in both Node directories. In `client/`, build all four targets (`build:student`, `build:teacher`, `build:admin`, `build:demo`) and run `npm run test:browser` and `npm run test:apps` with the development frontend ports free. Browser tests default to Edge; `BROWSER_PATH` can select another Chromium executable. These tests do not establish live AI quality, Atlas durability or NFR measurement.

## Testing and verification

At `a160a71`, the Windows regression recorded 71 backend, 46 frontend and 28 Python tests (145 total), 8 Demo and 5 real-HTTP simulated-AI browser scenarios, and four successful builds. Developer-reported live checks cover all five file formats, learning workflows, role management and application restart. Automated tests do not establish live model quality, full security, or performance compliance.

The redesign candidate has additional Windows frontend evidence: 49/49 unit tests, four builds and 9 Demo + 6 real-HTTP simulated-AI browser checks passed before final polish. After polish, the 9 Demo checks passed; an Admin role-filter locator timed out in the independent-app suite. The proposed accessible-label correction and later fixture screenshots are not a substitute for a complete post-fix log. Visual review covered 21 screenshots of the polished UI. Full regression on `4b1df5a`, real AI/Atlas re-acceptance and macOS/team verification remain pending in the evidence register. Do not combine earlier counts as a new certified total.

- [MVP acceptance matrix](docs/requirements/ACCEPTANCE_MATRIX.md)
- [Final acceptance evidence](docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md)
- [NFR measurement worksheet](docs/m5/NFR_MEASUREMENT_WORKSHEET.md)
- [Known issues and limits](docs/KNOWN_ISSUES.md)

## Repository structure

| Path | Purpose |
| --- | --- |
| [client/](client/README.md) | Three React applications, legacy Demo and frontend tests |
| [server/](server/README.md) | Express API, repositories, authorization and backend tests |
| [ai/](ai/README.md) | Private FastAPI conversion, transcription and quiz services |
| [scripts/](scripts/) | Windows startup and configuration tests |
| [docs/](docs/README.md) | Final evidence, current contracts and historical designs |
| [legacy/](legacy/README.md) | Historical AutoNote experiments; not runtime dependencies |

## Limitations and responsible use

This is a course-project release, not a production deployment or security certification. Sessions are process-local; application restart requires fresh login. Original files require durable protected storage and separate backup. Remote audio was not reverified after local Whisper integration; MP4 is audio-only. NFR-01–04 remain Unverified, with NFR-03 partially verified. Do not upload real student records or recordings without appropriate authorization. Use isolated fictional data and authorized provider credentials.

Historical AutoNote must not be run/imported as the current AI service. See [import and security review](docs/archive/AUTONOTE_IMPORT_REVIEW.md). Credential owners must confirm rotation and authorization to retain historical code publicly; this README grants no license to third-party code.

## Team and documentation

Team 01 course project. See the [documentation hub](docs/README.md), [M5 technical index](docs/m5/README.md) and [historical team assignments](docs/team/TEAM_ASSIGNMENTS.md). Individual contributions are confirmed by each member in the course report. Historical AD-01–04 and earlier milestone records are preserved, not current runtime instructions.

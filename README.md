# Study Assistant

ICSI 418Y Software Engineering team project. Study Assistant supports lecture materials, study quizzes, feedback, upcoming deadlines, and future targeted practice and teacher review.

## Project status

- **Current baseline:** `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`. React/Vite Demo and Real API modes, Express, the private Python FastAPI service and MongoDB/memory repositories are present.
- **As-built path:** React calls Express; Express authenticates and authorizes, stores protected material metadata/bytes, calls Python privately for conversion and quiz candidates, validates outputs, persists snapshots/Attempts/Results and returns safe DTOs. Python never serves the browser, writes MongoDB or grades submissions.
- **Evidence status:** A live Windows smoke observation reported connected Atlas health and a PDF-to-Quiz-to-Result flow with records in `study_assistant_dev`. Automated regression evidence is mainly memory/mocked or Demo-based. The original acceptance criteria and NFRs are not all verified, so no selected story is declared Complete here.
- **Current implementation target:** **US-01, US-02, US-03, US-05, US-06** (five of seven original MVP user stories). US-04 and US-07 remain original MVP stories and are incomplete in Real Mode.
- **Historical boundary:** The earlier Phase 1 predefined-question-bank design remains preserved in AD-01 through AD-04 and M3 records. It is not silently replaced by the current material-grounded AI path.

**Start here: [Team documentation and role-specific reading guide](docs/README.md).** Read the shared handoff first, then your responsibility folder. The older AD-01–04 are detailed references, **not required cover-to-cover reading for everybody**.

See the [current architecture](docs/CURRENT_ARCHITECTURE.md) and [known-issues register](docs/KNOWN_ISSUES.md) for the as-built view, evidence boundaries and open work.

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

## Run the local services

**Requirements:** Node.js 22.12+, npm, and the `icsi418y` Conda environment for Python. Use three terminals. The Express process loads `server/.env` only when `server.js` starts; keep credentials in that ignored file.

### Express

```powershell
cd server
npm ci
node server.js
```

The configured local ports are Express `9000`, Python `8001` and Vite `5173`. For Atlas mode, set `MONGO_URI`, `MONGO_DB_NAME=study_assistant_dev` and `SEED_DEVELOPMENT_DATA=true` in local `server/.env`. Fictional development accounts are documented in [server/README.md](server/README.md).

### Python AI service

```powershell
conda activate icsi418y
$env:AI_INTERNAL_SERVICE_KEY = '<same-development-key-as-server-env>'
python -m uvicorn ai.main:app --host 127.0.0.1 --port 8001
```

Set `OPENAI_API_KEY` and optional `OPENAI_BASE_URL`, model and timeout variables only for an authorized live provider call. Automated tests use mocks.

### React

```powershell
cd client
npm ci
$env:VITE_API_MODE = 'real'
npm run dev
```

For Demo Mode, omit `VITE_API_MODE=real`; the frontend uses fixtures and browser-local state and does not require Express, Atlas or Python. Real Mode proxies `/api` to Express and never falls back to Demo data on an API error.

## Test the existing frontend Demo

Run from `client/` after `npm ci`:

```sh
npm test
npm run build
npm run test:browser
```

These primarily verify **Demo** behavior and do not prove Atlas durability, live AI relevance or full Real-mode acceptance. Browser tests default to Edge; `BROWSER_PATH` can select a compatible Chromium executable. Test screenshots are generated in ignored `client/test-results/screens/`.

## Development collaboration

1. Read [role ownership](docs/team/TEAM_ASSIGNMENTS.md) and your role guide; agree the interface details marked OPEN before integration.
2. Create a task-focused branch; prefer small Pull Requests and review by another team member.
3. Preserve Demo behavior while implementing real API-backed flows. Never fall back to Demo identities, simulated grades or fixtures when a real API fails.
4. Backend A owns shared Express configuration/security; Backend B owns private Python AI processing and Material routes; Backend C owns Quiz/Attempt/Result workflows; Database owns the persistence boundary; Frontend consumes Express only.
5. Run and report relevant tests, plus real end-to-end evidence for every story marked Complete. Document limitations and individual contributions.
6. Do not commit model/API keys, service-to-service secrets, authentic student recordings/answers, local environment files or generated artifacts.

**Security:** Historical [AutoNote](legacy/AutoNote/README.md) is experimental and must not be executed or imported as the current Python service without separate review. See the [security audit](docs/archive/AUTONOTE_IMPORT_REVIEW.md); historical exposed credentials may still require revocation/rotation.

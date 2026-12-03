# M5-001 — Baseline Verification

- Date: December 3, 2026 (local project session)
- Branch: `development/m5`
- Design checkpoint: `870b96e`
- Application baseline: `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`
- Evidence: developer-provided local terminal output, reviewed in conversation; not independently rerun by the document author.
- Status: baseline tests passed; final working-tree check and evidence commit pending.

## A. Environment

| Item | Observed value |
|---|---|
| Working tree before tests | Clean (`git status --short` produced no output) |
| Conda environment | `icsi418y` |
| Python executable | `D:\Anaconda\envs\icsi418y\python.exe` |
| Node.js | 24.15.0 |
| npm | 11.12.1 |
| Python | 3.11.18 |
| FastAPI | 0.165.0 |
| Uvicorn | 0.55.0 |
| OpenAI SDK | 3.61.0 |
| Pydantic | 2.14.4 |
| PyMuPDF | 2.2 |
| python-pptx | 1.0.2 |
| python-multipart | 0.0.34 |
| python-dotenv | 1.2.4 |

Conda activation reported that the environment overrides the machine-level `OPENAI_API_KEY`. Activation succeeded. No credential values are recorded. PyTorch, local Whisper and FFmpeg were not observed in the Conda package listing; system-level FFmpeg/FFprobe availability was not checked. No dependency changes are required by the observed baseline tests.

## B–F. Test and Build Summary

| Step | Working directory | Command | Observed result | Duration |
|---|---|---|---|---|
| B | `server/` | `npm test` | 16 passed, 0 failed | 9892.5922 ms |
| C | `client/` | `npm test` | 13 passed, 0 failed | 152.8248 ms |
| D | repository root | `python -m unittest ai.test_model_configuration -v` | 4 passed | 0.011 s |
| E | `client/` | `npm run build` | Successful, 2 warnings | 971 ms |
| F | `client/` | `npm run test:browser` | 8 reported PASS scenario groups | Not reported |

Automated test total: 33/33. Browser scenario groups are counted separately, not as eight additional unit tests. No skipped or cancelled Node tests were reported.

### Backend coverage

The 16 passing tests cover seeded identity/course data, repository behavior, private quiz snapshots, revision-controlled drafts, conditional deadline updates, authentication and membership filtering, material Topic validation, protected file bytes, AI client request and response handling, timeout handling, upload authorization, ten-question validation, deterministic grading, idempotent submission, student/course isolation and mocked material-to-result refresh recovery.

### Frontend coverage

The 13 passing tests cover real API client credentials and CSRF, multipart handling, safe errors, real service bootstrap and mapping, Topic validation, and Demo workflows for UC-01 through UC-05, US-07, role/course isolation and reset. Demo Practice and Teacher Review tests do not establish that those features exist in Real Mode.

### Python coverage

All four model configuration tests passed: audio default/override/custom base URL, concept default/schema validation, concept override/custom base URL, and quiz default/override/schema validation. These use simulated clients; no live provider availability is established.

### Production build

Vite 7.3.8 transformed 51 modules. Output sizes (as printed by Vite):

| Artifact | Size | Gzip |
|---|---:|---:|
| `dist/index.html` | 0.36 kB | 0.26 kB |
| `dist/assets/index-IRqHPbxA.css` | 5.85 kB | 2.00 kB |
| `dist/assets/index-CELi4vTh.js` | 297.46 kB | 94.65 kB |

Two non-blocking warnings reported ignored `use client` directives in React Router's `index.mjs` and `dom-export.mjs`. Build completed; no dependency or source changes are proposed solely to remove these warnings.

### Demo browser evidence

| Scenario | Observed result |
|---|---|
| UC-01 upload, three validation errors, processing and ready | PASS |
| UC-02 no content, generation failure, retry and preview | PASS |
| UC-03 incomplete validation, focus, draft persistence, interruption, retry, 9/10 grading | PASS |
| UC-04 linked topic-specific practice, original records preserved, perfect-score alternative | PASS |
| US-07 teacher scores and answers, drafts excluded, role/course isolation and teacher upload | PASS |
| UC-05 field errors, publication, day seven/eight, past dates, edits, removal, dashboard and list | PASS |
| Keyboard upload, generation, selection and submission (native chooser file supplied by automation) | PASS |
| Navigation, reload, persistence, reset/cancel, mobile dashboard overflow and page errors | PASS |

Reported screenshot directory: `client/test-results/screens/`. Screenshots were not independently inspected for this record. Keyboard automation is not a complete manual accessibility audit.

## G. Interpretation and Remaining Work

The observed automated baseline and build match the prior M4 passing counts. No failing baseline test blocks implementation. Known gaps are not resolved by these results: Real Mode US-04/US-07, real Atlas persistence and restart recovery, live AI and audio transcription, independent frontends, Admin management, and final NFR measurements. This record is not final M5 acceptance evidence and does not establish 7/7 MVP completion. Existing account-cache and empty-course risks remain planned fixes, not newly reproduced failures.

Before implementation, verify `git status --short` after the test runs, investigate any unexpected tracked changes, and commit only this evidence document. Do not automatically stage build artifacts or screenshots. The next implementation task is M5-002 — Account Cache Isolation. Keep source changes separate from this documentation checkpoint and rerun relevant baseline tests after each change.

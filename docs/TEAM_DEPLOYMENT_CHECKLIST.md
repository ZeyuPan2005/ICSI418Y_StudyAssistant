# Team deployment verification — complete on each machine

Reference application candidate: `4b1df5ad54460b7e04d23c4bdf9ac65b1c8a5f46`. Record the exact checkout SHA; main may include subsequent documentation-only updates. Final submission tag is pending. Use `docs/DEPLOYMENT.md`. Do not include secrets, private student data or full unredacted logs. Each member runs independently with an isolated fictional database and protected file root. Record actual results; blank means not run. A reported pass is not independent certification.

Member: ___ | Date: ___ | Commit: ___ | OS/version: ___ | Architecture: ___ | Node/npm: ___ | Python: ___ | PyTorch/Whisper: ___ | FFmpeg: ___ | Profile (CPU/CUDA/API/Demo): ___

| ID | Check | Expected | Actual / elapsed / evidence | Pass / Fail / Not run |
| --- | --- | --- | --- | --- |
| D01 | Clone pinned candidate commit; install dependencies | Versions and imports recorded | | |
| D02 | Environment and isolated database/storage | Both keys match; no credential disclosure; database connected | | |
| D03 | Admin bootstrap, five services | Health OK; three apps accessible | | |
| D04 | Admin course/topic/account/membership | Assigned users see correct course | | |
| D05 | Student and Teacher sign-in | Independent roles; no cross-role access | | |
| D06 | PDF upload, convert, notes | Selected topic; ready; readable content | | |
| D07 | Regular quiz and incomplete submit | Ten questions; missing answers rejected | | |
| D08 | Submit with wrong answer and practice | Score and feedback, separate practice, original intact | | |
| D09 | Teacher submitted-result review | Correct course; no draft/foreign result | | |
| D10 | Teacher deadline create/edit/remove | Student view updates | | |
| D11 | Short authorized MP3/WAV | Audio conversion; local segments if returned | | |
| D12 | MP4 audio-only (if exercised) | Audio transcript, no visual-analysis claim | | |
| D13 | Restart and relogin | Data and original file accessible | | |
| D14 | Keyboard and Offline/reconnect | Focus/answers retained in same active session | | |
| D15 | Automated regression (optional per device) | Actual totals recorded; mocks only | | |
| D16 | Light/Dark/System and role navigation | Theme persists on refresh per app; readable controls, correct course and role | | |
| D17 | UI layout and keyboard | Desktop/narrow viewport, long content, visible focus, usable quiz navigator and sidebar | | |
| D18 | Admin user filters and creation form | Current-page search/role filtering, accessible control labels, create/edit flows and feedback | | |
| D19 | Lecture workspace and feedback | Real notes/transcript readable, retry and quiz actions appropriate to role; no invented timestamps | | |

For Demo-only deployment mark full-system checks Not run. For macOS, record whether Apple Silicon/Intel, native/Rosetta, CPU or remote API; do not claim MPS support. Record any changed timeout settings and first-download delays. If a test fails, record reproduction steps, expected/observed result, error code and redacted screenshot; do not patch main directly. Send results to team lead. Retest affected features after fixes, then run final regression on the release candidate. Record failures or unverified checks rather than treating screenshots as proof of real provider behavior. Final platform status requires actual evidence, not this blank checklist.

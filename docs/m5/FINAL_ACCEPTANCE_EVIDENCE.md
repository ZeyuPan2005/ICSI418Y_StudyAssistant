# Final acceptance evidence and release gate — M5-077–083

Baseline `a160a717119129d0e9396b7ed897c502c7b1305f`; snapshot ZIP comment checked. Original authority: Team01 Milestone 2 report §§2–4 and Final Project Submission guide. This is a working evidence record, not the final graded PDF or independent live audit.

## Evidence register

| Evidence | Observed result | Boundary |
| --- | --- | --- |
| E1: `M5-final-fix-recovery-20261204-020425.log` | 71/71 backend, 46/46 frontend, 28/28 Python; 4 builds; 8 Demo + 5 real-HTTP simulated-AI browser scenarios; commit a160a71, clean | Automated tests on Windows; no real provider call by runner |
| E2: live acceptance stages 00–2B | Five services, three independent sessions, new ICSI436 course, accounts, topics and membership reported working | Developer manual confirmation and partial screenshots |
| E3: stages 03–05 | MP3 initial 401; visible failed state and retry after matching internal key; notes/transcript/timestamps and all five file formats reported working | Successful request logs not independently collected; remote audio path not reverified |
| E4: stages 06–08 | Real regular quiz, partial-answer validation, drafts, scores, missed-topic practice, original preservation, Teacher review reported working | Manual confirmation, no question-by-question transcript |
| E5: stages 09–10 | Deadline create/edit/remove, membership revoke/restore, disable/enable, archive/restore, five-service restart and old content/results reported working | Manual confirmation; not a database restart, backup restore or independent record-integrity audit |
| E6: final fix retest | Timeout preflight initially rejected config; 180 s / 190000 ms / 210000 ms selected; operator reported no problems afterward | No full startup console or per-item screenshot supplied |
| E7: local GPU smoke | RTX 4060 Laptop GPU, PyTorch 2.13.0/CUDA 12.8, Whisper base, 32 chronological segments, 180 s source in 12.37 s | Standalone transcription only, not end-to-end quiz timing or accuracy assessment |

| E8: supplemental MVP checks | Operator reported no problems after US-02.3 and US-05.2 real-mode checks | Aggregate manual confirmation; no independent screenshots or exact error messages |
| E9: supplemental NFR checks | Operator reported no problems after keyboard-only workflow and browser Offline/reconnect checks | Aggregate manual confirmation; no independent per-step trace; browser simulation, not physical network outage |

Warnings in E1: fitz deprecation, React Router ignored use-client directive, asyncio diagnostic and intentional conversion-error test. No failures in final regression. Preserve logs locally; include redacted excerpts only if needed. No new paid provider, Atlas mutation or regression execution was performed for this documentation review.

## Frontend redesign evidence — separate from E1–E9

Current application candidate: `4b1df5ad54460b7e04d23c4bdf9ac65b1c8a5f46` (merged into main on December 4, 2026). Stable pre-redesign reference: `v1.0.1-m5` (`7e3e9d2`). The redesign changes presentation and browser tests, not backend or Python runtime code.

| Evidence | Observed result | Boundary |
| --- | --- | --- |
| F1: FE-01 local output (`ad9ba4c` foundation) | 49/49 frontend tests (46 existing + 3 theme), four builds passed; five services reachable | Reachability only; not live workflow acceptance |
| F2: pre-polish redesign local output | 49/49 frontend tests, four builds; 9 Demo and 6 real-HTTP simulated-AI browser PASS records | Earlier uncommitted candidate, not final merged SHA |
| F3: final polish local output | 9 Demo PASS records; independent-app run passed session and theme/mobile checks, then stopped at Admin Role filter locator timeout | Full post-fix suite log not supplied; no final 16/16 claim |
| F4: polished screenshots | 13 Demo and 8 independent-app screenshots reviewed; sidebar name layout improved, empty state, Teacher shortcuts, Admin filters and result layout visible | Fixture AI notes/transcript, not live model output; screenshots alone do not verify interactions or all screen sizes |
| F5: Git delivery | `4b1df5a` fast-forwarded to main and pushed; original release tags retained and Tashi original topic-picker commit archived | Team acceptance candidate, not final course submission |

The developer was given a targeted accessible-label fix for the Admin selector; confirm source and full suite results during final regression. Run all frontend, backend and Python tests on the exact candidate, four builds and both browser suites; record the results rather than adding counts across versions. Recheck live AI, Atlas persistence, keyboard/reconnect and macOS deployment using the [team checklist](../TEAM_DEPLOYMENT_CHECKLIST.md). Original MVP and NFR statuses below describe earlier evidence and must not be presented as fresh candidate certification.

## Critical use cases (M2 section 3)

| UC / related US | Action/input | Expected | Observed / evidence | Status |
| --- | --- | --- | --- | --- |
| UC-01 / US-01 | Upload MP3, PDF/PPTX/WAV/MP4; invalid or empty input; convert | Stored material, processing/ready; invalid input refused | E3 five formats; E1 UC-01 Demo and real HTTP MP4 retry, format validation; initial live 401 showed Failed then retry succeeded | PASS main flow; invalid UI Demo evidence |
| UC-02 / US-02 | Generate from processed slides; attempt when content unavailable | Ten grounded preview questions; no empty quiz on failure | E4 successful preview; E1 Demo no content/failure/retry; real router rejects not-ready; E8 supplemental confirmation | PASS |
| UC-03 / US-03 | Leave one unanswered, submit, finish, reload | Block incomplete; save answers, grade once, show missed questions | E4 manual pass; E1 quiz lifecycle and UC-03 browser validation/reload/9 of 10 grading | PASS |
| UC-04 / US-04 | Submit missed answers, request practice; perfect-score alternative | Separate topic-specific quiz, original intact; no practice needed when perfect | E4 new quiz and original preservation; E1 practice persistence/perfect score tests; earlier M5-019 manual perfect alternative | PASS |
| UC-05 / US-05/06 | Teacher create/edit/delete a dated Lecture/Homework; Student view and try restricted edit | Correct current deadline and upcoming window; reject invalid fields and unauthorized writes | E5 manual lifecycle; E1 UC-05 Demo field errors and day 7/8; actual HTTP POST/PATCH denied to Student; E8 supplemental confirmation | PASS |

US-07 has no separate original critical UC: E4 Teacher review; E1 HTTP submitted-only, draft/foreign denial. See the [21 original criteria](../requirements/ACCEPTANCE_MATRIX.md). Keep main and alternative results separate in report.

## Nonfunctional requirements — unchanged M2 wording and protocol

| ID | Original target | Method / actual evidence | Status |
| --- | --- | --- | --- |
| NFR-01 | For an already processed lecture containing at most 30 slides, at least 18 of 20 quiz requests must display a 10-question quiz within 30 seconds with one active user and a working AI service. | No 20-request dataset. E7 transcription time does not measure quiz generation. | Unverified |
| NFR-02 | With 100 saved quiz results and one active user, at least 19 of 20 result-page requests must load within 3 seconds on a standard desktop browser and stable campus Wi-Fi. | No controlled 100-result dataset or 20 timed page loads. | Unverified |
| NFR-03 | A student account must be unable to create, change, or delete course-wide deadlines or view another student’s private quiz answers. | E1 real HTTP POST/PATCH denied and quiz access isolation; `server/test/integration.test.js` POST/PATCH 403; `server/test/quiz.test.js` foreign Result 404. `server/backend-a.js` DELETE shares requireTeacher guard; no explicit executed DELETE test identified. | Unverified (partial) |
| NFR-04 | In a test with five first-time student users, at least four must upload a supported slide file, generate a quiz, and submit answers without outside help within 10 minutes. | No five-human participant observations. | Unverified |
| NFR-05 | The upload, quiz-answering, and quiz-submission workflows must be operable using only a keyboard, with a visible focus indicator on interactive elements. | E1 automated Demo keyboard workflow; native chooser supplied by automation; E9 operator reported no problems with real-mode keyboard checklist including visible focus. | PASS (reported manual + automated) |
| NFR-06 | If quiz submission fails because the connection drops, previously selected answers must remain visible when the page reconnects during the same active session. | E1 Demo simulated interruption/retry and revision-safe drafts; E9 operator reported no problems with browser Offline submission and same-session reconnect retaining answers. | PASS (reported manual + automated) |

### Reproducible protocols (retained for reference; no further testing scheduled)

- NFR-01: with owner approval for 20 real model calls and an isolated test course, process one known <=30-slide PPTX first. One active Student, same browser/device/provider and lecture; time from Generate click until all ten preview questions/options render. Use a fresh intentional generation each trial (not idempotent replay). Record seconds, ten-question check, errors for all 20; count successes <=30 s. Do not discard failures or use cached replay as new inference. Do not run without budget approval.
- NFR-02: obtain approval for an isolated database and protected file root, create 100 valid saved Results through supported fixtures/workflow (no live database mutation), document count and actual view tested; one active account on desktop browser and stable campus Wi-Fi. Time navigation/reload until visible correct result content and loading completed, 20 trials with consistent cache policy. Count <=3 s. Do not confuse API-only timing with page load or invent a 100-result fixture.
- NFR-03: in disposable test course, signed-in Student sends authorized-session/CSRF POST, PATCH, DELETE to deadline endpoints, and GET another student's private Result. Verify 403/404 as appropriate and unchanged deadline/private data. Use the known test accounts and an existing test deadline; never use actual student answers. Capture statuses, no tokens. Existing isolated POST/PATCH and foreign-result tests can be cited; direct DELETE check closes remaining gap.
- NFR-04: recruit five consenting first-time students (team developers are not first-time users). Same prepared supported slide, account/course ready, no coaching; time upload through submitted result, record completion and help, count <=600 s without help. Do not publish participant identities.
- NFR-05: real Student application, no mouse; Tab/Shift+Tab/Enter/Space through upload, native file chooser, question choices, submission; observe focus at every interactive step and record obstacles.
- NFR-06: use a disposable draft in real mode, select answers, disconnect browser network before submitting, observe failed submission, reconnect in same active session, verify all choices remain and submit once. Do not restart backend or sign out. Record before/after and actual outcome.

Record trials in [measurement worksheet](NFR_MEASUREMENT_WORKSHEET.md); if time or prerequisites unavailable, retain Unverified with reason. Technical 180-second conversion timeout does not replace NFR-01.

## Restart, scope and delivery

M5-077: application process restart passed by operator confirmation (E5); database server restart and backup restoration not tested. Local protected file root must remain unchanged; Express sessions are memory-only. M5-078: 7/7 original stories, 21/21 criteria supported; supplemental checks reported passing. M5-079: evidence finalized; NFR-05/06 pass by operator confirmation, NFR-01/02/03/04 Unverified with reasons. M5-080: README/config reviewed, verified local setup recorded; clean-machine installation not tested. M5-081: current diagrams and cross-references updated; original M3 artifacts remain historical. M5-082/083: team-authored contributions, final PDF/video, exact demo matching Git commit, access and submission still pending. M5-075 option position variation and M5-076 performance optimization deferred; not original MVP scope. Do not assert team approval absent confirmation.

### Release and submission checklist

- [x] Record reported supplemental acceptance results and NFR outcomes or Unverified reasons.
- [x] Final evidence documentation committed at `dd1c3c8`; functional baseline remains `a160a71`.
- [ ] Confirm real `.env`, Conda exports, credentials, recordings, generated files not tracked; historical credential rotation remains operator responsibility.
- [ ] Team confirms scope and each member writes own account of actual contributions (joint 25%, five individual 15% each).
- [ ] Record approximately 10-minute narrated demo around UC-01–05 plus US-07; IDs, observable actions/results, at least one failure, each member introduces self and demonstrates own contribution. Show incomplete workflow stop if any.
- [ ] Review final design changes since M3, include architecture/ER changes and actual screenshots of changed UI; reference unchanged artifacts.
- [x] Published `main` and tag `v1.0.0-m5` at `dd1c3c8` (operator Git output); `v1.0.1-m5` preserves the pre-redesign stable release.
- [x] Merged and pushed UI application candidate `4b1df5a` to main.
- [ ] Complete and record final candidate regression, team deployment and actual live re-acceptance; publish final submission tag only after review.
- [ ] Verify instructor and TA can open the submission link and record exact demo SHA/tag in report.
- [ ] One member uploads `Team01- Final Report.pdf` and `Team01- Final Demo` to Brightspace. Due Dec 7, 2026; grace through Dec 10, 11:59 pm.

No claim of deployment, production readiness, full NFR compliance or final submission is made.

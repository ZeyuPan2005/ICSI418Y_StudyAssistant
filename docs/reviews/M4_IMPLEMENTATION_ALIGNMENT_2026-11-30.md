# Milestone 4 implementation and document alignment review

**Review date:** 2026-11-30  
**Status:** Documentation-only working audit; **not** team approval, implementation acceptance, or a replacement for submitted reports.  
**Backend and frontend baseline:** Backend C PR #8 and Frontend PR #9 are merged. The current documentation-consolidation baseline is `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`; PR #9's merge commit remains `ac4ec6821f701bd92d2e00c4e9a0fba701924a81`. The startup-only dotenv fix is included in `a229d3f`.
**Change boundary:** This review documents observed differences. It does not authorize a scope change, rewrite AD-01 through AD-04, or prove a live deployment.

## 1. Sources and precedence

1. **Original submitted Milestone 2 report:** authority for the seven MVP stories (US-01–US-07), five critical use cases (UC-01–UC-05), their acceptance criteria, and NFR-01–NFR-06.
2. **Original submitted Milestone 3 report:** historical DFD, ERD and eight-screen UI design. It records a simulated/question-bank prototype, proposed overdue color cues, and a most-recent-score retake assumption. It is **not** evidence of live AI or persistence.
3. **Milestone 4 assignment:** a working prototype must satisfy at least 60% of the *original* MVP user stories, each marked Complete only if its original acceptance criteria are met; report scope changes since M3 and show every Complete story in a 3–5 minute annotated video.
4. **Repository design history:** [AD-01](../design/COMPONENT_ARCHITECTURE.md), [AD-02](../design/DATA_MODEL.md), [AD-03](../design/API_CONTRACT.md), [AD-04](../design/IMPLEMENTATION_PLAN.md), [baseline](../requirements/REQUIREMENTS_BASELINE.md). These preserve confirmed decisions and proposals as labeled; an implemented alternative does not automatically erase them.
5. **Implementation observations:** merged backend and frontend code on `main` at the baseline above; see [working decision register](../team/DECISIONS.md), [HTTP API inventory](../contracts/HTTP_API.md), [persistence contract](../database/PERSISTENCE_CONTRACT.md), and [acceptance matrix](../requirements/ACCEPTANCE_MATRIX.md).

When documents disagree, distinguish **original requirement**, **historical design**, **proposed/selected implementation choice**, and **tested/accepted behavior**. Do not silently upgrade a proposal to a team-approved decision.

## 2. M4 delivery scope and story traceability

The selected delivery target is **US-01, US-02, US-03, US-05 and US-06**: 5 of 7 original MVP stories (**71.4% only after all five are accepted**). **US-04 and US-07 remain original MVP stories**, not stretch stories, and must appear as Incomplete unless accepted in a working real-mode prototype.

| Original M2 story | Milestone 3 workflow | Observed code foundation | Remaining acceptance evidence |
| --- | --- | --- | --- |
| US-01 upload | UC-01; UI-01/02/03 | Express multipart material routes, protected file storage option, conversions and merged React real-mode upload | Actual supported/invalid-file browser checks; correct course Topic association; file bytes and metadata read after refresh/restart in approved environment; ready/failed state |
| US-02 material-based quiz | UC-02; UI-03/04 | Private Python conversion/generation interface; 10-question snapshot validation; safe preview; merged React real-mode generate/preview | Live **content-grounded** questions from an actual uploaded file, valid preview before Start, clear unusable-material error, performance sample |
| US-03 take and grade | UC-03; UI-04/05 | Merged Quiz/Attempt/Result service, one Attempt/Quiz, revision-controlled saves, deterministic scoring, missed-item feedback; merged real-mode UI | Complete browser workflow, incomplete submission retains answers, persisted Result across actual restart with Atlas, network-loss recovery |
| US-05 teacher deadlines | UC-05; UI-07/01 | Merged teacher authorization and CRUD; merged teacher real-mode UI | Teacher edit/create invalid-date checks, direct Student-write denial, Student view of saved updates using actual storage |
| US-06 upcoming alerts | UC-05; UI-01/08 | Merged day 0 through +7 logic; merged Student dashboard/list integration | Day 0/+7 marked, +8 visible/unmarked, deletion/edit removal in both Student views after refresh |
| US-04 follow-up practice | UC-04; UI-05/06 | Demo prototype only as far as this M4 target is concerned | **Incomplete / deferred:** working targeted practice from missed topics, separate new quiz/result, perfect-score alternative |
| US-07 teacher review results | M3 UI-01T | Demo prototype only as far as this M4 target is concerned | **Incomplete / deferred:** submitted-only answers/scores, assigned-course access, exclude drafts/foreign courses |

**Important:** US-04 maps to a *critical* UC in M2/M3 even though M4 delivery targets five different stories. Do not rename it as stretch or silently remove UC-04 from history.

## 3. Alignment findings and disposition

| ID | Finding | Classification | Next action / owner |
| --- | --- | --- | --- |
| AL-01 | AD-01/AD-02 require a manually selected predefined Course Topic (multiple allowed) and server validation of all Topic/course associations. The current implementation provides manual Real-mode selection and server-side active Course Topic validation before persistence. | **Implemented; bounded live evidence recorded** | Automated valid/invalid Topic tests and a reported live PDF/Atlas smoke path exist. Full original US-01 acceptance and all failure/restart cases remain pending. |
| AL-02 | Historical AD documents use a predefined Question Bank and explicitly exclude semantic extraction. The selected M4 code path uses Python PDF/PPTX/audio conversion and AI-generated candidates from converted content, with Express-owned validation and deterministic scoring. | **Implementation departure requiring team scope/contract confirmation** | Discuss and record approval/rejection of D-M4-03/04; update design baseline **after** approval. Live material/question relevance is not proven by a valid sourceRefs schema. |
| AL-03 | Proposed HTTP contract lists `GET /api/courses/:courseId/topics`; current Express/React path is `GET /api/courses/:courseId/materials/topics`. | **As-built API contract divergence** | Record as-built path; decide whether to adopt it formally or add the originally proposed route. Avoid claiming both exist. |
| AL-04 | Some proposed API routes/DTO properties are not currently implemented, including upload-operation lookup, `/api/me/results`, `/api/attempts/:attemptId/result`, optional AI feedback, and Material `quizEligibility`. | **Proposed / deferred surface** | Keep them explicitly deferred and avoid writing clients or demo scripts assuming they exist. |
| AL-05 | M3 ERD business rule says a retake stores only the newest score. AD-02/03 and current merged backend instead use one Attempt per Quiz with immutable Results; a new intentional generation creates another Quiz. | **Historical design evolution** | Keep M3 text intact; describe current no-retake-on-same-Quiz policy in M4 report. Team to decide if retakes are needed beyond M4. |
| AL-06 | M3 suggested red overdue / green-yellow-orange deadline cues. Later AD decisions and merged Backend A hide past deadlines from Students and define Upcoming by course-local day 0 through +7. | **Historical UI vs later policy** | Keep M3 mockup intact. Note change since M3 in M4 report; if colors are desired, seek explicit agreement. |
| AL-07 | Automated memory-repository / mocked-AI tests and the Demo browser walkthrough are reported. A live Windows PDF-to-Quiz-to-Result path with connected Atlas records was also reported, but it is not a complete live OpenAI/browser/NFR exercise. | **Acceptance evidence partial** | Record exact environment, Git SHA and artifacts for a repeatable full real-mode run. Never label the five stories Fully Accepted solely because tests/build or one smoke path pass. |
| AL-08 | Proposed AD-03 HTTP error/retry schema includes retry metadata/request IDs that the present Express error middleware does not consistently emit. | **Contract detail awaiting freeze** | Document actual envelope separately; decide exact retry semantics and add recovery/error tests before advertising the full proposal. |

## 4. Architectural reconciliation

**As-built/selected path:** React real-mode client → authenticated Express modular monolith → private Python AI HTTP service for conversion and AI question candidates → Express validation and Mongo/memory repository boundary → safe React response. Express owns identity, authorization, quiz snapshots, answer keys, deterministic scores and Result persistence. Python must not connect directly to Atlas or grade Attempts. Session cookies and CSRF are handled at Express. Current API mode is explicit (`VITE_API_MODE=real`), not a silent Demo fallback.

**Historical AD path:** AD-01–04 describe a narrower predefined-Question-Bank Phase 1. These remain informative for requirement decisions and historical alternatives, but their old “not implemented” document-control statements refer to their preparation date; check the newer implementation audit for current code status.

**Persistence:** Merged repositories provide MongoDB and memory implementations for quiz/attempt/result operations. A live smoke observation reported one connected Atlas development dataset, but in-memory test success and one run do not prove all Atlas transactions, file durability or restart recovery in a separate process.

## 5. NFR evidence still required (original Milestone 2)

| NFR | Original target | Evidence/status |
| --- | --- | --- |
| NFR-01 | At least **18/20** requests for a 10-question quiz from an already processed lecture of at most 30 slides complete in **30 seconds** (one user, working AI service). | **Not verified** with live AI timing sample |
| NFR-02 | With 100 stored Results and one active user, at least **19/20** result-page loads complete within **3 seconds** on a standard desktop and stable campus Wi-Fi. | **Not verified** with specified test conditions |
| NFR-03 | Students cannot create/change/delete course-wide deadlines or view another Student's private answers. | Automated authorization coverage reported; **real-system verification pending** |
| NFR-04 | At least **4/5** first-time student users can upload slides, generate a quiz and submit within **10 minutes** without help. | **Not verified** by five-user observation |
| NFR-05 | Upload, answer and submit usable keyboard-only with visible focus. | **Not verified** by documented keyboard-only walkthrough |
| NFR-06 | Selected answers remain visible after a submission-time connection drop and subsequent reconnection in the same active session. | Draft/revision support exists; **browser network-interruption scenario pending** |

These are the original targets; do not replace them with passing unit-test counts. Document any impossible test conditions transparently rather than claiming a pass.

## 6. Review and evidence checklist

- [ ] Team reviews M4 scope change relative to the five M3 critical use cases (especially deferred UC-04/US-04).
- [ ] Team signs off or explicitly defers D-M4-03/04 (AI generation / Python private protocol), including API costs/privacy and valid source grounding.
- [x] Topic selection and cross-course validation are implemented and covered by automated tests (AL-01); real-mode/browser and approved-environment evidence remains pending.
- [ ] HTTP route and DTO differences are reconciled or clearly marked implemented vs proposed (AL-03/04/08).
- [x] Frontend PR #9 reviewed and merged into `main` at `ac4ec6821f701bd92d2e00c4e9a0fba701924a81`; final real-mode evidence is still pending.
- [ ] Real browser walkthrough covers all original acceptance bullets for each story labeled Complete.
- [ ] Nonproduction Atlas + Python processing + authorized live AI verification is performed, or limitations are accurately disclosed.
- [ ] NFR tests are performed and evidence recorded, or gaps disclosed.
- [ ] M4 report lists **all seven** MVP story IDs by role, Complete/Incomplete status and genuine gaps; calculates numerator/7.
- [ ] M4 annotated video is **3–5 minutes**, shows every story labeled Complete, identifies story IDs and observable results, and follows M3 workflows.
- [ ] M4 report explains changes since M3 and includes joint/individual contribution statements. One team member submits both files.

## 7. Practical next action

PR #9 and the AL-01 Topic validation work are merged. The next task should collect missing real-mode, restart, NFR and story-level evidence rather than redesigning the historical AD documents. Record outcomes in [ACCEPTANCE_MATRIX.md](../requirements/ACCEPTANCE_MATRIX.md) and [KNOWN_ISSUES.md](../KNOWN_ISSUES.md). Keep the original submitted reports and historical AD documents unchanged except for dated navigation notes.

*This is a documentation review, not approval of any unfinished behavior or an assertion of team consensus.*

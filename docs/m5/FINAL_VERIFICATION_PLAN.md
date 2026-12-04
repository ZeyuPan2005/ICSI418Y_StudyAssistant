# M5-P4-02 — Final Verification and Delivery Plan

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

Status: planned verification, not executed. Baseline `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`; record actual final Git SHA for every run. Inputs: original submitted M2, M5 assignment, [Scope](REQUIREMENTS_AND_SCOPE.md), [Implementation plan](IMPLEMENTATION_PLAN.md), [Data](DATA_MODEL_AND_PERSISTENCE.md), [Auth API](AUTHENTICATION_AND_ADMINISTRATION_API.md), [Practice API](QUIZ_AND_TARGETED_PRACTICE_API.md), [Teacher API](TEACHER_RESULT_REVIEW_API.md), [AI contract](AI_CONVERSION_AND_INTERNAL_HTTP_CONTRACT.md). Original acceptance text below is summarized from M2; expanded tests are proposed implementation checks. No historical test pass constitutes M5 acceptance.

## 1. Evidence protocol

Record date/time, SHA, branch/dirty state, app mode and ports, browser/OS/Node/Python/dependency versions, safe DB label, model/provider/device (no secrets), dataset/fixture IDs, exact command/action, expected result, observed result, status PASS/FAIL/BLOCKED/NOT RUN, duration where relevant and evidence path/timestamp. In final report use Complete only if every original criterion is satisfied by running application; identify missing or unverified behavior for Incomplete. UC report includes ID, action/input, expected/observed, pass/fail and untested reason. NFR report uses target/method/measured result and Unverified with reason when no valid measurement. Actual failure is Fail, not Unverified. Demo/mocks support regression, never substitute for real acceptance. All rows start NOT RUN.

Use isolated fictional development/test data, two course offerings with same code, two Students and two Teachers with deliberately different membership, an Admin where extension enabled, one unassigned Student, active/archived Topics, regular quiz with errors and a perfect result, a draft-only attempt, practice result, day 0/+7/+8 deadlines. Use approved synthetic short slide/audio/video, not private recordings. Snapshot approved Atlas and protected file root before live mutations; dedicated test DB; no destructive reset. Separate mocked run from live approved provider/Atlas calls; do not log raw credentials/answers of real users. Test account passwords via ignored local configuration. Restart actual process, re-login (sessions process-local), confirm persisted IDs/file bytes, immutable results/deadline state. Document if unavailable.

## 2. Regression commands (verify actual package scripts)

From server: `npm test`; from client baseline: `npm test`, `npm run build`, existing browser script as documented (inspect package.json/README, no invented command). From repo root in `icsi418y`: `python -m unittest ai.test_model_configuration`; add newly introduced isolated tests explicitly. For final workspaces run all three independent builds and tests plus separate legacy Demo regression. Do not allow automated tests to read live MONGO_URI/provider keys or network by default; unset them or use documented isolated mocks. Record exits and exact counts; no dependency installation or live service action without authorization. Check `git diff --check`, allowed paths and absence of secrets/logs/media before review.

## 3. Critical use cases and original acceptance

Each row has observed result = pending and status = NOT RUN. Record concrete observations in execution log, not here. Original M2: US-01/02/03/04/05/06/07, UC-01–05. No new original story/UC identifiers.

| Test ID | Trace | Action / input | Expected observation |
| --- | --- | --- | --- |
| V-01 | UC-01 / US-01 | Student uploads valid slide PDF to selected course, chooses active Topic, processes | Material appears in selected course; stored file/metadata; truthful status then usable Ready |
| V-02 | UC-01 / US-01 | Assigned Teacher uploads supported file; student reads shared material | Both roles can submit, correct course access; no foreign course leak |
| V-03 | UC-01 / US-01 | No file, empty, unsupported type; foreign/missing/archived Topic | Clear rejection; no invalid material/bytes record; counts unchanged |
| V-04 | UC-01 / US-01 | Real PPTX, MP3 and WAV fixtures | Supported types accepted per declared scope; processing status truthful; record each format separately, audio provider failure is not upload validation failure |
| V-05 | UC-01 / US-01 | Induce conversion failure and retry (if extension implemented) | Original upload remains; failed visible, no ready/partial content; new attempt can succeed |
| V-06 | UC-02 / US-02 | Generate from actual ready slide content | Ten questions relevant to supplied material; preview shows questions/options, no private keys, no Attempt before Start |
| V-07 | UC-02 / US-02 | Request generation on unready/failed material, invalid model response | Clear explanation, no empty/partial new Quiz; existing records unchanged |
| V-08 | UC-03 / US-03 | Start quiz, select some options, submit incomplete | Unanswered highlighted/identified, selected answers retained, no final result |
| V-09 | UC-03 / US-03 | Finish known-answer quiz with at least one wrong | Saved answers, correct deterministic score/feedback, missed items visible |
| V-10 | UC-03 / US-03 | Replay Start/Submit; refresh, process restart/re-login | One Attempt/Result, same frozen result, no duplicate/regrade; persisted storage verified separately |
| V-11 | UC-04 / US-04 | Open Regular Result with missed questions, Generate Practice | Derived missed concepts/Topics; distinct ten-item quiz, targeted grounded content, excludes source normalized prompts/identities; no claim of full semantic novelty |
| V-12 | UC-04 / US-04 | Complete Practice; compare original before/after | New independent Attempt and Result, original Quiz/answers/score unchanged |
| V-13 | UC-04 / US-04 | Open perfect Regular Result | Clear no-targeted-review-needed message; no AI call/new Quiz |
| V-14 | UC-04 / US-04 | Repeat same operation ID and intentional new operation; try Practice source; provider failure | Replay same resource, new deliberate practice distinct, recursive denied, no partial quiz on failure |
| V-15 | UC-05 / US-05 | Teacher saves title/date/type; Student opens course | Valid record visible to Student in same course |
| V-16 | UC-05 / US-05 | Missing title, invalid date/type | Explanation and no invalid write |
| V-17 | UC-05 / US-06 | Create dates at course-local day 0,+7,+8 and past | Today/+7 Upcoming, +8 visible unmarked, past hidden per approved AD03-D07; dates correct in Student views |
| V-18 | UC-05 / US-06 | Teacher changes/deletes deadline; Student refresh | Current value visible, stale reminder removed from dashboard/list |
| V-19 | UC-05 / US-05 | Student directly POST/PATCH/DELETE deadline | Backend denies all; no changed record |
| V-20 | US-07 | Assigned Teacher views scores then submitted response detail | Correct student/quiz/score and stored answers; regular and practice results where applicable |
| V-21 | US-07 | Student has draft-only Attempt | No finished result shown; direct detail fails |
| V-22 | US-07 | Teacher accesses unassigned other offering; Student/Admin attempt Teacher endpoint | Denied; no private records exposed; original Student owner-only API retained |

Original acceptance mapping: US-01 successful selected-course upload, clear missing/unsupported rejection, readiness visibility (V-01–04). US-02 material-based questions, preview, no-usable explanation (V-06–07). US-03 saved answers/score, missed items, unanswered identification (V-08–10). US-04 missed-topic practice, separate quiz/original preserved, perfect alternative (V-11–14). US-05 saved title/date/type visible, validation, Student cannot create/edit (V-15,16,19). US-06 dates visible, approaching marked, edited/removed no stale reminder (V-15,17,18). US-07 submitted scores/answers, draft excluded, unassigned denied (V-20–22). Extensions and extra tests do not change original denominator. Report only 7 original stories, group shared US-01 once in count. If optional extension fails, disclose separately and do not invent scope change; if it affects original criterion, report that gap.

## 4. NFR protocols (unchanged M2 targets)

| ID | Original target | Test protocol / evidence |
| --- | --- | --- |
| NFR-01 | At least 18/20 requests show a ten-question quiz within 30 sec, already processed lecture <=30 slides, one active user, working AI service | Same approved lecture/provider/env, 20 distinct intentional operations, browser click-to-full-preview time via monotonic clock, failures count as misses; report raw times, count within 30s, total 20, conditions and model; no cached replay |
| NFR-02 | At least 19/20 result-page loads within 3 sec, 100 saved results, one active user, standard desktop browser and stable campus Wi-Fi | Create 100 authorized valid submitted fixtures in approved isolated dataset, not draft or dummy UI; verify count, use same browser/network, specify result page (Teacher list with actual dataset; record Student separately if feasible), 20 navigations/reloads under stated cache policy, start-to-usable-view timing; report page scope and raw measurements, no hidden prefetch substitution |
| NFR-03 | Student unable to create/change/delete course-wide deadlines or view another student's private answers | Real Student account, direct HTTP POST/PATCH/DELETE attempts and other student's quiz/attempt/result IDs, verify denial and unchanged DB; add Admin/Teacher route tests separately |
| NFR-04 | At least 4 of 5 first-time students upload supported slide, generate quiz, submit answers without help within 10 min | Five genuinely first-time volunteers, identical task and preassigned accounts, consent, no coaching, start at task instructions and stop at saved score, record pseudonym/time/assistance/completion; developers familiar with app not substitute |
| NFR-05 | Upload, answer and submit keyboard-only with visible focus | Real Student app, Tab/Shift+Tab/Enter/Space, native chooser keyboard, all three workflows without mouse, record focus and observed outcome; automated file injection alone insufficient |
| NFR-06 | Network drop before submission; previously selected answers visible after reconnect in same active session | Real browser/approved test service, select answers, disconnect actual network or browser network offline, attempt Submit, reconnect, verify selections preserved; additionally test lost response after server commit and no duplicate Result. Preserve same identity/session; Demo checkbox insufficient |

No results have been measured. For timing tests record raw samples and pass count; if required conditions cannot be established (campus Wi-Fi, live provider, five first-time users), mark Unverified with reason, not passing. If test under valid conditions misses target, mark Fail. Obtain approval for paid 20-request live generation; budget and privacy reviewed first. Do not loosen NFR threshold.

## 5. Extension/security/recovery tests (conditional on delivered features)

| ID | Scope | Expected |
| --- | --- | --- |
| EXT-01 | three independent apps/builds | each runs/builds; role-specific login in same browser, logout one leaves others; fixed app header/proxy, exact Origin/CSRF, wrong-role rejected |
| EXT-02 | session/cache | rotate/expire, disabled and restored old session denied, A logout/B login no A cache or delayed response, no-course state, direct file fetch authorized only |
| EXT-03 | Admin Users/Courses | creation/update/state/restore, normalized duplicate across inactive, no Admin escalation, no private answer DTO, course archive denies access |
| EXT-04 | Topic/Membership | Teacher assigned-only management, Student active-only options, archive preserves history, revoke denies future requests, restore same membership ID |
| EXT-05 | Seed/Repository | Memory/Mongo parity, repeated seed does not resurrect, duplicate keys safe, approved Atlas real restart and file read, no historical corruption |
| EXT-06 | Provider config | legacy API, separate credential pair, local lazy import and device selection, no silent fallback; mock no paid call |
| EXT-07 | Real local Whisper | authorized MP3/WAV, actual model/device/timestamp/latency recorded; raw transcript independent, provider errors safe |
| EXT-08 | Real remote API | independent authorized provider success or blocked evidence, text-only accepted without invented times |
| EXT-09 | MP4 | synthetic video with audio, no-audio/corrupt/overlong/oversize denied, FFmpeg cleanup, audio-only disclosure |
| EXT-10 | Retry/concurrency | actual capacity held through timeout, busy safe, stale claim cannot publish/fail newer one, atomic content+ready, ambiguous commit reconciled |
| EXT-11 | Content UI | structured sections and optional authentic transcript visible; old PDF records valid; failed content not shown ready |

## 6. Final report and demo preparation

Use M5 assignment exactly: project title Study Assistant, Team 01, Andrea/Maximo/Omer/Tashi/Zeyu (verify spelling and preferred full names); brief who/what changed since prototype. Role-grouped US-01–07 Complete/Incomplete table and count fraction/percentage; extension outcomes separate; explain scope changes. Identify actual technologies, updated affected architecture/ERD/screens since M3 and reference unchanged by ID. Five critical UC results with validation/failure cases, six NFR target/method/observed result with Unverified reason. Joint work 25%, five individual shares 15% each; each member must author own contribution account citing IDs. Do not generate invented personal contribution statements or prefill success. Instructor and TA repository access; exact commit/release matching demo linked in report; README install/config/start all delivered components, role/sample data/env placeholders and real vs demo distinction.

Suggested ~10-minute demo outline (not actual recording or assignment of member parts): 0:00–0:40 intro/change scope; 0:40–2:00 UC-01 upload/reject invalid and readiness; 2:00–3:15 UC-02 generate/preview; 3:15–4:45 UC-03 unanswered then submit and saved result; 4:45–6:15 UC-04 targeted practice and original preserved/perfect alternative; 6:15–7:45 UC-05 Teacher deadline validation and Student upcoming/edit; 7:45–8:45 US-07 submitted review; 8:45–10:00 delivered extensions and limitations. Fit actual tested flows, do not present unfinished features as working; show where incomplete critical flow stops. Each member names self and narrates/demonstrates their actual contribution, team agrees assignment. IDs spoken or on-screen. Failure shows effect on record/workflow. If extension prep consumes demo time, prioritize original UCs. Do not show credentials or private data. Review final recording accessibility/playback and file format.

One submitter uploads `Team01- Final Report.pdf` and `Team01- Final Demo` (appropriate video extension) to Brightspace. Original due Dec 7, no-penalty extension through Dec 10 11:59 pm. Confirm upload playback and instructor/TA access. Final status not claimed; no test, database, provider, recording or submission executed here.

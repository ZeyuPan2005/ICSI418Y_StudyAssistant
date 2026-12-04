# M5-P4-01 — Consolidated Implementation Plan

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

Status: proposed execution plan; code implementation not started by this document. Baseline `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`. Date 2026-12-03. [Scope](REQUIREMENTS_AND_SCOPE.md) is developer-confirmed; P2/P3 mechanisms are prepared for review. Original M2 and assignment govern acceptance. All five team members must confirm scope/contributions; no assignments inferred here.

## 1. Delivery strategy and guardrails

Due Monday Dec 7; grace period through Thursday Dec 10 11:59 pm. Target 7/7 original stories (6/7 = 85.7%, 5/7 = 71.4%; do not reinterpret "about 90%" as guaranteed acceptance at 6/7). Prioritize US-07 and US-04 and preserve other five. New frontends/Admin/media are planned extensions, separately reported. No extension may change denominator. Do not sacrifice final verification/report/video to optional polish. Maintain stable runnable baseline, feature branches and narrow reviewable diffs. Preserve teammate branch `origin/frontend/new-updates`; check current status before any branch change. Avoid destructive git operations, database resets, credential logging, live calls without explicit approval, and unrelated refactors. One authorized task at a time; independent work may parallelize with agreed file ownership and integration gates. No commit/push/merge without explicit authorization under existing workflow.

## 2. Decision precedence and integration notes

M5-D01–10 override conflicting historical design (not M2 acceptance text). This plan gives global unique task IDs; earlier AUTH/ADM/DB/AI/FE local IDs are explanatory, not separate work queues. P3 contracts refine P2 proposals; unresolved mechanisms must be reviewed before the affected task. Use proposed defaults as starting design only, not team approval. Prioritize additive code compatible with M4 stored data. New apps use exact canonical role/kind values, no silent Demo fallback. Session namespacing is development isolation, not hostile localhost security boundary; fixed app proxy context, exact Origin and server guards, separate HTTPS hosts for shared deployment. Preserve original tests; adapt assertions for legitimate contract changes with explanation. Do not delete tests to make them pass.

## 3. Global work queue

Each row is one bounded goal, with suggested file scope (actual existing paths verified before editing). Test files for that row may be added/changed. Split further if change grows; never execute whole table in one Codex prompt. Prerequisites are gates, not claims of completion. P0 = critical delivery/safety; P1 = extension/required if feature enabled; P2 = conditional. All statuses Not Started; baseline audit completed separately.

| Task | Priority | Goal / suggested file boundary | Prerequisite | Gate |
| --- | --- | --- | --- | --- |
| M5-001 | P0 | Baseline local git status/SHA, test commands, save evidence; no code | none | clean or known changes; baseline results recorded |
| M5-002 | P0 | Clear real-client identity caches and stale responses (`client/src/services/real.js`) | 001 | A logout/B login and late A response safe |
| M5-003 | P0 | No-course/unknown-role empty state (`client/src/App.jsx` plus narrow state helper) | 002 | registration/no membership no crash, unknown role deny |
| M5-004 | P0 | Course submitted-result repository query (both repository files) | 001 | list excludes draft/foreign, stable order, parity tests |
| M5-005 | P0 | Teacher review list service (quiz or dedicated review service) | 004 | active Teacher assignment; safe summary, batched joins |
| M5-006 | P0 | Teacher review detail service | 005 | frozen answers, no draft/cross-course leak |
| M5-007 | P0 | Mount Teacher result GET routes (`server/server.js`, router) | 006 | real HTTP role/ownership denial, student API unchanged |
| M5-008 | P0 | Real Teacher result list client + page | 007,002 | submitted scores visible, error/empty state |
| M5-009 | P0 | Teacher answer detail UI | 008 | correct question/response mapping, no stale private data |
| M5-010 | P0 | US-07 acceptance with mock then approved Atlas/browser | 009 | all three original bullets evidenced or honest gaps |
| M5-011 | P0 | Practice source validation + missed-target derivation (quiz service) | 001 | regular only, perfect no AI/write, owner checks |
| M5-012 | P0 | Python targeted candidate request validation/prompt (quiz service/schema) | 011 | existing regular tests retained; practice mock payload |
| M5-013 | P0 | Express AI-client practice payload adapter | 012 | private contract mocked, no identity leakage |
| M5-014 | P0 | Practice candidate scope/source/duplicate validation | 011 | exactly 10 or no partial write |
| M5-015 | P0 | Persist practice snapshots and replay identity (quiz service/repos) | 013,014 | matching replay, conflicts, distinct operations, immutable original |
| M5-016 | P0 | Public practice POST route and HTTP errors | 015 | role/course ownership, perfect branch, failure no new record |
| M5-017 | P0 | Canonical quiz kind in real DTO/client and practice link | 016,002 | regular/practice correct, no recursive entry |
| M5-018 | P0 | Practice generate UI + existing quiz preview/start flow | 017 | retry ID preserved; new attempt and result |
| M5-019 | P0 | US-04 acceptance with approved PDF sample | 018 | 10 targeted questions, original unchanged, perfect alternative |
| M5-020 | P0 | Conversion error visible in real materials UI | 002 | error outside ready condition; accurate state |
| M5-021 | P0 | Five original stories regression and MVP checkpoint | 003,010,019,020 | 7-story evidence matrix; tag/record candidate SHA only with approval |
| M5-022 | P1 | Any-state User lookup + uniqueness parity | 021 | disabled email still exists; no duplicate login/reg |
| M5-023 | P1 | Active Course and Membership query parity | 022 | archive/revoke deny; unknown states fail closed |
| M5-024 | P1 | Any-state Topic and management queries | 023 | archived topics excluded from new upload |
| M5-025 | P1 | Seed idempotency across states (`seed.js`) | 022–024 | repeat seed preserves disabled/archived/revoked |
| M5-026 | P1 | authVersion and Session Store lifecycle abstraction | 022,025 | expiry, rotation, revocation, bounded store |
| M5-027 | P1 | App-to-Origin config + CORS/CSRF shared logic | 026 | exact trusted mapping, invalid origin denied |
| M5-028 | P1 | Role-specific cookie/CSRF namespaces + login | 027 | 3 independent sessions, fixed context, wrong role denied |
| M5-029 | P1 | Student-only registration + bounded auth throttles | 028 | no overposting, no membership, any-state conflict |
| M5-030 | P1 | Explicit business role guards and protected file fetch contract | 028 | Admin denied learning, Student denied teacher, authorized fetch |
| M5-031 | P1 | Trusted Admin bootstrap | 026,030 | no public creation/default secret; idempotent |
| M5-032 | P1 | Admin User repository mutation | 022,026 | allowlisted fields, version changes atomically |
| M5-033 | P1 | Admin User service/router | 031,032 | lifecycle, revocation, safe DTO |
| M5-034 | P1 | Admin Course repository mutation | 023 | immutable identity, archive/restore |
| M5-035 | P1 | Admin Course service/router | 031,034 | authorized validation, stable IDs |
| M5-036 | P1 | Topic repository create/update/lifecycle | 024 | same-course uniqueness including archived |
| M5-037 | P1 | Shared Topic service and Admin route | 035,036 | course scope and safe management DTO |
| M5-038 | P1 | Assigned Teacher Topic route | 030,037 | cross-course deny; student active-only list unchanged |
| M5-039 | P1 | Membership repository assign/revoke/restore | 023 | stable pair/ID, state parity |
| M5-040 | P1 | Admin Membership service/router | 033,035,039 | no Admin enrollment; restore independent state |
| M5-041 | P1 | Admin backend integrated test | 033,035,038,040 | creation/assignment/revocation/seed restart |
| M5-042 | P1 | Preserve legacy Demo and workspace manifests | 021 | original demo tests/build maintained |
| M5-043 | P1 | Shared API-client extraction and per-app context | 028,042 | mock requests/cookies/CSRF, no singleton |
| M5-044 | P1 | Shared auth + identity-epoch handling | 029,043 | independent role login/logout and no-course |
| M5-045 | P1 | Shared UI/validation extraction | 042 | old behavior tests, no role-specific logic duplicated |
| M5-046 | P1 | Student app shell/routes/build | 044,045 | standalone run/build, proper role |
| M5-047 | P1 | Student materials and content feature migration | 046,030 | upload/process/read unchanged |
| M5-048 | P1 | Student quiz/result/practice migration | 046,019 | original learner workflows pass |
| M5-049 | P1 | Student dashboard/deadline migration | 046 | day-window and empty-state pass |
| M5-050 | P1 | Teacher app shell/routes/build | 044,045 | standalone run/build, proper role |
| M5-051 | P1 | Teacher materials/topic/deadline views | 050,038,047 | authorized course operations |
| M5-052 | P1 | Teacher results view migration | 050,010 | summary/detail and privacy |
| M5-053 | P1 | Admin app shell/routes/build | 044,045,031 | standalone login, no course required |
| M5-054 | P1 | Admin users page | 053,033 | create/edit/disable/restore |
| M5-055 | P1 | Admin courses page | 053,035 | create/edit/archive/restore |
| M5-056 | P1 | Admin topics page | 055,037 | lifecycle management |
| M5-057 | P1 | Admin memberships page | 054,055,040 | assignment/revocation/restore |
| M5-058 | P1 | Three-app integrated regression + retire legacy Real mode | 047–049,051–052,054–057 | simultaneous roles, three builds, Demo separate |
| M5-059 | P1 | Audio provider config parser | 001 | legacy/API/local and credential pair tests |
| M5-060 | P1 | Normalized transcript schema | 059 | authentic segments and empty timestamp cases |
| M5-061 | P1 | Remote provider extraction | 060 | mocked legacy/new config preserved |
| M5-062 | P1 | Local Whisper lazy/cache provider | 060 | mocked CPU/CUDA, no import download |
| M5-063 | P1 | FFprobe/FFmpeg safe media helper | 059 | decode/limits/cleanup fixtures |
| M5-064 | P1 | Worker admission + actual completion timeout | 061–063 | no event-loop block, busy, late results |
| M5-065 | P1 | Conversion dispatch + bounded file sizes | 064 | PDF/PPTX regression, audio integration |
| M5-066 | P1 | Conversion claim/retry/lease repository | 021 | conditional claim/fail, stale token denied |
| M5-067 | P1 | Atomic converted-content publication | 066,060 | transaction and Memory parity, ambiguous outcome |
| M5-068 | P1 | Wire retry/error mapping to material route | 065,067 | failed material retry, consistent ready state |
| M5-069 | P1 | Transcript persistence/read validation | 067,065 | old content readable, raw timestamps retained |
| M5-070 | P1 | MP4 Python dispatch | 063,065 | audio-only conversion fixtures |
| M5-071 | P1 | MP4 Express format/MIME/validation | 070,068 | supported type and rejection tests |
| M5-072 | P1 | MP4 shared frontend validation | 071,045 | upload type matches backend |
| M5-073 | P1 | Structured content display | 069,047 | raw transcript separate, no invented timestamp |
| M5-074 | P1 | Controlled local/remote audio and MP4 smoke | 068–073 | measured real outcomes or explicit blocked |
| M5-075 | P2 | Option position variation (stable optionId) | 019 | display distribution, unchanged score mapping |
| M5-076 | P2 | Results performance optimization only if measured | 010,058 | before/after NFR-02 evidence |
| M5-077 | P0 | Final nonproduction restart/data/file recovery test | final selected implementation | actual process restart and integrity |
| M5-078 | P0 | Final five UCs and seven USs | final selected implementation | [Verification](FINAL_VERIFICATION_PLAN.md) matrix |
| M5-079 | P0 | NFR-01–06 measurement | 078 | measured or Unverified with reasons |
| M5-080 | P0 | Final README + env/setup/sample data | final selected implementation | clean run instructions, no secrets |
| M5-081 | P0 | Update affected diagrams/screens and traceability | 078 | as-built, no proposed-as-implemented |
| M5-082 | P0 | Team report/contributions and demo prep | 078–081 | each member writes own account; IDs and failures |
| M5-083 | P0 | Final review and submission checklist | 082 | exact matching commit/tag, access, PDF+video |

Ranges refer to all listed dependencies, not automatic execution. Suggested tasks 022–058 and 059–074 are independent tracks where shared-file edits are coordinated; 066–069 must coordinate with materials API and data tests. P1 tasks become safety gates for enabling corresponding extensions: do not expose new auth/admin before its guards/seed tests; do not enable MP4 before limits/transaction/error handling. If time is limited, preserve tested single-app MVP candidate and defer unfinished extension branches rather than ship unsafe half-migration. No fixed team assignment or claim of completion. For each row inspect actual files and split into smaller tasks if necessary.

## 4. Schedule and stop gates

Dec 3: finish design review; rerun baseline and start small fixes/US-07. Dec 4–5: aim complete US-07/US-04 and 7-story checkpoint; parallelize AI provider work only if separate files and teammate availability. Dec 6–7: integrate highest-value safe extensions, test. Dec 8: proposed hard feature freeze; abandon unready branches, preserve tested MVP. Dec 9: final real acceptance/NFR, README/report/diagram, demo recording. Dec 10: final correction/submission before 11:59 pm. These are planning proposals, not delivery promises; if original Dec 7 deadline targeted, freeze earlier. Reserve at least final day for evidence and team narration. The 83 rows are a decomposition of full desired scope, not a promise that all fit the remaining week. Stop after each gate and reassess.

## 5. Task execution template

For each individual task: objective; prerequisite and exact baseline; allowed paths; prohibited changes; behavior and edge cases; exact local commands/tests; report changed paths, diff summary, test observed results, `git status --short`, remaining issues. No unrelated refactor or automatic dependency installation, network calls, database mutation or Git write actions unless explicitly approved. Commit/push only after developer review. Preserve existing user changes. If a dependency missing, stop with blocker, not invented implementation. Use mocks for repeatable tests; separate live approval and evidence.

First executable task M5-001: read-only local preflight; check `git status --short`, `git branch --show-current`, `git rev-parse HEAD`, `git --no-pager log -3 --oneline`, compare known baseline; run existing server/client tests and Python unittest only in appropriate local test environment with no real secrets/MONGO_URI or provider traffic. If dependencies missing, report, do not install. Use `npm test` in server/client, `python -m unittest ai.test_model_configuration` from root, client `npm run build` if dependencies installed. Build creates local generated output; avoid changing tracked files. Record exact counts, exit codes and failures; no false claim from old logs. Do not start live services, connect Atlas, fetch external dependencies or change Git state. Verify actual package scripts before executing. After preflight, M5-002 is first code fix, reviewed separately.

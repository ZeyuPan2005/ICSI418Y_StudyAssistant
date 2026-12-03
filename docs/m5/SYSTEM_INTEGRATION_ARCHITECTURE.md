# Milestone 5 — System Integration Architecture

| Document control | Value |
| --- | --- |
| Task | M5-P2-05 |
| Project | Study Assistant — Team 01 |
| Baseline | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Proposed integration design; prepared for team review |
| Authority | [M5 scope and confirmed decisions](REQUIREMENTS_AND_SCOPE.md) |
| Related designs | [Frontend](MULTIPLE_FRONTEND_ARCHITECTURE.md), [Authentication](AUTHENTICATION_AND_SESSION_ARCHITECTURE.md), [Administration](ADMINISTRATION_BACKEND_ARCHITECTURE.md), [AI](AI_PROVIDER_AND_MEDIA_PROCESSING_ARCHITECTURE.md) |

## 1. Architecture and constraints

Retain one Express modular monolith, one private Python AI service, MongoDB repositories and protected server-side material files. Three independent React/Vite applications share source packages, not runtime identity state. Preserve legacy Demo separately. M5-D01–D10 remain authoritative; all seven original MVP stories, five critical use cases and six NFRs remain traceable. Extensions do not change the original denominator. The design below consolidates earlier proposals; it does not assert full team approval, deployment, implementation or test success.

```mermaid
flowchart TD
  S[Student App :5173] --> E[Express :9000]
  T[Teacher App :5174] --> E
  A[Admin App :5175] --> E
  E --> G[Session / CSRF / role / course guards]
  G --> D[Admin and Topic services]
  G --> M[Materials and Deadlines]
  G --> Q[Quiz / Attempt / Result / Teacher review]
  D --> R[Repository interfaces]
  M --> R
  Q --> R
  R --> DB[(MongoDB)]
  M --> F[Protected file storage]
  M --> C[Private AI HTTP client]
  Q --> C
  C --> P[Python FastAPI :8001]
  P --> W[Local Whisper / FFmpeg]
  P --> X[Remote transcription / text providers]
```

Ports are local development proposals. Demo is an independent fixture application, not part of the live request path. Memory repositories and fake AI transport support tests without Atlas or paid providers. Domain boxes represent logical ownership, not mandatory new processes or wholesale file restructuring.

## 2. Ownership and dependency rules

| Boundary | Owner | Invariant |
| --- | --- | --- |
| Browser transport and views | Each frontend, shared API/auth/UI packages | No credentials for Python or Atlas; per-app cache and CSRF state |
| Identity and access | Express authentication | Select namespace, verify persisted active role and current course eligibility |
| User/Course/Membership | Admin service | Trusted provisioning, state transitions, safe projections |
| Topics | Shared Topic service | Admin or assigned Teacher; active-only upload selection |
| Materials | Existing Material domain | Authorized bytes, processing claims, validated content publication |
| Quiz/Attempt/Result | Existing Quiz domain | Frozen answer keys, ownership, deterministic grading, immutable Result |
| Teacher review | Teacher-specific service/query boundary | Submitted-only authorized course list/detail; no relaxation of Student endpoints |
| Deadline | Existing deadline domain | Teacher writes, derived course-local upcoming window |
| AI computation | Python | Candidate outputs only; no browser auth, database writes or grading |
| Persistence | Injected repositories | Consistent Mongo/memory behavior and atomic operations where required |

Express is the only browser-facing business API. Shared packages cannot import app-specific or Demo modules. Domain services use injected interfaces rather than HTTP loopbacks to each other. No new service bus, queue, gateway or distributed transaction system is required. Keep module names and routes provisional until Phase 3; Result ownership remains in the existing quiz service unless a small extraction is justified.

## 3. Cross-module workflows

### 3.1 Provisioning and access (M5-D01–D04)

1. Trusted operator provisions initial Admin; Student can register publicly without course membership. Admin can create Student/Teacher accounts and active course offerings.
2. Admin assigns memberships; Admin or assigned Teacher creates Topics. A course with zero active Topics must show an actionable upload empty state, not bypass validation.
3. Each app signs in using its own namespace. Backend validates actual stored role. Student/Teacher load assigned active courses; Admin does not require a course.
4. Student and Teacher share authorized course materials; Student learning records remain private except for authorized submitted-result review by Teacher.
5. Disable/revoke/archive denies subsequent unauthorized requests. Preserve historical records; restoration respects all independent eligibility states. Do not promise cancellation of already-authorized in-flight work or deletion of already-delivered browser data.

### 3.2 Material-to-content (UC-01, ER-AI-01–06)

Student/Teacher selects active course and valid Topics -> Express validates format, size and membership -> stores protected bytes and metadata -> explicit process request claims material -> Python validates bytes, extracts document text or transcribes audio/video audio -> organizes content -> Express validates and conditionally publishes content and Ready state. Raw media transcript and authentic timestamps are optional additive content fields. No video-frame analysis. Failure preserves upload, surfaces safe status/error, and allows explicit retry; no duplicate processing claim or stale publication. Provider selection is ENV controlled; local transcription does not mean text generation is offline.

### 3.3 Regular quiz and grading (UC-02/03)

Ready authorized material -> Student generation operation -> Python returns exactly ten candidate questions grounded in sections -> Express independently validates candidates and snapshots private keys -> safe preview -> Start creates sole Attempt -> revision-checked answer saves -> complete submit -> atomic finalization and immutable Result. Replay of same operation returns same outcome; distinct deliberate generation uses a new ID. No Python call is required to grade an existing snapshot. On ambiguous submission outcome, reconcile persisted attempt/result before retry and retain unsynchronized choices within the active identity.

### 3.4 Targeted Practice (UC-04 / US-04)

Read owned submitted Regular Result and its Quiz snapshot -> derive missed items, topic IDs and available section references -> if perfect score, explain no practice and make no AI call or write -> generate exactly ten targeted candidates excluding original questions -> independently validate -> persist separate Practice Quiz linked to source Result -> reuse normal Attempt/Result lifecycle. Multiple deliberate operations permitted; recursive practice prohibited. Do not depend on MP4, timestamps, Admin UI or local Whisper to implement this flow. Use existing PDF content for first verification. Proposed failure policy: no partial Quiz if ten valid candidates cannot be produced. Stable identity, normalized prompt matching, semantic duplicate limitations and archived Topic policy require Phase 3 contract decisions.

### 3.5 Teacher review (US-07)

Authenticated Teacher + current assigned active Course -> separate authorized submitted-result list -> select detail -> resolve trusted Result, Quiz snapshot and student identity/answer data -> return safe Teacher DTO. Exclude drafts, foreign courses and unauthorized identities. Existing Student result endpoint remains owner-only. Admin has no implicit answer access. Historical submitted records from now-disabled/revoked students may remain reviewable by current authorized Teachers as proposed in P2-03, subject to Phase 3 freeze.

### 3.6 Deadlines (UC-05 / US-05/06)

Assigned Teacher creates/edits/removes validated date-only deadline -> Student reloads course data -> backend derives day 0 through +7 Upcoming, +8 onward unmarked and past hidden. Preserve course timezone, revision checks and direct Student-write denial. No separate alert collection or scheduler.

## 4. Cross-design consistency review

| Issue | Consolidated direction | Status |
| --- | --- | --- |
| Origin allowlist vs app namespace | P2-02 exact app-to-origin mapping supersedes early generic allowlist proposal; CORS preflight checks origin, actual requests check namespace and role | Proposed mechanism |
| Legacy app vs mandatory app header | Explicit transitional legacy compatibility only, disabled at final cutover; historical Demo needs no live auth | Migration contract to freeze |
| Independent frontend vs shared Cookie host | Separate named sessions and per-app tokens; localhost ports are not hard security boundaries; distinct HTTPS hosts required for stronger deployment isolation | Confirmed goal, proposed mechanism |
| Public registration vs Admin-managed users | Student self-registration retained, no self-enrollment; Admin creates/manages Student/Teacher | M5-D02 |
| Teacher Topics vs Admin-only CRUD | One shared Topic service, separate authorized route adapters | M5-D03 |
| Archived Topics vs historical material generation | New uploads exclude inactive Topics; historical references preserved; generation eligibility not silently changed | Phase 3 open |
| Practice count and source | Exactly ten, Regular-only, independent repeat operations; source records immutable | M5-D05–07 |
| Quiz kind literal mismatch | Propose canonical `regular` / `practice` for live contracts and explicit legacy adapters; never compare display labels as domain values | Phase 3 freeze |
| Transcript vs structured text | Preserve authentic raw transcript separately from LLM-organized sections; no fabricated timing | Proposed additive schema |
| Synchronous HTTP vs worker execution | Bounded request flow, controlled actual work concurrency; no background job API; timeout does not guarantee cancellation | M5-D08, mechanism proposed |
| Content publication vs retry | Token-conditioned atomic publication or equivalent consistency protocol; stale completion cannot overwrite newer content | Phase 3 open |
| Overlapping task IDs | DB-01/02 cover AUTH-01 dependencies; ADM-01 and AUTH-09 coordinate guard/bootstrap; FE-01 and AUTH-08 share one cache fix; AI-12 and FE-07 share content UI integration | Phase 4 deduplicate |

Review basis: all five preceding M5 Markdown files plus prior baseline source audits. No conflicting confirmed M5 decision identified. The table records unresolved implementation details rather than inventing approvals. Earlier AD documents remain historical where superseded by M5 decisions.

## 5. Proposed integration order and gates

1. **Protect baseline:** capture exact branch/SHA, preserve existing Demo and live regression evidence; confirm tests runnable in the local environment. Fix identity cache and empty-course behavior in bounded tasks.
2. **Core MVP track (highest delivery priority):** freeze Practice and Teacher review contracts; implement repository/service/router/validation tests and connect existing live UI where useful. Demonstrate US-04/07 on current PDF workflow without requiring Admin or new frontend completion.
3. **Shared foundations:** align repository existence/eligibility semantics, seed idempotency, auth namespace/Origin/CSRF, role guards and revocation. Preserve baseline during migration; require security tests before new live origins or Admin routes enabled.
4. **Frontend migration and Admin track:** create independent build shells, extract shared modules incrementally, migrate Student/Teacher workflows, enable Admin CRUD one domain at a time. Each app uses actual backend authorization. No premature removal of existing working client.
5. **Media track:** implement/configure providers, normalize transcript, safe FFmpeg, resource limits, retry/publication and content UI in small tasks; validate audio first then MP4. Coordinate cross-layer allowlists and limits before declaring support.
6. **Final integration:** run all original story regressions and critical use cases on final commit, three-app isolation and management workflows, real Atlas restart/re-login and approved model smoke tests. Record NFR measurements separately; distinguish fail, blocked and unverified. Freeze demo/report/README at matching SHA.

Tracks may overlap when interfaces are frozen and changes do not conflict. This is dependency guidance, not a team schedule or permission to implement in one giant task. If extensions threaten original MVP or evidence collection, stop expansion, preserve working paths and record incomplete extensions honestly. Phase 4 must assign unique task IDs, file allowlists, tests and owners; no new code is authorized by this document alone.

## 6. Integration verification and operational boundaries

- Run existing Demo service/browser regressions, Express memory/mocked-AI tests and Python mocked model tests; extend rather than replace them. No paid calls or live Atlas needed in default automated suite.
- Verify independent app builds and simultaneous Student/Teacher/Admin sessions in a trusted local browser; logout only selected session, deny wrong-role and foreign-course requests, clear old identity caches including delayed responses.
- Run provision -> assign -> teacher upload/topic/deadline -> student generate/submit/practice -> teacher review -> revoke access as an end-to-end extension scenario. Separately test public registration with no membership and subsequent assignment.
- Verify actual PDF/PPTX/audio and small MP4 with approved synthetic/nonprivate material; record provider/device, latency, failure and retry. Local and remote transcription modes verified separately; health endpoint alone is not provider proof.
- Use a dedicated nonproduction Atlas database and protected file root; restart Express, re-login, verify material/content/quiz/result/deadline persistence and inactive seed behavior. In-process session loss is expected. Do not expose credentials in docs, logs or demonstration.
- Preserve original NFR-01–06 targets and human usability protocol; measure instead of claiming compliance from mocked tests. Final report includes real observations, original seven-story denominator, separate extensions and exact revision demonstrated.

## 7. Handoff to Phase 3

Resolve (a) canonical role/state/kind literals and data fields, (b) Admin lifecycle and historical Topic/Result policy, (c) Practice request, candidate exclusions and operation replay, (d) Teacher list/detail DTOs, (e) conversion claim/atomic publication and transcript representation, (f) auth and error contracts, and (g) backward compatibility, limits and test fixtures. Freeze only after review; then generate a deduplicated small-task implementation plan. Exact environment values and hardware compatibility require local verification. No files outside this standalone design document were modified; no repository writes, builds, database access or live model calls were performed.

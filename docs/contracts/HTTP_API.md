# Shared HTTP API agreement — current selected stories

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](../m5/FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

**Two separate HTTP boundaries:** This file documents **React → Express** only. Express calls a **private Python AI HTTP service** using the [internal wire protocol](../backend/ai/PYTHON_HTTP_PROTOCOL.md); Python is not a browser API. All Python outputs return to Express for validation and persistence.

**Status (2026-12-01):** mixed **implemented/proposed/deferred** interface inventory, not a fully team-approved contract. Backend A/B/C, repositories and React real-mode API calls are present on `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`. **Scope:** US-01/02/03/05/06. Compare the endpoint inventory below with actual `server/` routers before integration. This page does not automatically override historical [AD-03](../design/API_CONTRACT.md). See the [alignment audit](../reviews/M4_IMPLEMENTATION_ALIGNMENT_2026-11-30.md) and [current architecture](../CURRENT_ARCHITECTURE.md).

## Common conventions to approve

- Same-origin `/api` with Vite proxy. JSON success `{"data":...}` and lists `{"data":{"items":[...]},"page":{"nextCursor":null}}`. Dates `YYYY-MM-DD` in offering timezone; event timestamps UTC ISO 8601.
- Anonymous/authenticated session + HttpOnly cookie; `credentials:"include"`. Backend A approves cookie/session/CSRF/Origin policy; never accept browser-supplied role, ownership, score, correct answer or private storage path.
- **Implemented core error shape:** `{"error":{"code":"...","message":"..."}}`, with `error.details` on applicable failures. The more elaborate `retry` metadata and top-level `requestId` are **proposed**, not guaranteed by all Express routes. Stable retry/error semantics still need review.
- Never fall back to Demo on API failure. Real mode cannot use LocalStorage fixtures for authentication or grading.
- Upload and Quiz-generation requests use `Upload-Operation-Id` and `Generation-Operation-Id` headers in the implemented flows. Replay/duplicate behavior is partly covered by mocked tests; dedicated upload-operation lookup and loss-of-response recovery remain **deferred/unverified**.
- Public API returns no correct answers or model secrets in Quiz preview. Result may show correct answers **after submission** to authorized owner.

## Owner and endpoint inventory

**Inventory rule:** Routes labeled Implemented are present on the current backend baseline, **not** proof of every original acceptance criterion. `Proposed/deferred` paths must not be called by the real-mode client. Materials Topic IDs are authoritatively checked against active Topics for the requested Course; broader live evidence and acceptance remain tracked separately.

| Owner | Method | Endpoint | Permission / purpose |
| --- | --- | --- | --- |
| A | GET | `/api/auth/csrf` | CSRF token bootstrap |
| A | POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Student register, login/logout |
| A | GET | `/api/auth/me`, `/api/courses`, `/api/courses/:courseId` | Session restore, assigned Course list/detail |
| A | GET/POST | `/api/courses/:courseId/deadlines` | Student/Teacher reads; only assigned Teacher writes |
| A | PATCH/DELETE | `/api/courses/:courseId/deadlines/:deadlineId` | Assigned Teacher only |
| B | GET | `/api/courses/:courseId/materials/topics` | **Implemented** as-built Topic listing; the previously proposed `/api/courses/:courseId/topics` is **not** the current route |
| B | GET/POST | `/api/courses/:courseId/materials` | Authorized list / real multipart upload |
| B | GET | `/api/courses/:courseId/materials/:materialId` | Status, conversion, eligibility detail |
| B | GET | `/api/courses/:courseId/materials/:materialId/file` | Protected byte download |
| B | GET | `/api/courses/:courseId/material-upload-operations/:operationId` | **Proposed/deferred**; no corresponding public route verified |
| B | POST | `/api/courses/:courseId/materials/:materialId/process` | **Implemented** explicit synchronous conversion/transcription entry point; live limits/failure recovery still unverified |
| C | POST | `/api/courses/:courseId/materials/:materialId/quizzes` | Material-based AI quiz request; C calls B's internal AI provider |
| C | GET | `/api/quizzes/:quizId`, `/api/me/quizzes` | Safe preview, authorized Quiz list |
| C | POST | `/api/quizzes/:quizId/attempts` | Create or recover one Draft at Start |
| C | GET/PATCH/PUT | `/api/attempts/:attemptId` (GET/PATCH), `/api/attempts/:attemptId/draft` (PUT) | **Implemented** authorized Attempt read and revision-checked draft replacement |
| C | POST | `/api/attempts/:attemptId/submit` | Validate complete answers, grade **deterministically**, persist Result |
| C | GET | `/api/results/:resultId` | **Implemented** authorized private Result retrieval |
| C | GET | `/api/attempts/:attemptId/result`, `/api/me/results` | **Proposed/deferred**; not exposed in current Quiz router |
| C (optional) | GET | `/api/results/:resultId/ai-feedback` | **Proposed/deferred**; not a delivered UI/backend result-feedback workflow |

There is **no browser → AI model** endpoint. Express authenticates/authorizes, then calls the private Python service through the server-side AI client, validates its structured response, persists and returns the safe result.

## Mandatory boundary DTOs (example only)

`Course`: `{courseId, code, name, term, academicYear, calendarTimezone, today}`.
`Material`: **implemented core** `{materialId, courseId, filename, format, byteSize, topicIds, storageState, conversionStatus, fileUrl}`; `quizEligibility` remains **proposed/not consistently returned**.
`Quiz`: **implemented core** `{quizId, courseId, materialId, kind:"regular", questionCount:10, items:[{snapshotQuestionId,prompt,options:[{optionId,text}],topicIds,sourceRefs}], attemptId, attempt, contentSource:"ai-material"}`. Pre-start `attemptId`/`attempt` are null. Correct answer keys and private explanations are excluded from preview.
`Attempt`: `{attemptId,quizId,state:"draft",revision:0,answers:{},resultId:null}`.
`Result`: `{resultId,quizId,attemptId,score,total,feedback:[{snapshotQuestionId,chosenOptionId,correctOptionId,correct}]}`.
`Deadline`: `{deadlineId,courseId,title,type,dueDate,upcoming}` (server derives `upcoming`).

- Upload: multipart `file` actual bytes + JSON-encoded `topicIds`. Real mode requires one or more manually selected Topics. The upload router resolves trusted active Topics for the requested Course and rejects empty, unknown, inactive, duplicate or cross-course IDs before material persistence. A successful material upload stores **real bytes and metadata** in the selected adapter, not successful AI conversion. `conversionStatus` transitions include `notStarted`, `processing`, `ready` and `failed`. A live PDF workflow and Atlas record observation have been reported; full AL-01 acceptance evidence remains bounded by the evidence register.
- Processing: explicit synchronous `POST .../process` is **implemented**. It calls the private Python conversion service; timeout, retry-after-failure, live-audio latency and durable state handling need end-to-end verification. There is **no demonstrated background queue**.
- Generate: requires authorized material and converted content; request body `{}` plus reviewed operation ID. Returns ten distinct validated **Quiz snapshots** with safe preview. **No Attempt until Start.** If conversion/model/validation fails, no partial Quiz. Actual questions must be grounded in source content; a predefined-bank fallback must never be mislabeled AI.
- Start: `POST /api/quizzes/:quizId/attempts` body `{}` → one Draft, repeated Start returns same Draft.
- Draft: `PUT .../draft` body `{"expectedRevision":0,"answers":{"item-1":"opt-a"}}`. Stale revisions reject; client retains pending answers.
- Submit: `POST .../submit` includes expectedRevision + all question answers; Backend C compares with stored snapshot keys, persists **one** immutable Result, returns score and missed-item feedback. AI explanation is separate, optional, **cannot change score**, and must not silently imply a background worker exists.
- Deadlines: Teacher writes `{"title":"Homework 2","type":"Homework","dueDate":"2026-11-28"}`; Student sees future list in course timezone, day 0–7 Upcoming, day 8+ visible/unmarked; edited/deleted reminders disappear.

## Explicit unresolved choices and contradictions

1. **US-02 content grounding:** Original M2 requires questions based on the uploaded lecture; old AD-03 assumes predefined bank (not semantic content analysis). The selected path is Express → private Python conversion/quiz HTTP → Express validation/persistence; provider/privacy/source-grounding and output review still need sign-off. Modify AD-03/04 explicitly once accepted.
2. **Processing trigger & latency:** explicit synchronous `process` **is implemented**, but size/duration limits, timeout handling, failed-state retry, and live conversion latency require review and testing.
3. **AI feedback lifecycle:** Result grade must survive AI timeout; choose separate versioned `ResultFeedback` or associated record rather than editing immutable Result. `ai-feedback` GET remains optional.
4. **Contracts to freeze:** Session/CSRF/cookies, exact error codes, DTO fields, file limits/MIME, generation/upload idempotency, course zone, persistent unique IDs and indexes. Use [AI contract](../backend/ai/AI_MODEL_CONTRACT.md) and [Persistence contract](../database/PERSISTENCE_CONTRACT.md).

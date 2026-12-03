# M5-P3-01 — Data Model and Persistence Changes

Status: proposed implementation contract, pending review; not implemented or team-approved.
Baseline: `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`.
Inputs: [Scope](REQUIREMENTS_AND_SCOPE.md), [Administration](ADMINISTRATION_BACKEND_ARCHITECTURE.md), [Authentication](AUTHENTICATION_AND_SESSION_ARCHITECTURE.md), [AI](AI_PROVIDER_AND_MEDIA_PROCESSING_ARCHITECTURE.md), [Integration](SYSTEM_INTEGRATION_ARCHITECTURE.md), and the P0 repository inspection. Preserve historical AD-02 and AD-03; this document specifies proposed M5 deltas only.

## 1. Ownership and compatibility

Express is the sole business writer. Python returns candidate data and never connects to MongoDB. Keep existing collections, stable IDs, protected original file storage and immutable Quiz/Result history. No new collection is required for the proposed core. `questions` remains a historical collection definition, not a new question-bank dependency. Sessions remain process-local. Use additive fields and explicit read adapters; no destructive migration or automatic rewriting of historical grades.

## 2. Canonical entities and lifecycle

| Collection | Existing fields retained | Proposed delta |
| --- | --- | --- |
| users | id, displayName, email, normalizedEmail, role, accountState, salt, passwordHash | role adds `Admin`; optional authVersion (legacy absent = 0), increment on disable and email change |
| courses | id, courseId alias, code, name, academicYear, term, section, calendarTimezone, state | management operations; immutable offering identity and timezone in first slice |
| courseMemberships | id, userId, courseId, state, assignedAt | `revoked` state; restore same pair and ID |
| topics | id, topicId alias, courseId, name, normalizedName, state | `archived` state; preserve references |
| lectureMaterials | id/materialId, courseId, uploaderId, filename, format, byteSize, topicIds, storageKey, storageState, conversionStatus, operationId, createdAt | MP4; optional processingAttemptId, processingStartedAt, processingLeaseUntil, conversionErrorCode |
| convertedContents | materialId, language, plainText, sections, warnings | optional transcript and processingAttemptId |
| quizzes | id/quizId, studentId, courseId, materialId, kind, questionCount, generationOperationId, items, createdAt | `practice` kind; sourceResultId and selectedTopicIds for Practice |
| attempts | id, quizId, studentId, state, revision, answers, resultId, timestamps | unchanged |
| results | id/resultId, quizId, attemptId, studentId, courseId, score, total, percentage, missedQuestionIds, feedback, submittedAt | unchanged; new authorized list/detail projections |
| deadlines | id/deadlineId, courseId, title, type, dueDate, revision, createdByUserId | unchanged |

The role literals are `Student`, `Teacher`, `Admin`; account states `active`, `disabled`; Course/Topic states `active`, `archived`; Membership states `active`, `revoked`; Quiz kinds `regular`, `practice`; Attempt states `draft`, `submitted`. Unknown values fail closed. All new records require explicit states. Existing missing state values must be inventoried before stricter filters are enabled; no blanket conversion of unknown values to active. Canonical persistence ID is `id`, preserve existing API aliases and verify alias consistency. No client can change ID or ownership fields.

### 2.1 Lifecycle rules

- Account disable preserves memberships and history; revoke sessions and increment authVersion atomically with disable. Restore requires fresh login. Every protected request compares session authVersion with current stored version, preventing resurrection if in-memory cleanup fails. Email change likewise increments version; name edits do not. Never return password hash, salt or session ID in public DTOs.
- Public registration creates Student only, without membership. Admin creates Student/Teacher only; initial Admin bootstrap remains trusted and explicit. No role conversion or hard deletion. Email uniqueness includes disabled users. Trim and lowercase normalizedEmail using the same rule in both adapters.
- Course offering identity (code, year, term, section) is immutable after creation; first slice allows name edit and state change only. Timezone is validated IANA at creation and immutable in this slice to preserve calendar semantics; later change requires explicit review. Archive preserves history and memberships; ordinary access denied. Restore respects independent account and membership states.
- Topic names are trimmed, normalized consistently (proposed lowercase trimmed name) and unique within a course across all states. Keep IDs and historical quiz snapshots on rename/archive. New uploads must select active course Topics. Proposed historical policy: existing stored materials can still be processed and generate regular/practice quizzes using their original Topic IDs even if archived, provided course and user eligibility remain valid; no automatic reclassification. Archived labels may be shown as current labels, not claimed to be original snapshots.
- Membership has no role field. Assign only active Student/Teacher to active Course. Duplicate active assignment is a conflict; revoked pair is restored explicitly with same ID. No Admin course enrollment. Restore course before mutating Topics/Memberships. Admin can inspect archived metadata. Revocation denies future requests but does not log user out globally.
- Current assigned Teacher may review historical submitted results from now-disabled or revoked Students in an active assigned Course; no draft exposure. Admin has no default access to learning answers. Student loses course access on revocation/archive, even to own results, until eligibility returns. Requests already authorized may finish; recheck sensitive publication/writes at commit boundary as feasible; no promise to cancel in-flight work.

## 3. Relationship invariants

```mermaid
erDiagram
    USER ||--o{ COURSE_MEMBERSHIP : has
    COURSE ||--o{ COURSE_MEMBERSHIP : contains
    COURSE ||--o{ TOPIC : defines
    COURSE ||--o{ LECTURE_MATERIAL : contains
    USER ||--o{ LECTURE_MATERIAL : uploads
    LECTURE_MATERIAL }o--|{ TOPIC : references
    LECTURE_MATERIAL ||--o| CONVERTED_CONTENT : converts_to
    LECTURE_MATERIAL ||--o{ QUIZ : grounds
    USER ||--o{ QUIZ : owns
    COURSE ||--o{ QUIZ : scopes
    QUIZ ||--o| ATTEMPT : starts
    ATTEMPT ||--o| RESULT : finalizes
    RESULT o|--o{ QUIZ : sources_practice
    COURSE ||--o{ DEADLINE : contains
    USER ||--o{ DEADLINE : creates
```

Result-to-Quiz source link is conditional: regular has no sourceResultId; practice must reference exactly one submitted Regular Result with same student/course/material through its source Quiz. Every new Quiz contains exactly ten valid distinct snapshots. At most one Attempt per Quiz and one Result per Attempt. Practice never mutates original records and cannot source another Practice. Multiple intentional operations allowed, replay of same operation returns same resource only for matching inputs. Do not create Attempt before Start. Historical records with other question counts remain readable and are not rewritten.

## 4. Practice persistence and identity

Proposed new private Quiz fields: `kind: "practice"`, `sourceResultId`, `selectedTopicIds` (union from missed snapshot items), `generationOperationId`, optionally `generationFingerprint` for explicit replay input identity. Existing regular records lack sourceResultId. Derive missed topics from stored missedQuestionIds and immutable Quiz items, not from client input. No new missedTopicIds persistence needed. Retain existing materialId and sourceRefs. Exclude all original question identities where available and normalized prompt matches; semantic equivalence is not guaranteed by string matching. Require ten accepted distinct candidates or no write; no partial quiz. Do not demand cross-practice uniqueness. Reuse current unique student/operation index, check kind, source result, course, material and inputs on replay; conflicting reuse returns conflict. Legacy regular replay must remain compatible. Perfect score produces no AI call or write. Exact fingerprint and candidate validation rules are P3-03 work.

## 5. Conversion publication and recovery

Use conditional claims from notStarted or failed -> processing with a fresh server-generated processingAttemptId, start time and bounded lease. Only one claim may win; ready is not retryable in this slice. Legacy processing with no token/lease requires explicit controlled reconciliation, not blind overwrite. Expired claims may be marked failed conditionally by matching token/lease; user explicitly retries. A token is never supplied as authority by browser.

Mongo publication must use one transaction: verify material state/token, recheck eligibility where applicable, upsert the validated ConvertedContent for materialId with same token, conditionally mark material ready; abort if any condition fails. Memory implements equivalent atomic behavior without an await gap between mutation steps. Failure updates state only if token still matches; no stale worker can mark newer attempt failed or overwrite content. Python has no persistence access. If transaction outcome is ambiguous, read current state and matching token/content before reporting definite failure or retrying. Preserve raw file on failure. Do not expose content unless ready and consistent; legacy ready content without token remains readable if valid. Use nonproduction Atlas transaction verification; do not silently downgrade to nontransactional production writes. Ensure bounded lease and Express/Python timeout design are coordinated in P3-05. Running Python inference may outlive HTTP; concurrency remains held until actual completion. No background job queue.

Optional `transcript` inside ConvertedContent: `{text: string, segments: [{segmentId: string, startSeconds: number, endSeconds: number, text: string}]}`. For text-only providers segments is empty. Finite nonnegative start/end, end >= start, unique IDs, chronological ordering; overlapping real segments may be valid. Preserve authentic model timings and raw transcript independently from LLM-organized sections. No inferred timestamps. PDF/PPTX omit transcript. Validate nonempty plainText and sections, distinct sectionIds, bounded serialized output (proposed 8 MiB BSON record budget, measured using BSON size, below database document limit); reject excessive content safely rather than silently truncate. No raw media in Mongo, no API keys or private paths in converted data. P3-05 freezes exact limits and DTO.

## 6. Repository contract and indexes

Distinguish any-state existence queries from active eligibility queries. Keep active-only business calls explicit and migrate callers together. Add bounded admin lists, allowlisted field updates, conditional lifecycle changes, shared Topic management, and submitted-result queries by course. Never accept arbitrary Mongo query/update objects from frontend. Both adapters must enforce uniqueness, identical filters, conditional transitions and safe conflict behavior. Memory must not overwrite duplicate IDs/pairs silently.

Retain existing unique indexes: users.normalizedEmail; courses(code, academicYear, term, section); courseMemberships(userId, courseId); topics(courseId, normalizedName); lectureMaterials(uploaderId, courseId, operationId); convertedContents.materialId; quizzes(studentId, generationOperationId) sparse unique; attempts.quizId; results.attemptId. Preserve other existing read indexes. Proposed new nonunique indexes: results(courseId, submittedAt descending, id descending) for stable Teacher list; courseMemberships(courseId, state) for management. Evaluate quizzes(sourceResultId) only if a query requires it. Evaluate unique `id` indexes on business collections after preflight checking missing/duplicate IDs; never create a unique index blindly on existing Atlas. No indexes on raw transcript. Note compound sparse index legacy behavior needs preflight; do not change its semantics without migration plan.

Teacher list reads only Result records tied to submitted Attempt and matching Quiz/student/course relationships, sorted submittedAt/id descending. Missing or inconsistent referenced data is a safe integrity error, never fabricated answer or identity. List projection excludes answers, detail joins private Quiz snapshot and submitted Attempt with correct authorization. P3-04 freezes pagination/DTO.

## 7. Seed and migration

1. Snapshot approved fictional development dataset and protected file root before any mutation; record SHA, counts, states, missing fields, duplicate keys, ID/alias mismatches and orphan references. Do not inspect or mutate live Atlas without authorization.
2. Add compatibility readers and test fixtures; preserve M4 regular Quiz, Result, document content and deadline semantics. Inventory historical states/kinds; report unknowns instead of guessing.
3. Fix seed existence queries before enabling archive/disable/revoke. Seed looks up any-state identities, checks stable ID and natural key alignment, inserts only absent records, never overwrites passwords or restores inactive state. Conflicts fail explicitly. Admin bootstrap uses protected credentials, explicit operator opt-in and no default production secret.
4. Apply additive schema and indexes after preflight; test Memory and dedicated nonproduction Mongo. Existing optional fields remain absent until relevant new operations; no mass rewrite. Rollback code only if compatible with new states; preserve snapshot or explicitly reconcile before rollback, never drop collections or erase new history.

## 8. Small implementation gates

- DB-01: any-state identity queries, active filters, consistent uniqueness; disabled registration and login tests.
- DB-02: Course/Membership/Topic state parity and conditional operations; archive/revoke and restore tests.
- DB-03: seed idempotency across all states, conflicts and repeated startup.
- DB-04: authVersion compatibility and account write/revocation tests (coordinate AUTH task).
- DB-05: Practice linkage and operation scope; original snapshots unchanged; conflict/replay tests.
- DB-06: submitted Result by course queries and stable pagination index; cross-course/draft tests (coordinate US-07).
- DB-07: conversion claims and transactional publication, failure/retry/late completion and ambiguous commit tests.
- DB-08: additive transcript validation and old content compatibility.
- DB-09: approved Atlas preflight, migration/restart regression and protected file recovery evidence.

Task IDs are local proposals and will be deduplicated in Phase 4. No source files changed, no database queried, no tests run. Proposed decisions requiring review: immutable offering timezone/identity, historical archived Topic generation, historical Teacher review, authVersion, explicit duplicate assignment conflict, conversion transaction/lease, output size budget and indexes. Detailed API DTOs, request limits, cursor semantics and error codes are deferred to P3-02 through P3-05.

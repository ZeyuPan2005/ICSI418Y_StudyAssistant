# Backend ↔ Persistence contract

> M5 final-release reference (2026-12-04): this document preserves its earlier checkpoint/plan. See [final evidence and current status](../m5/FINAL_ACCEPTANCE_EVIDENCE.md) and [current architecture](../CURRENT_ARCHITECTURE.md). Earlier proposed/deferred labels may have been superseded by implemented M5 features; original requirement IDs are unchanged.

**Python isolation:** The independent Python service never connects to Atlas. Express receives model results over private HTTP and calls approved repositories to store converted content, Quiz snapshots and optional ResultFeedback. [Internal protocol](../backend/ai/PYTHON_HTTP_PROTOCOL.md).

**Status (2026-12-01):** MongoDB and memory repository implementations exist on `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`. A live Windows smoke observation reported connected `study_assistant_dev` and persisted records, but the full persistence contract is **not formally frozen or completely Atlas-verified**. The signatures below remain a mix of historical proposals and as-built methods; see [full AD-02](../design/DATA_MODEL.md), [current architecture](../CURRENT_ARCHITECTURE.md) and [M4 alignment review](../reviews/M4_IMPLEMENTATION_ALIGNMENT_2026-11-30.md).

## Ownership map

| Data / repository boundary | Primary business owner | Database owner supplies / checks |
| --- | --- | --- |
| User, Course, CourseMembership, Session | Backend A | users, offerings, membership retrieval; nonproduction seed, valid uniqueness |
| Deadline | Backend A | atomic create/edit/delete, course listing; date-only index |
| LectureMaterial, protected file reference, converted content | Backend B | material/status and converted-content storage, file reference relationship |
| Question candidates / Quiz snapshots | Backend C (from B AI provider) | Quiz write with frozen keys, provenance, owner/course; unique operation identity |
| Attempt, Result, optional ResultFeedback | Backend C | conditional revision updates, one Attempt per Quiz, one final Result per Attempt, feedback isolation |

**Never let the AI adapter write Quiz, Answer, Result or grade rows directly.** Backend C validates AI candidates and calls repositories. Backend A authorizes identities/courses in the request path; downstream module owners re-check resource ownership/course.

## Suggested operation-level signatures — negotiate before implementation

- `findAssignedCourses(userId)`, `findCourseMembership(userId,courseId)`; `listDeadlines(courseId,actor)`, `saveDeadline(...)`.
- `createMaterialAndFileReference(metadata, operationId)`, `setMaterialConversionState(materialId, expectedState, conversion)`, `getAuthorizedMaterial(...)`.
- `createQuizSnapshot(ownerId,materialId,questions,operationId)`; `findQuizForOperation(...)`.
- Backend C read projections use `getQuiz(quizId)`, `listQuizzes(studentId)` and `getResultById(resultId)`; the service strips private fields before returning browser DTOs.
- `getOrCreateAttempt(quizId,ownerId)`, `replaceDraftAnswers(attemptId,expectedRevision,answers)`, `finalizeAttemptOnce(attemptId,expectedRevision,allAnswers,resultData)`, `getResultByAttempt(...)`.
- `storeOrUpdateAIExplanation(resultId, feedbackStatus, version, explanation)` — optional separate record; **never mutate final grade/answers**.

These are illustrative service interfaces, not permission to bypass data invariants.

## As-built backend repository notes (2026-11-30)

The merged `server/database/memory-repositories.js` and `mongo-repositories.js` implement the working subset: `getQuiz`, `listQuizzes`, `findQuizForOperation`, `createQuizSnapshot`, `getOrCreateAttempt`, **read-only** `getAttemptByQuiz`, `getAttempt`, `replaceDraftAnswers`, `getResultByAttempt`, `getResultById`, and `finalizeAttemptOnce`. Quiz preview keys are filtered by the Express Quiz service, which also enforces Student identity and Course scope. MongoDB defines uniqueness indexes for Quiz generation operation, Attempt per Quiz and Result per Attempt, and `finalizeAttemptOnce` uses a session transaction. These are **code-level facts**, not evidence that Atlas transactions, connection failures or restarts have been exercised.

The currently proposed `getAuthorizedMaterial(...)`, operation-specific upload lookup, and `storeOrUpdateAIExplanation(...)` are **not confirmed exported boundaries**. Materials use the protected file adapter and separate converted-content repository. The upload router authoritatively checks submitted active Topic IDs against trusted Topics for the selected Course before persistence. A live PDF/Atlas smoke observation exists, while independent restart, file-reference recovery and failed-conversion reconciliation still need evidence. No Python→Atlas direct access is allowed.

## Invariants and proof

1. Identity/course ownership checked using server principal and trusted stored membership; no browser-provided membership/score.
2. Intended material success = protected bytes + associated persistent metadata; converted content has separate status. A bounded Atlas smoke observation exists, but restart/recovery and a dedicated upload-operation lookup remain deferred.
3. Quiz creation = exactly ten validated source-related question snapshots, with keys hidden in preview. An AI exception/invalid schema does not persist an invalid/partial Quiz.
4. Exactly one Draft Attempt per Quiz and one immutable submitted Result per Attempt. Conditional saves reject stale revisions; duplicate submits return the existing outcome without regrading.
5. Teacher deadline edits visible to authorized Students; student writes denied at backend.
6. Provide integration tests with actual nonproduction Atlas state and restart; test bad credentials/unavailable DB, uniqueness collision, loss of connection and cross-course data access.

**Team freeze points:** collection names, unique compound indexes, generation idempotency key, session store, file storage root and two-phase disk/Atlas cleanup, converted-content representation, AI-feedback storage. Never place secrets, real student recordings or private data in Git.

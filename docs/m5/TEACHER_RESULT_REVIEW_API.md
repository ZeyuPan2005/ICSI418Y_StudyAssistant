# M5-P3-04 — Teacher Result Review API

Status: proposed contract for review. Baseline `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`. Inputs: [Scope](REQUIREMENTS_AND_SCOPE.md), [Data](DATA_MODEL_AND_PERSISTENCE.md), [Auth API](AUTHENTICATION_AND_ADMINISTRATION_API.md). Implements US-07; not a new original story or critical use-case ID.

## 1. Authorization and routes

GET `/api/courses/:courseId/results` and GET `/api/courses/:courseId/results/:resultId`. Actual Teacher only, current active account, active course, active assigned membership. Student/Admin denied 403, absent session 401, foreign course/result 404. Do not relax GET `/api/results/:resultId` Student ownership checks. Every response checks matching Result.courseId, Quiz.courseId/studentId, Attempt.quizId/studentId, state submitted, Result.attemptId and Attempt.resultId. No draft record or answer exposed. Current assigned Teacher may review historical submitted results from revoked/disabled students in this course (P3-01 proposed policy), no cross-course or future access after Teacher revocation. No write/edit/grade override.

## 2. List contract

Query `limit` default 50, 1–100; `cursor` opaque bounded base64url scoped to course, filters and sort; optional `studentId`, `kind=regular|practice`. Sort submittedAt descending, id descending. Keyset filter `(submittedAt < lastTime) OR (submittedAt == lastTime AND id < lastId)` after authorization and filters; validate cursor fields, reject malformed or different scope; cursor never grants access. Retrieve limit+1 eligible records, no total required. Do not page before applying eligibility. Use index `{courseId:1,submittedAt:-1,id:-1}` after preflight. Batch joins to avoid N+1; detail not fetched for list. Missing/inconsistent linked data is safe integrity failure, not fabricated name/grade. No raw answers in list. Use current user displayName; not historical name snapshot. Quiz title derived from stored material filename plus kind if no title exists; missing title alone does not justify invented lecture name.

Example 200:
```json
{"data":{"items":[{"resultId":"result-1","studentId":"user-1","studentName":"Example Student","quizId":"quiz-1","quizTitle":"lecture.pdf — Regular Quiz","kind":"regular","score":8,"total":10,"percentage":80,"submittedAt":"2026-12-03T15:00:00Z"}]},"page":{"nextCursor":null}}
```

## 3. Detail contract

200 `{data:{...summary, attemptId, materialId, sourceResultId?, questions:[...]}}`; each question `snapshotQuestionId,prompt,options:[{optionId,text}],chosenOptionId,correctOptionId,correct,topicIds,explanation?`. All answer and score values from frozen records, never regenerate or regrade. Check chosen/correct IDs exist, feedback matches Attempt answers and Quiz keys; inconsistent records fail closed. Do not return account email, hash, draft revision, other student records or file paths. Private correct answers/explanation only authorized submitted-result detail. Historical quiz item count may differ; use stored total. Optional explanation only from snapshot, not new AI inference.

Example question: `{"snapshotQuestionId":"q-1","prompt":"What is unit testing?","options":[{"optionId":"a","text":"Test one component"},{"optionId":"b","text":"Test the full system"}],"chosenOptionId":"b","correctOptionId":"a","correct":false,"topicIds":["topic-testing"]}`. Synthetic.

## 4. Implementation boundary

Add repository `listSubmittedResultsByCourse(courseId, query)` or equivalent batch projection; use matching Memory semantics. Separate Teacher review service/router or extension of Quiz module; reuse trusted current principal and explicit role checks. Filter course before joins, validate submitted state; no public raw repository return. Frontend Teacher results page loads list on demand, details on expansion/navigation, separate cache keyed by identity+course+result; clear on logout/revocation and ignore stale async responses. Show empty/error/loading states, use "Student answer" not "Your answer". No Demo fallback. US-07 can ship in existing real app before three-app migration.

## 5. Verification

Fixtures: two courses (same code different offering), two teachers, two students, regular+practice submitted, draft-only attempt, revoked membership, disabled student, inconsistent reference. Verify summary fields and detail frozen answers; list excludes draft and foreign rows, role/ownership denial, revoke Teacher then request denied, stable cursor without repeats for fixed dataset, empty list, malformed cursor, missing link safe failure. Verify Student endpoints still private. Live nonproduction browser with actual persisted result and Teacher membership; NFR-02 timing separate, 100 saved results/20 loads, no claims from mocks. No tests executed here.

# Final MVP acceptance matrix — M5-078

**Functional baseline:** `a160a717119129d0e9396b7ed897c502c7b1305f`, development/m5. **Evidence date:** December 4, 2026. Original authority: submitted Team01 Milestone 2 report, section 2. All seven stories are retained; Admin, MP4 and local transcription are extensions, not denominator changes.

Evidence legend: L = developer-reported live operation (not independent observation); H = isolated real HTTP/backend tests, simulated AI where applicable; D = legacy Demo browser/service tests; I = source inspection. The final recovery log `M5-final-fix-recovery-20261204-020425.log` records 71 backend, 46 frontend, 28 Python tests, 8 Demo and 5 integrated browser scenarios and four builds. Earlier live acceptance used `38058cb`; final fix retest was reported positively at `a160a71`. See [final evidence](../m5/FINAL_ACCEPTANCE_EVIDENCE.md). No test was rerun against live data in this document review.

| ID | Original criterion (M2) | Implementation and test evidence | Status |
| --- | --- | --- | --- |
| US-01.1 | A supported file uploads successfully and appears in the selected course or study area. | `materials-router.js`, `material-repository.js`; L stages 03–05, all five formats and shared reads; H conversion-retry and integration-fix | Supported |
| US-01.2 | A missing file or unsupported format is rejected with a clear error message. | `materials-router.js`, client upload validation; H mp4-material validation, D UC-01 three validation errors | Supported (isolated evidence; capture real UI negative case if possible) |
| US-01.3 | After uploading, the user can tell whether the material is ready for quiz generation. | `materials-router.js`, `material-status.test.js`; L Failed/Retry/Ready; H conversion-retry-http | Supported |
| US-02.1 | When usable lecture material is available, requesting a quiz produces questions based on that material. | `materials-router.js`, `quiz-service.js`, `ai/services/quiz_service.py`; L stage 06 relevance and ten questions, H quiz/integration tests | Supported |
| US-02.2 | The generated quiz shows its questions and answer options before the student starts. | `quiz-router.js`, `quiz.test.js`, D UC-02, L stage 06 preview | Supported |
| US-02.3 | If no usable material is available, the system explains why the quiz cannot be generated. | `materials-router.js` MATERIAL_NOT_READY (409), D UC-02 no content; E8 operator confirmed supplemental real-mode check | Supported |
| US-03.1 | Submitting a completed quiz saves the answers and displays a score or correct/incorrect feedback. | `quiz-service.js`, `quiz.test.js`, L stage 06 and 10 | Supported |
| US-03.2 | The student can view which questions were missed after submission. | `quiz-service.js`, `quiz.test.js`, L stage 06 result | Supported |
| US-03.3 | If any question is unanswered, the system identifies it and allows the student to complete it before final submission. | `quiz-service.js`, `quiz.test.js`, D UC-03, L stage 06 | Supported |
| US-04.1 | After a graded quiz has missed questions, the student can request follow-up practice focused on those topics. | `practice-source.js`, `quiz-service.js`, `practice-generation.test.js`, `practice-persistence.test.js`; L stage 07 | Supported |
| US-04.2 | The new practice quiz does not overwrite the original quiz result. | `practice-persistence.test.js`, D UC-04, L stages 07/10 | Supported |
| US-04.3 | If there are no missed questions, the system explains that targeted review is not needed. | `practice-persistence.test.js` perfect score bypass; D UC-04; earlier live M5-019 reported perfect alternative | Supported |
| US-05.1 | A teacher can save an item with a title, date, and deadline type and have it appear to students in that course. | `backend-a.js`, `integration.test.js`, L stage 09A | Supported |
| US-05.2 | A missing title or invalid date prevents saving and shows an explanation. | `backend-a.js` 400 validation, D UC-05 field errors; E8 operator confirmed supplemental real-mode check | Supported |
| US-05.3 | A student cannot create or edit course-wide deadline entries. | `backend-a.js`, H `integration.test.js` POST/PATCH 403; L stage 09A | Supported |
| US-06.1 | Upcoming teacher-posted deadlines appear in the student’s course view with their dates. | `backend-a.js`, L stage 09A | Supported |
| US-06.2 | A deadline approaching within the configured reminder window is marked as upcoming. | `backend-a.js`, D `services.test.js` day 0/7/8, L stage 09A | Supported |
| US-06.3 | Removed or changed deadlines do not continue to show an outdated reminder. | D UC-05 edit/removal, L stage 09A update/delete | Supported |
| US-07.1 | The teacher can view submitted scores and answers for students in the relevant course. | `teacher-result-service.js`, `teacher-result-http.test.js`, L stage 08 | Supported |
| US-07.2 | An unsubmitted quiz does not appear as a finished result. | H `teacher-result-http.test.js` draft fixture and denial, D US-07 | Supported |
| US-07.3 | A teacher cannot view results for a course they are not assigned to. | H `teacher-result-http.test.js` foreign course/result denial, L membership lifecycle | Supported |

## Final report gate

| Role | Story | Final status |
| --- | --- | --- |
| Student / Teacher | US-01 | Complete (live positive path and isolated validation) |
| Student | US-02 | Complete |
| Student | US-03 | Complete |
| Student | US-04 | Complete |
| Student | US-06 | Complete |
| Teacher | US-05 | Complete |
| Teacher | US-07 | Complete |

Final original MVP count: **7/7 (100%)**, 21/21 criteria supported by combined live operator confirmations, isolated HTTP tests, Demo regression and source inspection. The operator reported no issues after the two supplemental checks on December 4, 2026 (E8). Exact per-field outcomes and screenshots were not supplied; US-01 negative UI evidence remains isolated. No additional original stories or stretch requirements enter the denominator.

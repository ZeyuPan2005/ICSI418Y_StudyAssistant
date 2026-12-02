# Selected user-story acceptance matrix

**Authority:** Original submitted Milestone 2, `Team01- Milestone 2- Report.pdf`, section 2, not the later AD proposal. **Target:** US-01, US-02, US-03, US-05, US-06 (5/7 MVP = 71.4% **only if all pass**). US-04 and US-07 remain **original MVP**, outside this implementation target, and must be reported Incomplete unless actually accepted. **As of 2026-12-01:** Backend A/B/C/Database and Frontend real mode are on `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`. Passing automated/mock tests or one smoke workflow does not make a Story Complete. See [implementation alignment audit](../reviews/M4_IMPLEMENTATION_ALIGNMENT_2026-11-30.md) and [known issues](../KNOWN_ISSUES.md).

| Story | Original M2 acceptance substance | Required proof in actual working prototype | Primary owner | Status |
| --- | --- | --- | --- | --- |
| **US-01** Upload lecture material | Supported file uploads and appears in selected course; missing/unsupported rejected with clear message; readiness visible | Real PDF/PPTX/MP3/WAV accepted/rejected per agreed formats; stored bytes + metadata exist; after refresh course lists material and readiness correctly | B + DB + Frontend | **Unverified** |
| **US-02** Generate quiz | Usable uploaded material produces questions **based on that material**; preview shows questions and options before start; no usable material gives explanation | Show source lecture content → AI question relationship and ten safe preview items; missing/failed content explains why no Quiz; do not claim topic-bank simulation analyzes source | B AI + C + Frontend | **Unverified** |
| **US-03** Take and grade | Complete submission saves answers and shows score or right/wrong; missed items visible; incomplete answers identified before final submission | Start, attempt incomplete submit, fill missing, finalize once, reload authorized Result with missed-item feedback and no duplicate Result | C + DB + Frontend | **Unverified** |
| **US-05** Manage deadlines | Teacher saves title/date/type and Student sees it in course; missing title/invalid date rejected; Student cannot create/edit | Real Teacher creates/edits/removes, Student sees fresh saved course values, invalid writes error; direct Student API write denied | A + DB + Frontend | **Unverified** |
| **US-06** Upcoming alerts | Teacher-posted deadlines and dates in Student view; approaching date marked Upcoming in configured window; edits/deletes remove stale reminders | Day 0/+7 Upcoming, +8 not marked, edits/removals reflected in both Student locations after refresh | A + DB + Frontend | **Unverified** |

## Current implementation evidence versus acceptance

- **Code foundations:** Backend endpoints, repositories and React real-mode wiring are merged for the five selected stories. Mocked API/memory tests and Demo browser tests have been reported; actual all-service browser walkthrough, nonproduction Atlas durability and authorized live AI relevance remain unverified.
- **Known evidence gap:** AL-01 manual Topic selection and server-side active Course Topic verification are implemented and covered by automated tests. US-01 remains Unverified until the real-mode browser walkthrough and approved persistent-environment evidence are recorded.
- **Other gaps:** contract contains proposed/deferred APIs not implemented; original NFR-01 through NFR-06 need their specified evidence. M3's simulated question bank/retake/overdue presentation is historical, not proof of current real-mode behavior.
- **Status rule:** Until each original M2 acceptance bullet is demonstrated in the working prototype, record the Story as **Incomplete / verification pending**, even if its backend is described as ready. Record results, environment, SHA and video timestamps when validated.

## Newly recorded live evidence

The reported Windows smoke run used the development Atlas database `study_assistant_dev` and returned Express health with `database: connected`. A real PDF workflow was observed through conversion, Quiz generation, submission and grading. The Atlas Data Explorer showed: users 2, courses 1, courseMemberships 2, topics 1, lectureMaterials 1, convertedContents 1, quizzes 1, attempts 1, results 1 and deadlines 0. This supports the existence of one persisted end-to-end slice; it does not prove every field relationship, restart scenario, all formats, live provider quality or the original NFRs. The Express health response's static AI label is not evidence of a live provider call.

The December 1, 2026 MP3 test adds a negative format-specific observation: upload succeeded and reached the Python Audio Processor, but transcription failed with provider HTTP 503, `No available channel for model whisper-1`. Audio concept extraction and audio-based Quiz generation were not reached. The failure is an external provider dependency, not evidence that MP3 upload validation failed. The frontend processing-error visibility remains a separate UI verification item. Current upload formats remain MP3, WAV, PDF and PPTX subject to processing availability; MP4, local Whisper and a separately configurable audio provider remain unapproved proposals.

## Original MVP stories outside selected five

- **US-04:** follow-up practice on missed topics; preserve original result; show no-weak-topic alternative. Existing Demo behavior may remain visible but is not automatically a completed real story.
- **US-07:** Teacher sees submitted scores/answers in assigned course, never Drafts/foreign course. Existing Demo behavior may remain visible but is not automatically completed real access control.

## Evidence and report

For each story record: assignee, source M2 acceptance bullet, test/demo step, API route used, what data persisted, result (PASS/FAIL/BLOCKED), Git SHA and screenshot/video timestamp. **Complete** requires every original acceptance point to be satisfied by the working prototype; partial server endpoints or Demo-only tests do not prove it. Milestone 4 requires PDF report including team number/names, role-grouped status, scope changes since M3, incomplete gaps, numerator/denominator excluding stretch, joint and individual efforts; plus a 3–5 minute annotated video showing every Complete story ID with user action and observable result. Arrange one Brightspace submitter.

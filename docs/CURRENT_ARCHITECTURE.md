# Current architecture — Milestone 4 baseline

**Baseline:** `main` at `a229d3fc72391a798c84c60b190a84f3f0aea093`
**Evidence date:** 2026-12-01
**Status:** As-built reference; it does not grant approval to proposed changes or mark MVP stories accepted.

This document describes the implementation that is present in the repository. Original requirements and AD-01 through AD-04 remain historical sources. [KNOWN_ISSUES.md](KNOWN_ISSUES.md) records gaps between this implementation and formal acceptance.

## Runtime components

- **React/Vite client:** `client/` has Demo Mode (fixtures and browser-local state) and Real Mode (`VITE_API_MODE=real`). The browser calls Express only.
- **Express application:** `server/server.js` is the single browser-facing backend. It owns sessions, CSRF/Origin checks, course membership, role checks, material routes, quiz lifecycle, grading and deadline calculations.
- **Private Python FastAPI service:** `ai/main.py` receives conversion and quiz-generation requests from Express over an internal authenticated HTTP boundary. It does not serve the browser, access MongoDB, authorize users or grade attempts.
- **Persistence:** MongoDB repositories are selected when `MONGO_URI` is configured; otherwise the app factory uses memory repositories for local tests and development. Mongo collections cover users, courses, memberships, topics, materials, converted content, quizzes, attempts, results and deadlines.
- **Protected file storage:** uploaded bytes are kept under the server-owned material storage root. The browser receives metadata and protected routes, not a public filesystem path.

```mermaid
flowchart LR
  Browser[React/Vite\nDemo or Real Mode] -->|/api, cookies, CSRF| Express[Express application]
  Express -->|private HTTP + service key| Python[Python FastAPI AI service]
  Python -->|provider SDK, optional live calls| Model[OpenAI-compatible provider]
  Express -->|repositories| Mongo[(MongoDB Atlas)]
  Express -->|protected bytes| Files[(Server material storage)]
  Python -. never accesses .-> Mongo
  Browser -. never accesses .-> Python
```

## Module ownership and boundaries

| Module | Implemented responsibility |
| --- | --- |
| Backend A | Express bootstrap, session cookies, CSRF/Origin, authentication, assigned-course access, Teacher/Student authorization, deadlines and 0–7 day Upcoming calculation. |
| Backend B | Material upload/read/process routes, protected file references, conversion status and typed calls to the private Python service. |
| Backend C | Material-based Quiz generation orchestration, validated private snapshots, safe previews, Attempts, draft revisions, deterministic grading and immutable Results. |
| Database | Async memory/Mongo repository boundary, indexes, conditional updates, development seed and persistence operations. |
| Frontend | Demo/Real service separation, Topic Picker, upload and quiz/deadline/result screens; no direct AI or database access. |

The current implementation uses one Express server, not one public server per backend owner. AI output is untrusted input: Express validates it and owns identity, authorization, answer keys and scores.

## Roles and provisioning

The implemented roles are **Student** and **Teacher**. Courses, active Topics, accounts and CourseMemberships are trusted development-provisioned data. Students can access only assigned courses, create their own Attempts and read their own Results. Teachers can access assigned courses and manage course-wide deadlines; Student deadline writes are rejected.

There is no Administrator role or administration UI. A future Administrator role for course, Topic, membership and limited account management is **Proposed**, pending team approval; it is not part of the original seven MVP stories and is not implemented here.

Topic selection, Topic management and AI-based Topic identification are separate concepts. The current UI lets a user select existing active Topics. The upload route validates every submitted Topic against the selected Course before storing metadata. Dynamic AI Topic identification and Topic management remain future work.

## Persisted relationships

```mermaid
erDiagram
  USER ||--o{ COURSE_MEMBERSHIP : has
  COURSE ||--o{ COURSE_MEMBERSHIP : includes
  COURSE ||--o{ TOPIC : defines
  COURSE ||--o{ LECTURE_MATERIAL : contains
  LECTURE_MATERIAL ||--o| CONVERTED_CONTENT : produces
  LECTURE_MATERIAL ||--o{ QUIZ : grounds
  USER ||--o{ QUIZ : owns
  QUIZ ||--o| ATTEMPT : has
  ATTEMPT ||--o| RESULT : finalizes
  COURSE ||--o{ DEADLINE : publishes

  USER { string id PK }
  COURSE { string id PK string calendarTimezone }
  COURSE_MEMBERSHIP { string userId FK string courseId FK string state }
  TOPIC { string id PK string courseId FK string state }
  LECTURE_MATERIAL { string id PK string courseId FK string storageReference string conversionStatus }
  CONVERTED_CONTENT { string materialId PK string sourceReference }
  QUIZ { string id PK string studentId FK string materialId FK string generationOperationId }
  ATTEMPT { string id PK string quizId FK string state int revision }
  RESULT { string id PK string attemptId FK int score }
  DEADLINE { string id PK string courseId FK date dueDate }
```

Quiz snapshots retain private correct-answer keys in persistence. Public previews remove keys and private explanations. A Quiz has at most one Attempt in the current model; finalization conditionally changes the Attempt and writes one Result.

## Implemented workflows

```mermaid
flowchart TD
  Select[Select active Course Topics] --> Upload[Upload bytes and metadata]
  Upload --> Validate[Express validates membership, file and Topics]
  Validate --> Store[Persist material and protected bytes]
  Store --> Convert[Python conversion]
  Convert --> Generate[Python quiz candidates]
  Generate --> Preview[Express validates snapshot and safe preview]
  Preview --> Start[Start or recover Draft Attempt]
  Start --> Draft[Save answers with revision]
  Draft --> Submit[Submit complete answers]
  Submit --> Grade[Grade from private stored keys]
  Grade --> Result[Persist immutable Result and feedback]
```

### Material to Quiz

1. A Student or authorized Teacher lists active Topics and selects Topic IDs in Real Mode.
2. Express validates file type, bytes, course membership and Topic ownership before persistence.
3. Express stores material metadata and protected bytes, then can call the private Python conversion route.
4. Converted content is stored with source references and conversion status.
5. Quiz generation asks the Python service for candidates. Express validates ten distinct questions, stores a private snapshot and returns a safe preview.

### Attempt and Result

1. `POST /api/quizzes/:quizId/attempts` creates or recovers one Draft Attempt.
2. Draft answers are saved with an expected revision, so stale writes are rejected.
3. Submission validates question and option IDs and reports unanswered items before completion.
4. Express grades against the stored private keys, persists one immutable Result and returns missed-question feedback.
5. Authorized Result retrieval works after a client refresh when the backing repository is durable.

### Deadlines and alerts

Teachers create, edit and delete deadlines for assigned courses. Students read future deadlines in the course timezone. Dates from today through seven days ahead are marked Upcoming; later future dates remain visible without that mark. Past dates are hidden from Student lists.

## Format and audio status

The current upload contract lists MP3, WAV, PDF and PPTX. A December 1, 2026 MP3 test confirmed that upload succeeded and the file reached the Python Audio Processor, but the transcription request received provider HTTP 503 (`No available channel for model whisper-1`). Audio concept extraction and audio-based Quiz generation were therefore not reached. The supported-format list describes accepted upload types; actual processing availability still depends on the configured provider.

The historical AutoNote source contains FFmpeg video-to-audio extraction and local Whisper transcription, but that functionality has not been migrated into the current application. Local Whisper or a separately configurable audio provider are possible future solutions and are neither approved nor implemented. MP4 support is a proposed enhancement, not a current format.

## Evidence boundary

The latest reported local Express regression (`server/`, `npm test`) was 16/16 passed, 0 failed, 0 cancelled, 0 skipped in 3098.4159 ms. Frontend tests were 13/13 passed; the production build and Demo browser regression passed; an earlier Python model-configuration run was 4/4 and Python compilation covered 11 files. These are primarily memory/mocked or Demo checks. A live Windows smoke observation also reported Express health as `database: connected`, a PDF conversion-to-Quiz-to-Result flow, and persisted development records in `study_assistant_dev` (two users, one course, two memberships, one Topic, one material, one converted content record, one Quiz, one Attempt, one Result and zero deadlines). This evidence demonstrates a working slice; it does not prove every original acceptance criterion, all restart cases or NFR targets.

The Express health response's static AI label is not proof of a live model call. Live provider privacy, latency, cost, PPTX/audio coverage and full browser acceptance remain tracked in [KNOWN_ISSUES.md](KNOWN_ISSUES.md). The frontend's visibility of processing-error feedback after the MP3 failure still requires verification.

## Integration provenance

| Change | Commit evidence |
| --- | --- |
| AI model configuration | `4763242`, merged through `62c629a` |
| Quiz schema alignment | `44f35ae` |
| Tashi's original frontend contribution | `e147fce` on the retained contribution branch |
| Selective frontend integration, including Topic Picker work | `73bd49a` |
| Startup-only dotenv loading | `a229d3f` |

These references preserve contribution traceability; they do not change approval boundaries or story status.

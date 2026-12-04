# Current architecture — Milestone 5 final release

Functional baseline `a160a717119129d0e9396b7ed897c502c7b1305f`, December 4, 2026. As-built summary; original M2 IDs remain authoritative. Earlier M3 and AD-01–04 designs are historical, not a claim that all proposed features shipped. See [final evidence](m5/FINAL_ACCEPTANCE_EVIDENCE.md) for verification boundaries.

```mermaid
flowchart LR
  S[Student React :5173] -->|HTTP /api| E[Express :9000]
  T[Teacher React :5174] -->|HTTP /api| E
  A[Admin React :5175] -->|HTTP /api| E
  E -->|Repositories| M[(MongoDB Atlas)]
  E -->|Protected file access| F[(Server file root)]
  E -->|Private authenticated HTTP| P[FastAPI :8001]
  P --> D[PDF/PPTX extraction]
  P --> FF[FFmpeg / FFprobe]
  FF --> W[Local Whisper CPU/GPU]
  FF --> R[Optional remote audio provider]
  D --> L[Remote text LLM]
  W --> L
  R --> L
  P -->|Validated response candidate| E
```

Student/Teacher/Admin are independent Vite entry points sharing React modules (`client/apps`, `client/src`); legacy Demo on 5176 is separate and simulated. Browser communicates with Express only; Python neither authorizes end users nor writes MongoDB. Express owns role/course authorization, CSRF, named session contexts, protected original bytes, material conversion state, candidate validation, deterministic grading, private snapshots and deadlines. MongoDB is selected with configured MONGO_URI; Memory adapters support isolated tests. Local file root is separate from MongoDB; configure durable storage before deployment. Express process restart requires login again. The Windows launcher starts all five services and checks local configuration, not production health.

## Current roles and workflows

| Role | Actual capabilities |
| --- | --- |
| Student | Public registration, assigned-course selection, upload and process material, read structured notes/transcript, regular quiz preview, draft and submit, result, separate targeted practice, upcoming reminders |
| Teacher | Assigned-course material and Topic management, deadline create/edit/delete, submitted score and response list/detail |
| Admin | Explicit trusted bootstrap, create/edit/disable/restore Student/Teacher accounts, create/edit/archive/restore course offerings, Topic and Membership lifecycle; searchable active-user assignment |

Each app has independent session cookie namespace and exact configured origin. Admin does not acquire learning permissions by enrollment. New Student registration does not grant membership; authorized Admin assignment is required. Disabled accounts, archived courses and revoked memberships deny ordinary access; historical identities and records remain. Assigned Teacher manages course Topics. Upload uses selected active Topics; no dynamic knowledge graph or automatic Topic creation.

## As-built logical data relationships

```mermaid
erDiagram
  USER ||--o{ COURSE_MEMBERSHIP : has
  COURSE ||--o{ COURSE_MEMBERSHIP : includes
  COURSE ||--o{ TOPIC : defines
  COURSE ||--o{ LECTURE_MATERIAL : contains
  LECTURE_MATERIAL }o--o{ TOPIC : tagged
  LECTURE_MATERIAL ||--o| CONVERTED_CONTENT : produces
  LECTURE_MATERIAL ||--o{ QUIZ : grounds
  USER ||--o{ QUIZ : owns
  QUIZ ||--o| ATTEMPT : has
  ATTEMPT ||--o| RESULT : finalizes
  RESULT o|--o{ QUIZ : sources_practice
  COURSE ||--o{ DEADLINE : publishes
```

Ten logical entities remain. Topic associations are ID arrays, not a new join collection. Conditional practice link exists only for practice generated from a submitted regular Result. Quiz owns immutable private question snapshots with answer keys, topic and source references; one Attempt per Quiz, one Result per submitted Attempt. Draft revision and atomic finalization prevent conflicting writes and duplicate scores. Practice preserves original answers/results and excludes normalized original prompts; semantic uniqueness not guaranteed. Membership pair and course offering identity remain stable. Conversion material has attempt token/start/lease/error; converted content carries sections, text, warnings and optional authentic transcript segments. See [M5 data model](m5/DATA_MODEL_AND_PERSISTENCE.md) and [media integration](m5/MEDIA_CONVERSION_INTEGRATION.md) for detailed boundaries.

## Processing / learning flow

```mermaid
sequenceDiagram
  participant B as Learning app
  participant E as Express
  participant P as Private AI
  participant M as Repository
  B->>E: Upload + course/topic selection
  E->>M: Store metadata and protected file reference
  B->>E: Process or retry
  E->>M: Claim attempt + lease
  E->>P: Authenticated conversion request
  P-->>E: Sections / optional transcript or safe error
  E->>M: Conditional ready + content or failed
  E-->>B: Ready / Failed + retry eligibility
  B->>E: Generate quiz from ready content
  E->>P: Grounded quiz request
  P-->>E: Candidate questions
  E->>M: Validate and save private quiz snapshot
  E-->>B: Safe preview
  B->>E: Start, save draft, submit
  E->>M: Finalize attempt and result
  E-->>B: Score and missed items
```

PDF/PPTX use document extraction; MP3/WAV/MP4 use bounded audio decoding (MP4 first audio stream only). Local Whisper can yield genuine timestamps; text-only remote audio has no timestamps. Text LLM still required with local transcription. Synchronous conversion worker admission is bounded per Python process, lease protects publication, not forced cancellation. Failed stored material can be retried without upload; stale attempts cannot overwrite current content. Mongo publication uses a transaction, with mocked rollback evidence and reported live application restart, not a disaster-recovery guarantee.

## Shared presentation layer (application candidate `4b1df5a`)

The redesigned role shells use shared React components (`client/src/components/Workspace.jsx`), semantic theme styles (`client/src/styles/design-system.css`, `workspace.css`) and appearance controls/preferences (`client/src/theme/`). Light/Dark/System is a browser-local preference per origin, not a database entity. The Student workspace organizes materials, notes/transcripts, quiz navigation and results; Teacher emphasizes course actions and submitted work; Admin uses a list-first user panel with current-page filters. The same course state, role-bound clients, protected file access, API contracts and server-authoritative scoring remain in use. No new backend or AI dependency was introduced by the redesign. The original functional evidence remains versioned separately; candidate validation is pending as documented in the evidence register.

## Changes since Milestone 3

M3 predefined question bank/simulated generation and retake assumptions are replaced by source-grounded generated questions and one attempt per Quiz. Separate follow-up quiz keeps original Result. Teacher result review is submitted-only; new Admin UI, three independent role shells and course membership provisioning extend M3. Material detail now displays structured notes and optional transcript/timestamps; failed processing has explicit retry. Existing Student dashboard, deadline, quiz and feedback concepts retain original US/UC IDs. Use actual final app screenshots in report for changed screens (Admin memberships, material detail, practice and Teacher results); reference unchanged M3 UI artifacts by original IDs. Do not substitute proposed mockups for real screenshots.

## Contracts and limits

[Public HTTP inventory](contracts/HTTP_API.md), [Admin/auth API](m5/AUTHENTICATION_AND_ADMINISTRATION_API.md), [Quiz/practice API](m5/QUIZ_AND_TARGETED_PRACTICE_API.md), [Teacher review API](m5/TEACHER_RESULT_REVIEW_API.md), [private AI contract](m5/AI_CONVERSION_AND_INTERNAL_HTTP_CONTRACT.md). The earlier inventory is historical where contradicted by these current implemented extensions. Actual router/service source governs runtime behavior. [Known issues](KNOWN_ISSUES.md) lists remaining limitations. No production deployment, distributed sessions/GPU scheduler or full NFR claim.

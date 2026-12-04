# Express backend — M5 final release

This directory contains the integrated Express application. It exposes protected Auth,
Course, Materials, Quiz/Attempt/Result and Deadline routes, stores file bytes under a
server-owned directory, and calls the private Python service through `server/ai-client.js`.
The published release is `v1.0.0-m5` (`dd1c3c8`); functional regression baseline `a160a71`. Admin management, targeted practice and Teacher result review are integrated. See [current architecture](../docs/CURRENT_ARCHITECTURE.md).

## Local setup

From `server/`:

```sh
npm ci
$env:AI_INTERNAL_BASE_URL = 'http://127.0.0.1:8001'
$env:AI_INTERNAL_SERVICE_KEY = 'development-only-change-me' # Must match the Python process.
# For the final three apps, use the default distinct localhost origins.
node server.js
```

`server.js` loads `server/.env` at executable startup only. Importing `createApp()` for
automated tests does not inject production-style environment values. Keep Mongo, service
and provider credentials in that ignored local file.

For the complete Windows Conda, local Whisper/FFmpeg or remote audio setup, use the [root instructions](../README.md#run-the-local-services-windows) and [AI module guide](../ai/README.md). Set the same internal key in both services and align timeout/lease values. Start Python from the root and use the unified launcher if desired. Do not run both the launcher and duplicate manual processes.

Python is private and must not be proxied to the browser. Automated tests should use a stub
HTTP service and mocked processors/model responses; they must never require a paid model key.
`AI_INTERNAL_SERVICE_KEY` is injected into both processes and never sent to React.

The Materials routes use the Backend A session and course-membership middleware. Tests may
inject a fictional principal through the app factory; this is a test seam only. When `MONGO_URI`
is set, startup connects to MongoDB, creates indexes, and injects the persistent repositories.
Set `SEED_DEVELOPMENT_DATA=true` only for a dedicated fictional-data development database.
Startup fails closed if Atlas mode is selected without that repository connection. File bytes
remain under `MATERIAL_STORAGE_ROOT` (a protected server path).

## Checks

```sh
npm test
```

Tests cover the typed AI client, protected materials boundary, Auth/Course/Deadline behavior,
Quiz generation and private snapshots, Attempt revisions, deterministic grading and Result
privacy using memory repositories and mocked AI. They do not prove all Atlas restart cases,
production deployment auth or live model quality.

## Backend C learning workflow

The Quiz service owns private Quiz snapshots, safe previews, one Draft Attempt per Quiz,
revision-checked draft saves, deterministic submission and one immutable Result. The public
routes are `GET /api/quizzes/:quizId`, `GET /api/me/quizzes`,
`POST /api/quizzes/:quizId/attempts`, `GET/PATCH /api/attempts/:attemptId`,
`PUT /api/attempts/:attemptId/draft`, `POST /api/attempts/:attemptId/submit`, and
`GET /api/results/:resultId`. Correct answers and private explanations are never returned in
Quiz previews.

## Backend A development slice

The Express app now includes an in-process development User/Course/Membership/Session
repository and the public Auth, Course and Deadline routes. Fictional accounts are available
only for local development: `student@example.test` / `student-pass` and
`teacher@example.test` / `teacher-pass`. Change or replace these before any shared deployment.

The session identifier is server-side and carried in an HttpOnly cookie. State-changing
requests require the session-bound `X-CSRF-Token` and an allowed Origin. Students receive only
their assigned courses and cannot create, update or delete deadlines. Teachers may manage
assigned offerings, including past dates; Student views filter past dates and derive Upcoming
for today through day +7. Course timezones are configured per offering.

The in-memory mode is for local tests only. Authentication middleware is exposed to Materials
through the app factory; public Student registration cannot escalate roles or grant membership. Protected Admin management routes create accounts and manage trusted memberships.

## Database repository handoff

`database/mongo-repositories.js` provides the async MongoDB boundary for Users, Courses,
CourseMemberships, Topics, Materials, ConvertedContent, Quiz snapshots, Attempts, Results and
Deadlines. It defines unique indexes and conditional writes, including one Attempt per Quiz and
one Result per submitted Attempt. `memory-repositories.js` supports tests without Atlas.

Set `MONGO_URI` and `MONGO_DB_NAME` only for an authorized nonproduction smoke test; no
credentials belong in source. Atlas startup does not seed arbitrary databases. Set
`SEED_DEVELOPMENT_DATA=true` only for a dedicated fictional-data development database. Atlas
verification is separate from the automated memory tests. Later M5 operator-reported live checks cover all five formats and application restart; see [final evidence](../docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md). Database-server restart and backup restoration remain unverified; see
[current architecture](../docs/CURRENT_ARCHITECTURE.md) and [known issues](../docs/KNOWN_ISSUES.md).

### M5 role sessions and trusted Admin provisioning

Development application origins default to `http://localhost:5173` (Student), `:5174` (Teacher), and `:5175` (Admin). Override using `STUDENT_PUBLIC_ORIGIN`, `TEACHER_PUBLIC_ORIGIN`, and `ADMIN_PUBLIC_ORIGIN`. Namespaced requests must send `X-Study-App: student|teacher|admin`; writes require the exact matching Origin and that session's CSRF token. Legacy single-app development access is temporarily enabled by default (`AUTH_LEGACY_ENABLED=false` disables it). Legacy never permits Admin login. Production requires explicit distinct HTTPS origins and disables legacy. Cookie namespaces do not provide a hostile-localhost isolation boundary. Sessions are process-local: restart requires fresh login. Protected files in new apps must be fetched with the selected app context and displayed via a short-lived object URL, not by an unscoped direct URL.

The initial Admin account is provisioned only by an operator, not public registration. In a dedicated nonproduction database, explicitly set `BOOTSTRAP_ADMIN=true`, `ADMIN_BOOTSTRAP_EMAIL`, `ADMIN_BOOTSTRAP_DISPLAY_NAME`, and `ADMIN_BOOTSTRAP_PASSWORD` (12–128 characters) via a protected local environment. Then run `node database/bootstrap-admin.js` from `server`. This connects to the configured MongoDB database and writes only if the account is absent. It does not promote a Student/Teacher, reset a password, or restore a disabled Admin. Do not execute it as part of ordinary regression tests. Remove the bootstrap settings and password after use; never commit them. Admin management routes are integrated in the final version; see [Admin API](../docs/m5/AUTHENTICATION_AND_ADMINISTRATION_API.md).

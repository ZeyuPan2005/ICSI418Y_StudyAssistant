# Backend integration development

This directory contains the current Backend B integration slice. The server exposes a
browser-facing Express shell and a protected Materials route. It stores file bytes under a
server-owned directory and calls the private Python service through `server/ai-client.js`.

## Local setup

From `server/`:

```sh
npm ci
$env:AI_INTERNAL_BASE_URL = 'http://127.0.0.1:8001'
$env:AI_INTERNAL_SERVICE_KEY = 'development-only-change-me'
$env:PUBLIC_ORIGIN = 'http://localhost:5173'
node server.js
```

From the repository root, the Python service requires its own environment and dependencies:

```sh
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r ai/req.txt
$env:AI_INTERNAL_SERVICE_KEY = 'development-only-change-me'
# Set OPENAI_API_KEY only for an explicitly authorized live smoke test.
python -m uvicorn ai.main:app --host 127.0.0.1 --port 8001
```

Python is private and must not be proxied to the browser. Automated tests should use a stub
HTTP service and mocked processors/model responses; they must never require a paid model key.
`AI_INTERNAL_SERVICE_KEY` is injected into both processes and never sent to React.

The current Materials slice requires an authenticated principal to be supplied by the future
Backend A middleware. Without that middleware, public upload is rejected with 401. Tests may
inject a fictional principal through the app factory; this is not a production authentication
bypass. Atlas persistence is not yet connected in this slice; the default repository is a
process-local test/development adapter and must be replaced by the Database team's approved
repository before claiming restart persistence or US-01 completion.

## Checks

```sh
npm test
```

Current tests exercise the typed AI client and protected materials boundary with a stubbed
private service. They do not prove Atlas, production auth or live model behavior.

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

This development repository is process-local and is not Atlas persistence. Replace the
repositories with the Database team's approved interfaces before claiming restart durability,
production account provisioning or full US-05/US-06 acceptance. Authentication middleware is
exposed to the existing Materials routes through the app factory; no public role-escalation
or enrollment route exists.

## Database repository handoff

`database/mongo-repositories.js` provides the async MongoDB boundary for Users, Courses,
CourseMemberships, Topics, Materials, ConvertedContent, Quiz snapshots, Attempts, Results and
Deadlines. It defines unique indexes and conditional writes, including one Attempt per Quiz and
one Result per submitted Attempt. `memory-repositories.js` supports tests without Atlas.

The current HTTP adapters remain process-local until the Database and domain owners complete
the injection switch. Set `MONGO_URI` and `MONGO_DB_NAME` only for an authorized nonproduction
smoke test; no credentials belong in source.

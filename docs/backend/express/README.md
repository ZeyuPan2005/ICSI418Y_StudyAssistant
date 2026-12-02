# Backend A — Express / Auth / Course / Deadlines

**Shared transport responsibility:** Own the configuration/security foundation for the **Express-side HTTP client**: private Python base URL, internal service key, request timeouts and sanitized errors; Backend B owns the typed conversion/quiz/feedback method wrappers. Do not expose Python paths through Vite or public routes. Use [private Python protocol](../ai/PYTHON_HTTP_PROTOCOL.md) with Backend B. Backend A does not write AI prompts or model logic.

**Read in order:** [Backend coordination](../README.md) → [HTTP API](../../contracts/HTTP_API.md) → [AD-03 Section 4: Auth](../../design/API_CONTRACT.md#4-authentication-and-authorization-contract), [Section 5: Identity/Deadlines](../../design/API_CONTRACT.md#5-proposed-request-and-response-dto-examples), [Section 10: Errors](../../design/API_CONTRACT.md#10-unified-error-contract-proposed) → [AD-04 IMP-01, IMP-06A](../../design/IMPLEMENTATION_PLAN.md#4-small-future-codex-tasks).

**Own:** Express bootstrap/config; runtime validation, health/proxy, session store, password/authentication, CSRF+Origin/cookie policies, role/Course membership middleware, trusted Teacher/Course provisioning support, Deadline CRUD and Upcoming date logic; shared safe error mapping.

**Do not own:** AI SDK, quiz generation prompts, grading, attempt state, Mongo schema in isolation.

**Current implementation:** Express startup, health, local proxy assumptions, session/authentication, assigned Courses, CSRF/Origin checks and Teacher deadline CRUD are present. Mongo mode connects and seeds only when explicitly configured; memory repositories remain the test/local fallback. Full live acceptance and NFR evidence are tracked separately.
**Integration handshake:** provide `requireUser` / `requireCourseRole` middleware contract and User/Course DTO to B/C/Frontend. All routes continue to validate ownership. Course timezone is configured per offering; day 0 through +7 Upcoming, +8 future visible unmarked, past hidden from Students.

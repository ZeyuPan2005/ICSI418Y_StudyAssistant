# M5-P3-02 — Authentication and Administration API

Status: proposed implementation contract for review, not implemented. Baseline: `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1`.
Inputs: [Scope](REQUIREMENTS_AND_SCOPE.md), [Authentication](AUTHENTICATION_AND_SESSION_ARCHITECTURE.md), [Admin](ADMINISTRATION_BACKEND_ARCHITECTURE.md), [Data](DATA_MODEL_AND_PERSISTENCE.md). M5-D01–04 are confirmed by the developer; the mechanisms and limits below are proposed defaults.

## 1. Transport and security

All new apps call the same-origin `/api` proxy, with credentials and fixed `X-Study-App: student|teacher|admin`. Resolve app context before selecting exactly one cookie (`study_student_session`, `study_teacher_session`, `study_admin_session`). Each trusted Vite proxy binds the application context to its own fixed role and rejects/overwrites a conflicting incoming app header; never allow a browser-controlled proxy to select another role. Validate supplied Origin against the configured app mapping on all requests; require matching Origin and session-bound `X-CSRF-Token` on writes, including login/register/logout. Preflight checks allowed origins/headers but not session; add X-Study-App to CORS headers. Never trust header as role evidence. GET without Origin still needs role/resource authorization. Authenticated and CSRF responses use no-store. Localhost ports are not a hard hostile-app security boundary; deployment uses separate trusted HTTPS hosts and host-only cookies. Protected file navigation without custom headers must use authenticated fetch/blob URL, then revoke URL; do not weaken auth for direct links.

Session store: 256-bit random ID and CSRF token; namespace, userId, authVersion, issuedAt/lastSeenAt/expiresAt. HttpOnly, SameSite=Lax, Path=/, no Domain, Secure in production. Anonymous TTL 10 min, idle 30 min, absolute 8 h (proposed); cap store and rate-limit bootstrap/login/register by app and trusted client address plus normalized account where appropriate. Suggested login 10 attempts/10 min per IP/account and registration 5/10 min per IP, with bounded maps and 429; do not log passwords. Trusted proxy configuration must not permit forged client IP. Rotate both identifiers and delete previous selected session on successful login; validate current stored role, active account and authVersion on every protected request. Disable/email change atomically increments version, revokes sessions; restoration requires fresh login. Logout affects selected namespace only. Legacy single-session compatibility is temporary, explicitly enabled, never applies to admin, and removed before final acceptance.

## 2. Shared response and validation conventions

- Single resource: `{ "data": { ... } }`; list: `{ "data": { "items": [...] }, "page": { "nextCursor": null } }`. Create 201, read/update 200, logout 204 without body. Existing endpoint DTOs stay compatible.
- Lists: proposed `limit` default 50, 1–100; opaque base64url cursor encodes last sort key/ID and normalized query scope; validate length/type/scope, reject invalid cursor, never trust cursor for authorization. Stable ID ascending for admin lists; filter before limit. No total count required. Bound query length (100 chars), exact state/role filters; literal search, not raw regex. For each list define supported filters below; reject unknown query fields.
- JSON body must be object, allowed fields only; reject unknown fields, nulls, empty PATCH, wrong types. Trim names 2–100 characters (Topic 1–100); normalized email trim/lowercase, max 254, basic syntax validation; password 8–128 characters, never trim, hash using existing scrypt with random salt. Course code 1–30, section 1–20, year four digits, term `Spring|Summer|Fall|Winter`, valid IANA timezone. Canonicalize course code uppercase and preserve string section (including leading zero). These bounds are proposed, not external standards. Do not mass-assign Mongo operators. Validate uniqueness in both adapters and map duplicate-key races to 409.
- Error `{ "error": { "code": "INVALID_REQUEST", "message": "Safe message", "details": { "fields": { "name": "Required" } } }, "requestId": "opaque-id" }`; details optional; requestId additive. 400 malformed/body/query; 401 invalid session/login; 403 role/CSRF/origin denial; 404 hidden or missing resource; 409 state/unique conflict; 422 valid structure but invalid domain reference; 429 rate limit; 503 dependency failure; 500 unexpected. No stack, DB path, hash, token or private answers in errors. Preserve existing error codes where clients rely on them.

## 3. Authentication surface

| Method/path | Input | Success | Restrictions |
| --- | --- | --- | --- |
| GET /api/auth/csrf | app header | 200 `{data:{csrfToken}}` + selected cookie | anonymous allowed, no identity privilege |
| POST /api/auth/register | displayName,email,password | 201 `{data:{user: UserView}}` | student context only; no automatic login, no membership |
| POST /api/auth/login | email,password | 200 `{data:{user:UserView,csrfToken}}` + rotated cookie | generic UNAUTHENTICATED for bad credentials, disabled or mismatched role |
| GET /api/auth/me | selected session | 200 `{data:{user:PrincipalView}}` | fresh database identity/eligibility |
| POST /api/auth/logout | empty body | 204 | valid CSRF; clear selected cookie and revoke session |

UserView: `userId,displayName,email,role,accountState`. PrincipalView adds `courses:string[]`, `teaches:string[]` (Teacher only; Admin empty); preserve existing client fields. Never return authVersion, passwordHash, salt, raw session ID. A Student with no courses is authenticated and receives an empty list. Register refuses role/state/membership input and checks any-state email uniqueness. Admin bootstrap: operator-only command/config, opt-in, no default password, no public endpoint, never reset existing account on startup.

## 4. Admin surface

All paths below under `/api/admin`; require actual Admin session/role. No hard DELETE. Admin cannot call ordinary learning APIs. List items expose only management projections.

| Resource | GET | POST body | PATCH body |
| --- | --- | --- | --- |
| `/users` | list; filters role,accountState,q; `/:userId` detail | displayName,email,password,role (Student/Teacher only) | `/:userId`: displayName,email OR accountState |
| `/courses` | list; filters state,q; `/:courseId` detail | code,name,academicYear,term,section,calendarTimezone | `/:courseId`: name OR state |
| `/courses/:courseId/memberships` | list; filter state | userId | `/:userId`: state |
| `/courses/:courseId/topics` | list; filter state,q | name | `/:topicId`: name OR state |

Use separate lifecycle-only PATCH to avoid ambiguous combined transitions; repeat same target state returns current representation (idempotent); no automatic restoration of related entities. User state `active|disabled`; Course/Topic `active|archived`; Membership `active|revoked`. Admin accounts may be listed safely but cannot be edited/disabled/created through this slice. Course offering identity and timezone immutable; only name and state editable. Topic/membership mutations require active course. Assign active Student/Teacher only; duplicate active assignment -> 409 MEMBERSHIP_EXISTS; revoked pair -> 409 MEMBERSHIP_REVOKED (explicit PATCH restore same ID). Restore membership requires active user/course. Unique email and Topic name include inactive records. Same-course Topic rename preserves ID. Archived Course can be inspected by Admin; restore before mutations. Preserve all historical references.

DTOs: UserView as above; CourseView `courseId,code,name,academicYear,term,section,calendarTimezone,state`; MembershipView `membershipId,userId,courseId,state,assignedAt,user:{userId,displayName,email,role,accountState}`; TopicView `topicId,courseId,name,state`. Missing related User is integrity error, not invented data. No storage paths, hashes or results. Explicitly map canonical id to existing aliases. Lists always use data.items envelope.

Example create course body: `{"code":"ICSI418Y","name":"Software Engineering","academicYear":"2026","term":"Fall","section":"02","calendarTimezone":"America/New_York"}`. Example assign: `{"userId":"user-001"}`. Example revoke: `{"state":"revoked"}`. All examples synthetic.

## 5. Teacher and learning Topic routes

GET/POST `/api/courses/:courseId/topics`; PATCH `/api/courses/:courseId/topics/:topicId`: require actual Teacher, active account/course/membership; same DTO, validation, lifecycle and list filters as admin Topic routes. Shared Topic service performs scoped checks, not duplicated mutations. Foreign course/topic returns 404; Student/Admin on Teacher route denied. Existing GET `/api/courses/:courseId/materials/topics` remains active-only selection for assigned Student/Teacher, unchanged envelope. Historical archived Topic references remain usable under P3-01 proposed policy.

## 6. Acceptance gates

Test cookie/CSRF namespace selection, wrong-role login, forged/missing app header, mismatched Origin, preflight, expiry/rotation/logout, disabled-and-restored stale session, registration overposting and duplicate inactive email, no-course registration and assignment, all forbidden role/course routes, duplicate offering/topic/membership, restore same membership ID, archived data retention, seed restart and Memory/Mongo parity. Test delayed prior-account responses and direct file fetch. Verify three real browser apps simultaneously, not only injected principals. No runtime evidence produced here.

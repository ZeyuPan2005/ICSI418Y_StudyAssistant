# Milestone 5 — Authentication and Session Architecture

| Document control | Value |
| --- | --- |
| Task | M5-P2-02 |
| Project | Study Assistant — Team 01 |
| Baseline | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Proposed technical design; prepared for team review |
| Inputs | [M5 scope](REQUIREMENTS_AND_SCOPE.md), [frontend architecture](MULTIPLE_FRONTEND_ARCHITECTURE.md), P0-03/04 static audit, AD03-D01/D02/D09 |

## 1. Authority and baseline

M5-D01 confirms independent role-specific sessions; M5-D02 retains public Student registration with trusted membership provisioning. Keep one global backend-controlled User role, opaque server-side sessions and HttpOnly cookies. No JWT migration, public Teacher/Admin registration or self-enrollment. The exact mechanisms below are proposed engineering defaults, not additional team-approved decisions.

At the M4 baseline, `server/backend-a.js` uses a process-local Map, `study_session`, scrypt password hashing, session-bound CSRF tokens and current User/membership lookup. `server/server.js` and CSRF middleware independently read one `PUBLIC_ORIGIN`. `client/src/services/api.js` stores its CSRF token per API client; `real.js` does not clear all cached entities at logout. There is no explicit session expiry, role namespace or complete revocation facility. Mongo and memory account/membership state lookup differ; seed queries can mistake inactive records for absent records. These are static observations, not runtime acceptance.

## 2. Proposed application namespaces

| App header value | Required User.role | Cookie | Development Origin |
| --- | --- | --- | --- |
| student | Student | study_student_session | http://localhost:5173 |
| teacher | Teacher | study_teacher_session | http://localhost:5174 |
| admin | Admin | study_admin_session | http://localhost:5175 |

Use `X-Study-App` on every new application API request, including CSRF bootstrap, login, registration, logout and reads. Resolve it using an immutable server-controlled mapping. Reject absent or unknown values in the final new-app API; never infer privilege from header, port, path or cookie existence. Select only the mapped cookie, then independently validate session namespace, actual persisted User role and route permission. Do not try another namespace when a cookie is missing or invalid. A forged header is not an authorization credential. Where Origin is present, require exact origin-to-app mapping, including reads; reject `null`, wildcard and mismatched origins. For browser state-changing requests require a trusted Origin and session-bound CSRF token; non-browser integration tests must send explicit test Origins. Same-origin GET requests may lack Origin; still enforce namespace/session/role/ownership. Do not treat CORS as access control.

All localhost ports share the cookie host scope; namespacing selects sessions but is not a hard isolation boundary against malicious same-origin/same-site applications. Keep the trusted development apps only, avoid untrusted scripts, and use separate host-only cookies on distinct HTTPS hosts for stronger production isolation. No production deployment claim is made. Never share the internal Python key with any browser.

## 3. Origin and transport configuration

Keep same-origin browser API requests via each Vite `/api` proxy to Express; preserve the original Origin, do not rewrite it to the backend origin. Suggested explicit settings: `STUDENT_PUBLIC_ORIGIN`, `TEACHER_PUBLIC_ORIGIN`, `ADMIN_PUBLIC_ORIGIN`, with local values in the table above. Parse and validate once at startup; use the same mapping in CORS, request context and CSRF logic. CORS permits credentials only for exact trusted origins; add `X-Study-App` to allowed headers and preserve existing operation headers. Preflight validates origin and allowed headers/methods without requiring a session (preflight does not carry the application header value). Actual requests enforce origin-to-namespace mapping. Use `Vary: Origin` for dynamic CORS. Production requires explicit HTTPS origins, secure cookies and reviewed proxy/TLS configuration; no wildcard or permissive fallback. Existing `PUBLIC_ORIGIN` remains only for explicitly enabled legacy migration compatibility; do not combine it into unrestricted access to all namespaces.

## 4. Session record and lifecycle

Retain the process-local Map for M5; introduce a small session-store interface to centralize creation, lookup, expiry and revocation. Proposed record: opaque random ID (at least 256 random bits), app namespace, userId (null for anonymous CSRF bootstrap), CSRF token (independent random value), issuedAt, lastSeenAt, expiresAt. Never return the session ID in JSON or log credentials/cookies/tokens. Use HttpOnly, SameSite=Lax, host-only (no Domain), Path=/, Secure in production. Cookie lifetime must not exceed absolute session lifetime. Clear cookies with matching scope. Sensitive auth responses use Cache-Control: no-store.

Suggested bounded defaults: anonymous session 10 minutes; authenticated idle timeout 30 minutes; absolute timeout 8 hours; periodic cleanup of expired entries and bounded store size. These values are proposals, configurable and testable using an injected clock. Expired records are denied even before cleanup. Restart invalidates all sessions; re-login restores persisted authorized data, not session state. No Redis or multi-process session guarantees in M5.

### 4.1 CSRF bootstrap and login

1. Client calls GET `/api/auth/csrf` with its application header. Resolve namespace and reuse a valid selected session or create a fresh anonymous one; return its CSRF token and set only its cookie.
2. Client calls POST `/api/auth/login` with app header, matching cookie, token and Origin. Validate credentials and active account, then require stored role equal to mapped role. Return safe error for wrong credentials/role; do not create a session or disturb other roles.
3. On success, rotate session ID and CSRF token, delete the prior selected session (anonymous or authenticated), set only the selected cookie and return safe user DTO plus token. Never let an anonymous ID become an authenticated ID. Apply bounded login/registration rate limiting and input lengths; avoid exposing account existence via login errors.
4. GET `/api/auth/me` restores the selected session and current user. Client can retrieve its current CSRF token via bootstrap after reload; tokens remain in memory, not localStorage.
5. Every protected request resolves current User and active memberships from trusted persistence. Deny expired, disabled, deleted or role-mismatched identities; revoke invalid session record. Route-specific authorization remains mandatory. No blanket admin inheritance of course privileges.

### 4.2 Registration and no-course state

POST `/api/auth/register` is Student-context only, protected by CSRF and Origin. Accept allowlisted displayName/email/password fields; reject or ignore privilege-bearing input, never assign any role other than Student or any membership from public input. Check email uniqueness across active AND disabled accounts, map duplicate-key races to safe conflict. Registration does not automatically log in unless separately designed; retain existing explicit login. Newly registered user sees authenticated no-course state, can refresh after Admin assignment, cannot access course resources until assigned. Teacher/Admin accounts use trusted provisioning; initial Admin uses explicit operator-controlled bootstrap with no committed password.

### 4.3 Logout and revocation

POST `/api/auth/logout` validates the selected namespace and CSRF token, removes only that session and clears only its cookie. Other role sessions stay valid. Client clears its own private state immediately and displays any failure honestly; if server logout fails, local clearing alone is not proof of server revocation. Retry or require reauthentication as appropriate. On account disable, revoke every stored session for that user; do not resurrect sessions on restore. Recheck account state on every protected request as defense in depth. Membership revocation or course archive denies subsequent course requests without necessarily logging user out; reactivation restores access only under current authorization. Existing in-flight authorized requests may finish; do not claim cancellation of already delivered data. Role changes are not supported in first administration slice; if later added, revoke all affected sessions.

## 5. Authorization boundaries

| Operation | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Public registration | Yes | No | No |
| Authenticated course read/material operations | Active assigned course | Active assigned course | No |
| Own Quiz/Attempt/Result/Practice | Active assigned course + ownership | No | No |
| Teacher submitted-result review | No | Active assigned course + submitted-only | No |
| Deadline writes | No | Active assigned course | No |
| Topic management | No | Active assigned course | Administrative scope |
| User/Course/Membership administration | No | No | Yes |

All three apps use one Express backend. Explicit allowlists per route/domain, deny unknown roles. Use reusable `requireUser`, role and course guards or equivalent service checks; never loosen student-only Result endpoints for Teacher/Admin. Admin DTOs exclude salt/passwordHash/session tokens and private quiz answers. Use safe 401 for missing/invalid session, 403 for role/CSRF violations, 404 for unavailable course/resource where existing policy hides existence. Exact new HTTP envelopes and routes remain Phase 3 work. Preserve test-only principal injection seam without enabling it in deployed startup.

## 6. Client state isolation

Each application constructs its own API client with fixed app context, credentials included and per-instance CSRF state. No global mutable singleton across apps. Clear materials, topics, quizzes, results, deadlines, course selection, transient form data and all identity-scoped state on logout, identity change or failed session restore. Increment identity epoch before clearing; abort outstanding requests where possible and ignore late results from older epochs, including errors and bootstrap responses. Do not cache private answers or auth tokens in shared persistent browser storage. On 401 clear session and private state, route to login; on course 404/403 invalidate affected course data and refresh membership. A CSRF failure may refresh token but must not blindly replay non-idempotent writes. Handle pending choices and ambiguous submit outcomes under AD03-D08/D10. Use namespaced non-sensitive preferences if needed. The separate historical Demo must not share live auth state or silently replace failed Real Mode data.

## 7. Migration compatibility and tasks

Preserve the existing single-app baseline during migration. If necessary, keep `study_session` only behind explicit temporary compatibility configuration for the legacy real client, limited to the old trusted origin and Student/Teacher; never let a missing new-app header fall back to it on admin routes. Prefer upgrading the existing client to explicit app context before enabling multiple live origins. Remove/disable legacy real authentication once new apps pass regression; historical Demo remains offline. Exact transition flag is not frozen.

| Task | Small implementation boundary | Required gate |
| --- | --- | --- |
| AUTH-01 | Fix repository identity lookup and active-state semantics (coordinate DB-01/02) | Disabled login denied; email uniqueness includes inactive; archived courses/revoked memberships excluded consistently |
| AUTH-02 | Extract session-store interface and injected clock; expiry/cleanup | Anonymous/authenticated expiry, rotation and bounded storage tests |
| AUTH-03 | Centralize origin configuration and namespace resolution | Allowed origins/app contexts; reject mismatches; preflight and legacy behavior |
| AUTH-04 | Implement per-app cookie and CSRF selection | Three independent cookie/token pairs; missing/wrong namespace denied |
| AUTH-05 | Bind login and registration to stored role | Wrong-role login and privilege-bearing registration denied; no-course Student supported |
| AUTH-06 | Logout and account-wide revocation | Logout affects only selected role; disable/restore cannot revive old sessions |
| AUTH-07 | Extract shared frontend API client/auth with fixed context | Mock tests of headers, token handling and explicit errors |
| AUTH-08 | Clear identity caches and guard against late responses (coordinate FE-01) | Two same-course accounts cannot see each other's data |
| AUTH-09 | Add explicit route-domain guards and Admin bootstrap integration | Student/Teacher cannot call Admin API; Admin cannot inherit learning privileges |
| AUTH-10 | Browser/session regression across all three apps | Simultaneous sessions, reload, logout, revoked access, old-cookie rejection and no regressions |

Task boundaries and order are proposed; coordinate with frontend and administration plans. Each Codex prompt should state allowed files, test cases and stop condition. No implementation is authorized by this document alone.

## 8. Verification matrix

| Case | Expected |
| --- | --- |
| Three apps sign in from one browser profile | Each restores its own user and role; no account overwrites |
| Header switched without corresponding valid session | Denied; no fallback to another cookie |
| Student cookie placed in Admin namespace / forged role | Denied by namespace and persisted role checks |
| Cross-app Origin/header mismatch or untrusted Origin | Denied; no mutation |
| Missing/wrong/cross-session CSRF token | Denied; no mutation |
| Login rotation | Prior selected session ID invalid, other role sessions unaffected |
| Student registration with role/membership fields | No privilege escalation or membership creation |
| Student without courses | Safe empty state; refresh after assignment grants only assigned course |
| Logout Student | Student session revoked; Teacher/Admin remain valid |
| Disable then restore user | Old sessions remain revoked; fresh login required |
| Revoke membership/archive course | Subsequent course requests denied, cached UI invalidated on refresh/access failure |
| Old in-flight response after account switch | Cannot repopulate private cache |
| Same-course second Student | Cannot read previous student's Quiz/Result, via UI or direct API |
| Teacher and Admin direct learning API attempts | Denied according to permission matrix |
| Expired session / server restart | Reauthentication required; authorized persisted records recover |

Use isolated memory tests, Mongo repository parity checks in authorized nonproduction environment, then one actual browser profile with all three frontends. Test negative requests directly against Express as well as UI guards. Record commit, configuration, expected/observed result and pass/fail. No real secrets in fixtures or logs. Do not count mock-only tests as final NFR-03 acceptance.

## 9. Open decisions and limitations

Proposed defaults requiring implementation review: exact cookie/header names, origin environment names, timeout/rate limits, session-store capacity, migration compatibility flag, Admin bootstrap mechanism and final API/error contract. Production deployment, persistent/distributed sessions, password reset and MFA are deferred. This is a static design based on existing source and confirmed M5 decisions, not a security certification. No repository files changed, tests run, services started or database/API accessed during document creation. Full team approval and runtime verification remain outstanding.

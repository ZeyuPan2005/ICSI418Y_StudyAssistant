# Milestone 5 — Administration Backend Architecture

| Document control | Value |
| --- | --- |
| Task | M5-P2-03 |
| Project | Study Assistant — Team 01 |
| Baseline | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Proposed technical design; prepared for team review |
| Inputs | [M5 scope](REQUIREMENTS_AND_SCOPE.md), [frontend design](MULTIPLE_FRONTEND_ARCHITECTURE.md), [authentication design](AUTHENTICATION_AND_SESSION_ARCHITECTURE.md), P0-04 source audit |

## 1. Authority and scope

M5-D02 retains public Student registration with trusted course assignment. M5-D03 permits Admin and assigned Teacher Topic management. M5-D04 retains course-shared materials uploaded by either learning role. Implement ER-ADM-01 through ER-ADM-04 without changing the seven original MVP denominator. Keep a single backend-controlled global role per User; add `Admin` as the third proposed role literal. Admin has management permissions, not implicit access to student answers, teaching materials, or grading operations. No public Teacher/Admin registration, self-enrollment, general role editor, hard deletion of historical records, or additional database/service. The mechanisms and lifecycle details below are proposals, not further developer or team approvals.

## 2. Baseline and reusable foundations

The inspected M4 `server/backend-a.js` resolves the current User and assigned Courses per authenticated request; `server/server.js` wires authentication, repositories and domain routers. `server/database/mongo-repositories.js` and `memory-repositories.js` already contain User, Course, CourseMembership and Topic creation/read methods. Mongo has unique indexes on normalized email, course offering identity (`code`, `academicYear`, `term`, `section`), membership pair (`userId`, `courseId`) and course-local normalized Topic name. These indexes do not replace service-level validation. `server/database/seed.js` currently checks business-visible queries to determine record existence. No Admin router or management lifecycle operations exist. The current role checks are not uniformly explicit across material and course endpoints.

Important gaps: disabled users are filtered out by email lookup; archived courses are filtered in Mongo but not consistently in memory; inactive membership lookup differs across adapters; active-only Topic lookup cannot detect archived seed entries. Memory creation can overwrite records or miss Mongo uniqueness conflicts. Seed may attempt duplicate inserts after lifecycle changes. These are static findings, not newly executed tests. Reuse existing IDs, hash strategy, repositories and error envelope; do not replace the entire backend.

## 3. Proposed module boundaries

```text
server/
  server.js                    # Composition root; mount routers and dependencies
  backend-a.js                 # Existing authentication/course/deadline integration
  auth/                        # Shared guards/session interface (P2-02)
  admin-router.js              # Admin-only management HTTP routes
  admin-service.js             # User/Course/Membership orchestration and policies
  topic-router.js              # Admin and assigned-Teacher route adapters
  topic-service.js             # One shared Topic validation/lifecycle implementation
  database/
    memory-repositories.js
    mongo-repositories.js
    seed.js
```

Express router -> authentication/role guard -> domain service -> injected repository -> Mongo or memory. The composition root injects a session-revocation capability into account management; service code must not depend on Express request objects or read private session Map internals. Reuse shared safe error mapping and explicit DTO projections. Avoid adding a general-purpose database CRUD endpoint. Keep Quiz/Attempt/Result persistence and deterministic grading in the existing learning domain. Neither Admin nor Teacher Topic management calls Python AI.

## 4. Permission boundaries

| Operation | Student | Teacher | Admin |
| --- | --- | --- | --- |
| Public registration | Student only | Denied | Denied |
| User management | Denied | Denied | Student/Teacher accounts |
| Course management | Denied | Denied | All offerings |
| Membership management | Denied | Denied | All offerings |
| Active Topic list for learning | Assigned active course | Assigned active course | Not a learning route |
| Topic management list / write | Denied | Assigned active course only | Authorized management scope |
| Material upload/read/process | Assigned active course | Assigned active course | Denied by default |
| Deadline writes | Denied | Assigned active course | Denied by default |
| Student Quiz/Attempt/Result | Own resources only, assigned course | Denied | Denied |
| Submitted-result review | Denied | Assigned active course | Denied |

Enforce P2-02 session namespace and current persisted role before domain authorization. Course-scoped Teacher actions require current active membership and active Course, not merely possession of a Course ID. Admin needs no membership. Never assign Admin as a learning-course member through management endpoints. No client-provided role, owner, state transition or membership is trusted. Unknown roles fail closed. Use 401 for absent/invalid authentication, 403 for wrong role, and the existing concealed 404 convention for inaccessible course/resource IDs where appropriate; exact API contract is Phase 3 work.

## 5. Domain lifecycle proposals

### 5.1 User (ER-ADM-01)

- Admin lists Student/Teacher accounts, including disabled accounts, and creates Student/Teacher accounts using validated display name, normalized email and initial password. The initial Admin is provisioned separately by a trusted bootstrap mechanism; no API to create/promote/demote Admin in this release.
- Proposed editable profile fields: display name and email; role and ID immutable after creation. Password reset/change UI is deferred; do not silently expose credential fields via generic PATCH. Use existing scrypt with a fresh random salt; public registration always creates Student with no membership. Initial password policy aligns with authentication design and existing minimum until Phase 3 freezes it. Never return salt, passwordHash, plaintext password or session identifiers.
- `active -> disabled -> active`: retain memberships and history; disable denies subsequent requests and revokes all sessions for the user. Restore requires fresh login. A disabled account still owns its normalized email and remains visible in management; registration with that email must not create another identity.
- Revoke sessions on email identity changes as a proposed safeguard. Scope management to Student/Teacher accounts so no self-disable or last-Admin deletion path exists. Resolve bootstrap configuration and recovery outside public registration.

### 5.2 Course (ER-ADM-02)

- Course represents a specific offering, not only a course code. Preserve stable Course ID. Validate offering key, display name and IANA calendar timezone. Propose offering identity fields immutable after creation; allow display-name updates and explicitly reviewed timezone changes (which alter derived deadline interpretation). Exact writable fields deferred to Phase 3.
- `active -> archived -> active`: archive denies subsequent normal learning/teaching access and new memberships; retain all material, Topic, deadline, Quiz, Attempt and Result records. Do not cascade-delete or rewrite results. Admin can inspect management metadata for archived courses. Proposed rule: restore course before modifying Topics or memberships; active memberships become effective again on restore only if the user is active.
- Preserve original deadline date-only storage. No migration of existing historical grades or dates during archive/restore.

### 5.3 Topic (ER-ADM-03)

- One shared service handles both Admin and assigned-Teacher operations. Validate target Course, role, current membership for Teacher, and active Course before writes. Admin can list archived Topics; assigned Teacher can list both active and archived Topics within active assigned Courses.
- `active -> archived -> active`: active Topics alone appear in new upload selection. Retain Topic IDs on historical material and Quiz snapshots; never remove or replace historical associations. Name uniqueness includes archived records; restore or explicitly rename the existing record rather than inserting a duplicate.
- Rename affects current labels, not identity or immutable Quiz/Result content. For existing Ready Materials linked to archived Topics, continued Quiz/Practice generation is an explicit open Phase 3 decision: proposed preserve historical usability, but implement no implicit change to candidate validation. Do not fabricate historical labels; retain existing snapshots where available.
- No AI-based automatic Topic creation, Topic merging, or global cross-course Topic catalog.

### 5.4 CourseMembership (ER-ADM-04)

- Admin assigns an existing active Student or Teacher to an active Course. Membership has no independent role; User.role determines capabilities. A Course may have multiple Teachers and Students. No requirement to have a course before login.
- `active -> revoked -> active`: one record per `(userId, courseId)`; reassign by restoring the existing record, not inserting a second record. Validate both referenced entities and current eligibility. Prefer explicit restore operation when previously revoked; define duplicate active assignment response in Phase 3.
- Revocation removes future Course access without logging the user out of other Courses. Preserve existing submissions and historical attribution. A revoked Teacher cannot review that Course; authorized current Teachers may review historical submitted records even if the submitting Student is now disabled/revoked (proposed policy; no draft or private credential exposure).
- Account disable and Course archive are independent eligibility gates; do not bulk-mutate membership states to emulate these gates. Revoke/restore affects only targeted pair. Frontends refresh membership and clear inaccessible cached data under P2-02.

## 6. Persistence and seed consistency

Distinguish raw identity/existence lookups from business eligibility queries. Suggested repository operations (names are not frozen): `findUserByEmailAnyState`, `listUsersForAdmin`, `updateUserFields`, `setUserState`; `findCourseAnyState`, `listCoursesForAdmin`, `updateCourseFields`, `setCourseState`; `findMembershipAnyState`, `listMembershipsByCourse`, `setMembershipState`; `listTopicsByCourseAnyState`, `findTopicAnyState`, `updateTopicFields`, `setTopicState`. Keep current active-only business queries or explicitly rename and migrate callers; never broaden a lookup and forget its authorization consumers. Use explicit active-state checks consistently in both adapters. Review legacy records missing state fields before enforcing stricter filters; do not silently rewrite data.

Maintain stable IDs and existing unique indexes. Validate bounded allowlisted fields; reject unknown privileged fields and immutable-ID changes. Use conditional updates on expected lifecycle state (and revision if selected in Phase 3); handle races and duplicate-key errors as safe conflicts instead of leaking database errors. No unvalidated `$set` from browser input. Ensure Memory uniqueness and filtering tests reflect Mongo behavior. Evaluate bounded list sizes/pagination and supporting indexes in Phase 3; no premature new collection.

Seed must look up raw existing identity records, including disabled/archived/revoked entities. Repeated startup does not insert duplicates, overwrite passwords or restore inactive records. Treat conflicting IDs or normalized identities as explicit configuration conflicts, not silent reconciliation. Provide separate development-only fictional data and trusted Admin bootstrap with protected credentials; no default production Admin password. Seed and bootstrap must not operate on arbitrary live databases without explicit configuration. Test repeated runs after every state transition.

Session revocation is a post-success effect of the account-state write; current User lookup on every request remains the fail-closed backstop. Account restoration must not resurrect old sessions if revocation was incomplete. Define recovery and race behavior with P2-02 before implementation; no claim of distributed transactional session revocation. Requests already authorized before revocation may be in flight; subsequent requests must be denied, and sensitive write paths should re-check eligibility when required by the final contract.

## 7. Provisional HTTP surface (Phase 3 to freeze)

| Domain | Proposed paths | Operation |
| --- | --- | --- |
| Users | `/api/admin/users`, `/api/admin/users/:userId` | GET list, POST create, PATCH allowlisted fields/state |
| Courses | `/api/admin/courses`, `/api/admin/courses/:courseId` | GET list, POST create, PATCH fields/state |
| Memberships | `/api/admin/courses/:courseId/memberships`, `.../memberships/:userId` | GET list, POST assign, PATCH revoke/restore |
| Admin Topics | `/api/admin/courses/:courseId/topics`, `.../topics/:topicId` | GET list, POST create, PATCH fields/state |
| Teacher Topics | `/api/courses/:courseId/topics`, `.../topics/:topicId` | GET management list, POST create, PATCH fields/state; Teacher only |
| Learning Topic selection | Existing `/api/courses/:courseId/materials/topics` | GET active Topics for authorized Student/Teacher |

Separate management and learning projections. Teacher and Admin Topic routers call the same domain service rather than implementing separate rules. Existing API envelopes and CSRF/Origin checks apply. Final paths, DTOs, status transitions, field constraints, pagination and conflict codes belong to Phase 3. List responses must not expose private answer content, credentials or file storage paths. No DELETE endpoint for these management entities in M5.

## 8. Incremental implementation boundaries

| Task | Scope | Gate |
| --- | --- | --- |
| DB-01 | Raw User lookup and account-state parity | Disabled identity retained; login/registration tests |
| DB-02 | Raw Course/Membership/Topic lookup and eligibility parity | Archived/revoked access denied consistently |
| DB-03 | Seed idempotency | Repeated startup preserves inactive records |
| ADM-01 | Admin role guard and trusted bootstrap (coordinate AUTH) | No public escalation, no course required |
| ADM-02 | User management repository operations | Unique email, state transitions, safe fields |
| ADM-03 | User service/router and session revocation | Authorized creation/edit/disable/restore; old session denied |
| ADM-04 | Course management repository operations | Offering uniqueness and archive/restore |
| ADM-05 | Course service/router | Admin-only access; historical records unchanged |
| ADM-06 | Topic repository lifecycle operations | Course-local uniqueness and inactive lookup |
| ADM-07 | Shared Topic service and Admin routes | Active selection and archive/restore validated |
| ADM-08 | Assigned-Teacher Topic routes | Same service; foreign course and Student writes denied |
| ADM-09 | Membership repository lifecycle operations | One pair; restore without duplicate |
| ADM-10 | Membership service/router | Valid assignments; revoke/restore authorization |
| ADM-11 | Cross-domain regression | Real Mongo parity, restart and three-app workflow |

Task IDs are proposals and supersede no existing committed task register. Split each into bounded file changes and tests before execution. Prioritize original US-04/07 and regression; no extension task may alter their acceptance rules. Frontend implementation is coordinated with P2-01 FE tasks, not included here.

## 9. Verification targets

- Direct API authorization tests for unauthenticated, wrong-role, unknown-role, forged IDs and cross-course requests, not just hidden UI buttons.
- Public registration creates only Student without membership; Admin can assign course; Student refresh sees only assigned active courses.
- Disabled account cannot login; active session is revoked; restoration requires new login; duplicate email returns safe conflict in both repositories.
- Archive Course, revoke Membership and archive Topic each enforce distinct eligibility rules; restore preserves prior identity and historical records; repeated operations cannot create duplicates.
- Teacher may manage Topics only in current assigned active course. Archived Topic excluded from new upload; old material association remains.
- Seed repeatedly runs against fixtures containing disabled, archived and revoked records without reactivation or duplication.
- Admin API never returns private answers, password hashes, salts, session secrets or arbitrary database records. Admin cannot call Student/Teacher learning routes merely by role or forged membership.
- Verify one authorized nonproduction Atlas restart with fictional records and compare with memory behavior. Capture exact SHA, configuration, expected/observed results and pass/fail. No live database access or actual tests are claimed by this design.

## 10. Open issues and change control

Phase 3 must freeze exact field/state enums, editable offering fields, timezone update policy, Topic archive impact on generation, historical teacher visibility, password/bootstrap policy, state-transition concurrency, DTOs and error codes. Coordinate session revocation details with P2-02. Team approval remains outstanding. No code, repository, database, runtime or historical design documents were modified while drafting this file. Existing source links and observations refer to the M4 baseline. This is a design proposal, not evidence of implemented management features.

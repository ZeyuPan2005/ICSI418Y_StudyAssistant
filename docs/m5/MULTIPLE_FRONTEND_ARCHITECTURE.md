# Milestone 5 — Multiple Frontend Architecture

| Document control | Value |
| --- | --- |
| Task | M5-P2-01 |
| Project | Study Assistant — Team 01 |
| Source baseline | `2800a798a29ee1bbb9e0fb364dbe9ccc851adbd1` |
| Status | Proposed implementation design, prepared for review |
| Requirements | [M5 scope](REQUIREMENTS_AND_SCOPE.md), especially M5-D01–D04 and D10 |

## 1. Decision and boundaries

The developer has selected three independently runnable and buildable React applications (Student, Teacher, Admin), independent role-specific sessions, public Student registration with trusted course assignment, and separate preservation of the historical Demo. The following workspace layout, development ports, package boundaries, routes and migration sequence are engineering proposals, not additional approved business requirements. The shared Express backend, private Python service and MongoDB persistence remain unchanged architectural boundaries. No frontend may call Python or MongoDB directly.

## 2. Baseline observations

The inspected M4 implementation has a single React/Vite application. `client/src/main.jsx` mounts `DemoProvider`, `BrowserRouter`, and `App`. `App.jsx` combines login, session restoration, course selection, layout, role-dependent navigation and route guards. `state/Demo.jsx` selects Demo or Real service from `VITE_API_MODE`. `services/api.js` owns HTTP credentials and CSRF; `services/real.js` owns mutable session and course caches, and imports validation from `demo.js`. `components/Common.jsx` combines reusable presentation and course-specific routing helpers. `Dashboard.jsx` and `Materials.jsx` mix Student and Teacher behavior. `Quizzes.jsx` contains Student workflows; `Deadlines.jsx` contains distinct Student and Teacher screens. The existing Demo browser tests exercise fixtures and role switching, not live authorization.

Source references: [App](../../client/src/App.jsx), [provider](../../client/src/state/Demo.jsx), [API client](../../client/src/services/api.js), [Real service](../../client/src/services/real.js), [common components](../../client/src/components/Common.jsx), [browser tests](../../client/tests/browser.mjs). These paths refer to the M4 baseline; links may change during migration.

Key risks: binary role branching, dereferencing an absent selected Course, caches surviving logout, Demo logic imported into Real Mode, single configured Origin, and a single host-wide session cookie. Resolve authentication design in P2-02 before connecting additional live applications.

## 3. Proposed workspace

Use one repository and a private npm workspace under `client/`, retaining the current React/Vite/JavaScript stack. Prefer one lockfile and explicit workspace package dependencies; avoid introducing TypeScript, a new state framework or a monorepo build orchestrator during M5.

```text
client/
  package.json
  package-lock.json
  apps/
    student/  # package.json, index.html, vite.config.js, src/
    teacher/  # same independent entry/build structure
    admin/    # same independent entry/build structure
  packages/
    api-client/
    auth/
    ui/
    validation/
    course-features/
  demo/       # preserved historical application and its fixture tests
  tests/
    shared/
    integration/
```

Create packages only when required by actual migration; a shared package may export source modules consumed by Vite and need not have an independent bundle. Each application has its own entry, route table, app-specific services and `dist/` output. The historical Demo has a separate entry and retains fixture behavior and tests. Its existence does not imply live MVP acceptance. Preserve the original client until equivalent new workflows are verified; relocate the historical entry only after regression tests pass.

## 4. Dependency boundaries

| Module | Owns | Must not own |
| --- | --- | --- |
| api-client | Request/error handling, credential transport, per-instance CSRF state | Business permissions, global mutable session singleton |
| auth | Session restoration, login/logout hooks, explicit expected-role guard, authentication UI | Server authority, cross-app shared mutable state |
| ui | Buttons, forms, notices, headings, question display, focus styles | Network calls, app-specific routes |
| validation | Shared client-side format and field validation | Authoritative backend validation |
| course-features | Shared material upload/details and converted-content rendering, route-neutral course widgets | Admin operations, Student quiz ownership, Teacher-only result policy |
| student app | Registration, course navigation, Quiz/Attempt/Result/Practice, deadlines | Teacher/Admin workflows |
| teacher app | Course navigation, shared materials, Topic management, deadlines and submitted results | Student quiz generation, Admin user/membership operations |
| admin app | Users, Courses, Topics, Memberships | Private answer access and learning workflows |

Applications depend on shared packages; shared packages do not import application modules or legacy Demo. Shared components receive callbacks/data or app-provided link targets; do not hard-code `/c/:course` into generic UI. Do not put all role-specific operations into a shared service merely to reduce file count. Use app-local adapters when DTOs differ.

## 5. Proposed route inventory

Each app runs on its own origin; identical path names across apps are acceptable. Keep familiar course route shapes during migration to reduce regression risk. Exact API endpoints are deferred to Phase 3.

| App | Routes | Workflow |
| --- | --- | --- |
| Student | `/login`, `/register`, `/` | Authentication, registration, assigned course selection / empty state |
| Student | `/c/:course` and `/c/:course/upload`, `/c/:course/lectures/:id` | Dashboard and course-shared materials (UI-01/02/03) |
| Student | `/c/:course/quizzes/:id`, `/c/:course/results/:id`, `/c/:course/practice/:id` | Taking, result, targeted practice (UI-04/05/06) |
| Student | `/c/:course/deadlines` | Upcoming deadlines (UI-08) |
| Teacher | `/login`, `/`, `/c/:course` | Authentication, assigned courses, dashboard |
| Teacher | `/c/:course/upload`, `/c/:course/lectures/:id`, `/c/:course/topics` | Shared materials and assigned-course Topics |
| Teacher | `/c/:course/manage`, `/c/:course/results`, `/c/:course/results/:id` | Deadlines (UI-07), submitted-result list/detail (UI-01T) |
| Admin | `/login`, `/`, `/users`, `/courses`, `/courses/:course/topics`, `/courses/:course/memberships` | Management dashboard and four administration domains |

Route guards must distinguish loading, unauthenticated, wrong role, no assigned courses, unavailable resource and failed API request. Unknown routes show a safe not-found page. A newly registered Student can log in without assigned courses and refresh membership after trusted assignment; this is not an authorization failure. Admin is not course-dependent. Direct route visits and reloads must restore authorized data rather than requiring navigation from a previous screen. Client guards are UX controls, never replacements for backend authorization.

## 6. Authentication and state integration constraints

Every app instantiates its own API client and state provider. A role-specific session must be selected unambiguously by the backend and checked against the authenticated user's actual role. Do not rely on a port, a browser-supplied role, or frontend route as authorization proof. Cookies are not isolated by localhost port. P2-02 must specify cookie/session namespace, CSRF token handling, Origin allowlist, login role binding, session expiry/revocation, and behavior of other open apps on logout. No additional live origin is enabled before that contract and its tests are ready.

Clear all user-scoped caches on logout, identity change or unauthorized session restoration; invalidate pending requests using an identity generation/epoch (or equivalent) so late responses cannot repopulate cleared caches. Avoid persistent storage of private answer keys, credentials or session secrets in browser JS. Refresh membership on appropriate navigation/reload and handle revoked access returned by the server. Avoid silently falling back to Demo data on Real API failure.

## 7. Proposed development and build workflow

Reserve local ports Student 5173, Teacher 5174, Admin 5175, Demo 5176, Express 9000, Python 8001. Use explicit Vite `strictPort` settings and `/api` development proxy to Express; preserve browser-visible Origin validation. Production hostnames, TLS, cookie policy and reverse proxy are not selected here. Each app must produce its own static build; no requirement to introduce Docker or production infrastructure in M5.

Proposed root workspace scripts (not currently implemented): `npm run dev:student`, `dev:teacher`, `dev:admin`, `dev:demo`, `build:student`, `build:teacher`, `build:admin`, `build`, `test`. Run installation at workspace root with a committed lockfile; document Windows CMD/Anaconda commands. Use separate terminals for each development app as needed. Do not change actual startup instructions until the scripts exist and have been verified.

## 8. Incremental migration and verification gates

Each row is a small task boundary, to be refined into a specific Codex prompt before execution. No task may silently implement another row. Preserve the baseline application until replacement acceptance; do not remove old tests just to make a build pass.

| Task | Scope | Required gate |
| --- | --- | --- |
| FE-01 | Fix identity cache reset and stale response handling in current Real service | Two same-course Students cannot see each other's cached data after account switch |
| FE-02 | Fix empty-course and unknown-role handling | New Student with zero courses sees safe empty state; unknown role denied |
| FE-03 | Create workspace and independently buildable minimal app entries | Existing application still runs; all three new shells build; no business rewrite |
| FE-04 | Extract neutral validation and presentation components | Existing service and browser regressions preserved |
| FE-05 | Extract per-instance API client/auth interfaces | Mock transport tests; P2-02 session contract implemented before live multi-app login |
| FE-06 | Migrate Student login, registration and course shell | Correct-role login, no-course state and direct route recovery |
| FE-07 | Migrate shared material screens into Student and Teacher apps | Upload/processing and course Topic selection regression |
| FE-08 | Migrate Student quiz/result/deadline flows | US-02/03/06 regression and US-04 connection when backend ready |
| FE-09 | Migrate Teacher shell and deadline management | US-05 regression and role restriction |
| FE-10 | Connect Teacher Topic and Result screens | ER-ADM-03 assigned-scope tests and US-07 submitted-only review |
| FE-11 | Connect Admin shell and management screens, one domain at a time | Each domain verified against its authorized API |
| FE-12 | Preserve/relocate historical Demo and reconcile scripts/docs | Original fixture regression and all independent builds pass |

Task numbering is provisional. US-04/07 implementation and final evidence take priority over nonessential visual polish. P2-02 through P2-05 and Phase 3 define cross-layer contracts; do not begin live integration based on this frontend document alone.

## 9. Final acceptance for this architecture

- Three independent builds and runnable Real Mode applications share one Express backend.
- Same browser can maintain three role-specific sessions according to P2-02, with no private cache leakage or unintended logout interaction.
- Wrong-role, unauthenticated and revoked access are denied by Express; frontend handles those failures safely.
- Existing original MVP flows retain their IDs and pass regression in the new applications; US-04/07 are tested in Real Mode.
- Historical Demo remains separate and reproducible; its tests are not counted as real system acceptance.
- Keyboard navigation, visible focus, loading/error/empty states, English UI and responsive layout are preserved or improved.
- README records actual installation, configuration, startup, role accounts and test commands after verification.

## 10. Open decisions and limitations

Workspace layout, ports, route names and migration sequence are proposed implementation defaults. Authentication/session transport, admin permissions/DTOs, provider settings, timestamp persistence and full deployment policy remain separate design tasks. This design is based on static inspection of the M4 sources and the confirmed M5 scope; no code was changed, dependencies installed, tests run or services started. Full team approval and runtime feasibility are not yet established.

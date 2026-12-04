# M5 — Independent frontend entry points and redesigned workspaces

The Student, Teacher and Admin applications have separate Vite roots and output folders, fixed role-bound API clients and independent browser origins. Existing course components and services remain in `client/src`; physical npm workspace/package extraction and full route-table separation are deferred. The Admin shell does not require a course. Legacy Real mode is retained for compatibility; the three dedicated applications are the recommended real-mode entry points. Demo is explicitly selected by `--mode demo` and retains its existing fixture tests. No new dependency installation is required.

Run from `client` in separate terminals, with the backend at port 9000 and Python at 8001:

| App | Command | Origin | Output |
|---|---|---|---|
| Student | `npm run dev:student` | http://localhost:5173 | apps/student/dist |
| Teacher | `npm run dev:teacher` | http://localhost:5174 | apps/teacher/dist |
| Admin | `npm run dev:admin` | http://localhost:5175 | apps/admin/dist |
| Demo | `npm run dev:demo` | http://localhost:5176 | dist |

Build with `npm run build:student`, `build:teacher`, `build:admin`, `build:demo`. The dedicated apps always use real service clients regardless of `VITE_API_MODE`. Use localhost (not 127.0.0.1) for the browser origins. The development proxy uses 127.0.0.1:9000; production needs HTTPS origins and a same-origin reverse proxy or explicit API base URL. Backend role and Origin checks remain authoritative. Keep `AUTH_LEGACY_ENABLED=false` for dedicated-app deployment; compatibility mode is retained for old development tests. Never expose real credentials in build-time Vite variables.

Admin provisioning is a separate explicitly authorized backend operation; see server README. The browser test creates only fictional accounts in an isolated in-memory repository and uses the three development ports, which must be free. Run `npm run test:apps` after building all three applications. Existing Demo browser test requires `build:demo` first. Do not run the real AI provider during these tests.

The dedicated apps reuse the existing course routes and Teacher results dashboard query route. Topic and Membership management use paginated lists, explicit lifecycle actions and server validation. Membership assignment uses the searchable active-user selector (Student/Teacher role and name/email), rather than requiring manual entry of an internal ID; restoration remains separate.

Application candidate `4b1df5a` adds shared role shells, Light/Dark/System appearance, Student materials/quiz/result improvements, Teacher shortcuts, and an Admin list-first interface with current-page filtering. The original functional baseline has developer-reported Atlas/live acceptance; a fresh candidate run, macOS deployment and team usability review remain pending. See [frontend README](../../client/README.md), [deployment](../DEPLOYMENT.md) and [evidence](FINAL_ACCEPTANCE_EVIDENCE.md). Successful builds and memory-browser checks do not establish production acceptance.

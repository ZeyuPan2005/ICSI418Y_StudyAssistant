# Study Assistant frontend — M5 team acceptance candidate

The three React/Vite applications share `src/` but have independent entry points under `apps/`. They use the Express API, not the private Python service. The legacy Demo remains isolated and uses fixtures. See [root setup](../README.md#run-the-local-services-windows).

From `client/`, run `npm ci`. For real workflows start Express and FastAPI using the root launcher or manual commands, then start only the frontend processes not already running:

| Command | Local URL | Role |
| --- | --- | --- |
| `npm run dev:student` | http://localhost:5173 | Student |
| `npm run dev:teacher` | http://localhost:5174 | Teacher |
| `npm run dev:admin` | http://localhost:5175 | Admin |
| `npm run dev:demo` | http://localhost:5176 | Legacy Demo |

Use the localhost URLs exactly; named app sessions depend on their configured origins. Each real application uses its own session namespace, credentials and CSRF token. Vite proxies `/api` to Express on port 9000. The real client never falls back to Demo data on API errors. Use fictional seeded accounts and operator-provisioned Admin as described in [server setup](../server/README.md).

## Presentation layer

Application candidate `4b1df5a` includes shared `src/components/Workspace.jsx`, `src/styles/design-system.css`, `src/styles/workspace.css`, and `src/theme/` preferences/control. Light, Dark and System settings persist per browser origin; separate role ports do not automatically synchronize. Student uses material-centered reading and quiz navigation; Teacher has course shortcuts and submitted-result review; Admin user filtering operates on the current page only, with a collapsible creation form. Quiz remains a continuous question list with navigation. Original files use protected access; no universal inline file viewer is supplied. The UI does not change the API, scoring, session or persistence contracts.

## Legacy Demo

The fixture-only Demo can run without MongoDB or AI credentials: `npm ci`, then `npm run dev:demo` from `client/`. It is a simulated walkthrough, not a real AI demonstration. The old single-app `npm run dev` is not the recommended final real-mode entry point.

## Tests and builds

Run `npm test`, `npm run test:browser`, `npm run test:apps` with required ports free; the browser scripts use Edge by default or `BROWSER_PATH`. Build with `npm run build:student`, `npm run build:teacher`, `npm run build:admin`, `npm run build:demo`. At `a160a71`, 46 frontend tests, 13 browser scenarios and four builds passed; integrated browser tests use real HTTP and simulated AI.

The pre-polish redesign passed 49 frontend tests, four builds, and 15 browser PASS records (9 Demo + 6 independent-app). Final polish passed 9 Demo checks; the independent-app run stopped at the Admin role-filter accessible-name locator. Subsequent screenshots were reviewed, but the full post-fix run on the merged candidate has not been documented. See the evidence register for exact boundaries; use isolated memory/fixture tests, not the live database.

See [frontend architecture](../docs/m5/FRONTEND_APPLICATIONS.md), [session architecture](../docs/m5/AUTHENTICATION_AND_SESSION_ARCHITECTURE.md) and [final evidence](../docs/m5/FINAL_ACCEPTANCE_EVIDENCE.md).

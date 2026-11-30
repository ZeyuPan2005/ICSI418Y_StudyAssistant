# Study Assistant frontend

The existing Demo mode remains the default and uses the fixture service for regression tests. Set `VITE_API_MODE=real` to use the Express API through `fetch` with credentials and session CSRF protection.

```powershell
cd client
$env:VITE_API_MODE = 'real'
npm run dev
```

Start the Express server separately from `server/` on port 9000. Vite proxies `/api` to that server during development. Set `VITE_API_BASE_URL` when the API is hosted at another origin; the client never falls back to Demo data after a real API error.

The real mode uses the current Auth, Course, Materials, Quiz/Attempt/Result and Deadline routes. Use the fictional development accounts documented by the server. It requires the Python service only when conversion or quiz generation is requested; automated client tests use no live AI or Atlas connection.

# Database repository slice

`mongo-repositories.js` defines the asynchronous persistence boundary for Backend A/B/C.
It owns MongoDB connection lifecycle, indexes, course/membership lookups, material and
converted-content state, Quiz snapshots, Attempt revisions, immutable Results, and Deadline
writes. Python never imports this module or receives MongoDB credentials.

Use `connectMongo()` only with an explicitly configured nonproduction `MONGO_URI`; missing
configuration fails closed. Call `ensureIndexes(db)` before writes, then construct
`createMongoRepositories(db)`. The transaction-backed `finalizeAttemptOnce` requires the
connected Mongo client and prevents a submitted Attempt without its Result. Correct answer
keys remain stored in Quiz snapshots while `getSafeQuiz` removes them from previews.

`memory-repositories.js` is an asynchronous test double used by the Node tests and local app
factory. `seed.js` provisions deterministic fictional users, one offering, membership records,
and a topic with development-only password hashes; it never contains production credentials.
`createApp({ repositories })` injects this same contract into Auth, Course, Deadline, and
Materials routes. No Atlas smoke test ran in this environment; integration requires a permitted
nonproduction database and credentials supplied outside the repository.

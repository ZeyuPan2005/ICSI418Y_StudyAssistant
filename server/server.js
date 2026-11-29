const express = require('express');
const cors = require('cors');
const { createAIClient } = require('./ai-client');
const { createMaterialRepository } = require('./material-repository');
const { createMaterialsRouter } = require('./materials-router');
const { createBackendA } = require('./backend-a');

function createApp({ aiClient = createAIClient(), repository = createMaterialRepository(), principalResolver, topicsForCourse, backendA = createBackendA(), repositories = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const allowedOrigin = process.env.PUBLIC_ORIGIN || 'http://localhost:5173';
  app.use(cors({ origin: allowedOrigin, credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Upload-Operation-Id', 'Generation-Operation-Id'] }));
  app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '1mb' }));
  app.locals.principalResolver = principalResolver;
  app.use(require('cookie-parser')());
  app.use(backendA.sessionMiddleware);
  app.use('/api', backendA.router);
  app.locals.repository = repository;
  app.locals.repositories = repositories
  app.locals.aiClient = aiClient;
  app.get('/internal/health', (_req, res) => res.json({ status: 'ok', database: process.env.MONGO_URI ? 'unverified' : 'not-configured', ai: 'private-service-configured' }));
  app.get('/', (_req, res) => res.json({ message: 'Server is running', phase: 'backend-integration' }));
  app.use('/api/courses/:courseId/materials', createMaterialsRouter({ repository, aiClient, authorizeCourse: (principal, courseId) => Boolean(principal?.courses?.includes(courseId) || principal?.role === 'Teacher' && principal?.teaches?.includes(courseId)), topicsForCourse }));
  app.use((error, _req, res, _next) => {
    if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: 'File exceeds the maximum supported size.' } });
    const status = Number(error?.status) >= 400 ? error.status : 500;
    const code = error?.code || 'INTERNAL_ERROR';
    res.status(status).json({ error: { code, message: status >= 500 ? 'The request could not be completed.' : error.message } });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 9000);
  const app = createApp();
  const server = app.listen(port, '127.0.0.1', () => console.log(`Express listening on 127.0.0.1:${port}`));
  const shutdown = signal => server.close(error => { if (error) { console.error('Shutdown failed'); process.exitCode = 1; } else { console.log(`Stopped after ${signal}`); } });
  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = { createApp };

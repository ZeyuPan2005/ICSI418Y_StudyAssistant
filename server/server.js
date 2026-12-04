const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { createAIClient } = require('./ai-client');
const { createMaterialRepository } = require('./material-repository');
const { createPersistentMaterialRepository } = require('./database/material-adapter');
const { createMaterialsRouter } = require('./materials-router');
const { createQuizRouter } = require('./quiz-router');
const { createTeacherResultRouter } = require('./teacher-result-router');
const { createTeacherResultService } = require('./teacher-result-service');
const { createQuizService } = require('./quiz-service');
const { createBackendA, defaultCourses, defaultMemberships, defaultAccounts } = require('./backend-a');
const { createAuthContext } = require('./auth-context');
const { createAdminManagementService } = require('./admin-management-service');
const { createAdminRouter } = require('./admin-router');
const { createCourseManagementService } = require('./course-management-service');
const { createTeacherTopicsRouter } = require('./course-management-router');
const { createMemoryRepositories } = require('./database/memory-repositories');
const { seedData, seedRepositories } = require('./database/seed');
const { connectMongo, ensureIndexes, createMongoRepositories } = require('./database/mongo-repositories');

function defaultRepositories() {
  const users = defaultAccounts().map(a => ({ id: a.userId, userId: a.userId, displayName: a.displayName, email: a.email, normalizedEmail: a.email, role: a.role, accountState: 'active', salt: a.salt, passwordHash: a.passwordHash }));
  const courses = defaultCourses().map(c => ({ ...c, id: c.courseId, state: 'active' }));
  const memberships = Object.entries(defaultMemberships()).flatMap(([userId, ids]) => ids.map(courseId => ({ id: `${userId}-${courseId}`, userId, courseId, state: 'active' })));
  const topics = [{ id: 'topic-c1-intro', topicId: 'topic-c1-intro', courseId: 'c1', name: 'Introduction', normalizedName: 'introduction', state: 'active' }, { id: 'topic-c2-intro', topicId: 'topic-c2-intro', courseId: 'c2', name: 'Course topics', normalizedName: 'course-topics', state: 'active' }];
  return createMemoryRepositories({ users, courses, memberships, topics });
}

function createApp({ aiClient = createAIClient(), repository = null, materialStorageRoot, principalResolver, topicsForCourse, backendA = null, repositories = null } = {}) {
  if (process.env.MONGO_URI && !repositories) throw new Error('MONGO_REPOSITORIES_REQUIRED: Atlas mode cannot silently use in-memory repositories.');
  const repoBundle = repositories || defaultRepositories();
  const materialRepository = repository || (repositories ? createPersistentMaterialRepository({ repositories, root: materialStorageRoot }) : createMaterialRepository());
  const authContext = createAuthContext();
  const auth = backendA || createBackendA({ repositories: repoBundle, authContext });
  const quizService = createQuizService({ repositories: repoBundle, aiClient });
  const teacherResultService = createTeacherResultService({ repositories: repoBundle });
  const app = express(); app.disable('x-powered-by');
  app.use(cors({ origin: (origin, callback) => callback(null, authContext.allowsOrigin(origin)), credentials: true, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'X-CSRF-Token', 'Upload-Operation-Id', 'Generation-Operation-Id', 'X-Study-App'] }));
  app.use(express.json({ limit: process.env.JSON_BODY_LIMIT || '1mb' })); app.locals.principalResolver = principalResolver; app.use(cookieParser()); app.use('/api', auth.sessionMiddleware);
  app.use('/api', (req, res, next) => { if (!req.user && principalResolver) return next(); return auth.csrfMiddleware(req, res, next); });
  app.use('/api', auth.router);
  const adminService=createAdminManagementService({repositories:repoBundle,revokeSessions:id=>auth.sessions?.revokeUser(id)});
  const courseManagement=createCourseManagementService({repositories:repoBundle,assertAdmin:adminService.assertAdmin});
  app.use('/api/admin',createAdminRouter({service:adminService,courseService:courseManagement}));
  app.use('/api',createTeacherTopicsRouter({service:courseManagement}));
  app.use('/api', createQuizRouter({ service: quizService }));
  app.use('/api', createTeacherResultRouter({ service: teacherResultService }));
  app.locals.repository = materialRepository; app.locals.repositories = repoBundle; app.locals.aiClient = aiClient;
  app.get('/internal/health', (_req, res) => res.json({ status: 'ok', database: repositories ? 'connected' : process.env.MONGO_URI ? 'unavailable' : 'memory', ai: 'private-service-configured' }));
  app.get('/', (_req, res) => res.json({ message: 'Server is running', phase: 'backend-integration' }));
  app.use('/api/courses/:courseId/materials', createMaterialsRouter({ repository: materialRepository, aiClient, quizService, recheckCourse: async (req, courseId) => {
    const current = req.user ? await auth.resolvePrincipal(req) : principalResolver?.(req);
    return Boolean(current && current.userId === req.principal.userId && current.role === req.principal.role && current.courses?.includes(courseId));
  }, authorizeCourse: (principal, courseId) => Boolean(principal?.courses?.includes(courseId) || principal?.role === 'Teacher' && principal?.teaches?.includes(courseId)), topicsForCourse: topicsForCourse || (courseId => repoBundle.listTopics(courseId)), topicRepository: topicsForCourse ? null : repoBundle }));
  app.use((error, _req, res, _next) => { if (error?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: 'File exceeds the maximum supported size.' } }); const status = Number(error?.status) >= 400 ? error.status : 500; const code = error?.code || 'INTERNAL_ERROR'; const body = { error: { code, message: status >= 500 ? 'The request could not be completed.' : error.message } }; if (error?.details) body.error.details = error.details; res.status(status).json(body); });
  return app;
}

async function startProduction() {
  require('dotenv').config({ path: require('node:path').join(__dirname, '.env') });
  let connection; let repositories;
  if (process.env.MONGO_URI) { connection = await connectMongo(); await ensureIndexes(connection.db); repositories = createMongoRepositories(connection.db); if (process.env.SEED_DEVELOPMENT_DATA === 'true') await seedRepositories(repositories, seedData()); }
  const app = createApp({ repositories }); const port = Number(process.env.PORT || 9000); const server = app.listen(port, '127.0.0.1', () => console.log(`Express listening on 127.0.0.1:${port}`));
  const shutdown = signal => server.close(async error => { if (connection) await connection.close(); if (error) { console.error('Shutdown failed'); process.exitCode = 1; } else console.log(`Stopped after ${signal}`); }); process.once('SIGINT', () => shutdown('SIGINT')); process.once('SIGTERM', () => shutdown('SIGTERM'));
}
if (require.main === module) startProduction().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { createApp, defaultRepositories };

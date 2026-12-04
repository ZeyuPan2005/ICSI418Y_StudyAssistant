const crypto = require('node:crypto');
const express = require('express');
const { createSessionStore } = require('./session-store');
const { createAuthContext } = require('./auth-context');
const { registration, credentials, createAuthThrottle } = require('./auth-validation');

function hash(password, salt) { return crypto.scryptSync(password, salt, 32).toString('hex'); }
function createBackendA({ repositories, courses = defaultCourses(), memberships = defaultMemberships(), accounts = defaultAccounts(), deadlines = new Map(), authContext = createAuthContext() } = {}) {
  const sessions = createSessionStore();
  const throttle = createAuthThrottle();
  const authKey = (req,action) => `${req.authContext.namespace}:${action}:${req.ip || req.socket?.remoteAddress || 'unknown'}`;
  const accountByEmail = new Map(accounts.map(a => [a.email.toLowerCase(), a]));
  const courseById = new Map(courses.map(c => [c.courseId || c.id, c]));
  const repo = repositories;

  async function storedUser(userId) { return repo?.findUserById(userId) || null; }
  const cookieName = req => req.authContext.cookie;
  const sessionId = req => req.cookies?.[cookieName(req)];
  function selectedSession(req) { const sid = sessionId(req); const session = sid && sessions.get(sid); return session?.namespace === req.authContext.namespace ? session : null; }
  function issueCookie(req, res, sid) { const session = sessions.get(sid); res.cookie(cookieName(req), sid, { ...cookieOptions(), maxAge: Math.max(0, session.expiresAt - Date.now()) }); }
  async function principal(req) {
    const sid = sessionId(req); const session = selectedSession(req); if (!session || !session.userId && !session.email) return null;
    if (!repo) { const a = accountByEmail.get(session.email); return a && authContext.roleAllowed(req.authContext, a.role) && a.role === session.role ? { userId: a.userId, displayName: a.displayName, role: a.role, courses: memberships[a.userId] || [], teaches: a.role === 'Teacher' ? memberships[a.userId] || [] : [] } : null; }
    const user = await storedUser(session.userId); if (!user || user.accountState !== 'active' || (user.authVersion ?? 0) !== session.authVersion || user.role !== session.role || !authContext.roleAllowed(req.authContext,user.role)) { sessions.delete(sid); return null; }
    const assigned = user.role === 'Admin' ? [] : await repo.findAssignedCourses(user.id); const ids = assigned.map(c => c.id || c.courseId); return { userId: user.id, displayName: user.displayName, email: user.email, role: user.role, accountState: user.accountState, courses: ids, teaches: user.role === 'Teacher' ? ids : [] };
  }
  const contextMiddleware = (req, res, next) => {
    const context = authContext.contextFor(req.get('X-Study-App'));
    if (!context) return res.status(400).json({error:{code:'INVALID_APP_CONTEXT',message:'Application context is missing or invalid.'}});
    if (!authContext.requestAllowed(context,req.get('Origin'),req.method)) return res.status(403).json({error:{code:'CSRF_REJECTED',message:'Request origin is not allowed.'}});
    req.authContext=context; res.set('Cache-Control','no-store'); next();
  };
  const sessionMiddleware = (req, res, next) => contextMiddleware(req,res,()=>{ Promise.resolve(principal(req)).then(value => { req.user = value; next(); }, next); });
  const csrfMiddleware = (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) || req.path === '/auth/csrf') return next();
    if (!authContext.requestAllowed(req.authContext,req.get('Origin'),req.method)) return res.status(403).json({ error: { code: 'CSRF_REJECTED', message: 'Request origin is not allowed.' } });
    const session = selectedSession(req);
    if (!session || req.get('X-CSRF-Token') !== session.csrfToken) return res.status(403).json({ error: { code: 'CSRF_REJECTED', message: 'CSRF validation failed.' } });
    next();
  };
  const csrf = csrfMiddleware;
  const requireUser = (req, res, next) => req.user ? next() : res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  const requireLearningRole = (req,res,next) => ['Student','Teacher'].includes(req.user?.role) ? next() : res.status(403).json({error:{code:'FORBIDDEN',message:'Learning access requires Student or Teacher.'}});
  const requireCourse = async (req, res, next) => { if (!req.user?.courses?.includes(req.params.courseId)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course is unavailable.' } }); next(); };
  const requireTeacher = (req, res, next) => req.user?.role === 'Teacher' ? next() : res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Teacher access required.' } });
  const router = express.Router();
  router.use('/auth', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  router.get('/auth/csrf', (req, res) => { throttle.consume(authKey(req,'csrf'),60); let sid = sessionId(req); let session = selectedSession(req); if (!session) { sid = crypto.randomBytes(32).toString('base64url'); session = { namespace: req.authContext.namespace, userId: null, email: null, csrfToken: crypto.randomBytes(32).toString('base64url') }; sessions.set(sid, session); } issueCookie(req,res,sid); res.json({ data: { csrfToken: session.csrfToken } }); });
  router.post('/auth/register', csrf, async (req, res, next) => { try { if (req.authContext.role && req.authContext.role !== 'Student') return res.status(403).json({error:{code:'FORBIDDEN',message:'Student registration is required.'}}); throttle.consume(authKey(req,'register'),5); const { displayName, email: normalized, password } = registration(req.body); const found = repo ? await repo.findUserByEmailAnyState(normalized) : accountByEmail.get(normalized); if (found) return res.status(409).json({ error: { code: 'ACCOUNT_EXISTS', message: 'An account with that email already exists.' } }); const id = `user-${crypto.randomUUID()}`, salt = crypto.randomBytes(16).toString('hex'); const user = repo ? { id, displayName: displayName.trim(), email: normalized, normalizedEmail: normalized, role: 'Student', accountState: 'active', authVersion: 0, salt, passwordHash: hash(password, salt) } : { userId: id, displayName: displayName.trim(), email: normalized, role: 'Student', salt, passwordHash: hash(password, salt) }; if (repo) { try { await repo.createUser(user); } catch (e) { if (e?.code === 11000) return res.status(409).json({ error: { code: 'ACCOUNT_EXISTS', message: 'An account with that email already exists.' } }); throw e; } } else { accountByEmail.set(normalized, user); memberships[id] = []; } return res.status(201).json({ data: { user: safeUser(user) } }); } catch (e) { next(e); } });
  router.post('/auth/login', csrf, async (req, res, next) => { try { throttle.consume(authKey(req,'login'),10); const input = credentials(req.body); if (!input) return res.status(401).json({error:{code:'UNAUTHENTICATED',message:'Email or password is incorrect.'}}); const {email,password}=input; throttle.consume(`${req.authContext.namespace}:login-account:${email}`,10); const a = repo ? await repo.findUserByEmail(email) : accountByEmail.get(email); const candidate = hash(password, a?.salt || 'invalid-account-dummy-salt'); let valid = false; if (a && typeof a.passwordHash === 'string' && /^[a-f0-9]{64}$/i.test(a.passwordHash)) valid = crypto.timingSafeEqual(Buffer.from(a.passwordHash, 'hex'), Buffer.from(candidate, 'hex')); if (!valid || !authContext.roleAllowed(req.authContext,a?.role)) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Email or password is incorrect.' } }); const sid = crypto.randomBytes(32).toString('base64url'); const session = { namespace: req.authContext.namespace, userId: a.id || a.userId, email, role: a.role, authVersion: a.authVersion ?? 0, csrfToken: crypto.randomBytes(32).toString('base64url') }; if (selectedSession(req)) sessions.delete(sessionId(req)); sessions.set(sid, session); issueCookie(req,res,sid); res.json({ data: { user: safeUser(a), csrfToken: session.csrfToken } }); } catch (e) { next(e); } });
  router.get('/auth/me', requireUser, (req, res) => res.json({ data: { user: req.user } }));
  router.post('/auth/logout', csrf, (req, res) => { const sid = sessionId(req); if (selectedSession(req)) sessions.delete(sid); res.clearCookie(cookieName(req), cookieOptions()); res.status(204).end(); });

  router.get('/courses', requireUser, requireLearningRole, async (req, res, next) => { try { const list = repo ? await repo.findAssignedCourses(req.user.userId) : req.user.courses.map(id => courseById.get(id)).filter(Boolean); res.json({ data: { items: list.map(courseView), }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.get('/courses/:courseId', requireUser, requireLearningRole, requireCourse, async (req, res, next) => { try { const course = repo ? await repo.findCourse(req.params.courseId) : courseById.get(req.params.courseId); res.json({ data: courseView(course, today(course)) }); } catch (e) { next(e); } });
  router.get('/courses/:courseId/deadlines', requireUser, requireLearningRole, requireCourse, async (req, res, next) => { try { const course = repo ? await repo.findCourse(req.params.courseId) : courseById.get(req.params.courseId); const all = repo ? await repo.listDeadlines(req.params.courseId) : [...(deadlines.get(req.params.courseId) || new Map()).values()]; const t = today(course); const items = all.filter(x => req.user.role === 'Teacher' || compareDates(x.dueDate, t) >= 0).map(x => ({ ...x, deadlineId: x.deadlineId || x.id, upcoming: upcoming(x.dueDate, t) })); res.json({ data: { courseId: req.params.courseId, calendarTimezone: course.calendarTimezone, today: t, items }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.post('/courses/:courseId/deadlines', csrf, requireUser, requireTeacher, requireCourse, deadlineWrite('create')); router.patch('/courses/:courseId/deadlines/:deadlineId', csrf, requireUser, requireTeacher, requireCourse, deadlineWrite('update')); router.delete('/courses/:courseId/deadlines/:deadlineId', csrf, requireUser, requireTeacher, requireCourse, deadlineWrite('delete'));
  function deadlineWrite(action) { return async (req, res, next) => { try { const courseId = req.params.courseId; const course = repo ? await repo.findCourse(courseId) : courseById.get(courseId); if (action === 'delete') { const deleted = repo ? await repo.deleteDeadline(req.params.deadlineId, courseId) : deleteLegacyDeadline(courseId, req.params.deadlineId); if (!deleted) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Deadline is unavailable.' } }); return res.status(204).end(); } let existing = null; if (action === 'update') { existing = repo ? (await repo.listDeadlines(courseId)).find(x => (x.id || x.deadlineId) === req.params.deadlineId) : deadlines.get(courseId)?.get(req.params.deadlineId); if (!existing) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Deadline is unavailable.' } }); } const body = action === 'update' ? { ...existing, ...req.body } : req.body || {}; if (!body.title?.trim() || !['Lecture', 'Homework'].includes(body.type) || !validDate(body.dueDate)) return res.status(400).json({ error: { code: 'INVALID_REQUEST', message: 'Title, type and valid YYYY-MM-DD dueDate are required.' } }); const generatedId = existing?.id || existing?.deadlineId || `deadline-${crypto.randomUUID()}`; const item = { id: generatedId, deadlineId: generatedId, courseId, title: body.title.trim(), type: body.type, dueDate: body.dueDate, createdByUserId: existing?.createdByUserId || req.user.userId, revision: existing?.revision || 0, updatedAt: new Date().toISOString() }; const saved = repo ? (action === 'create' ? await repo.createDeadline(item) : await repo.updateDeadline(item.id, existing.revision || 0, item)) : saveLegacyDeadline(courseId, item); if (!saved) return res.status(409).json({ error: { code: 'REVISION_CONFLICT', message: 'Deadline was changed by another request.' } }); res.status(action === 'create' ? 201 : 200).json({ data: { ...saved, deadlineId: saved.deadlineId || saved.id, upcoming: upcoming(saved.dueDate, today(course)) } }); } catch (e) { next(e); } }; }
  function deleteLegacyDeadline(courseId, id) { const map = deadlines.get(courseId); return Boolean(map && map.delete(id)); }
  function saveLegacyDeadline(courseId, item) { let map = deadlines.get(courseId); if (!map) { map = new Map(); deadlines.set(courseId, map); } map.set(item.deadlineId, item); return item; }
  return { router, sessionMiddleware, csrfMiddleware, resolvePrincipal: principal, sessions, accountByEmail, courseById, deadlines };
}

function defaultCourses() { return [{ courseId: 'c1', code: 'ICSI418Y', name: 'Software Engineering', term: 'Fall', academicYear: '2026', calendarTimezone: 'America/New_York' }, { courseId: 'c2', code: 'ICSI418Y', name: 'Software Engineering', term: 'Spring', academicYear: '2027', calendarTimezone: 'America/New_York' }]; }
function defaultMemberships() { return { 'student-1': ['c1'], 'teacher-1': ['c1', 'c2'] }; }
function defaultAccounts() { return [{ userId: 'student-1', displayName: 'Maya Chen', email: 'student@example.test', role: 'Student', salt: 'backend-a-student', passwordHash: hash('student-pass', 'backend-a-student') }, { userId: 'teacher-1', displayName: 'Jordan Reed', email: 'teacher@example.test', role: 'Teacher', salt: 'backend-a-teacher', passwordHash: hash('teacher-pass', 'backend-a-teacher') }]; }
function safeUser(a) { return { userId: a.userId || a.id, displayName: a.displayName, email: a.email, role: a.role, accountState: a.accountState || 'active' }; }
function courseView(c, t) { return { ...c, courseId: c.courseId || c.id, ...(t ? { today: t } : {}) }; }
function cookieOptions() { return { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' }; }
function validDate(v) { if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false; const d = new Date(`${v}T00:00:00Z`); return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v; }
function today(c) { return new Intl.DateTimeFormat('en-CA', { timeZone: c.calendarTimezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function dayValue(v) { const [y, m, d] = v.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; }
function compareDates(a, b) { return dayValue(a) - dayValue(b); }
function upcoming(v, t) { const d = compareDates(v, t); return d >= 0 && d <= 7; }
module.exports = { createBackendA, validDate, upcoming, compareDates, defaultCourses, defaultMemberships, defaultAccounts };

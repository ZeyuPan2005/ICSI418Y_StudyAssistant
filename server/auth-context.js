'use strict';
const definitions = Object.freeze({ student: ['Student', 'study_student_session', 5173], teacher: ['Teacher', 'study_teacher_session', 5174], admin: ['Admin', 'study_admin_session', 5175] });
function readOrigin(value, production) {
  if (typeof value !== 'string' || !value || value !== value.trim()) throw new Error('Invalid public origin configuration.');
  let parsed; try { parsed = new URL(value); } catch { throw new Error('Invalid public origin configuration.'); }
  if (parsed.origin !== value || !['http:', 'https:'].includes(parsed.protocol) || (production && parsed.protocol !== 'https:')) throw new Error('Invalid public origin configuration.');
  return value;
}
function createAuthContext(env = process.env) {
  const production = env.NODE_ENV === 'production';
  const legacyEnabled = env.AUTH_LEGACY_ENABLED === undefined ? !production : env.AUTH_LEGACY_ENABLED === 'true';
  if (env.AUTH_LEGACY_ENABLED !== undefined && !['true','false'].includes(env.AUTH_LEGACY_ENABLED)) throw new Error('Invalid legacy authentication setting.');
  if (production && legacyEnabled) throw new Error('Legacy authentication is not supported in production.');
  const contexts = Object.fromEntries(Object.entries(definitions).map(([namespace,[role,cookie,port]]) => [namespace, Object.freeze({namespace,role,cookie,origin:readOrigin(env[`${namespace.toUpperCase()}_PUBLIC_ORIGIN`] || (!production ? `http://localhost:${port}` : undefined),production)})]));
  if (new Set(Object.values(contexts).map(x=>x.origin)).size !== 3) throw new Error('Application origins must be distinct.');
  const legacy = legacyEnabled ? Object.freeze({namespace:'legacy',role:null,cookie:'study_session',origin:readOrigin(env.PUBLIC_ORIGIN || 'http://localhost:5173',false)}) : null;
  const origins = new Set([...Object.values(contexts).map(x=>x.origin), ...(legacy ? [legacy.origin] : [])]);
  return Object.freeze({
    contextFor(app) { if (app === undefined) return legacy; return Object.hasOwn(contexts,app) ? contexts[app] : null; },
    allowsOrigin(origin) { return origin === undefined || origins.has(origin); },
    roleAllowed(context,role) { return Boolean(context && (context.role ? context.role === role : ['Student','Teacher'].includes(role))); },
    requestAllowed(context,origin,method) { return Boolean(context && (origin === undefined ? context.namespace === 'legacy' || ['GET','HEAD','OPTIONS'].includes(method) : origin === context.origin)); },
  });
}
module.exports = { createAuthContext };

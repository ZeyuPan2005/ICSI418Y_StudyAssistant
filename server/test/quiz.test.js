const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('../server');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { seedData, seedRepositories } = require('../database/seed');

const courseId = 'course-fall-2026';
const quiz = { id: 'quiz-us03', quizId: 'quiz-us03', studentId: 'user-student-1', courseId, materialId: 'material-1', kind: 'regular', questionCount: 3, contentSource: 'ai-material', createdAt: '2026-01-01T00:00:00.000Z', items: [
  { snapshotQuestionId: 'q1', prompt: 'One?', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'a', explanation: 'private one', topicIds: ['topic-intro'], sourceRefs: [{ sectionId: 's1', quote: 'one' }] },
  { snapshotQuestionId: 'q2', prompt: 'Two?', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'b', explanation: 'private two', topicIds: ['topic-intro'], sourceRefs: [{ sectionId: 's1', quote: 'two' }] },
  { snapshotQuestionId: 'q3', prompt: 'Three?', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'a', explanation: 'private three', topicIds: ['topic-intro'], sourceRefs: [{ sectionId: 's1', quote: 'three' }] },
] };

async function start(app) { const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); return { server, base: `http://127.0.0.1:${server.address().port}` }; }
async function login(base, email, password) { const csrfResponse = await fetch(`${base}/api/auth/csrf`); const csrf = (await csrfResponse.json()).data.csrfToken; const bootstrapCookie = csrfResponse.headers.getSetCookie()[0].split(';')[0]; const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', Cookie: bootstrapCookie, 'X-CSRF-Token': csrf }, body: JSON.stringify({ email, password }) }); assert.equal(response.status, 200); return { cookie: response.headers.getSetCookie()[0].split(';')[0], csrf: (await response.json()).data.csrfToken }; }

async function fixture() { const data = seedData(); data.users.push({ id: 'user-other-1', displayName: 'Other Student', email: 'other@example.test', normalizedEmail: 'other@example.test', role: 'Student', accountState: 'active', salt: 'other-salt', passwordHash: crypto.scryptSync('other-pass', 'other-salt', 32).toString('hex') }); data.memberships.push({ id: 'membership-other-course-fall-2026', userId: 'user-other-1', courseId, state: 'active' }); const repositories = createMemoryRepositories(data); await seedRepositories(repositories, data); await repositories.createQuizSnapshot(quiz); return repositories; }

test('US-03 quiz lifecycle is private, revision-safe, deterministic, and idempotent', async () => {
  const repositories = await fixture(); const { server, base } = await start(createApp({ repositories }));
  try {
    const student = await login(base, 'student@example.test', 'student-pass'); const headers = { Cookie: student.cookie }; const writeHeaders = { ...headers, 'X-CSRF-Token': student.csrf, 'content-type': 'application/json' };
    const previewResponse = await fetch(`${base}/api/quizzes/${quiz.id}`, { headers }); assert.equal(previewResponse.status, 200); const preview = (await previewResponse.json()).data; assert.equal(preview.attemptId, null); assert.equal('studentId' in preview, false); assert.equal('correctOptionId' in preview.items[0], false); assert.equal('explanation' in preview.items[0], false);
    const list = await fetch(`${base}/api/me/quizzes`, { headers }); assert.equal(list.status, 200); assert.equal((await list.json()).data.items.length, 1);
    const csrfRejected = await fetch(`${base}/api/quizzes/${quiz.id}/attempts`, { method: 'POST', headers }); assert.equal(csrfRejected.status, 403);
    const started = await fetch(`${base}/api/quizzes/${quiz.id}/attempts`, { method: 'POST', headers: writeHeaders, body: '{}' }); assert.equal(started.status, 200); const startedBody = (await started.json()).data; assert.equal(startedBody.attempt.revision, 0); const attemptId = startedBody.attempt.attemptId;
    const repeated = await fetch(`${base}/api/quizzes/${quiz.id}/attempts`, { method: 'POST', headers: writeHeaders, body: '{}' }); assert.equal((await repeated.json()).data.attempt.attemptId, attemptId);
    const saved = await fetch(`${base}/api/attempts/${attemptId}`, { headers }); assert.deepEqual((await saved.json()).data.attempt.answers, {});
    const draft = await fetch(`${base}/api/attempts/${attemptId}`, { method: 'PATCH', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 0, answers: { q1: 'a' } }) }); assert.equal(draft.status, 200); assert.equal((await draft.json()).data.attempt.revision, 1);
    const invalidAnswer = await fetch(`${base}/api/attempts/${attemptId}`, { method: 'PATCH', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 1, answers: { q9: 'a' } }) }); assert.equal(invalidAnswer.status, 422);
    const stale = await fetch(`${base}/api/attempts/${attemptId}`, { method: 'PATCH', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 0, answers: { q1: 'b' } }) }); assert.equal(stale.status, 409);
    const incomplete = await fetch(`${base}/api/attempts/${attemptId}/submit`, { method: 'POST', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 1, answers: { q1: 'a' } }) }); assert.equal(incomplete.status, 422); const incompleteBody = await incomplete.json(); assert.deepEqual(incompleteBody.error.details.unanswered, ['q2', 'q3']); assert.equal(incompleteBody.error.details.attempt.revision, 2);
    const submitted = await fetch(`${base}/api/attempts/${attemptId}/submit`, { method: 'POST', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 2, answers: { q1: 'a', q2: 'a', q3: 'a' } }) }); assert.equal(submitted.status, 200); const submittedBody = await submitted.json(); const result = submittedBody.data; assert.equal(result.score, 2); assert.equal(result.total, 3); assert.deepEqual(result.missedQuestionIds, ['q2']); assert.equal(result.feedback[1].correctOptionId, 'b'); assert.equal(submittedBody.attempt.resultId, result.resultId);
    const duplicate = await fetch(`${base}/api/attempts/${attemptId}/submit`, { method: 'POST', headers: writeHeaders, body: JSON.stringify({ expectedRevision: 2, answers: { q1: 'b', q2: 'b', q3: 'b' } }) }); assert.equal(duplicate.status, 200); assert.equal((await duplicate.json()).data.resultId, result.resultId);
  } finally { server.close(); }
});

test('US-03 result and quiz access are isolated by student and course', async () => {
  const repositories = await fixture(); const first = await start(createApp({ repositories })); let resultId;
  try { const student = await login(first.base, 'student@example.test', 'student-pass'); const headers = { Cookie: student.cookie, 'X-CSRF-Token': student.csrf, 'content-type': 'application/json' }; const started = await fetch(`${first.base}/api/quizzes/${quiz.id}/attempts`, { method: 'POST', headers, body: '{}' }); const attemptId = (await started.json()).data.attempt.attemptId; const submitted = await fetch(`${first.base}/api/attempts/${attemptId}/submit`, { method: 'POST', headers, body: JSON.stringify({ expectedRevision: 0, answers: { q1: 'a', q2: 'b', q3: 'a' } }) }); resultId = (await submitted.json()).data.resultId; } finally { first.server.close(); }
  const second = await start(createApp({ repositories })); try { const other = await login(second.base, 'other@example.test', 'other-pass'); const deniedQuiz = await fetch(`${second.base}/api/quizzes/${quiz.id}`, { headers: { Cookie: other.cookie } }); assert.equal(deniedQuiz.status, 404); const deniedResult = await fetch(`${second.base}/api/results/${resultId}`, { headers: { Cookie: other.cookie } }); assert.equal(deniedResult.status, 404); const refreshed = await login(second.base, 'student@example.test', 'student-pass'); const result = await fetch(`${second.base}/api/results/${resultId}`, { headers: { Cookie: refreshed.cookie } }); assert.equal(result.status, 200); assert.equal((await result.json()).data.resultId, resultId); } finally { second.server.close(); }
});

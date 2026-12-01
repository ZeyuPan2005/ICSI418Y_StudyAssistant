const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../server');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { seedData, seedRepositories } = require('../database/seed');
const { once } = require('node:events');

async function start(app) { const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); return { server, base: `http://127.0.0.1:${server.address().port}` }; }
async function session(base, email, password) { const csrfResponse = await fetch(`${base}/api/auth/csrf`); const csrf = (await csrfResponse.json()).data.csrfToken; const cookie = csrfResponse.headers.getSetCookie()[0].split(';')[0]; const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', Cookie: cookie, 'X-CSRF-Token': csrf }, body: JSON.stringify({ email, password }) }); const body = await login.json(); return { cookie: login.headers.getSetCookie()[0].split(';')[0], csrf: body.data.csrfToken }; }

test('repository-backed auth, deadline ownership, and missing PATCH behavior', async () => {
  const repositories = createMemoryRepositories(seedData()); await seedRepositories(repositories); const { server, base } = await start(createApp({ repositories, aiClient: { convertMaterial: async () => ({ data: {} }) } }));
  try {
    const teacher = await session(base, 'teacher@example.test', 'teacher-pass'); const student = await session(base, 'student@example.test', 'student-pass'); const courseId = 'course-fall-2026';
    const topics = await fetch(`${base}/api/courses/${courseId}/materials/topics`, { headers: { Cookie: student.cookie } }); assert.equal(topics.status, 200); assert.equal((await topics.json()).data.items[0].topicId, 'topic-intro');
    const missing = await fetch(`${base}/api/courses/${courseId}/deadlines/missing`, { method: 'PATCH', headers: { 'content-type': 'application/json', Cookie: teacher.cookie, 'X-CSRF-Token': teacher.csrf }, body: JSON.stringify({ title: 'Nope' }) }); assert.equal(missing.status, 404);
    const created = await fetch(`${base}/api/courses/${courseId}/deadlines`, { method: 'POST', headers: { 'content-type': 'application/json', Cookie: teacher.cookie, 'X-CSRF-Token': teacher.csrf }, body: JSON.stringify({ title: 'Milestone', type: 'Homework', dueDate: '2099-01-01' }) }); assert.equal(created.status, 201); const item = (await created.json()).data;
    const denied = await fetch(`${base}/api/courses/${courseId}/deadlines/${item.deadlineId}`, { method: 'PATCH', headers: { 'content-type': 'application/json', Cookie: student.cookie, 'X-CSRF-Token': student.csrf }, body: JSON.stringify({ title: 'forged' }) }); assert.equal(denied.status, 403);
  } finally { server.close(); }
});

test('material upload validates active Course Topics before persistence', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'study-assistant-topic-validation-')); const data = seedData(); const repositories = createMemoryRepositories(data); await seedRepositories(repositories); await repositories.createTopic({ id: 'topic-second', topicId: 'topic-second', courseId: 'course-fall-2026', name: 'Second', normalizedName: 'second', state: 'active' }); await repositories.createTopic({ id: 'topic-inactive', topicId: 'topic-inactive', courseId: 'course-fall-2026', name: 'Inactive', normalizedName: 'inactive', state: 'inactive' }); await repositories.createCourse({ id: 'course-other', courseId: 'course-other', code: 'OTHER', name: 'Other', state: 'active' }); await repositories.createTopic({ id: 'topic-other', topicId: 'topic-other', courseId: 'course-other', name: 'Other Topic', normalizedName: 'other-topic', state: 'active' });
  const { server, base } = await start(createApp({ repositories, materialStorageRoot: root }));
  async function upload(topicIds, operationId) { const student = upload.student || (upload.student = await session(base, 'student@example.test', 'student-pass')); const form = new FormData(); form.append('file', new Blob([Buffer.from('%PDF topic')], { type: 'application/pdf' }), `${operationId}.pdf`); form.append('topicIds', JSON.stringify(topicIds)); return fetch(`${base}/api/courses/course-fall-2026/materials`, { method: 'POST', headers: { Cookie: student.cookie, 'X-CSRF-Token': student.csrf, 'Upload-Operation-Id': operationId }, body: form }); }
  try {
    assert.equal((await upload(['topic-intro'], 'topic-valid-one')).status, 201); assert.equal((await upload(['topic-intro', 'topic-second'], 'topic-valid-many')).status, 201);
    for (const [topics, operation] of [[[], 'topic-empty'], [['unknown'], 'topic-unknown'], [['topic-inactive'], 'topic-inactive'], [['topic-other'], 'topic-cross-course'], [['topic-intro', 'topic-other'], 'topic-mixed']]) { const response = await upload(topics, operation); assert.equal(response.status, 422); }
    assert.equal((await repositories.listMaterials('course-fall-2026')).length, 2); assert.equal((await fs.readdir(root)).length, 2);
  } finally { server.close(); await fs.rm(root, { recursive: true, force: true }); }
});

test('persistent material adapter keeps protected bytes and private quiz snapshots', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'study-assistant-integration-')); const repositories = createMemoryRepositories(seedData()); await seedRepositories(repositories); const aiClient = { convertMaterial: async () => ({ data: { plainText: 'converted', sections: [{ sectionId: 's1', title: 'Intro', text: 'converted' }], language: 'en', warnings: [] } }), generateQuiz: async () => ({ data: { questions: Array.from({ length: 10 }, (_, i) => ({ prompt: `Q${i}`, options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'a', explanation: 'private', topicIds: ['topic-intro'], sourceRefs: [{ sectionId: 's1', quote: 'converted' }] })) } }) };
  const app = createApp({ repositories, aiClient, materialStorageRoot: root }); const first = await start(app); const courseId = 'course-fall-2026';
  try { const student = await session(first.base, 'student@example.test', 'student-pass'); const form = new FormData(); form.append('file', new Blob([Buffer.from('%PDF persistent')], { type: 'application/pdf' }), 'lecture.pdf'); form.append('topicIds', JSON.stringify(['topic-intro'])); const upload = await fetch(`${first.base}/api/courses/${courseId}/materials`, { method: 'POST', headers: { Cookie: student.cookie, 'X-CSRF-Token': student.csrf }, body: form }); assert.equal(upload.status, 201); const material = (await upload.json()).data; const process = await fetch(`${first.base}/api/courses/${courseId}/materials/${material.materialId}/process`, { method: 'POST', headers: { Cookie: student.cookie, 'X-CSRF-Token': student.csrf } }); assert.equal(process.status, 200); const quizHeaders = { Cookie: student.cookie, 'X-CSRF-Token': student.csrf, 'Generation-Operation-Id': 'quiz-op-1' }; const quiz = await fetch(`${first.base}/api/courses/${courseId}/materials/${material.materialId}/quizzes`, { method: 'POST', headers: quizHeaders }); assert.equal(quiz.status, 201); const duplicate = await fetch(`${first.base}/api/courses/${courseId}/materials/${material.materialId}/quizzes`, { method: 'POST', headers: quizHeaders }); assert.equal(duplicate.status, 200); const preview = (await quiz.json()).data; assert.equal('correctOptionId' in preview.items[0], false); const privateQuiz = [...repositories._state.quizzes.values()][0]; assert.equal(privateQuiz.items[0].correctOptionId, 'a'); first.server.close();
    const second = await start(createApp({ repositories, aiClient, materialStorageRoot: root })); try { const student2 = await session(second.base, 'student@example.test', 'student-pass'); const file = await fetch(`${second.base}/api/courses/${courseId}/materials/${material.materialId}/file`, { headers: { Cookie: student2.cookie } }); assert.equal(file.status, 200); assert.equal(await file.text(), '%PDF persistent'); } finally { second.server.close(); }
  } finally { await fs.rm(root, { recursive: true, force: true }); }
});

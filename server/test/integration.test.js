const test = require('node:test');
const assert = require('node:assert/strict');
const { createAIClient, AIServiceError } = require('../ai-client');
const { createApp } = require('../server');
const { once } = require('node:events');
function response(status, body) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }); }
test('AI client sends internal key and request id, then validates success envelope', async () => {
  let seen; const client = createAIClient({ baseUrl: 'http://127.0.0.1:8001', sharedKey: 'secret', fetchImpl: async (_url, options) => { seen = options; return response(200, { data: { materialId:'m1', plainText: 'ok' }, requestId: 'stub-1' }); } });
  const result = await client.convertMaterial({ bytes: Buffer.from('data'), filename: 'a.pdf', mimeType: 'application/pdf', materialId: 'm1' });
  assert.equal(result.data.plainText, 'ok'); assert.equal(seen.headers['X-Internal-Service-Key'], 'secret'); assert.ok(seen.headers['X-Request-Id']);
});
test('AI client maps timeout and invalid responses safely', async () => {
  const timeout = createAIClient({ timeoutMs: 5, fetchImpl: async (_url, options) => await new Promise((_, reject) => options.signal.addEventListener('abort', () => { const e = new Error('abort'); e.name = 'AbortError'; reject(e); })) });
  await assert.rejects(timeout.health(), error => error instanceof AIServiceError && error.code === 'AI_SERVICE_TIMEOUT');
  const invalid = createAIClient({ fetchImpl: async () => new Response('not-json', { status: 200 }) }); await assert.rejects(invalid.health(), error => error.code === 'AI_INVALID_RESPONSE');
});
test('materials route rejects unauthenticated requests', async () => { const app = createApp({ aiClient: { convertMaterial: async () => ({ data: {} }) } }); const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const port = server.address().port; const denied = await fetch(`http://127.0.0.1:${port}/api/courses/c1/materials`); assert.equal(denied.status, 401); server.close(); });
test('materials route stores actual bytes and returns safe DTO for injected principal', async () => {
  const app = createApp({ principalResolver: () => ({ userId: 'u1', role: 'Student', courses: ['c1'] }), topicsForCourse: () => [{ topicId: 't1', name: 'Topic', state: 'active' }] }); const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const port = server.address().port;
  const form = new FormData(); form.append('file', new Blob([Buffer.from('%PDF-1.4 test')], { type: 'application/pdf' }), 'lecture.pdf'); form.append('topicIds', JSON.stringify(['t1']));
  const res = await fetch(`http://127.0.0.1:${port}/api/courses/c1/materials`, { method: 'POST', body: form, headers: { 'Upload-Operation-Id': 'op-1' } }); const body = await res.json();
  assert.equal(res.status, 201); assert.equal(body.data.storageState, 'stored'); assert.equal(body.data.fileUrl.includes('storageKey'), false); const file = await fetch(`http://127.0.0.1:${port}${body.data.fileUrl}`); assert.equal(file.status, 200); assert.equal(await file.text(), '%PDF-1.4 test'); server.close();
});

test('quiz generation validates ten candidates and exposes no answer keys in preview', async () => {
  const questions = Array.from({ length: 10 }, (_, i) => ({ prompt: `Question ${i}`, options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'a', topicIds: ['t1'], sourceRefs: [{ sectionId: 's1', quote: 'source' }] }));
  const app = createApp({ principalResolver: () => ({ userId: 'u1', role: 'Student', courses: ['c1'] }), topicsForCourse: () => [{ topicId: 't1', name: 'Topic', state: 'active' }], aiClient: { convertMaterial: async () => ({ data: { plainText: 'content', sections: [{ sectionId: 's1', title: 'T', text: 'source' }], language: 'en', warnings: [] } }), generateQuiz: async () => ({ data: { questions } }) } });
  const server = app.listen(0, '127.0.0.1'); await once(server, 'listening'); const port = server.address().port;
  const form = new FormData(); form.append('file', new Blob([Buffer.from('%PDF-1.4 test')], { type: 'application/pdf' }), 'lecture.pdf'); form.append('topicIds', JSON.stringify(['t1']));
  const upload = await fetch(`http://127.0.0.1:${port}/api/courses/c1/materials`, { method: 'POST', body: form }); const material = (await upload.json()).data;
  await fetch(`http://127.0.0.1:${port}/api/courses/c1/materials/${material.materialId}/process`, { method: 'POST' });
  const generated = await fetch(`http://127.0.0.1:${port}/api/courses/c1/materials/${material.materialId}/quizzes`, { method: 'POST' }); const body = await generated.json();
  assert.equal(generated.status, 201); assert.equal(body.data.items.length, 10); assert.equal('correctOptionId' in body.data.items[0], false); server.close();
});

async function sessionFor(base, email, password) {
  const csrfResponse = await fetch(`${base}/api/auth/csrf`); const csrf = (await csrfResponse.json()).data.csrfToken; const cookie = csrfResponse.headers.getSetCookie?.()[0]?.split(';')[0] || csrfResponse.headers.get('set-cookie')?.split(';')[0];
  const login = await fetch(`${base}/api/auth/login`, { method:'POST', headers:{'content-type':'application/json','X-CSRF-Token':csrf, Cookie:cookie}, body:JSON.stringify({ email, password }) }); const body=await login.json(); const loginCookie=login.headers.getSetCookie?.()[0]?.split(';')[0] || cookie; return { cookie:loginCookie, csrf:body.data.csrfToken };
}
test('Backend A sessions, membership filtering, Teacher deadlines and Student denial', async () => {
  const app = createApp({ aiClient: { convertMaterial: async () => ({ data: {} }) } }); const server=app.listen(0,'127.0.0.1'); await once(server,'listening'); const base=`http://127.0.0.1:${server.address().port}`;
  const student=await sessionFor(base,'student@example.test','student-pass'); const courses=await fetch(`${base}/api/courses`,{headers:{Cookie:student.cookie}}); const courseBody=await courses.json(); assert.equal(courses.status,200); assert.deepEqual(courseBody.data.items.map(x=>x.courseId),['c1']);
  const denied=await fetch(`${base}/api/courses/c1/deadlines`,{method:'POST',headers:{'content-type':'application/json',Cookie:student.cookie,'X-CSRF-Token':student.csrf},body:JSON.stringify({title:'X',type:'Homework',dueDate:'2026-11-29'})}); assert.equal(denied.status,403);
  const teacher=await sessionFor(base,'teacher@example.test','teacher-pass'); const created=await fetch(`${base}/api/courses/c1/deadlines`,{method:'POST',headers:{'content-type':'application/json',Cookie:teacher.cookie,'X-CSRF-Token':teacher.csrf},body:JSON.stringify({title:'Milestone',type:'Homework',dueDate:'2099-01-01'})}); assert.equal(created.status,201); const deadline=(await created.json()).data;
  const list=await fetch(`${base}/api/courses/c1/deadlines`,{headers:{Cookie:student.cookie}}); const listBody=await list.json(); assert.equal(list.status,200); assert.equal(listBody.data.items[0].upcoming,false);
  const bad=await fetch(`${base}/api/courses/c1/deadlines/${deadline.deadlineId}`,{method:'PATCH',headers:{'content-type':'application/json',Cookie:student.cookie,'X-CSRF-Token':student.csrf},body:JSON.stringify({title:'forged'})}); assert.equal(bad.status,403); server.close();
});

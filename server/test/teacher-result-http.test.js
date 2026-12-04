const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const { createApp } = require('../server');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { seedData } = require('../database/seed');

const course = 'course-fall-2026';
const student = 'user-student-1';
const teacher = 'user-teacher-1';
const list = `/api/courses/${course}/results`;
const time = '2026-12-03T15:00:00.000Z';
async function fixture(t) {
  const data = seedData();
  for (const [id, role] of [['other','Student'], ['admin','Admin'], ['foreign-teacher','Teacher']]) {
    data.users.push({ id, role, displayName: id, email: `${id}@example.test`, normalizedEmail: `${id}@example.test`, accountState: 'active', salt: id, passwordHash: crypto.scryptSync('test-password', id, 32).toString('hex') });
  }
  data.courses.push({ ...data.courses[0], id: 'foreign', courseId: 'foreign', section: '02' }, { ...data.courses[0], id: 'empty', courseId: 'empty', section: '03' });
  for (const [userId, courseId] of [['other',course],['other','foreign'],['foreign-teacher','foreign'],[teacher,'empty']]) data.memberships.push({ id: `${userId}-${courseId}`, userId, courseId, state: 'active' });
  const repo = createMemoryRepositories(data);
  async function add(id, courseId, studentId, kind = 'regular', draft = false) {
    const materialId = `m-${courseId}`, quizId = `q-${id}`;
    await repo.createMaterialAndFileReference({ id: materialId, courseId, filename: 'lecture.pdf', storageKey: 'private-path' });
    await repo.createQuizSnapshot({ id: quizId, courseId, studentId, materialId, kind, items: [{ snapshotQuestionId: 'q1', prompt: 'Testing?', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], correctOptionId: 'a', explanation: 'Frozen explanation', topicIds: ['intro'], sourceRefs: ['private-source'] }] });
    const attempt = await repo.getOrCreateAttempt(quizId, studentId);
    if (!draft) await repo.finalizeAttemptOnce({ attemptId: attempt.id, expectedRevision: 0, answers: { q1: 'b' }, result: { id, courseId, studentId, quizId, attemptId: attempt.id, submittedAt: time, score: 0, total: 1, percentage: 0, missedQuestionIds: ['q1'], feedback: [{ snapshotQuestionId: 'q1', chosenOptionId: 'b', correctOptionId: 'a', correct: false }] } });
  }
  await add('r1',course,student); await add('r2',course,'other','practice'); await add('foreign-result','foreign','other'); await add('draft',course,student,'regular',true);
  const server = createApp({ repositories: repo, aiClient: {} }).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => { await new Promise((resolve,reject) => server.close(error => error ? reject(error) : resolve())); });
  const base = `http://127.0.0.1:${server.address().port}`;
  async function login(name, password = 'test-password') {
    const context = name === 'admin' ? {'X-Study-App':'admin',Origin:'http://localhost:5175'} : {};
    const csrf = await fetch(`${base}/api/auth/csrf`,{headers:context});
    const token = (await csrf.json()).data.csrfToken;
    const response = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { ...context, 'Content-Type': 'application/json', Cookie: csrf.headers.getSetCookie()[0].split(';')[0], 'X-CSRF-Token': token }, body: JSON.stringify({ email: `${name}@example.test`, password }) });
    assert.equal(response.status,200);
    return { ...context, Cookie: response.headers.getSetCookie()[0].split(';')[0], 'X-CSRF-Token': (await response.json()).data.csrfToken };
  }
  async function get(path, headers = {}, status = 200) {
    const response = await fetch(base + path, { headers });
    assert.equal(response.status,status,path);
    if (path.includes('/courses/') && path.includes('/results')) assert.equal(response.headers.get('cache-control'),'no-store');
    return response.json();
  }
  return { repo, login, get, base };
}

test('M5-007 authenticated Teacher list, pagination, filters, empty course and frozen detail over HTTP', async t => {
  const { login, get } = await fixture(t); const auth = await login('teacher','teacher-pass');
  const first = await get(list+'?limit=1',auth);
  assert.deepEqual(first.data.items.map(x=>x.resultId),['r2']); assert.ok(first.page.nextCursor);
  assert.deepEqual(Object.keys(first.data.items[0]).sort(),['resultId','studentId','studentName','quizId','quizTitle','kind','score','total','percentage','submittedAt'].sort());
  const second = await get(list+'?limit=1&cursor='+encodeURIComponent(first.page.nextCursor),auth);
  assert.deepEqual(second.data.items.map(x=>x.resultId),['r1']); assert.equal(second.page.nextCursor,null);
  assert.deepEqual((await get(list+'?kind=regular&studentId='+student,auth)).data.items.map(x=>x.resultId),['r1']);
  assert.deepEqual(await get('/api/courses/empty/results',auth),{data:{items:[]},page:{nextCursor:null}});
  const detail = (await get(list+'/r1',auth)).data;
  assert.equal(detail.studentId,student); assert.equal(detail.score,0); assert.equal(detail.questions[0].chosenOptionId,'b'); assert.equal(detail.questions[0].correctOptionId,'a'); assert.equal(detail.questions[0].explanation,'Frozen explanation');
  assert.ok(!JSON.stringify(detail).includes('private-'));
});

test('M5-007 role, course and result denial, revocation, logout and unchanged Student API over HTTP', async t => {
  const { repo, login, get, base } = await fixture(t);
  const auth = await login('teacher','teacher-pass'), s = await login('student','student-pass'), admin = await login('admin'), other = await login('foreign-teacher');
  for (const path of [list,list+'/r1']) {
    for (const [headers,status,code] of [[{},401,'UNAUTHENTICATED'],[s,403,'FORBIDDEN'],[admin,403,'FORBIDDEN'],[other,404,'NOT_FOUND']]) assert.equal((await get(path,headers,status)).error.code,code);
    assert.equal((await get(path,{'X-Role':'Teacher','X-User-Id':teacher},401)).error.code,'UNAUTHENTICATED');
  }
  for (const path of ['/api/courses/foreign/results',list+'/foreign-result',list+'/draft',list+'/missing']) assert.equal((await get(path,auth,404)).error.code,'NOT_FOUND');
  assert.equal((await get('/api/results/r1',s)).data.resultId,'r1');
  assert.equal((await get('/api/results/r2',s,404)).error.code,'NOT_FOUND');
  assert.equal((await get('/api/results/r1',auth,403)).error.code,'FORBIDDEN');
  repo._state.memberships.get(`${teacher}:${course}`).state='revoked';
  for (const path of [list,list+'/r1']) assert.equal((await get(path,auth,404)).error.code,'NOT_FOUND');
  repo._state.memberships.get(`${teacher}:${course}`).state='active';
  const logout = await fetch(base+'/api/auth/logout',{method:'POST',headers:auth}); assert.equal(logout.status,204);
  assert.equal((await get(list,auth,401)).error.code,'UNAUTHENTICATED');
});

test('M5-007 invalid HTTP query and inconsistent records use safe unified errors', async t => {
  const { repo, login, get } = await fixture(t); const auth = await login('teacher','teacher-pass');
  for (const query of ['limit=0','limit=1&limit=2','kind=unknown','cursor=bad!','unexpected=value','studentId=']) assert.equal((await get(list+'?'+query,auth,400)).error.code,'INVALID_REQUEST');
  const first = await get(list+'?limit=1',auth);
  assert.equal((await get('/api/courses/empty/results?cursor='+encodeURIComponent(first.page.nextCursor),auth,400)).error.code,'INVALID_REQUEST');
  repo._state.results.get('r1').score=99;
  for (const path of [list,list+'/r1']) assert.deepEqual(await get(path,auth,500),{error:{code:'RESULT_INTEGRITY_ERROR',message:'The request could not be completed.'}});
});

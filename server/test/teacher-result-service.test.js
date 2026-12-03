const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { createTeacherResultService } = require('../teacher-result-service');
const { createQuizService } = require('../quiz-service');
const time = '2026-12-03T15:00:00.000Z';
const teacher = { userId: 't1', role: 'Teacher', courses: ['c1'] };
function setup() {
  const users = [{ id: 't1', role: 'Teacher', accountState: 'active' }, { id: 't2', role: 'Teacher', accountState: 'active' }, { id: 's1', role: 'Student', accountState: 'disabled', displayName: 'Student One', email: 'private@example.test', passwordHash: 'private' }, { id: 's2', role: 'Student', accountState: 'active', displayName: 'Student Two' }];
  const courses = ['c1','c2','empty'].map(id => ({ id, code: 'SE', state: 'active' }));
  const memberships = [['t1','c1'],['t1','empty'],['t2','c2'],['s2','c1']].map(([userId,courseId]) => ({ userId, courseId, state: 'active' }));
  const repo = createMemoryRepositories({ users, courses, memberships });
  const service = createTeacherResultService({ repositories: repo });
  function add(id, courseId, studentId, kind = 'regular', draft = false) {
    const materialId = `m-${courseId}`, quizId = `q-${id}`, attemptId = `a-${id}`;
    repo._state.materials.set(materialId, { id: materialId, courseId, filename: 'lecture.pdf', storageKey: 'private' });
    const items = [{ snapshotQuestionId: 'q1', prompt: 'What is testing?', options: [{ optionId: 'a', text: 'Verification', secret: 'private' }, { optionId: 'b', text: 'Deployment' }], correctOptionId: 'a', explanation: 'Frozen explanation', topicIds: ['topic-1'], sourceRefs: ['private'] }];
    repo._state.quizzes.set(quizId, { id: quizId, courseId, studentId, materialId, kind, items, ...(kind === 'practice' ? { sourceResultId: 'r1' } : {}) });
    repo._state.attempts.set(attemptId, { id: attemptId, quizId, studentId, state: draft ? 'draft' : 'submitted', answers: { q1: 'b' }, revision: 9, ...(draft ? {} : { resultId: id, submittedAt: time }) });
    if (!draft) repo._state.results.set(id, { id, courseId, studentId, quizId, attemptId, submittedAt: time, score: 0, total: 1, percentage: 0, missedQuestionIds: ['q1'], feedback: [{ snapshotQuestionId: 'q1', chosenOptionId: 'b', correctOptionId: 'a', correct: false }] });
  }
  add('r1','c1','s1'); add('r2','c1','s2','practice'); add('foreign','c2','s2'); add('draft','c1','s2','regular',true);
  return { repo, service };
}
const fails = (status, code) => error => error.status === status && error.code === code;
test('M5-005 safe summary, historical disabled student, filters, pagination, empty list', async () => {
  const { service } = setup();
  const page = await service.listResults('c1', teacher, { limit: '1' });
  assert.deepEqual(page.data.items.map(r => r.resultId), ['r2']); assert.ok(page.page.nextCursor);
  const next = await service.listResults('c1', teacher, { limit: 1, cursor: page.page.nextCursor });
  assert.deepEqual(next, { data: { items: [{ resultId: 'r1', studentId: 's1', studentName: 'Student One', quizId: 'q-r1', quizTitle: 'lecture.pdf — Regular Quiz', kind: 'regular', score: 0, total: 1, percentage: 0, submittedAt: time }] }, page: { nextCursor: null } });
  assert.deepEqual((await service.listResults('c1',teacher,{studentId:'s2',kind:'practice'})).data.items.map(r=>r.resultId),['r2']);
  assert.deepEqual(await service.listResults('empty', teacher), { data: { items: [] }, page: { nextCursor: null } });
});
test('M5-005 malformed, foreign-scope and changed-filter cursors rejected', async () => {
  const { service } = setup(); const cursor = (await service.listResults('c1', teacher, { limit: 1 })).page.nextCursor;
  for (const query of [{limit:'0'},{limit:'1.0'},{limit:101},{limit:['1']},{kind:'Lecture'},{studentId:{}},{cursor:'!'},{cursor:'e30'},{cursor:'a'.repeat(4097)},{cursor,kind:'regular'},{cursor,studentId:'s1'},{extra:true}]) await assert.rejects(service.listResults('c1',teacher,query),fails(400,'INVALID_REQUEST'));
  await assert.rejects(service.listResults('empty',teacher,{cursor}),fails(400,'INVALID_REQUEST'));
});
test('M5-005/006 require current active Teacher, assigned active course; stale claims do not authorize', async () => {
  const { service, repo } = setup();
  for (const [principal, status, code] of [[null,401,'UNAUTHENTICATED'],[{userId:'s2',role:'Student'},403,'FORBIDDEN'],[{userId:'t1',role:'Admin'},403,'FORBIDDEN'],[{userId:'s2',role:'Teacher'},403,'FORBIDDEN'],[{userId:'missing',role:'Teacher'},401,'UNAUTHENTICATED'],[{userId:'t2',role:'Teacher'},404,'NOT_FOUND']]) {
    await assert.rejects(service.listResults('c1',principal),fails(status,code)); await assert.rejects(service.getResult('c1','r1',principal),fails(status,code));
  }
  repo._state.memberships.get('t1:c1').state = 'revoked';
  await assert.rejects(service.listResults('c1',teacher),fails(404,'NOT_FOUND')); await assert.rejects(service.getResult('c1','r1',teacher),fails(404,'NOT_FOUND'));
  repo._state.memberships.get('t1:c1').state = 'active'; repo._state.courses.get('c1').state = 'archived';
  await assert.rejects(service.listResults('c1',teacher),fails(404,'NOT_FOUND'));
  repo._state.courses.get('c1').state = 'active'; repo._state.users.get('t1').accountState = 'disabled';
  await assert.rejects(service.getResult('c1','r1',teacher),fails(401,'UNAUTHENTICATED'));
});
test('M5-006 submitted detail exposes only frozen permitted fields, not draft or foreign result', async () => {
  const { service, repo } = setup(); const before = JSON.stringify(repo._state.results.get('r2'));
  const { data } = await service.getResult('c1','r2',teacher);
  assert.equal(data.sourceResultId,'r1'); assert.equal(data.attemptId,'a-r2'); assert.equal(data.materialId,'m-c1');
  assert.deepEqual(data.questions,[{ snapshotQuestionId:'q1',prompt:'What is testing?',options:[{optionId:'a',text:'Verification'},{optionId:'b',text:'Deployment'}],chosenOptionId:'b',correctOptionId:'a',correct:false,topicIds:['topic-1'],explanation:'Frozen explanation' }]);
  assert.ok(!JSON.stringify(data).includes('private')); assert.equal(JSON.stringify(repo._state.results.get('r2')),before);
  await assert.rejects(service.getResult('c1','foreign',teacher),fails(404,'NOT_FOUND')); await assert.rejects(service.getResult('c1','draft',teacher),fails(404,'NOT_FOUND'));
  const studentService = createQuizService({repositories:repo});
  await assert.rejects(studentService.getResult('r1',{userId:'s2',role:'Student',courses:['c1']}),fails(404,'NOT_FOUND'));
  await assert.rejects(studentService.getResult('r1',teacher),fails(403,'FORBIDDEN'));
});
test('M5-006 inconsistent references, feedback, answers, score or keys fail closed', async () => {
  const mutations = [r=>r._state.attempts.get('a-r1').state='draft',r=>r._state.attempts.get('a-r1').answers.q1='a',r=>r._state.results.get('r1').feedback[0].correctOptionId='b',r=>r._state.results.get('r1').feedback[0].correct=true,r=>r._state.results.get('r1').score=1,r=>r._state.results.get('r1').missedQuestionIds=[],r=>r._state.quizzes.get('q-r1').courseId='c2',r=>r._state.materials.delete('m-c1'),r=>r._state.users.delete('s1'),r=>r._state.quizzes.get('q-r1').items[0].options.push({optionId:'a',text:'Duplicate'})];
  for(const mutate of mutations){const {repo,service}=setup();mutate(repo);await assert.rejects(service.getResult('c1','r1',teacher),fails(500,'RESULT_INTEGRITY_ERROR'));}
  const {repo,service}=setup();repo._state.attempts.get('a-r1').state='draft';await assert.rejects(service.listResults('c1',teacher),fails(500,'RESULT_INTEGRITY_ERROR'));
});
test('M5-005/006 recheck authorization after async reads', async () => {
  for(const method of ['listSubmittedResultsByCourse','getResultById']) {
    const {repo,service}=setup();const original=repo[method];repo[method]=async(...args)=>{const value=await original(...args);repo._state.memberships.get('t1:c1').state='revoked';return value;};
    await assert.rejects(method==='getResultById'?service.getResult('c1','r1',teacher):service.listResults('c1',teacher),fails(404,'NOT_FOUND'));
  }
});

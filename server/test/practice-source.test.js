const test = require('node:test');
const assert = require('node:assert/strict');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { createQuizService } = require('../quiz-service');
const principal = { userId: 's1', role: 'Student', courses: ['c1'] };
const fail = (status, code) => err => err.status === status && err.code === code;
async function setup({ perfect = false } = {}) {
  const repo = createMemoryRepositories({
    users: ['s1', 's2'].map(id => ({ id, role: 'Student', accountState: 'active', displayName: id })),
    courses: ['c1','c2'].map(id => ({ id, state: 'active' })),
    memberships: ['s1','s2'].map(userId => ({ userId, courseId: 'c1', state: 'active' })),
    topics: [{ id:'t1', courseId:'c1', state:'archived' }, { id:'t2', courseId:'c1', state:'active' }, { id:'t3', courseId:'c1', state:'active' }],
  });
  const material = { id:'m1', materialId:'m1', courseId:'c1', filename:'notes.pdf', conversionStatus:'ready', topicIds:['t1','t2','t3'], storageKey:'private-file' };
  const content = { materialId:'m1', language:'en', plainText:'Testing verifies behavior. Deployment releases software.', sections:[{sectionId:'s',title:'Notes',text:'Testing verifies behavior. Deployment releases software.',private:'hidden'}], warnings:[], private:'hidden' };
  await repo.createMaterialAndFileReference(material); await repo.storeConvertedContent(content);
  const questions = Array.from({length:10}, (_,i) => ({ prompt:`Question ${i+1}`, options:[{optionId:'a',text:'Correct'},{optionId:'b',text:'Incorrect'}], correctOptionId:'a', explanation:'Frozen explanation', topicIds:i===0?['t1','t2']:i===1?['t2']:['t3'], sourceRefs:[{sectionId:'s',quote:'Testing verifies behavior.'}] }));
  let aiCalls = 0;
  const service = createQuizService({ repositories:repo, aiClient:{ async generateQuiz(){ aiCalls++; return {data:{questions}}; } } });
  const {quiz} = await service.generateQuiz({ principal, material:{...material,convertedContent:content}, generationOperationId:'regular-op' });
  const {attempt} = await service.startAttempt(quiz.quizId,principal);
  const answers = Object.fromEntries(quiz.items.map((item,i)=>[item.snapshotQuestionId,!perfect&&i<2?'b':'a']));
  const {result} = await service.submit(attempt.attemptId,principal,attempt.revision,answers);
  const snapshot = () => JSON.stringify([...Object.entries(repo._state).map(([name,map])=>[name,[...map.entries()]])]);
  return {repo,service,quizId:quiz.quizId,attemptId:attempt.attemptId,resultId:result.resultId,aiCalls:()=>aiCalls,snapshot,prepare:()=>service.preparePracticeSource(result.resultId,principal)};
}
test('M5-011 derives missed topic union, excludes every source prompt, allows archived material topics and does not write or infer',async()=>{
  const s=await setup(); const before=s.snapshot(); const result=await s.prepare();
  assert.equal(result.practiceNeeded,true); assert.deepEqual(result.topicIds,['t1','t2']);
  assert.deepEqual(result.missedQuestions.map(q=>q.prompt),['Question 1','Question 2']);
  assert.equal(result.excludedQuestions.length,10); assert.ok(result.excludedQuestions.includes('Question 10'));
  assert.deepEqual(result.missedQuestions[0],{prompt:'Question 1',topicIds:['t1','t2'],sourceRefs:[{sectionId:'s',quote:'Testing verifies behavior.'}]});
  assert.equal(result.sourceResultId,s.resultId); assert.equal(result.studentId,'s1'); assert.equal(result.materialId,'m1');
  assert.ok(!JSON.stringify(result).includes('Frozen explanation')); assert.ok(!JSON.stringify(result).includes('hidden')); assert.ok(!JSON.stringify(result).includes('private-file'));
  result.missedQuestions[0].topicIds.push('mutated'); result.content.sections[0].text='mutated';
  assert.equal(s.snapshot(),before); assert.equal(s.aiCalls(),1);
});
test('M5-011 perfect score returns alternative without reading converted content, AI or writing',async()=>{
  const s=await setup({perfect:true}); s.repo.getConvertedContent=async()=>{throw Error('unexpected content read')}; const before=s.snapshot();
  assert.deepEqual(await s.prepare(),{practiceNeeded:false,reason:'PERFECT_SCORE'}); assert.equal(s.snapshot(),before); assert.equal(s.aiCalls(),1);
});
test('M5-011 denies anonymous, Teacher, other Student and revoked or archived access',async()=>{
  const s=await setup(); const call=p=>s.service.preparePracticeSource(s.resultId,p);
  await assert.rejects(call(null),fail(401,'UNAUTHENTICATED')); await assert.rejects(call({...principal,role:'Teacher'}),fail(403,'FORBIDDEN'));
  await assert.rejects(call({...principal,userId:'s2'}),fail(404,'NOT_FOUND'));
  await assert.rejects(s.service.preparePracticeSource('absent',principal),fail(404,'NOT_FOUND'));
  s.repo._state.memberships.get('s1:c1').state='revoked'; await assert.rejects(call(principal),fail(404,'NOT_FOUND'));
  s.repo._state.memberships.get('s1:c1').state='active'; s.repo._state.courses.get('c1').state='archived'; await assert.rejects(call(principal),fail(404,'NOT_FOUND'));
  s.repo._state.courses.get('c1').state='active'; s.repo._state.users.get('s1').accountState='disabled'; await assert.rejects(call(principal),fail(401,'UNAUTHENTICATED'));
  assert.equal(s.aiCalls(),1);
});
test('M5-011 rejects recursive practice and missing explicit regular kind',async()=>{
  const s=await setup(); const q=s.repo._state.quizzes.get(s.quizId); q.kind='practice'; q.sourceResultId='source';
  await assert.rejects(s.prepare(),fail(409,'PRACTICE_SOURCE_NOT_REGULAR'));
  delete q.kind; delete q.sourceResultId; await assert.rejects(s.prepare(),fail(409,'PRACTICE_SOURCE_NOT_REGULAR'));
  assert.equal(s.aiCalls(),1);
});
test('M5-011 corrupt submitted linkage, score, answers, target or source references fail closed',async()=>{
  const mutations=[s=>s.repo._state.attempts.get(s.attemptId).state='draft',s=>s.repo._state.attempts.get(s.attemptId).answers['q-1']='a',s=>s.repo._state.results.get(s.resultId).missedQuestionIds=[],s=>s.repo._state.results.get(s.resultId).score=10,s=>s.repo._state.quizzes.get(s.quizId).courseId='c2',s=>s.repo._state.quizzes.get(s.quizId).items[0].topicIds=['foreign'],s=>s.repo._state.quizzes.get(s.quizId).items[0].sourceRefs=[],s=>s.repo._state.quizzes.get(s.quizId).items[0].sourceRefs[0].quote='invented',s=>s.repo._state.quizzes.get(s.quizId).items[0].sourceRefs[0].sectionId='foreign'];
  for(const mutate of mutations){const s=await setup();mutate(s);const before=s.snapshot();await assert.rejects(s.prepare(),fail(500,'RESULT_INTEGRITY_ERROR'));assert.equal(s.snapshot(),before);assert.equal(s.aiCalls(),1);}
});
test('M5-011 rejects unavailable material content and rechecks eligibility after async reads',async()=>{
  for(const mutate of [s=>s.repo._state.materials.get('m1').conversionStatus='failed',s=>s.repo._state.converted.delete('m1'),s=>s.repo._state.converted.get('m1').sections=[]]){const s=await setup();mutate(s);await assert.rejects(s.prepare(),fail(409,'MATERIAL_NOT_READY'));assert.equal(s.aiCalls(),1);}
  const s=await setup(); const get=s.repo.getConvertedContent; s.repo.getConvertedContent=async id=>{const value=await get(id);s.repo._state.memberships.get('s1:c1').state='revoked';return value};
  await assert.rejects(s.prepare(),fail(404,'NOT_FOUND'));assert.equal(s.aiCalls(),1);
});

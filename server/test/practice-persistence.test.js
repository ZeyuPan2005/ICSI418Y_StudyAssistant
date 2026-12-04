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
  let aiCalls = 0; let practiceCalls = 0; const candidates = questions.map((q,i)=>({...q,prompt:`New question ${i}`,topicIds:['t2']})); const ai = { generateQuiz:async()=>{aiCalls++;return {data:{questions}}}, generatePracticeQuiz:async()=>{practiceCalls++;return {data:{questions:candidates}}} };
  const service = createQuizService({ repositories:repo, aiClient:ai });
  const {quiz} = await service.generateQuiz({ principal, material:{...material,convertedContent:content}, generationOperationId:'regular-op' });
  const {attempt} = await service.startAttempt(quiz.quizId,principal);
  const answers = Object.fromEntries(quiz.items.map((item,i)=>[item.snapshotQuestionId,!perfect&&i<2?'b':'a']));
  const {result} = await service.submit(attempt.attemptId,principal,attempt.revision,answers);
  const snapshot = () => JSON.stringify([...Object.entries(repo._state).map(([name,map])=>[name,[...map.entries()]])]);
  return {repo,service,ai,practiceCalls:()=>practiceCalls,quizId:quiz.quizId,attemptId:attempt.attemptId,resultId:result.resultId,aiCalls:()=>aiCalls,snapshot,prepare:()=>service.preparePracticeSource(result.resultId,principal)};
}

const generate = (s, op='practice-op', p=principal) => s.service.generatePractice({principal:p,resultId:s.resultId,generationOperationId:op});
test('practice persists once, replays, supports independent attempts and preserves original records',async()=>{
 const s=await setup(); const original=JSON.stringify([await s.repo.getQuiz(s.quizId),await s.repo.getAttempt(s.attemptId),await s.repo.getResultById(s.resultId)]);
 const [a,b]=await Promise.all([generate(s),generate(s)]); assert.equal(a.data.quiz.quizId,b.data.quiz.quizId); assert.equal(s.practiceCalls(),1); assert.equal(a.data.quiz.kind,'practice'); assert.equal(a.data.quiz.sourceResultId,s.resultId); assert.equal(a.data.quiz.attempt,null); assert.ok(!JSON.stringify(a).includes('correctOptionId'));
 const q=(await generate(s,'second')).data.quiz; assert.notEqual(q.quizId,a.data.quiz.quizId); const {attempt}=await s.service.startAttempt(q.quizId,principal); const {result}=await s.service.submit(attempt.attemptId,principal,attempt.revision,Object.fromEntries(q.items.map(i=>[i.snapshotQuestionId,'a']))); assert.equal(result.score,10);
 await assert.rejects(s.service.generatePractice({principal,resultId:result.resultId,generationOperationId:'recursive'}),fail(409,'PRACTICE_SOURCE_NOT_REGULAR'));
 assert.equal(JSON.stringify([await s.repo.getQuiz(s.quizId),await s.repo.getAttempt(s.attemptId),await s.repo.getResultById(s.resultId)]),original);
});
test('practice rejects operation conflicts, invalid input, foreign owner and provider errors without writes',async()=>{
 const s=await setup(); const before=s.snapshot(); await assert.rejects(generate(s,'regular-op'),fail(409,'GENERATION_OPERATION_CONFLICT')); await assert.rejects(generate(s,''),fail(400,'INVALID_REQUEST')); await assert.rejects(generate(s,'p',{...principal,userId:'s2'}),fail(404,'NOT_FOUND')); s.ai.generatePracticeQuiz=async()=>{throw Error('provider')}; await assert.rejects(generate(s),/provider/); s.ai.generatePracticeQuiz=async()=>({data:{questions:[]}}); await assert.rejects(generate(s),fail(422,'INVALID_AI_OUTPUT')); assert.equal(s.snapshot(),before);
});
test('perfect score bypasses inference and revoked membership prevents persistence',async()=>{
 const s=await setup({perfect:true}); const before=s.snapshot(); assert.deepEqual((await generate(s)).data,{practiceNeeded:false,reason:'PERFECT_SCORE'}); assert.equal(s.practiceCalls(),0); assert.equal(s.snapshot(),before);
 const t=await setup(); const orig=t.ai.generatePracticeQuiz; t.ai.generatePracticeQuiz=async()=>{const r=await orig();t.repo._state.memberships.get('s1:c1').state='revoked';return r}; await assert.rejects(generate(t),fail(404,'NOT_FOUND')); assert.equal(t.repo._state.quizzes.size,1);
});

test('practice public HTTP route enforces CSRF, roles, empty body, operation ID and replay status',async t=>{
 const { createApp }=require('../server'); const { once }=require('node:events'); const crypto=require('node:crypto');
 const s=await setup(); for(const id of ['s1','s2']) Object.assign(s.repo._state.users.get(id),{email:`${id}@example.test`,normalizedEmail:`${id}@example.test`,salt:id,passwordHash:crypto.scryptSync('test-pass',id,32).toString('hex')});
 const server=createApp({repositories:s.repo,aiClient:s.ai}).listen(0,'127.0.0.1'); await once(server,'listening'); t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base=`http://127.0.0.1:${server.address().port}`, path=`/api/results/${s.resultId}/practice-quizzes`;
 async function login(id){const boot=await fetch(base+'/api/auth/csrf');const token=(await boot.json()).data.csrfToken;const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{Cookie:boot.headers.getSetCookie()[0].split(';')[0],'X-CSRF-Token':token,'Content-Type':'application/json'},body:JSON.stringify({email:`${id}@example.test`,password:'test-pass'})});assert.equal(r.status,200);return {Cookie:r.headers.getSetCookie()[0].split(';')[0],'X-CSRF-Token':(await r.json()).data.csrfToken,'Content-Type':'application/json'};}
 const post=(headers,body={})=>fetch(base+path,{method:'POST',headers,body:JSON.stringify(body)});
 const a=await login('s1'), b=await login('s2'); assert.equal((await post({Cookie:a.Cookie})).status,403); assert.equal((await post(a)).status,400); const headers={...a,'Generation-Operation-Id':'http-op'};assert.equal((await post(headers,{topicIds:['t1']})).status,400);assert.equal((await post({...b,'Generation-Operation-Id':'foreign'})).status,404);const first=await post(headers);assert.equal(first.status,201);assert.equal(first.headers.get('cache-control'),'no-store');const q=(await first.json()).data.quiz;const replay=await post(headers);assert.equal(replay.status,200);assert.equal((await replay.json()).data.quiz.quizId,q.quizId);assert.equal(s.practiceCalls(),1);
});

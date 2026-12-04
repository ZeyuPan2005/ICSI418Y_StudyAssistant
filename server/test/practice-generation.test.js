const test = require('node:test');
const assert = require('node:assert/strict');
const { createAIClient } = require('../ai-client');
const { validatePracticeCandidates } = require('../practice-candidate-validation');
const context = () => ({practiceNeeded:true, studentId:'private-student',sourceResultId:'private-result',score:8,courseId:'c1',materialId:'m1',topicIds:['t1','t2'],content:{language:'en',plainText:'Source text',sections:[{sectionId:'s1',title:'Notes',text:'Source text',secret:'hidden'}],warnings:[],secret:'hidden'},missedQuestions:[{prompt:'Old question',topicIds:['t1','t2'],sourceRefs:[{sectionId:'s1',quote:'Source text',secret:'hidden'}],answers:'private-answer'}],excludedQuestions:['Old question','Correctly answered question']});
const candidates = () => Array.from({length:10},(_,i)=>({prompt:`New question ${i}`,options:[{optionId:'a',text:'Yes'},{optionId:'b',text:'No'}],correctOptionId:'a',explanation:'Evidence',topicIds:['t1'],sourceRefs:[{sectionId:'s1',quote:'Source text'}]}));
const response = (status, body) => new Response(JSON.stringify(body),{status});
const invalid = err => err.code==='INVALID_AI_OUTPUT' && err.status===422;

test('M5-013 sends additive private practice payload with no student identity or answers; regular payload unchanged',async()=>{
  const calls=[]; const client=createAIClient({sharedKey:'internal-test-key',fetchImpl:async(url,opts)=>{calls.push({url:String(url),opts,body:JSON.parse(opts.body)});return response(200,{data:{questions:candidates()}});}});
  const result=await client.generatePracticeQuiz({...context(),requestId:'practice-request'});
  assert.equal(result.data.questions.length,10); const {body,opts,url}=calls[0];
  assert.ok(url.endsWith('/internal/v1/generate-quiz')); assert.equal(opts.headers['X-Internal-Service-Key'],'internal-test-key'); assert.equal(opts.headers['X-Request-Id'],'practice-request');
  assert.deepEqual(Object.keys(body).sort(),['kind','materialId','courseId','topicIds','questionCount','content','missedQuestions','excludedQuestions'].sort());
  assert.equal(body.kind,'practice'); assert.equal(body.questionCount,10); assert.deepEqual(body.excludedQuestions,context().excludedQuestions); assert.deepEqual(body.topicIds,['t1','t2']);
  assert.ok(!JSON.stringify(body).includes('private-')); assert.ok(!JSON.stringify(body).includes('hidden'));
  await client.generateQuiz(context()); assert.equal(calls[1].body.kind,undefined); assert.equal(calls[1].body.missedQuestions,undefined);
});
test('M5-013 preserves invalid-output, provider failure and timeout errors without automatic retry',async()=>{
  for(const [status,code,expected] of [[422,'INVALID_AI_OUTPUT',422],[503,'AI_SERVICE_ERROR',503]]){
    let calls=0; const client=createAIClient({fetchImpl:async()=>{calls++;return response(status,{error:{code,message:'private detail'}});}});
    await assert.rejects(client.generatePracticeQuiz(context()),err=>err.code===code&&err.status===expected&&!err.message.includes('private detail')); assert.equal(calls,1);
  }
  const client=createAIClient({timeoutMs:5,fetchImpl:async(_url,opts)=>new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Object.assign(new Error('abort'),{name:'AbortError'}))))});
  await assert.rejects(client.generatePracticeQuiz(context()),err=>err.status===504&&err.code==='AI_SERVICE_TIMEOUT');
});
test('M5-014 validates and safely projects ten novel grounded candidates without mutating input',()=>{
  const q=candidates(); q[0].sourceRefs[0].quote='Source   text'; q[0].secret='private'; q[0].options[0].secret='private';
  const before=JSON.stringify(q); const validated=validatePracticeCandidates(q,context()); assert.equal(validated.length,10); assert.equal(JSON.stringify(q),before); assert.ok(!JSON.stringify(validated).includes('private')); validated[0].topicIds.push('new'); assert.deepEqual(q[0].topicIds,['t1']);
});
test('M5-014 rejects complete candidate set for invalid count, normalized duplicates, original prompts, scope, keys or grounding',()=>{
  const mutations=[q=>q.pop(),q=>q.push(q[0]),q=>q[1].prompt='Ｎｅｗ   QUESTION 0',q=>q[0].prompt='  CORRECTLY ANSWERED QUESTION ',q=>q[0].prompt='old question',q=>q[0].topicIds=[],q=>q[0].topicIds=['t3'],q=>q[0].topicIds=['t1','t1'],q=>q[0].sourceRefs=[],q=>q[0].sourceRefs[0].sectionId='foreign',q=>q[0].sourceRefs[0].quote='invented',q=>q[0].sourceRefs[0].quote=' ',q=>q[0].correctOptionId='missing',q=>q[0].options[1].optionId='a',q=>q[0].options[1].text=' ＹＥＳ ',q=>q[0].options[0]=null,q=>q[0].options[0].text=' ',q=>q[0].explanation=' '];
  for(const mutate of mutations){const q=candidates();mutate(q);assert.throws(()=>validatePracticeCandidates(q,context()),invalid);}
  assert.throws(()=>validatePracticeCandidates(candidates(),{practiceNeeded:false}),invalid);
});

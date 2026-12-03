import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRealService } from '../src/services/real.js'
import { createApiClient, ApiError } from '../src/services/api.js'

const data = value => ({ data: value })
const list = items => data({ items })
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b }); return { promise, resolve, reject } }
const stale = error => error.code === 'SESSION_CHANGED'
const quiz = (who, submitted = false) => ({ quizId: `${who}-${submitted ? 'done' : 'draft'}`, courseId: 'c', materialId: `${who}-material`, kind: 'regular', items: [{ snapshotQuestionId: 'q', prompt: 'Question', options: [{ optionId: 'a', text: 'A' }], topicIds: [`${who}-topic`] }], attempt: { attemptId: `${who}-attempt`, state: submitted ? 'submitted' : 'draft', revision: 1, answers: { q: 'a' }, ...(submitted ? { resultId: `${who}-result` } : {}) } })
function fixture() {
  let who = 'A'
  const api = {
    me: async () => data({ user: who ? { userId: who, role: 'Student' } : null }),
    login: async name => { who = name }, logout: async () => { who = null },
    courses: async () => list([{ courseId: 'c' }]),
    materials: async () => list([{ materialId: `${who}-material`, courseId: 'c' }]),
    topics: async () => list([{ topicId: `${who}-topic` }]),
    deadlines: async () => list([{ deadlineId: `${who}-deadline`, courseId: 'c' }]),
    quizzes: async () => list([quiz(who), quiz(who, true)]),
    quiz: async id => data(quiz(who, id.endsWith('done'))),
    result: async () => data({ resultId: `${who}-result`, studentId: who, courseId: 'c', feedback: [] }),
    generateQuiz: async () => data(quiz(who))
  }
  return { api, svc: createRealService(api), change: value => { who = value } }
}
function assertB(svc) {
  assert.equal(svc.session().actor.id, 'B')
  assert.deepEqual(svc.materials('c').map(x=>x.id), ['B-material'])
  assert.deepEqual(svc.topics('c').map(x=>x.id), ['B-topic'])
  assert.deepEqual(svc.deadlines('c').map(x=>x.id), ['B-deadline'])
  assert.deepEqual(svc.drafts('c').map(x=>x.id), ['B-draft'])
  assert.deepEqual(svc.results('c').map(x=>x.id), ['B-result'])
  assert.throws(()=>svc.quiz('c','A-draft'), /unavailable/)
  assert.throws(()=>svc.result('c','A-result'), /unavailable/)
  assert.equal(svc.findQuizForMaterial('c','A-material'), null)
}
test('account switch clears every cache and restores same-course data for B', async () => {
  const { svc } = fixture(); await svc.bootstrap(); assert.equal(svc.result('c','A-result').id,'A-result')
  await svc.logout(); assert.deepEqual(svc.session(), { actor:null, course:null, courses:[] }); assert.throws(()=>svc.materials('c'), /Authentication/)
  await svc.login('B','password'); assertB(svc); assert.equal(await svc.generate('c','B-material'),'B-draft')
})
test('bootstrap detects a changed identity and clears old records', async () => {
  const { svc, change } = fixture(); await svc.bootstrap(); change('B'); await svc.bootstrap(); assertB(svc)
})
test('late generation response rejects rather than publishing an old quiz', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); const gate=deferred(); api.generateQuiz=()=>gate.promise
  const pending=assert.rejects(svc.generate('c','A-material'), stale)
  await svc.logout(); await svc.login('B','password'); gate.resolve(data(quiz('A'))); await pending; assertB(svc)
})
test('late submission failure cannot restore old draft or leak old error details', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); const gate=deferred(); api.submitAttempt=()=>gate.promise
  const pending=assert.rejects(svc.submit('c','A-draft'), error=>stale(error) && !error.details)
  await svc.logout(); await svc.login('B','password'); gate.reject(new ApiError('old private failure',{details:{attempt:quiz('A').attempt,unanswered:['q']}})); await pending; assertB(svc)
})
test('late course load stops before fetching quizzes under the new identity', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); const gate=deferred(), original=api.materials; api.materials=()=>gate.promise
  const pending=assert.rejects(svc.selectCourse('c'), stale); api.materials=original
  await svc.logout(); await svc.login('B','password'); gate.resolve(list([{materialId:'A-material',courseId:'c'}])); await pending; assertB(svc)
})
test('failed logout clears local data but reports failure; overlapping login is rejected', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); const gate=deferred(); api.logout=()=>gate.promise
  const pending=assert.rejects(svc.logout(), /network/); await assert.rejects(svc.login('B','password'), e=>e.code==='AUTH_BUSY'); gate.reject(Error('network')); await pending
  assert.equal(svc.session().actor,null); assert.equal(svc.loading,false); assert.match(svc.error.message,/network/)
})
const json=(status,body)=>new Response(JSON.stringify(body),{status})
test('late CSRF rejection from old request cannot clear new login token', async () => {
  const gate=deferred(); let logins=0; const seen=[]
  const api=createApiClient({fetchImpl:async (url,options)=>{seen.push([url,options.headers?.['X-CSRF-Token']]); if(url.endsWith('/csrf')) return json(200,data({csrfToken:'initial'})); if(url.endsWith('/login')) return json(200,data({csrfToken:`token-${++logins}`})); if(url.endsWith('/old')) return gate.promise; return json(200,data({}))}})
  await api.login('A','pw'); const pending=assert.rejects(api.request('/old',{method:'POST'}),stale)
  await api.login('B','pw'); gate.resolve(json(403,{error:{code:'CSRF_REJECTED'}})); await pending
  await api.request('/new',{method:'POST'}); assert.deepEqual(seen.at(-1),['/new','token-2']); assert.equal(seen.filter(([u])=>u.endsWith('/csrf')).length,1)
})
test('auth waits for earlier cookie-setting CSRF bootstrap; old mutation never sends', async () => {
  const gate=deferred(); const seen=[]; let count=0
  const api=createApiClient({fetchImpl:async (url,options)=>{seen.push(url); if(url.endsWith('/csrf')) return ++count===1?gate.promise:json(200,data({csrfToken:'fresh'})); assert.equal(options.headers['X-CSRF-Token'],'fresh'); return json(200,data({csrfToken:'new'}))}})
  const old=assert.rejects(api.request('/old',{method:'POST'}),stale); const login=api.login('B','pw'); await assert.rejects(api.logout(),e=>e.code==='AUTH_BUSY'); assert.deepEqual(seen,['/api/auth/csrf']); gate.resolve(json(200,data({csrfToken:'old'}))); await old; await login; assert.deepEqual(seen,['/api/auth/csrf','/api/auth/csrf','/api/auth/login'])
})

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient, ApiError } from '../src/services/api.js'
import { createRealService } from '../src/services/real.js'

const data = value => ({ data: value })
const summary = { resultId: 'r1', studentId: 's1', studentName: 'Student One', quizId: 'q1', quizTitle: 'Lecture — Regular Quiz', kind: 'regular', score: 0, total: 1, percentage: 0, submittedAt: '2026-12-03T15:00:00.000Z' }
const question = { snapshotQuestionId: 'question1', prompt: 'Prompt', options: [{ optionId: 'a', text: 'First' }, { optionId: 'b', text: 'Second' }], chosenOptionId: 'b', correctOptionId: 'a', correct: false, topicIds: ['t1'], explanation: 'Reason' }
const page = (items = [summary], nextCursor = null) => ({ data: { items }, page: { nextCursor } })
const detail = () => data({ ...summary, questions: [question] })
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b }); return { promise, resolve, reject } }
function fixture(role = 'Teacher') {
  let who = 'A'; const calls = []
  const api = { me: async () => data({ user: who ? { userId: who, role } : null }), login: async name => { who = name }, logout: async () => { who = null }, courses: async () => data({ items: [{ courseId: 'c' }, { courseId: 'd' }] }), materials: async () => data({ items: [] }), topics: async () => data({ items: [] }), deadlines: async () => data({ items: [] }), quizzes: async () => data({ items: [] }), teacherResults: async (course, query) => { calls.push([course, query]); return page([summary], 'next') }, teacherResult: async (course, id) => { calls.push([course, id]); return detail() } }
  return { api, calls, svc: createRealService(api) }
}
test('M5-008 API uses encoded course/result IDs, query parameters and session credentials', async () => {
  const seen = []; const api = createApiClient({ fetchImpl: async (url, options) => { seen.push([url, options]); return new Response(JSON.stringify(page()), { status: 200 }) } })
  await api.teacherResults('course / 1', { limit: 50, cursor: 'a+b', kind: 'regular', studentId: 's/1' }); await api.teacherResult('course / 1', 'r/1')
  const [url, opts] = seen[0]; const parsed = new URL(url, 'http://localhost'); assert.equal(parsed.pathname, '/api/courses/course%20%2F%201/results'); assert.deepEqual(Object.fromEntries(parsed.searchParams), { cursor: 'a+b', limit: '50', studentId: 's/1', kind: 'regular' }); assert.equal(opts.credentials, 'include'); assert.equal(opts.method, 'GET'); assert.equal(seen[1][0], '/api/courses/course%20%2F%201/results/r%2F1')
})
test('M5-008 list is on demand, paged, separately projected and not in Student cache', async () => {
  const { svc, api, calls } = fixture(); await svc.bootstrap(); assert.deepEqual(calls, [])
  const result = await svc.teacherResults('c', { limit: 50 }); assert.equal(result.items[0].studentName, 'Student One'); assert.equal(result.items[0].total, 1); assert.equal(result.nextCursor, 'next'); assert.equal('questions' in result.items[0], false); assert.deepEqual(svc.results('c'), [])
  api.teacherResults = async (_course, query) => { assert.equal(query.cursor, 'next'); return page([]) }; assert.deepEqual(await svc.teacherResults('c', { cursor: result.nextCursor }), { items: [], nextCursor: null })
})
test('M5-009 detail maps frozen option IDs to correct answer text without touching Student results', async () => {
  const { svc } = fixture(); await svc.bootstrap(); const r = await svc.teacherResult('c', 'r1'); const row = r.rows[0]; assert.equal(row.options[row.selected], 'Second'); assert.equal(row.options[row.key], 'First'); assert.equal(row.correct, false); assert.equal(row.explanation, 'Reason'); assert.deepEqual(svc.results('c'), [])
})
test('M5-008/009 deny unauthorized local role/course and preserve server denial and malformed response errors', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); await assert.rejects(svc.teacherResults('foreign'), /access/); api.teacherResult = async () => { throw new ApiError('Unavailable', { status: 404 }) }; await assert.rejects(svc.teacherResult('c', 'r1'), e => e.status === 404)
  api.teacherResults = async () => data({ items: [] }); await assert.rejects(svc.teacherResults('c'), /Invalid result list/); api.teacherResult = async () => data({ ...summary, questions: [{ ...question, chosenOptionId: 'bad' }] }); await assert.rejects(svc.teacherResult('c', 'r1'), /Invalid question answer/)
  const student = fixture('Student'); await student.svc.bootstrap(); await assert.rejects(student.svc.teacherResults('c'), /Teacher access/); await assert.rejects(student.svc.teacherResult('c', 'r1'), /Teacher access/); assert.deepEqual(student.calls, [])
})
test('M5-008/009 delayed list success and detail failure are rejected after identity change', async () => {
  const { svc, api } = fixture(); await svc.bootstrap(); const listGate = deferred(), detailGate = deferred(); api.teacherResults = () => listGate.promise; api.teacherResult = () => detailGate.promise
  const a = assert.rejects(svc.teacherResults('c'), e => e.code === 'SESSION_CHANGED'); const b = assert.rejects(svc.teacherResult('c', 'r1'), e => e.code === 'SESSION_CHANGED' && !e.details)
  await svc.logout(); await svc.login('B', 'password'); listGate.resolve(page()); detailGate.reject(new ApiError('Old detail', { details: { private: true } })); await Promise.all([a,b]); assert.equal(svc.session().actor.id, 'B'); assert.deepEqual(svc.results('c'), [])
})

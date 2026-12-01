import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient, ApiError } from '../src/services/api.js'
import { createRealService } from '../src/services/real.js'

function json(status, body) { return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }) }

test('real API client uses credentials and session CSRF for state-changing requests', async () => {
  const seen = []; const responses = [json(200, { data: { csrfToken: 'csrf-1' } }), json(200, { data: { user: { userId: 'u1' }, csrfToken: 'csrf-2' } })]
  const api = createApiClient({ fetchImpl: async (url, options) => { seen.push({ url, options }); return responses.shift() } })
  await api.login('student@example.test', 'student-pass')
  assert.equal(seen[0].url, '/api/auth/csrf'); assert.equal(seen[0].options.credentials, 'include')
  assert.equal(seen[1].options.credentials, 'include'); assert.equal(seen[1].options.headers['X-CSRF-Token'], 'csrf-1'); assert.equal(seen[1].options.headers['Content-Type'], 'application/json')
})

test('real API client preserves multipart content type and exposes safe API errors', async () => {
  const seen = []; const form = new FormData(); form.append('file', new Blob(['lecture']), 'lecture.pdf'); const responses = [json(200, { data: { csrfToken: 'csrf-1' } }), json(403, { error: { code: 'CSRF_REJECTED', message: 'CSRF validation failed.' } })]; const api = createApiClient({ fetchImpl: async (url, options) => { seen.push({ url, options }); return responses.shift() } })
  await assert.rejects(api.uploadMaterial('course-1', new File(['x'], 'lecture.pdf', { type: 'application/pdf' }), ['topic-1'], 'op-1'), error => error instanceof ApiError && error.code === 'CSRF_REJECTED')
  assert.equal(seen[1].options.credentials, 'include'); assert.equal(seen[1].options.headers['Content-Type'], undefined); assert.ok(seen[1].options.body instanceof FormData); assert.equal(form instanceof FormData, true)
})

function serviceApi({ role = 'Student', quizzes = [], quizDetail = null, result = null } = {}) {
  const calls = []; const quiz = quizDetail || { quizId: 'quiz-1', courseId: 'course-1', materialId: 'material-1', items: [{ snapshotQuestionId: 'q-1', prompt: 'Prompt', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], topicIds: ['topic-1'] }], attempt: null }
  return { calls, me: async () => ({ data: { user: { userId: role === 'Teacher' ? 'teacher-1' : 'student-1', displayName: role, role, email: `${role.toLowerCase()}@example.test` } } }), courses: async () => ({ data: { items: [{ courseId: 'course-1', code: 'C1', name: 'Course One' }] } }), materials: async () => ({ data: { items: [] } }), deadlines: async () => ({ data: { items: [] } }), topics: async () => ({ data: { items: [{ topicId: 'topic-1', name: 'Topic' }] } }), quizzes: async () => { calls.push('quizzes'); return { data: { items: quizzes } } }, quiz: async () => ({ data: quiz }), result: async () => ({ data: result }), uploadMaterial: async (_course, _file, topicIds) => { calls.push({ topicIds }); return { data: { materialId: 'material-1', courseId: 'course-1', filename: 'lecture.pdf', byteSize: 3, topicIds, conversionStatus: 'notStarted' } } }, apiResult: null }
}

test('real service bootstrap settles and avoids Student-only Quiz calls for Teacher', async () => {
  const api = serviceApi({ role: 'Teacher' }); const service = createRealService(api); await service.bootstrap(); assert.equal(service.loading, false); assert.equal(service.session().actor.role, 'Teacher'); assert.equal(service.session().courses.length, 1); assert.equal(api.calls.includes('quizzes'), false); assert.deepEqual(service.materials('course-1'), [])
})

test('real service maps Quiz Attempt/Result context and sends loaded Topic IDs', async () => {
  const api = serviceApi({ quizzes: [{ quizId: 'quiz-1', courseId: 'course-1' }], quizDetail: { quizId: 'quiz-1', courseId: 'course-1', materialId: 'material-1', items: [{ snapshotQuestionId: 'q-1', prompt: 'Prompt', options: [{ optionId: 'a', text: 'A' }, { optionId: 'b', text: 'B' }], topicIds: ['topic-1'] }], attempt: { attemptId: 'attempt-1', state: 'submitted', revision: 1, answers: { 'q-1': 'a' }, resultId: 'result-1' } }, result: { resultId: 'result-1', quizId: 'quiz-1', attemptId: 'attempt-1', score: 1, total: 1, missedQuestionIds: ['q-1'], feedback: [{ snapshotQuestionId: 'q-1', chosenOptionId: 'a', correctOptionId: 'a', correct: true }] } }); const service = createRealService(api); await service.bootstrap(); const quiz = service.quiz('course-1', 'quiz-1'); assert.equal(quiz.questions[0].prompt, 'Prompt'); assert.equal(quiz.attempt.id, 'attempt-1'); const result = service.result('course-1', 'result-1'); assert.equal(result.quiz.title, 'Lecture quiz'); assert.equal(result.quiz.kind, 'Lecture'); assert.equal(result.rows[0].options[0], 'A'); assert.deepEqual(result.missed, ['topic-1']); assert.equal(result.missedLabel, 'Missed topics'); const uploaded = await service.upload('course-1', new File(['x'], 'lecture.pdf', { type: 'application/pdf' }), ['topic-1']); assert.equal(uploaded, 'material-1'); assert.deepEqual(api.calls.at(-1).topicIds, ['topic-1'])
})

test('real upload sends only the manually selected Topics and rejects empty or foreign selections (AL-01)', async () => {
  const api = serviceApi({ role: 'Teacher' })
  api.topics = async () => ({ data: { items: [{ topicId: 'topic-1', name: 'Intro' }, { topicId: 'topic-2', name: 'Testing' }] } })
  const service = createRealService(api); await service.bootstrap()
  assert.deepEqual(service.topics('course-1'), [{ id: 'topic-1', name: 'Intro' }, { id: 'topic-2', name: 'Testing' }])
  const file = () => new File(['x'], 'lecture.pdf', { type: 'application/pdf' })
  await assert.rejects(service.upload('course-1', file(), []), /at least one topic/)
  await assert.rejects(service.upload('course-1', file()), /at least one topic/)
  await assert.rejects(service.upload('course-1', file(), ['topic-other']), /does not belong/)
  assert.equal(api.calls.filter(call => call.topicIds).length, 0)
  await service.upload('course-1', file(), ['topic-2', 'topic-2'])
  assert.deepEqual(api.calls.at(-1).topicIds, ['topic-2'])
})

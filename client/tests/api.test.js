import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createApiClient, ApiError } from '../src/services/api.js'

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

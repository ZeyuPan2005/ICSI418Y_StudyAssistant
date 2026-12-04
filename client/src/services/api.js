export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.details = details }
}

export function createApiClient({ baseUrl = '', fetchImpl = fetch, app = null } = {}) {
  if (app !== null && !['student','teacher','admin'].includes(app)) throw new Error('Invalid application context.')
  function scopedHeaders(headers = {}) {
    const result = Object.fromEntries(Object.entries(headers).filter(([key]) => key.toLowerCase() !== 'x-study-app'))
    if (app !== null) result['X-Study-App'] = app
    return result
  }
  let csrfToken = null
  let epoch = 0
  let authBusy = false
  let csrfPending = null
  function assertEpoch(expected) {
    if (expected !== epoch) throw new ApiError('The session changed. Please retry in your current session.', { code: 'SESSION_CHANGED' })
  }
  async function initializeCsrf(expected) {
    if (!csrfPending) {
      const pending = (async () => {
        const response = await fetchImpl(`${baseUrl}/api/auth/csrf`, { credentials: 'include', headers: scopedHeaders() })
        if (!response.ok) throw new ApiError('Unable to initialize request protection.', { status: response.status, code: 'CSRF_BOOTSTRAP_FAILED' })
        const token = (await response.json()).data?.csrfToken
        assertEpoch(expected)
        if (!token) throw new ApiError('Unable to initialize request protection.', { code: 'CSRF_BOOTSTRAP_FAILED' })
        csrfToken = token
      })()
      csrfPending = pending
      // Clear only this flight; the cookie-setting response must settle before auth changes.
      pending.finally(() => { if (csrfPending === pending) csrfPending = null }).catch(() => {})
    }
    await csrfPending
    assertEpoch(expected)
  }
  async function performRequest(path, { method = 'GET', body, headers = {}, formData = false } = {}, expected = epoch) {
    assertEpoch(expected)
    try {
      const stateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method)
      if (stateChanging && !csrfToken) await initializeCsrf(expected)
      assertEpoch(expected)
      const requestHeaders = scopedHeaders(headers)
      const sentToken = csrfToken
      if (stateChanging && sentToken) requestHeaders['X-CSRF-Token'] = sentToken
      if (!formData && body !== undefined) requestHeaders['Content-Type'] = 'application/json'
      const response = await fetchImpl(`${baseUrl}${path}`, { method, credentials: 'include', headers: requestHeaders, body: formData ? body : body === undefined ? undefined : JSON.stringify(body) })
      let payload = null
      try { payload = await response.json() } catch { /* Empty 204 responses are valid. */ }
      assertEpoch(expected)
      if (response.status === 403 && payload?.error?.code === 'CSRF_REJECTED' && csrfToken === sentToken) csrfToken = null
      if (!response.ok) throw new ApiError(payload?.error?.message || `Request failed with status ${response.status}.`, { status: response.status, code: payload?.error?.code || 'API_ERROR', details: payload?.error?.details || null })
      return payload
    } catch (error) { assertEpoch(expected); throw error }
  }
  async function request(path, options) {
    if (authBusy) throw new ApiError('An authentication operation is already running.', { code: 'AUTH_BUSY' })
    return performRequest(path, options, epoch)
  }
  async function authenticate(path, body, login) {
    if (authBusy) throw new ApiError('An authentication operation is already running.', { code: 'AUTH_BUSY' })
    authBusy = true
    const expected = ++epoch
    try {
      if (csrfPending) { try { await csrfPending } catch { /* Retry protection under the new epoch. */ } }
      const value = await performRequest(path, { method: 'POST', body }, expected)
      csrfToken = login ? value?.data?.csrfToken || null : null
      return value
    } catch (error) { csrfToken = null; throw error }
    finally { authBusy = false }
  }
  return {
    request,
    async me() { return request('/api/auth/me') },
    async register(displayName, email, password) { return request('/api/auth/register', { method: 'POST', body: { displayName,email,password } }) },
    async login(email, password) { return authenticate('/api/auth/login', { email, password }, true) },
    async logout() { return authenticate('/api/auth/logout', undefined, false) },
    async courses() { return request('/api/courses') },
    async course(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}`) },
    async topics(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/topics`) },
    async fetchMaterialFile(courseId, materialId) {
      if (authBusy) throw new ApiError('An authentication operation is already running.', { code: 'AUTH_BUSY' })
      const expected = epoch
      try {
        const response = await fetchImpl(`${baseUrl}/api/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/file`, { credentials: 'include', headers: scopedHeaders(), cache: 'no-store' })
        assertEpoch(expected)
        if (!response.ok) throw new ApiError('The material file is unavailable.', { status: response.status, code: 'MATERIAL_FILE_UNAVAILABLE' })
        const blob = await response.blob(); assertEpoch(expected); return blob
      } catch (error) { assertEpoch(expected); throw error }
    },
    async materials(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials`) },
    async uploadMaterial(courseId, file, topicIds, operationId) { const form = new FormData(); form.append('file', file); form.append('topicIds', JSON.stringify(topicIds)); return request(`/api/courses/${encodeURIComponent(courseId)}/materials`, { method: 'POST', body: form, formData: true, headers: { 'Upload-Operation-Id': operationId } }) },
    async processMaterial(courseId, materialId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/process`, { method: 'POST', body: {} }) },
    async generateQuiz(courseId, materialId, operationId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/quizzes`, { method: 'POST', body: {}, headers: { 'Generation-Operation-Id': operationId } }) },
    async generatePractice(resultId, operationId) { return request(`/api/results/${encodeURIComponent(resultId)}/practice-quizzes`, { method: 'POST', body: {}, headers: { 'Generation-Operation-Id': operationId } }) },
    async quiz(quizId) { return request(`/api/quizzes/${encodeURIComponent(quizId)}`) },
    async quizzes() { return request('/api/me/quizzes') },
    async startAttempt(quizId) { return request(`/api/quizzes/${encodeURIComponent(quizId)}/attempts`, { method: 'POST', body: {} }) },
    async attempt(attemptId) { return request(`/api/attempts/${encodeURIComponent(attemptId)}`) },
    async saveDraft(attemptId, expectedRevision, answers) { return request(`/api/attempts/${encodeURIComponent(attemptId)}`, { method: 'PATCH', body: { expectedRevision, answers } }) },
    async submitAttempt(attemptId, expectedRevision, answers) { return request(`/api/attempts/${encodeURIComponent(attemptId)}/submit`, { method: 'POST', body: { expectedRevision, answers } }) },
    async result(resultId) { return request(`/api/results/${encodeURIComponent(resultId)}`) },
    async teacherResults(courseId, { cursor, limit, studentId, kind } = {}) { const query = new URLSearchParams(); for (const [key, value] of Object.entries({ cursor, limit, studentId, kind })) if (value !== undefined && value !== null) query.set(key, value); const suffix = query.toString(); return request(`/api/courses/${encodeURIComponent(courseId)}/results${suffix ? '?' + suffix : ''}`) },
    async teacherResult(courseId, resultId) { return request(`/api/courses/${encodeURIComponent(courseId)}/results/${encodeURIComponent(resultId)}`) },
    async deadlines(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines`) },
    async createDeadline(courseId, fields) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines`, { method: 'POST', body: fields }) },
    async updateDeadline(courseId, deadlineId, fields) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines/${encodeURIComponent(deadlineId)}`, { method: 'PATCH', body: fields }) },
    async deleteDeadline(courseId, deadlineId) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines/${encodeURIComponent(deadlineId)}`, { method: 'DELETE' }) },
  }
}

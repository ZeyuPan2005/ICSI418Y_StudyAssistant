export class ApiError extends Error {
  constructor(message, { status = 0, code = 'API_ERROR', details = null } = {}) { super(message); this.name = 'ApiError'; this.status = status; this.code = code; this.details = details }
}

export function createApiClient({ baseUrl = '', fetchImpl = fetch } = {}) {
  let csrfToken = null
  async function request(path, { method = 'GET', body, headers = {}, formData = false } = {}) {
    const stateChanging = !['GET', 'HEAD', 'OPTIONS'].includes(method)
    if (stateChanging && !csrfToken) {
      const csrf = await fetchImpl(`${baseUrl}/api/auth/csrf`, { credentials: 'include' })
      if (!csrf.ok) throw new ApiError('Unable to initialize request protection.', { status: csrf.status, code: 'CSRF_BOOTSTRAP_FAILED' })
      csrfToken = (await csrf.json()).data?.csrfToken
    }
    const requestHeaders = { ...headers }
    if (stateChanging && csrfToken) requestHeaders['X-CSRF-Token'] = csrfToken
    if (!formData && body !== undefined) requestHeaders['Content-Type'] = 'application/json'
    const response = await fetchImpl(`${baseUrl}${path}`, { method, credentials: 'include', headers: requestHeaders, body: formData ? body : body === undefined ? undefined : JSON.stringify(body) })
    let payload = null
    try { payload = await response.json() } catch { /* Empty 204 responses are valid. */ }
    if (response.status === 403 && payload?.error?.code === 'CSRF_REJECTED') csrfToken = null
    if (!response.ok) throw new ApiError(payload?.error?.message || `Request failed with status ${response.status}.`, { status: response.status, code: payload?.error?.code || 'API_ERROR', details: payload?.error?.details || null })
    return payload
  }
  return {
    request,
    async me() { return request('/api/auth/me') },
    async login(email, password) { const value = await request('/api/auth/login', { method: 'POST', body: { email, password } }); csrfToken = value.data?.csrfToken || csrfToken; return value },
    async logout() { const value = await request('/api/auth/logout', { method: 'POST' }); csrfToken = null; return value },
    async courses() { return request('/api/courses') },
    async course(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}`) },
    async topics(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/topics`) },
    async materials(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials`) },
    async uploadMaterial(courseId, file, topicIds, operationId) { const form = new FormData(); form.append('file', file); form.append('topicIds', JSON.stringify(topicIds)); return request(`/api/courses/${encodeURIComponent(courseId)}/materials`, { method: 'POST', body: form, formData: true, headers: { 'Upload-Operation-Id': operationId } }) },
    async processMaterial(courseId, materialId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/process`, { method: 'POST', body: {} }) },
    async generateQuiz(courseId, materialId, operationId) { return request(`/api/courses/${encodeURIComponent(courseId)}/materials/${encodeURIComponent(materialId)}/quizzes`, { method: 'POST', body: {}, headers: { 'Generation-Operation-Id': operationId } }) },
    async quiz(quizId) { return request(`/api/quizzes/${encodeURIComponent(quizId)}`) },
    async quizzes() { return request('/api/me/quizzes') },
    async startAttempt(quizId) { return request(`/api/quizzes/${encodeURIComponent(quizId)}/attempts`, { method: 'POST', body: {} }) },
    async attempt(attemptId) { return request(`/api/attempts/${encodeURIComponent(attemptId)}`) },
    async saveDraft(attemptId, expectedRevision, answers) { return request(`/api/attempts/${encodeURIComponent(attemptId)}`, { method: 'PATCH', body: { expectedRevision, answers } }) },
    async submitAttempt(attemptId, expectedRevision, answers) { return request(`/api/attempts/${encodeURIComponent(attemptId)}/submit`, { method: 'POST', body: { expectedRevision, answers } }) },
    async result(resultId) { return request(`/api/results/${encodeURIComponent(resultId)}`) },
    async deadlines(courseId) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines`) },
    async createDeadline(courseId, fields) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines`, { method: 'POST', body: fields }) },
    async updateDeadline(courseId, deadlineId, fields) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines/${encodeURIComponent(deadlineId)}`, { method: 'PATCH', body: fields }) },
    async deleteDeadline(courseId, deadlineId) { return request(`/api/courses/${encodeURIComponent(courseId)}/deadlines/${encodeURIComponent(deadlineId)}`, { method: 'DELETE' }) },
  }
}

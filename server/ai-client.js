const { randomUUID } = require('node:crypto');

class AIServiceError extends Error {
  constructor(code, message, status = 502, requestId = null) { super(message); this.code = code; this.status = status; this.requestId = requestId; }
}

function createAIClient({ baseUrl = process.env.AI_INTERNAL_BASE_URL || 'http://127.0.0.1:8001', sharedKey = process.env.AI_INTERNAL_SERVICE_KEY, timeoutMs = Number(process.env.AI_INTERNAL_TIMEOUT_MS || 190000), fetchImpl = globalThis.fetch } = {}) {
  if (typeof fetchImpl !== 'function') throw new Error('Fetch is unavailable');
  async function request(path, options = {}) {
    const requestId = options.requestId || randomUUID();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = { ...(options.headers || {}), 'X-Request-Id': requestId, 'X-Internal-Service-Key': sharedKey || '' };
      const response = await fetchImpl(new URL(path, baseUrl), { ...options, headers, signal: controller.signal });
      const text = await response.text();
      let body;
      try { body = text ? JSON.parse(text) : null; } catch { throw new AIServiceError('AI_INVALID_RESPONSE', 'AI service returned invalid JSON.', 502, requestId); }
      if (!response.ok) {
        const code = body?.error?.code || 'AI_SERVICE_ERROR';
        throw new AIServiceError(code, 'AI service request failed.', response.status === 504 ? 504 : response.status >= 500 ? 503 : response.status === 413 ? 413 : response.status === 415 ? 415 : response.status === 401 ? 503 : 422, requestId);
      }
      if (!body?.data || typeof body.data !== 'object') throw new AIServiceError('AI_INVALID_RESPONSE', 'AI service returned an invalid response.', 502, requestId);
      return { data: body.data, requestId: body.requestId || requestId };
    } catch (error) {
      if (error instanceof AIServiceError) throw error;
      if (error?.name === 'AbortError') throw new AIServiceError('AI_SERVICE_TIMEOUT', 'AI service timed out.', 504, requestId);
      throw new AIServiceError('AI_SERVICE_UNAVAILABLE', 'AI service is unavailable.', 503, requestId);
    } finally { clearTimeout(timer); }
  }
  return {
    convertMaterial: async ({ bytes, filename, mimeType, materialId, requestId }) => {
      const form = new FormData();
      form.append('file', new Blob([bytes], { type: mimeType }), filename);
      form.append('metadata', JSON.stringify({ materialId, filename, mimeType }));
      const result = await request('/internal/v1/convert', { method: 'POST', body: form, requestId });
      if (result.data.materialId !== materialId) throw new AIServiceError('AI_INVALID_RESPONSE', 'AI service returned a mismatched material.', 502, result.requestId);
      return result;
    },
    generateQuiz: async ({ materialId, courseId, topicIds, content, requestId }) => request('/internal/v1/generate-quiz', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ materialId, courseId, topicIds, questionCount: 10, content: { language:content.language, plainText:content.plainText, sections:content.sections, warnings:content.warnings || [] } }), requestId }),
    generatePracticeQuiz: async ({ materialId, courseId, topicIds, content, missedQuestions, excludedQuestions, requestId }) => {
      // Explicit projection: never send principal, result identity, grades or answers.
      const payload = { kind: 'practice', materialId, courseId, topicIds, questionCount: 10,
        content: { language: content.language, plainText: content.plainText, sections: content.sections.map(({sectionId,title,text}) => ({sectionId,title,text})), warnings: content.warnings || [] },
        missedQuestions: missedQuestions.map(({prompt,topicIds,sourceRefs}) => ({prompt,topicIds,sourceRefs:sourceRefs.map(({sectionId,quote}) => ({sectionId,quote}))})), excludedQuestions };
      return request('/internal/v1/generate-quiz', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload), requestId });
    },
    health: async ({ requestId } = {}) => request('/internal/health', { method: 'GET', requestId }),
  };
}
module.exports = { createAIClient, AIServiceError };

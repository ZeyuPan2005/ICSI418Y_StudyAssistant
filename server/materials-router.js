const express = require('express');
const multer = require('multer');
const { randomUUID } = require('node:crypto');
const { validateUpload } = require('./material-repository');
const mimeByFormat = { PDF: 'application/pdf', PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', MP3: 'audio/mpeg', WAV: 'audio/wav' };

function createMaterialsRouter({ repository, aiClient, authorizeCourse, topicsForCourse = () => [] }) {
  const router = express.Router({ mergeParams: true });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: Number(process.env.MATERIAL_MAX_BYTES || 25 * 1024 * 1024), files: 1, fields: 2 } });
  function actor(req, res, next) { const principal = req.user || req.app.locals.principalResolver?.(req); if (!principal) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } }); req.principal = principal; next(); }
  function courseAccess(req, res, next) { if (!authorizeCourse(req.principal, req.params.courseId)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course is unavailable.' } }); next(); }
  const safe = m => { const { filePath, storageKey, ...publicMaterial } = m; const materialId = m.materialId || m.id; return { ...publicMaterial, materialId, fileUrl: `/api/courses/${m.courseId}/materials/${materialId}/file` }; };
  router.use(actor, courseAccess);
  router.get('/topics', async (req, res, next) => { try { const items = repository.listTopics ? await repository.listTopics(req.params.courseId) : await topicsForCourse(req.params.courseId); res.json({ data: { items }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.get('/', async (req, res, next) => { try { res.json({ data: { items: (await repository.list(req.params.courseId)).map(safe) }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.post('/', upload.single('file'), async (req, res, next) => { try {
    const topicIds = JSON.parse(req.body.topicIds || '[]'); const operationId = req.get('Upload-Operation-Id') || randomUUID();
    validateUpload(req.file, topicIds);
    const existing = (await repository.list(req.params.courseId)).find(x => x.operationId === operationId && x.uploaderId === req.principal.userId); if (existing) return res.status(200).json({ data: safe(existing) });
    const material = await repository.put({ courseId: req.params.courseId, uploaderId: req.principal.userId, file: req.file, topicIds, operationId });
    res.status(201).json({ data: safe(material) });
  } catch (error) { if (error instanceof SyntaxError) return res.status(422).json({ error: { code: 'INVALID_TOPIC_SELECTION', message: 'Topic selection must be valid JSON.' } }); next(error); } });

  router.post('/:materialId/quizzes', async (req, res, next) => { try {
    const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } });
    if (m.conversionStatus !== 'ready' || !m.convertedContent) return res.status(409).json({ error: { code: 'MATERIAL_NOT_READY', message: 'Material conversion is not ready.' } });
    const materialId = m.materialId || m.id; const generationOperationId = req.get('Generation-Operation-Id') || randomUUID(); const existing = repository.findQuizForOperation && await repository.findQuizForOperation(req.principal.userId, generationOperationId, req.params.courseId, materialId); if (existing) return res.status(200).json({ data: { ...existing, quizId: existing.quizId || existing.id, items: existing.items.map(({ correctOptionId, explanation, ...safeItem }) => safeItem) } }); const result = await aiClient.generateQuiz({ materialId, courseId: m.courseId, topicIds: m.topicIds, content: m.convertedContent });
    const questions = result.data.questions; validateQuiz(questions, m.topicIds, m.convertedContent.sections);
    const quizId = randomUUID(); const privateQuiz = { id: quizId, quizId, studentId: req.principal.userId, courseId: m.courseId, materialId, kind: 'regular', questionCount: 10, generationOperationId, createdAt: new Date().toISOString(), items: questions.map((q, index) => ({ snapshotQuestionId: `q-${index + 1}`, prompt: q.prompt, options: q.options, correctOptionId: q.correctOptionId, explanation: q.explanation, topicIds: q.topicIds, sourceRefs: q.sourceRefs })) };
    const stored = await repository.createQuiz(privateQuiz); const publicQuiz = { ...stored, quizId: stored.quizId || stored.id, items: stored.items.map(({ correctOptionId, explanation, ...safeItem }) => safeItem) }; res.status(201).json({ data: publicQuiz });
  } catch (e) { next(e); } });
  router.get('/:materialId', async (req, res, next) => { try { const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } }); res.json({ data: safe(m) }); } catch (e) { next(e); } });
  router.get('/:materialId/file', async (req, res, next) => { try { const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } }); res.type(m.format.toLowerCase()).send(await repository.readFile(m)); } catch (e) { next(e); } });
  router.post('/:materialId/process', async (req, res, next) => { let m; let processingStarted = false; try { m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } }); const materialId = m.materialId || m.id; if (repository.setConversionState) { m = await repository.setConversionState(materialId, 'notStarted', { conversionStatus: 'processing' }); if (!m) return res.status(409).json({ error: { code: 'CONVERSION_CONFLICT', message: 'Material conversion is already running or no longer retryable.' } }); processingStarted = true; } else { m.conversionStatus = 'processing'; processingStarted = true; } const result = await aiClient.convertMaterial({ bytes: await repository.readFile(m), filename: m.filename, mimeType: mimeByFormat[m.format] || 'application/octet-stream', materialId }); if (repository.storeConvertedContent) m = await repository.storeConvertedContent({ materialId, ...result.data }); else { m.conversionStatus = 'ready'; m.convertedContent = result.data; } if (repository.setConversionState) { m = await repository.setConversionState(materialId, 'processing', { conversionStatus: 'ready' }); if (!m) return res.status(409).json({ error: { code: 'CONVERSION_CONFLICT', message: 'Material conversion state changed before completion.' } }); } res.json({ data: safe(m) }); } catch (e) { if (m && processingStarted && repository.setConversionState) await repository.setConversionState(m.materialId || m.id, 'processing', { conversionStatus: 'failed' }); else if (m && processingStarted) m.conversionStatus = 'failed'; next(e); } });
  return router;
}
function validateQuiz(questions, selectedTopicIds, sections) {
  if (!Array.isArray(questions) || questions.length !== 10) throw Object.assign(new Error('Quiz generation must return exactly ten questions.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
  const sectionIds = new Set(sections.map(s => s.sectionId)); const signatures = new Set();
  for (const q of questions) {
    if (!q || typeof q.prompt !== 'string' || !q.prompt.trim() || !Array.isArray(q.options) || q.options.length < 2) throw Object.assign(new Error('Quiz candidate is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    const ids = q.options.map(o => o.optionId); if (ids.includes(undefined) || new Set(ids).size !== ids.length || !ids.includes(q.correctOptionId)) throw Object.assign(new Error('Quiz answer key is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    if (!Array.isArray(q.topicIds) || q.topicIds.some(id => !selectedTopicIds.includes(id))) throw Object.assign(new Error('Quiz topic association is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    if (!Array.isArray(q.sourceRefs) || q.sourceRefs.some(ref => !sectionIds.has(ref.sectionId))) throw Object.assign(new Error('Quiz source reference is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    const signature = `${q.prompt.trim()}\0${ids.join(',')}`; if (signatures.has(signature)) throw Object.assign(new Error('Quiz contains duplicate questions.'), { code: 'INVALID_AI_OUTPUT', status: 422 }); signatures.add(signature);
  }
}
module.exports = { createMaterialsRouter };

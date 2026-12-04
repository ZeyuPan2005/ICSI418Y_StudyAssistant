const { claimFields, claimable, contentFor, failureCode, leaseMs, conflict } = require('./conversion-state');
const express = require('express');
const multer = require('multer');
const { randomUUID } = require('node:crypto');
const { validateUpload } = require('./material-repository');
const { validateQuizCandidates } = require('./quiz-validation');
const mimeByFormat = { PDF: 'application/pdf', PPTX: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', MP3: 'audio/mpeg', WAV: 'audio/wav' };

function createMaterialsRouter({ repository, aiClient, authorizeCourse, topicsForCourse = () => [], topicRepository = null, quizService = null, recheckCourse = async () => true }) {
  const router = express.Router({ mergeParams: true });
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: Number(process.env.MATERIAL_MAX_BYTES || 25 * 1024 * 1024), files: 1, fields: 2 } });
  function actor(req, res, next) { const principal = req.user || req.app.locals.principalResolver?.(req); if (!principal) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } }); if (!['Student','Teacher'].includes(principal.role)) return res.status(403).json({error:{code:'FORBIDDEN',message:'Learning access requires Student or Teacher.'}}); req.principal = principal; next(); }
  function courseAccess(req, res, next) { if (!authorizeCourse(req.principal, req.params.courseId)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Course is unavailable.' } }); next(); }
  async function availableTopics(courseId) { if (topicRepository?.listTopics) return topicRepository.listTopics(courseId); if (repository.listTopics) return repository.listTopics(courseId); return topicsForCourse(courseId); }
  async function validateTopicSelection(courseId, topicIds) {
    if (!Array.isArray(topicIds) || topicIds.length === 0 || topicIds.some(topicId => typeof topicId !== 'string' || !topicId.trim()) || new Set(topicIds).size !== topicIds.length) throw Object.assign(new Error('Select one or more valid Course Topics.'), { code: 'INVALID_TOPIC_SELECTION', status: 422 });
    const topics = await availableTopics(courseId); const valid = new Set(topics.filter(topic => topic.state === 'active').map(topic => topic.topicId || topic.id)); const invalid = topicIds.filter(topicId => !valid.has(topicId));
    if (invalid.length) throw Object.assign(new Error('One or more selected Topics are unavailable in this Course.'), { code: 'INVALID_TOPIC_SELECTION', status: 422, details: { invalidTopicIds: invalid } });
    return topicIds;
  }
  const safe = m => { const { filePath, storageKey, processingAttemptId, processingStartedAt, processingLeaseUntil, _id, convertedContent, ...publicMaterial } = m; if (m.conversionStatus === 'ready' && convertedContent) publicMaterial.convertedContent = contentFor(m.materialId || m.id, convertedContent); publicMaterial.canRetryConversion = claimable(m, Date.now()); const materialId = m.materialId || m.id; return { ...publicMaterial, materialId, fileUrl: `/api/courses/${m.courseId}/materials/${materialId}/file` }; };
  router.use(actor, courseAccess);
  router.get('/topics', async (req, res, next) => { try { const items = await availableTopics(req.params.courseId); res.json({ data: { items }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.get('/', async (req, res, next) => { try { res.json({ data: { items: (await repository.list(req.params.courseId)).map(safe) }, page: { nextCursor: null } }); } catch (e) { next(e); } });
  router.post('/', upload.single('file'), async (req, res, next) => { try {
    const topicIds = JSON.parse(req.body.topicIds || '[]'); const operationId = req.get('Upload-Operation-Id') || randomUUID();
    validateUpload(req.file, topicIds); await validateTopicSelection(req.params.courseId, topicIds);
    const existing = (await repository.list(req.params.courseId)).find(x => x.operationId === operationId && x.uploaderId === req.principal.userId); if (existing) return res.status(200).json({ data: safe(existing) });
    const material = await repository.put({ courseId: req.params.courseId, uploaderId: req.principal.userId, file: req.file, topicIds, operationId });
    res.status(201).json({ data: safe(material) });
  } catch (error) { if (error instanceof SyntaxError) return res.status(422).json({ error: { code: 'INVALID_TOPIC_SELECTION', message: 'Topic selection must be valid JSON.' } }); next(error); } });

  router.post('/:materialId/quizzes', async (req, res, next) => { try {
    if (req.principal.role !== 'Student') return res.status(403).json({error:{code:'FORBIDDEN',message:'Student access is required.'}});
    const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } });
    if (m.conversionStatus !== 'ready' || !m.convertedContent) return res.status(409).json({ error: { code: 'MATERIAL_NOT_READY', message: 'Material conversion is not ready.' } });
    const materialId = m.materialId || m.id; const generationOperationId = req.get('Generation-Operation-Id') || randomUUID();
    if (quizService) { const generated = await quizService.generateQuiz({ principal: req.principal, material: m, generationOperationId }); return res.status(generated.created ? 201 : 200).json({ data: generated.quiz }); }
    const existing = repository.findQuizForOperation && await repository.findQuizForOperation(req.principal.userId, generationOperationId, req.params.courseId, materialId); if (existing) return res.status(200).json({ data: { ...existing, quizId: existing.quizId || existing.id, items: existing.items.map(({ correctOptionId, explanation, ...safeItem }) => safeItem) } }); const result = await aiClient.generateQuiz({ materialId, courseId: m.courseId, topicIds: m.topicIds, content: m.convertedContent });
    const questions = result.data.questions; validateQuizCandidates(questions, m.topicIds, m.convertedContent.sections);
    const quizId = randomUUID(); const privateQuiz = { id: quizId, quizId, studentId: req.principal.userId, courseId: m.courseId, materialId, kind: 'regular', questionCount: 10, generationOperationId, createdAt: new Date().toISOString(), items: questions.map((q, index) => ({ snapshotQuestionId: `q-${index + 1}`, prompt: q.prompt, options: q.options, correctOptionId: q.correctOptionId, explanation: q.explanation, topicIds: q.topicIds, sourceRefs: q.sourceRefs })) };
    const stored = await repository.createQuiz(privateQuiz); const publicQuiz = { ...stored, quizId: stored.quizId || stored.id, items: stored.items.map(({ correctOptionId, explanation, ...safeItem }) => safeItem) }; res.status(201).json({ data: publicQuiz });
  } catch (e) { next(e); } });
  router.get('/:materialId', async (req, res, next) => { try { const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } }); res.json({ data: safe(m) }); } catch (e) { next(e); } });
  router.get('/:materialId/file', async (req, res, next) => { try { const m = await repository.get(req.params.materialId); if (!m || m.courseId !== req.params.courseId) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Material is unavailable.' } }); res.set('Cache-Control','no-store').set('X-Content-Type-Options','nosniff').type(mimeByFormat[m.format] || 'application/octet-stream').send(await repository.readFile(m)); } catch (e) { next(e); } });
  router.post('/:materialId/process', async (req, res, next) => {
    let id, token;
    try {
      const original=await repository.get(req.params.materialId);
      if(!original || original.courseId!==req.params.courseId)return res.status(404).json({error:{code:'NOT_FOUND',message:'Material is unavailable.'}});
      if(original.conversionStatus==='ready' && original.convertedContent)return res.json({data:safe(original)});
      id=original.materialId||original.id;const now=Date.now();const fields=claimFields(now,leaseMs());
      const m=await repository.claimConversion(id,now,fields);if(!m)throw conflict();token=fields.processingAttemptId;
      const result=await aiClient.convertMaterial({bytes:await repository.readFile(m),filename:m.filename,mimeType:mimeByFormat[m.format]||'application/octet-stream',materialId:id});
      if(!await recheckCourse(req,req.params.courseId))throw Object.assign(new Error('Course is unavailable.'),{code:'NOT_FOUND',status:404});
      const content=contentFor(id,result.data);const ready=await repository.publishConversion(id,token,Date.now(),content);if(!ready)throw conflict();
      res.json({data:safe(ready)});
    } catch(e) {
      if(token) {try {await repository.failConversion(id,token,Date.now(),failureCode(e));}catch { /* Preserve original failure; lease permits later recovery. */ }}
      next(e);
    }
  });
  return router;
}
module.exports = { createMaterialsRouter };

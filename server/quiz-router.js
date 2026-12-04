const express = require('express');

function createQuizRouter({ service }) {
  const router = express.Router();
  const authenticated = (req, res, next) => req.user ? next() : res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });
  const run = handler => (req, res, next) => Promise.resolve(handler(req, res)).then(body => res.json(body)).catch(next);
  router.get('/quizzes/:quizId', authenticated, run(async req => ({ data: await service.getQuiz(req.params.quizId, req.user) })));
  router.get('/me/quizzes', authenticated, run(async req => ({ data: await service.listQuizzes(req.user), page: { nextCursor: null } })));
  router.post('/quizzes/:quizId/attempts', authenticated, run(async req => ({ data: await service.startAttempt(req.params.quizId, req.user) })));
  router.get('/attempts/:attemptId', authenticated, run(async req => ({ data: await service.getAttempt(req.params.attemptId, req.user) })));
  const save = run(async req => { const expectedRevision = Number(req.body?.expectedRevision); if (!Number.isInteger(expectedRevision) || expectedRevision < 0) { const error = new Error('expectedRevision must be a non-negative integer.'); error.code = 'INVALID_REQUEST'; error.status = 400; throw error; } return { data: await service.saveDraft(req.params.attemptId, req.user, expectedRevision, req.body?.answers) }; });
  router.patch('/attempts/:attemptId', authenticated, save);
  router.put('/attempts/:attemptId/draft', authenticated, save);
  router.post('/attempts/:attemptId/submit', authenticated, run(async req => { const expectedRevision = Number(req.body?.expectedRevision); if (!Number.isInteger(expectedRevision) || expectedRevision < 0) { const error = new Error('expectedRevision must be a non-negative integer.'); error.code = 'INVALID_REQUEST'; error.status = 400; throw error; } const outcome = await service.submit(req.params.attemptId, req.user, expectedRevision, req.body?.answers); return { data: outcome.result, attempt: outcome.attempt }; }));
  router.post('/results/:resultId/practice-quizzes', authenticated, run(async (req, res) => {
    if (!req.body || Array.isArray(req.body) || typeof req.body !== 'object' || Object.keys(req.body).length) throw Object.assign(new Error('Expected an empty JSON object.'), { code:'INVALID_REQUEST', status:400 });
    const outcome = await service.generatePractice({ principal:req.user, resultId:req.params.resultId, generationOperationId:req.get('Generation-Operation-Id') });
    res.status(outcome.created ? 201 : 200).set('Cache-Control','no-store'); return { data:outcome.data };
  }));
  router.get('/results/:resultId', authenticated, run(async req => ({ data: await service.getResult(req.params.resultId, req.user) })));
  return router;
}

module.exports = { createQuizRouter };

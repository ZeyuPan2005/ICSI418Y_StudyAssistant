const express = require('express');

function createTeacherResultRouter({ service }) {
  const router = express.Router();
  // Use the principal resolved by the existing cookie/session middleware only.
  // The service owns all role, membership, query and integrity checks.
  const run = handler => async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    try { res.json(await handler(req)); } catch (error) { next(error); }
  };
  router.get('/courses/:courseId/results', run(req => service.listResults(req.params.courseId, req.user, req.query)));
  router.get('/courses/:courseId/results/:resultId', run(req => service.getResult(req.params.courseId, req.params.resultId, req.user)));
  return router;
}

module.exports = { createTeacherResultRouter };

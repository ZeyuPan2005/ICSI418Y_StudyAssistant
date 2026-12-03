const { domainError } = require('./quiz-service');
const { projectSummary } = require('./database/submitted-results-query');

const text = value => typeof value === 'string' && value.trim().length > 0;
const identifier = value => text(value) && value.length <= 256;
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const invalid = () => domainError('Invalid result review query.', 'INVALID_REQUEST', 400);
const unavailable = () => domainError('Course or result is unavailable.', 'NOT_FOUND', 404);
const integrity = () => domainError('Submitted-result records are inconsistent.', 'RESULT_INTEGRITY_ERROR', 500);
const forbidden = () => domainError('Teacher access is required.', 'FORBIDDEN', 403);
const unauthenticated = () => domainError('Authentication required.', 'UNAUTHENTICATED', 401);

function encodeCursor(scope, position) {
  return Buffer.from(JSON.stringify({ v: 1, ...scope, ...position })).toString('base64url');
}
function decodeCursor(cursor, scope) {
  if (typeof cursor !== 'string' || cursor.length > 4096 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw invalid();
  try {
    const bytes = Buffer.from(cursor, 'base64url');
    if (bytes.toString('base64url') !== cursor) throw invalid();
    const value = JSON.parse(bytes.toString('utf8'));
    if (!value || value.v !== 1 || value.courseId !== scope.courseId || value.studentId !== scope.studentId || value.kind !== scope.kind || !iso(value.submittedAt) || !identifier(value.id)) throw invalid();
    return { submittedAt: value.submittedAt, id: value.id };
  } catch { throw invalid(); }
}
function parseQuery(courseId, query) {
  if (!identifier(courseId) || !query || typeof query !== 'object' || Array.isArray(query) || Object.keys(query).some(key => !['limit', 'cursor', 'studentId', 'kind'].includes(key))) throw invalid();
  const { limit: raw = 50, cursor, studentId, kind } = query;
  const limit = typeof raw === 'string' && /^[1-9]\d{0,2}$/.test(raw) ? Number(raw) : raw;
  if (!Number.isInteger(limit) || limit < 1 || limit > 100 || (studentId !== undefined && !identifier(studentId)) || (kind !== undefined && !['regular', 'practice'].includes(kind))) throw invalid();
  const scope = { courseId, studentId: studentId ?? null, kind: kind ?? null };
  return { scope, repositoryQuery: { limit, studentId, kind, after: cursor === undefined ? null : decodeCursor(cursor, scope) } };
}
function checkedSummary(...args) {
  try { return projectSummary(...args); } catch (error) { if (error.code === 'RESULT_INTEGRITY_ERROR') throw integrity(); throw error; }
}

function frozenQuestions(quiz, attempt, result) {
  if (!Array.isArray(quiz.items) || quiz.items.length !== result.total || !Array.isArray(result.feedback) || result.feedback.length !== result.total || !attempt.answers || typeof attempt.answers !== 'object' || Array.isArray(attempt.answers) || Object.keys(attempt.answers).length !== result.total) throw integrity();
  const feedback = new Map();
  for (const row of result.feedback) {
    if (!row || !identifier(row.snapshotQuestionId) || feedback.has(row.snapshotQuestionId)) throw integrity();
    feedback.set(row.snapshotQuestionId, row);
  }
  const seen = new Set();
  const questions = quiz.items.map(item => {
    if (!item || !identifier(item.snapshotQuestionId) || seen.has(item.snapshotQuestionId) || !text(item.prompt) || !Array.isArray(item.options) || item.options.length < 2 || !Array.isArray(item.topicIds) || !item.topicIds.every(identifier)) throw integrity();
    const id = item.snapshotQuestionId; seen.add(id);
    const options = item.options.map(option => {
      if (!option || !identifier(option.optionId) || !text(option.text)) throw integrity();
      return { optionId: option.optionId, text: option.text };
    });
    const optionIds = new Set(options.map(option => option.optionId));
    const row = feedback.get(id);
    if (optionIds.size !== options.length || !row || !Object.hasOwn(attempt.answers, id) || !optionIds.has(row.chosenOptionId) || !optionIds.has(row.correctOptionId) || row.chosenOptionId !== attempt.answers[id] || row.correctOptionId !== item.correctOptionId || row.correct !== (row.chosenOptionId === row.correctOptionId)) throw integrity();
    if (item.explanation !== undefined && item.explanation !== null && typeof item.explanation !== 'string') throw integrity();
    return { snapshotQuestionId: id, prompt: item.prompt, options, chosenOptionId: row.chosenOptionId, correctOptionId: row.correctOptionId, correct: row.correct, topicIds: [...item.topicIds], ...(text(item.explanation) ? { explanation: item.explanation } : {}) };
  });
  const missed = questions.filter(row => !row.correct).map(row => row.snapshotQuestionId);
  if (questions.length - missed.length !== result.score || !Array.isArray(result.missedQuestionIds) || result.missedQuestionIds.length !== missed.length || new Set(result.missedQuestionIds).size !== missed.length || !missed.every(id => result.missedQuestionIds.includes(id))) throw integrity();
  return questions;
}

function createTeacherResultService({ repositories: repo }) {
  if (!repo) throw new Error('Teacher result service requires repositories.');
  async function authorize(courseId, principal) {
    if (!principal || !identifier(principal.userId)) throw unauthenticated();
    if (principal.role !== 'Teacher') throw forbidden();
    if (!identifier(courseId)) throw unavailable();
    const user = await repo.findUserById(principal.userId);
    if (!user || user.id !== principal.userId || user.accountState !== 'active') throw unauthenticated();
    if (user.role !== 'Teacher') throw forbidden();
    const [course, membership] = await Promise.all([repo.findCourse(courseId), repo.findCourseMembership(user.id, courseId)]);
    if (!course || course.id !== courseId || course.state !== 'active' || !membership || membership.state !== 'active' || membership.userId !== user.id || membership.courseId !== courseId) throw unavailable();
  }
  async function listResults(courseId, principal, query = {}) {
    await authorize(courseId, principal);
    const { scope, repositoryQuery } = parseQuery(courseId, query);
    let page;
    try { page = await repo.listSubmittedResultsByCourse(courseId, repositoryQuery); }
    catch (error) { if (error.code === 'INVALID_RESULT_QUERY') throw invalid(); if (error.code === 'RESULT_INTEGRITY_ERROR') throw integrity(); throw error; }
    await authorize(courseId, principal);
    return { data: { items: page.items }, page: { nextCursor: page.nextPosition ? encodeCursor(scope, page.nextPosition) : null } };
  }
  async function getResult(courseId, resultId, principal) {
    await authorize(courseId, principal);
    if (!identifier(resultId)) throw unavailable();
    const result = await repo.getResultById(resultId);
    if (!result || result.id !== resultId || result.courseId !== courseId) throw unavailable();
    if (![result.quizId, result.attemptId, result.studentId].every(identifier)) throw integrity();
    const [quiz, attempt, student] = await Promise.all([repo.getQuiz(result.quizId), repo.getAttempt(result.attemptId), repo.findUserById(result.studentId)]);
    if (!quiz || !identifier(quiz.materialId)) throw integrity();
    const material = await repo.getMaterial(quiz.materialId);
    const summary = checkedSummary(result, quiz, attempt, student, material, courseId);
    const questions = frozenQuestions(quiz, attempt, result);
    if (quiz.sourceResultId !== undefined && quiz.sourceResultId !== null && !identifier(quiz.sourceResultId)) throw integrity();
    const detail = { ...summary, attemptId: attempt.id, materialId: material.id, ...(quiz.sourceResultId ? { sourceResultId: quiz.sourceResultId } : {}), questions };
    await authorize(courseId, principal);
    return { data: detail };
  }
  return { listResults, getResult };
}
module.exports = { createTeacherResultService };

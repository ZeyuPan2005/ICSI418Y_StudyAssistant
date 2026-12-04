const { randomUUID, createHash } = require('node:crypto');
const { validateQuizCandidates } = require('./quiz-validation');
const { createPracticeSourceReader } = require('./practice-source');
const { validatePracticeCandidates } = require('./practice-candidate-validation');

function domainError(message, code, status = 400, details) { const error = Object.assign(new Error(message), { code, status }); if (details) error.details = details; return error; }
function quizIdOf(quiz) { return quiz?.quizId || quiz?.id; }
function attemptIdOf(attempt) { return attempt?.attemptId || attempt?.id; }
function resultIdOf(result) { return result?.resultId || result?.id; }
function publicQuiz(quiz, attempt) {
  if (!quiz) return null;
  return { quizId: quizIdOf(quiz), courseId: quiz.courseId, materialId: quiz.materialId, kind: quiz.kind || 'regular', ...(quiz.kind === 'practice' ? { sourceResultId: quiz.sourceResultId, selectedTopicIds: quiz.selectedTopicIds } : {}), questionCount: quiz.questionCount || quiz.items?.length || 0, contentSource: quiz.contentSource || 'ai-material', items: (quiz.items || []).map(({ correctOptionId, explanation, ...item }) => item), attemptId: attempt ? attemptIdOf(attempt) : null, attempt: attempt ? publicAttempt(attempt) : null };
}
function publicAttempt(attempt) { return { attemptId: attemptIdOf(attempt), quizId: attempt.quizId, state: attempt.state, revision: attempt.revision, answers: { ...(attempt.answers || {}) }, resultId: attempt.resultId || null, ...(attempt.submittedAt ? { submittedAt: attempt.submittedAt } : {}) }; }
function publicResult(result) { return { resultId: resultIdOf(result), quizId: result.quizId, attemptId: result.attemptId, score: result.score, total: result.total, percentage: result.percentage, submittedAt: result.submittedAt, missedQuestionIds: result.missedQuestionIds || [], feedback: (result.feedback || []).map(item => ({ snapshotQuestionId: item.snapshotQuestionId, chosenOptionId: item.chosenOptionId ?? null, correctOptionId: item.correctOptionId, correct: item.correct })) }; }

function createQuizService({ repositories, aiClient }) {
  if (!repositories) throw new Error('Quiz service requires repositories.');
  async function privateQuiz(quizId, principal) {
    const quiz = repositories.getQuiz ? await repositories.getQuiz(quizId) : null;
    if (!quiz || quiz.studentId !== principal.userId) throw domainError('Quiz is unavailable.', 'NOT_FOUND', 404);
    if (!principal.courses?.includes(quiz.courseId)) throw domainError('Quiz is unavailable.', 'NOT_FOUND', 404);
    return quiz;
  }
  function requireStudent(principal) { if (!principal || principal.role !== 'Student') throw domainError('Student access is required.', 'FORBIDDEN', 403); }
  function answerMap(value, questions, { allowIncomplete = true } = {}) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw domainError('Answers must be an object.', 'INVALID_REQUEST', 400);
    const byId = new Map(questions.map(question => [question.snapshotQuestionId, question])); const normalized = {};
    for (const [questionId, optionId] of Object.entries(value)) {
      const question = byId.get(questionId); if (!question) throw domainError(`Unknown question: ${questionId}.`, 'INVALID_ANSWER', 422);
      if (optionId === null || optionId === '') continue;
      if (typeof optionId !== 'string' || !question.options.some(option => option.optionId === optionId)) throw domainError(`Invalid option for ${questionId}.`, 'INVALID_ANSWER', 422);
      normalized[questionId] = optionId;
    }
    if (!allowIncomplete) { const unanswered = questions.map(question => question.snapshotQuestionId).filter(id => !normalized[id]); if (unanswered.length) throw domainError('All questions must be answered before submission.', 'INCOMPLETE_ATTEMPT', 422, { unanswered }); }
    return normalized;
  }
  const preparePracticeSource = createPracticeSourceReader(repositories);
  const conflict = () => domainError('Generation operation belongs to another Quiz resource.', 'GENERATION_OPERATION_CONFLICT', 409);
  const inFlight = new Map();
  async function generatePractice({ principal, resultId, generationOperationId }) {
    if (typeof generationOperationId !== 'string' || !generationOperationId.trim() || generationOperationId !== generationOperationId.trim() || generationOperationId.length > 128) throw domainError('Generation-Operation-Id is required (maximum 128 characters).', 'INVALID_REQUEST', 400);
    const context = await preparePracticeSource(resultId, principal);
    const existing = await repositories.findQuizForOperation(principal.userId, generationOperationId);
    if (!context.practiceNeeded) { if (existing) throw conflict(); return { created: false, data: context }; }
    const fingerprint = createHash('sha256').update(JSON.stringify(['practice', context.studentId, context.courseId, context.materialId, context.sourceResultId, 10])).digest('hex');
    const matches = q => q.kind === 'practice' && q.sourceResultId === resultId && q.courseId === context.courseId && q.materialId === context.materialId && (!q.generationFingerprint || q.generationFingerprint === fingerprint);
    const replay = async q => { if (!matches(q)) throw conflict(); await preparePracticeSource(resultId, principal); return { created: false, data: { practiceNeeded: true, quiz: publicQuiz(q, await repositories.getAttemptByQuiz(quizIdOf(q), principal.userId)) } }; };
    if (existing) return replay(existing);
    const key = JSON.stringify([principal.userId, generationOperationId]);
    if (inFlight.has(key)) { await inFlight.get(key); const winner = await repositories.findQuizForOperation(principal.userId, generationOperationId); if (!winner) throw conflict(); return replay(winner); }
    if (inFlight.size >= 4) throw domainError('Practice generation is busy. Retry later.', 'AI_BUSY', 503);
    const work = (async () => {
      const response = await aiClient.generatePracticeQuiz(context);
      const questions = validatePracticeCandidates(response?.data?.questions, context);
      const current = await preparePracticeSource(resultId, principal);
      if (JSON.stringify(current) !== JSON.stringify(context)) throw domainError('Practice source changed. Retry generation.', 'PRACTICE_SOURCE_CHANGED', 409);
      const id = randomUUID(); const snapshot = { id, quizId:id, studentId:context.studentId, courseId:context.courseId, materialId:context.materialId, kind:'practice', sourceResultId:resultId, selectedTopicIds:context.topicIds, generationFingerprint:fingerprint, generationOperationId, questionCount:10, contentSource:'ai-material', createdAt:new Date().toISOString(), items:questions.map((q,i)=>({...q,snapshotQuestionId:`q-${i+1}`})) };
      try { await repositories.createQuizSnapshot(snapshot); } catch (error) { if (error?.code !== 11000) throw error; const winner = await repositories.findQuizForOperation(principal.userId,generationOperationId); if (!winner) throw conflict(); return replay(winner); }
      return { created:true, data:{practiceNeeded:true,quiz:publicQuiz(snapshot)} };
    })();
    inFlight.set(key, work);
    try { return await work; } finally { inFlight.delete(key); }
  }
  async function generateQuiz({ principal, material, generationOperationId }) {
    requireStudent(principal);
    if (!principal.courses?.includes(material.courseId)) throw domainError('Course is unavailable.', 'NOT_FOUND', 404);
    if (material.conversionStatus !== 'ready' || !material.convertedContent) throw domainError('Material conversion is not ready.', 'MATERIAL_NOT_READY', 409);
    const existing = repositories.findQuizForOperation && await repositories.findQuizForOperation(principal.userId, generationOperationId);
    if (existing) { if ((existing.kind || 'regular') !== 'regular' || existing.courseId !== material.courseId || existing.materialId !== (material.materialId || material.id)) throw conflict(); return { created: false, quiz: publicQuiz(existing) }; }
    const result = await aiClient.generateQuiz({ materialId: material.materialId || material.id, courseId: material.courseId, topicIds: material.topicIds, content: material.convertedContent });
    const questions = result?.data?.questions; validateQuizCandidates(questions, material.topicIds, material.convertedContent.sections);
    const id = randomUUID(); const snapshot = { id, quizId: id, studentId: principal.userId, courseId: material.courseId, materialId: material.materialId || material.id, kind: 'regular', questionCount: questions.length, contentSource: 'ai-material', generationOperationId, createdAt: new Date().toISOString(), items: questions.map((question, index) => ({ snapshotQuestionId: `q-${index + 1}`, prompt: question.prompt, options: question.options, correctOptionId: question.correctOptionId, explanation: question.explanation, topicIds: question.topicIds, sourceRefs: question.sourceRefs })) };
    try { await repositories.createQuizSnapshot(snapshot); } catch (error) { if (error?.code === 11000 && repositories.findQuizForOperation) { const duplicate = await repositories.findQuizForOperation(principal.userId, generationOperationId); if (duplicate && (duplicate.kind || 'regular') === 'regular' && duplicate.courseId === material.courseId && duplicate.materialId === (material.materialId || material.id)) return { created: false, quiz: publicQuiz(duplicate) };  throw domainError('Generation operation belongs to another Quiz resource.', 'GENERATION_OPERATION_CONFLICT', 409); } throw error; }
    return { created: true, quiz: publicQuiz(snapshot) };
  }
  async function getQuiz(quizId, principal) { requireStudent(principal); const quiz = await privateQuiz(quizId, principal); const attempt = repositories.getAttemptByQuiz ? await repositories.getAttemptByQuiz(quizId, principal.userId) : null; return publicQuiz(quiz, attempt); }
  async function listQuizzes(principal) { requireStudent(principal); const quizzes = repositories.listQuizzes ? await repositories.listQuizzes(principal.userId) : []; const assigned = quizzes.filter(quiz => principal.courses?.includes(quiz.courseId)); const items = await Promise.all(assigned.map(async quiz => publicQuiz(quiz, repositories.getAttemptByQuiz ? await repositories.getAttemptByQuiz(quizIdOf(quiz), principal.userId) : null))); return { items }; }
  async function startAttempt(quizId, principal) { requireStudent(principal); const quiz = await privateQuiz(quizId, principal); const attempt = await repositories.getOrCreateAttempt(quizId, principal.userId); return { quiz: publicQuiz(quiz, attempt), attempt: publicAttempt(attempt) }; }
  async function getAttempt(attemptId, principal) { requireStudent(principal); const attempt = await repositories.getAttempt(attemptId); if (!attempt) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404); const quiz = await privateQuiz(attempt.quizId, principal); if (attempt.studentId && attempt.studentId !== principal.userId) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404); return { quiz: publicQuiz(quiz, attempt), attempt: publicAttempt(attempt), result: attempt.state === 'submitted' ? publicResult(await repositories.getResultByAttempt(attemptId)) : null }; }
  async function saveDraft(attemptId, principal, expectedRevision, answers) { requireStudent(principal); const attempt = await repositories.getAttempt(attemptId); if (!attempt) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404); const quiz = await privateQuiz(attempt.quizId, principal); if (attempt.studentId && attempt.studentId !== principal.userId) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404); if (attempt.state !== 'draft') throw domainError('Submitted attempts cannot be edited.', 'ATTEMPT_SUBMITTED', 409); const normalized = answerMap(answers, quiz.items); const saved = await repositories.replaceDraftAnswers(attemptId, expectedRevision, normalized); if (!saved) throw domainError('Attempt revision is stale or no longer editable.', 'REVISION_CONFLICT', 409); return { quiz: publicQuiz(quiz, saved), attempt: publicAttempt(saved) }; }
  async function submit(attemptId, principal, expectedRevision, answers) {
    requireStudent(principal); const attempt = await repositories.getAttempt(attemptId); if (!attempt) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404); const quiz = await privateQuiz(attempt.quizId, principal); if (attempt.studentId && attempt.studentId !== principal.userId) throw domainError('Attempt is unavailable.', 'NOT_FOUND', 404);
    const existing = await repositories.getResultByAttempt(attemptId); if (existing) return { created: false, result: publicResult(existing), attempt: publicAttempt(attempt) };
    if (attempt.state !== 'draft') throw domainError('Attempt has already been submitted.', 'ATTEMPT_SUBMITTED', 409);
    const normalized = answerMap(answers, quiz.items); const unanswered = quiz.items.map(item => item.snapshotQuestionId).filter(id => !normalized[id]);
    if (unanswered.length) { const saved = await repositories.replaceDraftAnswers(attemptId, expectedRevision, normalized); if (!saved) throw domainError('Attempt revision is stale or no longer editable.', 'REVISION_CONFLICT', 409); throw domainError('All questions must be answered before submission.', 'INCOMPLETE_ATTEMPT', 422, { unanswered, attempt: publicAttempt(saved) }); }
    const feedback = quiz.items.map(item => { const chosenOptionId = normalized[item.snapshotQuestionId]; return { snapshotQuestionId: item.snapshotQuestionId, chosenOptionId, correctOptionId: item.correctOptionId, correct: chosenOptionId === item.correctOptionId }; }); const correct = feedback.filter(item => item.correct).length; const result = { id: `result-${randomUUID()}`, resultId: undefined, attemptId, quizId: quizIdOf(quiz), studentId: principal.userId, courseId: quiz.courseId, score: correct, total: quiz.items.length, percentage: Math.round(correct / quiz.items.length * 100), missedQuestionIds: feedback.filter(item => !item.correct).map(item => item.snapshotQuestionId), feedback, submittedAt: new Date().toISOString() };
    try { const saved = await repositories.finalizeAttemptOnce({ attemptId, studentId: principal.userId, expectedRevision, answers: normalized, result }); if (!saved) throw domainError('Result could not be finalized.', 'FINALIZATION_CONFLICT', 409); return { created: true, result: publicResult(saved), attempt: publicAttempt({ ...attempt, state: 'submitted', revision: expectedRevision + 1, answers: normalized, resultId: resultIdOf(saved), submittedAt: saved.submittedAt }) }; } catch (error) { if (error.code === 'ATTEMPT_CONFLICT') { const duplicate = await repositories.getResultByAttempt(attemptId); if (duplicate) return { created: false, result: publicResult(duplicate), attempt: publicAttempt({ ...attempt, state: 'submitted', resultId: resultIdOf(duplicate), submittedAt: duplicate.submittedAt }) }; } throw error; }
  }
  async function getResult(resultId, principal) { requireStudent(principal); const result = repositories.getResultById ? await repositories.getResultById(resultId) : null; if (!result || result.studentId !== principal.userId || !principal.courses?.includes(result.courseId)) throw domainError('Result is unavailable.', 'NOT_FOUND', 404); return publicResult(result); }
  return { generateQuiz, generatePractice, getQuiz, listQuizzes, startAttempt, getAttempt, saveDraft, submit, getResult, preparePracticeSource, publicQuiz, publicAttempt, publicResult };
}

module.exports = { createQuizService, domainError };

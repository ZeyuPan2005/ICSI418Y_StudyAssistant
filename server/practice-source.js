const { frozenQuestions } = require('./submitted-result-integrity');
const { projectSummary } = require('./database/submitted-results-query');

const text = value => typeof value === 'string' && value.trim().length > 0;
const identifier = value => text(value) && value.length <= 256;
const error = (message, code, status) => Object.assign(new Error(message), { code, status });
const unavailable = () => error('Practice source is unavailable.', 'NOT_FOUND', 404);
const integrity = () => error('Submitted-result records are inconsistent.', 'RESULT_INTEGRITY_ERROR', 500);
const notReady = () => error('Material conversion is not ready.', 'MATERIAL_NOT_READY', 409);
const normalizeQuote = value => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
const uniqueIds = value => Array.isArray(value) && value.length > 0 && value.every(identifier) && new Set(value).size === value.length;
const consistentAlias = (record, alias) => record[alias] == null || record[alias] === record.id;

// Internal only: no generation, persistence, HTTP exposure or caller-controlled targets.
function createPracticeSourceReader(repo) {
  async function authorize(principal, courseId) {
    if (!principal || !identifier(principal.userId)) throw error('Authentication required.', 'UNAUTHENTICATED', 401);
    if (principal.role !== 'Student') throw error('Student access is required.', 'FORBIDDEN', 403);
    const user = await repo.findUserById(principal.userId);
    if (!user || user.id !== principal.userId || user.accountState !== 'active') throw error('Authentication required.', 'UNAUTHENTICATED', 401);
    if (user.role !== 'Student') throw error('Student access is required.', 'FORBIDDEN', 403);
    if (courseId !== undefined) {
      const [course, membership] = await Promise.all([repo.findCourse(courseId), repo.findCourseMembership(user.id, courseId)]);
      if (!course || course.id !== courseId || course.state !== 'active' || !membership || membership.userId !== user.id || membership.courseId !== courseId || membership.state !== 'active' || !Array.isArray(principal.courses) || !principal.courses.includes(courseId)) throw unavailable();
    }
    return user;
  }
  return async function preparePracticeSource(resultId, principal) {
    await authorize(principal);
    if (!identifier(resultId)) throw unavailable();
    const result = await repo.getResultById(resultId);
    if (!result || result.id !== resultId || result.studentId !== principal.userId || !identifier(result.courseId)) throw unavailable();
    const user = await authorize(principal, result.courseId);
    if (![result.quizId, result.attemptId].every(identifier) || !consistentAlias(result, 'resultId')) throw integrity();
    const [quiz, attempt] = await Promise.all([repo.getQuiz(result.quizId), repo.getAttempt(result.attemptId)]);
    if (!quiz || quiz.id !== result.quizId || !consistentAlias(quiz, 'quizId') || !attempt || attempt.id !== result.attemptId || !consistentAlias(attempt, 'attemptId') || !identifier(quiz.materialId)) throw integrity();
    const material = await repo.getMaterial(quiz.materialId);
    // The shared summary validates linkage, submitted state, score, time and course.
    try { projectSummary(result, quiz, attempt, user, material, result.courseId); }
    catch (cause) { if (cause.code === 'RESULT_INTEGRITY_ERROR') throw integrity(); throw cause; }
    if (!consistentAlias(material, 'materialId')) throw integrity();
    if (quiz.kind !== 'regular' || quiz.sourceResultId != null) throw error('Practice requires a regular quiz result.', 'PRACTICE_SOURCE_NOT_REGULAR', 409);
    if (quiz.questionCount !== undefined && quiz.questionCount !== result.total) throw integrity();
    frozenQuestions(quiz, attempt, result);
    // Perfect scores never require converted material or model inference.
    if (result.missedQuestionIds.length === 0) {
      await authorize(principal, result.courseId);
      return { practiceNeeded: false, reason: 'PERFECT_SCORE' };
    }
    if (material.conversionStatus !== 'ready') throw notReady();
    const content = await repo.getConvertedContent(material.id);
    if (!content || content.materialId !== material.id || !text(content.language) || !text(content.plainText) || !Array.isArray(content.sections) || !content.sections.length) throw notReady();
    const sections = new Map();
    for (const section of content.sections) {
      if (!section || !identifier(section.sectionId) || !text(section.title) || !text(section.text) || sections.has(section.sectionId)) throw notReady();
      sections.set(section.sectionId, { sectionId: section.sectionId, title: section.title, text: section.text });
    }
    if (!uniqueIds(material.topicIds)) throw integrity();
    const missed = new Set(result.missedQuestionIds);
    const missedQuestions = [];
    const excludedQuestions = [];
    const topics = new Set();
    // Preserve snapshot order and first occurrence order for deterministic targets.
    for (const item of quiz.items) {
      excludedQuestions.push(item.prompt);
      if (!missed.has(item.snapshotQuestionId)) continue;
      if (!uniqueIds(item.topicIds) || item.topicIds.some(id => !material.topicIds.includes(id)) || !Array.isArray(item.sourceRefs) || !item.sourceRefs.length) throw integrity();
      const sourceRefs = item.sourceRefs.map(ref => {
        if (!ref || !sections.has(ref.sectionId) || !text(ref.quote) || !normalizeQuote(sections.get(ref.sectionId).text).includes(normalizeQuote(ref.quote))) throw integrity();
        return { sectionId: ref.sectionId, quote: ref.quote };
      });
      item.topicIds.forEach(id => topics.add(id));
      missedQuestions.push({ prompt: item.prompt, topicIds: [...item.topicIds], sourceRefs });
    }
    // Historical material topics may be archived; do not replace them with current labels.
    await authorize(principal, result.courseId);
    return {
      practiceNeeded: true, sourceResultId: result.id, studentId: principal.userId,
      courseId: result.courseId, materialId: material.id, topicIds: [...topics], missedQuestions, excludedQuestions,
      content: { language: content.language, plainText: content.plainText, sections: [...sections.values()], warnings: Array.isArray(content.warnings) ? content.warnings.filter(value => typeof value === 'string') : [] },
    };
  };
}
module.exports = { createPracticeSourceReader };

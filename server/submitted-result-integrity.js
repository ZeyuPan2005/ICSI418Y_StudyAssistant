// Validate immutable submitted answers against their frozen quiz and result.
// This helper is shared by Teacher review and Student practice preparation.
const text = value => typeof value === 'string' && value.trim().length > 0;
const identifier = value => text(value) && value.length <= 256;
const integrity = () => Object.assign(new Error('Submitted-result records are inconsistent.'), { code: 'RESULT_INTEGRITY_ERROR', status: 500 });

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

module.exports = { frozenQuestions };

function validateQuizCandidates(questions, selectedTopicIds = [], sections = []) {
  if (!Array.isArray(questions) || questions.length !== 10) throw Object.assign(new Error('Quiz generation must return exactly ten questions.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
  const sectionIds = new Set((sections || []).map(section => section.sectionId)); const signatures = new Set();
  for (const question of questions) {
    if (!question || typeof question.prompt !== 'string' || !question.prompt.trim() || !Array.isArray(question.options) || question.options.length < 2) throw Object.assign(new Error('Quiz candidate is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    const optionIds = question.options.map(option => option.optionId);
    if (optionIds.some(id => typeof id !== 'string' || !id) || new Set(optionIds).size !== optionIds.length || !optionIds.includes(question.correctOptionId)) throw Object.assign(new Error('Quiz answer key is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    if (!Array.isArray(question.topicIds) || question.topicIds.some(id => !selectedTopicIds.includes(id))) throw Object.assign(new Error('Quiz topic association is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    if (!Array.isArray(question.sourceRefs) || question.sourceRefs.some(ref => !ref || !sectionIds.has(ref.sectionId))) throw Object.assign(new Error('Quiz source reference is invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });
    const signature = `${question.prompt.trim()}\0${optionIds.join(',')}`; if (signatures.has(signature)) throw Object.assign(new Error('Quiz contains duplicate questions.'), { code: 'INVALID_AI_OUTPUT', status: 422 }); signatures.add(signature);
  }
  return questions;
}

module.exports = { validateQuizCandidates };

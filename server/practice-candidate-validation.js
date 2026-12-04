const { validateQuizCandidates } = require('./quiz-validation');
const text = value => typeof value === 'string' && value.trim().length > 0;
const id = value => text(value) && value === value.trim();
const normalizeQuote = value => value.normalize('NFKC').replace(/\s+/gu, ' ').trim();
const normalizePrompt = value => normalizeQuote(value).toLowerCase();
const invalid = () => Object.assign(new Error('Targeted quiz candidates are invalid.'), { code: 'INVALID_AI_OUTPUT', status: 422 });

// Internal context comes from preparePracticeSource, never from the browser.
// Exact normalized novelty is enforceable; semantic paraphrases are not.
function validatePracticeCandidates(questions, context) {
  if (!Array.isArray(questions) || questions.length !== 10 || !context?.practiceNeeded) throw invalid();
  const targets = new Set(context.topicIds);
  const sections = new Map(context.content.sections.map(section => [section.sectionId, normalizeQuote(section.text)]));
  const excluded = new Set(context.excludedQuestions.map(normalizePrompt));
  const seen = new Set();
  for (const q of questions) {
    if (!q || !text(q.prompt) || !text(q.explanation) || !Array.isArray(q.options) || q.options.length < 2 ||
        q.options.some(option => !option || !id(option.optionId) || !text(option.text)) ||
        new Set(q.options.map(option => normalizePrompt(option.text))).size !== q.options.length ||
        !Array.isArray(q.topicIds) || !q.topicIds.length || q.topicIds.some(topic => !id(topic) || !targets.has(topic)) ||
        new Set(q.topicIds).size !== q.topicIds.length || !Array.isArray(q.sourceRefs) || !q.sourceRefs.length ||
        q.sourceRefs.some(ref => !ref || !id(ref.sectionId) || !text(ref.quote) || !sections.has(ref.sectionId) || !sections.get(ref.sectionId).includes(normalizeQuote(ref.quote)))) throw invalid();
    const prompt = normalizePrompt(q.prompt);
    if (excluded.has(prompt) || seen.has(prompt)) throw invalid();
    seen.add(prompt);
  }
  validateQuizCandidates(questions, context.topicIds, context.content.sections);
  // Keep only the established private snapshot fields, no untrusted extras.
  return questions.map(q => ({ prompt:q.prompt, options:q.options.map(({optionId,text})=>({optionId,text})), correctOptionId:q.correctOptionId, explanation:q.explanation, topicIds:[...q.topicIds], sourceRefs:q.sourceRefs.map(({sectionId,quote})=>({sectionId,quote})) }));
}
module.exports = { validatePracticeCandidates };

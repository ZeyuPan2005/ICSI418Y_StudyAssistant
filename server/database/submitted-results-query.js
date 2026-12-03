// Internal repository query contract. Authorization and opaque cursors belong to
// the Teacher review service, not this adapter. No private answer fields leave it.
const BATCH_SIZE = 100;
const compare = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b));
const text = value => typeof value === 'string' && value.trim().length > 0;
const iso = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const invalid = () => Object.assign(new Error('Invalid submitted-result query.'), { code: 'INVALID_RESULT_QUERY' });
const integrity = () => Object.assign(new Error('Submitted-result records are inconsistent.'), { code: 'RESULT_INTEGRITY_ERROR' });
function comparePosition(a, b) {
  if (!iso(a.submittedAt) || !iso(b.submittedAt) || !text(a.id) || !text(b.id)) throw integrity();
  return compare(a.submittedAt, b.submittedAt) || compare(a.id, b.id);
}
function validateQuery(courseId, query) {
  if (!query || typeof query !== 'object' || Array.isArray(query)) throw invalid();
  const { limit = 50, after = null, studentId, kind } = query;
  if (!text(courseId) || !Number.isInteger(limit) || limit < 1 || limit > 100 || (studentId !== undefined && !text(studentId)) || (kind !== undefined && !['regular', 'practice'].includes(kind)) || (after !== null && (!iso(after.submittedAt) || !text(after.id)))) throw invalid();
  return { limit, after, studentId, kind };
}
function indexById(rows) {
  const map = new Map();
  for (const row of rows) {
    if (!text(row.id) || map.has(row.id)) throw integrity();
    map.set(row.id, row);
  }
  return map;
}
const ids = (rows, field) => [...new Set(rows.map(row => row[field]).filter(text))];
function projectSummary(result, quiz, attempt, student, material, courseId) {
  if (!quiz || !attempt || !student || !text(result.id) || !iso(result.submittedAt) || result.courseId !== courseId || quiz.courseId !== courseId || result.quizId !== quiz.id || result.studentId !== quiz.studentId || result.studentId !== student.id || student.role !== 'Student' || attempt.id !== result.attemptId || attempt.quizId !== quiz.id || attempt.studentId !== student.id || attempt.state !== 'submitted' || attempt.resultId !== result.id || attempt.submittedAt !== result.submittedAt || !text(student.displayName)) throw integrity();
  const kind = quiz.kind === undefined ? 'regular' : quiz.kind; // Legacy regular snapshots predate explicit kind.
  if (!['regular', 'practice'].includes(kind) || !Number.isInteger(result.score) || !Number.isInteger(result.total) || result.total <= 0 || result.score < 0 || result.score > result.total || result.percentage !== Math.round(result.score / result.total * 100)) throw integrity();
  if (!text(quiz.materialId) || !material || material.id !== quiz.materialId || material.courseId !== courseId) throw integrity();
  if (!text(quiz.title) && !text(material.filename)) throw integrity();
  const quizTitle = text(quiz.title) ? quiz.title : `${material.filename} — ${kind === 'regular' ? 'Regular' : 'Practice'} Quiz`;
  return { resultId: result.id, studentId: student.id, studentName: student.displayName, quizId: quiz.id, quizTitle, kind, score: result.score, total: result.total, percentage: result.percentage, submittedAt: result.submittedAt };
}
async function listSubmittedResultsByCourse(source, courseId, query = {}) {
  const { limit, after, studentId, kind } = validateQuery(courseId, query);
  const items = [];
  let position = after;
  while (true) {
    const results = await source.results(courseId, studentId, position, BATCH_SIZE);
    if (!results.length) break;
    // Verify order and identifiers before using them as a keyset position.
    let previous = position;
    for (const result of results) {
      if (!text(result.id) || !iso(result.submittedAt) || result.courseId !== courseId || (studentId !== undefined && result.studentId !== studentId) || (previous && comparePosition(result, previous) >= 0)) throw integrity();
      previous = result;
    }
    const [quizRows, attemptRows, studentRows] = await Promise.all([source.quizzes(ids(results, 'quizId')), source.attempts(ids(results, 'attemptId')), source.users(ids(results, 'studentId'))]);
    const quizzes = indexById(quizRows), attempts = indexById(attemptRows), students = indexById(studentRows);
    const materials = indexById(await source.materials(ids(quizRows, 'materialId')));
    for (const result of results) {
      const quiz = quizzes.get(result.quizId);
      const summary = projectSummary(result, quiz, attempts.get(result.attemptId), students.get(result.studentId), materials.get(quiz?.materialId), courseId);
      if (kind !== undefined && summary.kind !== kind) continue;
      if (items.length === limit) {
        const last = items[items.length - 1];
        return { items, nextPosition: { submittedAt: last.submittedAt, id: last.resultId } };
      }
      items.push(summary);
    }
    position = previous;
    if (results.length < BATCH_SIZE) break;
  }
  return { items, nextPosition: null };
}

module.exports = { listSubmittedResultsByCourse, comparePosition, projectSummary };

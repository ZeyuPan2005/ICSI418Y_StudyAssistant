const { claimable, owns, contentFor } = require('../conversion-state');
const crypto = require('node:crypto');
const { listSubmittedResultsByCourse, comparePosition } = require('./submitted-results-query');
const { memoryPage } = require('./management-query');

function createMemoryRepositories(seed = {}) {
  const users = new Map((seed.users || []).map(x => [x.id, { ...x }]));
  const courses = new Map((seed.courses || []).map(x => [x.id || x.courseId, { ...x, id: x.id || x.courseId }]));
  const memberships = new Map((seed.memberships || []).map(x => [`${x.userId}:${x.courseId}`, { ...x }]));
  const topics = new Map((seed.topics || []).map(x => [x.id || x.topicId, { ...x, id: x.id || x.topicId }]));
  const materials = new Map(); const converted = new Map(); const quizzes = new Map();
  const attempts = new Map(); const results = new Map(); const deadlines = new Map();
  const assigned = userId => [...memberships.values()].filter(x => x.userId === userId && x.state === 'active');
  const duplicate = () => { throw Object.assign(new Error('Duplicate identity.'), { code: 11000 }); };
  return {
    async findUserByEmailAnyState(email) { const normalized = String(email).trim().toLowerCase(); return [...users.values()].find(x => x.normalizedEmail === normalized) || null; },
    async findUserByEmail(email) { const normalized = String(email).trim().toLowerCase(); return [...users.values()].find(x => x.normalizedEmail === normalized && x.accountState === 'active') || null; },
    async findUserById(id) { return users.get(id) || null; },
    async createUser(x) { if (users.has(x.id) || [...users.values()].some(u => u.normalizedEmail === x.normalizedEmail)) duplicate(); users.set(x.id, { ...x }); return users.get(x.id); },
    async listUsersForManagement(query) { return memoryPage(users.values(),query,['displayName','normalizedEmail']); },
    async updateUserForManagement(id, expected, fields) {
      const user=users.get(id); if(!user||!['Student','Teacher'].includes(user.role)||user.accountState!==expected.accountState||user.normalizedEmail!==expected.normalizedEmail||(user.authVersion??0)!==expected.authVersion) return null;
      if(fields.normalizedEmail!==undefined && [...users.values()].some(u=>u.id!==id&&u.normalizedEmail===fields.normalizedEmail)) duplicate();
      const allowed=Object.fromEntries(Object.entries(fields).filter(([k])=>['displayName','email','normalizedEmail','accountState','authVersion'].includes(k)));
      Object.assign(user,allowed);return {...user};
    },
    async findAssignedCourses(userId) { return assigned(userId).map(x => courses.get(x.courseId)).filter(c => c?.state === 'active'); },
    async findCourseMembershipAnyState(userId, courseId) { return memberships.get(`${userId}:${courseId}`) || null; },
    async findCourseMembership(userId, courseId) { const m = memberships.get(`${userId}:${courseId}`); return m?.state === 'active' ? m : null; },
    async findCourseAnyState(id) { return courses.get(id) || null; },
    async findCourse(id) { const c = courses.get(id); return c?.state === 'active' ? c : null; },
    async createCourse(x) { const value = { ...x, id: x.id || x.courseId }; if (courses.has(value.id) || [...courses.values()].some(c => ['code','academicYear','term','section'].every(k => c[k] === value[k]))) duplicate(); courses.set(value.id, value); return value; },
    async listCoursesForManagement(query) { return memoryPage(courses.values(),query,['code','name','academicYear','section']); },
    async updateCourseForManagement(id, expected, fields) {
      const course=courses.get(id); if(!course||course.state!==expected.state||course.name!==expected.name)return null;
      Object.assign(course,Object.fromEntries(Object.entries(fields).filter(([k])=>['name','state'].includes(k))));return {...course};
    },
    async createMembership(x) { if (memberships.has(`${x.userId}:${x.courseId}`) || [...memberships.values()].some(m=>m.id===x.id)) duplicate(); memberships.set(`${x.userId}:${x.courseId}`, { ...x }); return memberships.get(`${x.userId}:${x.courseId}`); },
    async listTopicsAnyState(courseId) { return [...topics.values()].filter(x => x.courseId === courseId).sort((a,b) => String(a.normalizedName || a.name).localeCompare(String(b.normalizedName || b.name))); },
    async listTopics(courseId) { return [...topics.values()].filter(x => x.courseId === courseId && x.state === 'active').sort((a, b) => String(a.normalizedName || a.name).localeCompare(String(b.normalizedName || b.name))); },
    async createTopic(x) { const value = { ...x, id: x.id || x.topicId }; if (topics.has(value.id) || [...topics.values()].some(t => t.courseId === value.courseId && t.normalizedName === value.normalizedName)) duplicate(); topics.set(value.id, value); return value; },
    async findTopicAnyState(courseId,id) { const t=topics.get(id); return t?.courseId===courseId?t:null; },
    async listTopicsForManagement(query) { return memoryPage(topics.values(),query,['name','normalizedName']); },
    async updateTopicForManagement(courseId,id,expected,fields) {
      const topic=topics.get(id);if(!topic||topic.courseId!==courseId||topic.state!==expected.state||topic.normalizedName!==expected.normalizedName)return null;
      if(fields.normalizedName!==undefined && [...topics.values()].some(t=>t.id!==id&&t.courseId===courseId&&t.normalizedName===fields.normalizedName))duplicate();
      Object.assign(topic,Object.fromEntries(Object.entries(fields).filter(([k])=>['name','normalizedName','state'].includes(k))));return {...topic};
    },
    async listMembershipsForManagement(query) { return memoryPage(memberships.values(),query); },
    async getUsersForManagement(ids) { return ids.map(id=>users.get(id)).filter(Boolean); },
    async updateMembershipForManagement(courseId,userId,expectedState,state) { const m=memberships.get(`${userId}:${courseId}`);if(!m||m.state!==expectedState)return null;m.state=state;return {...m}; },
    async createMaterialAndFileReference(x) { materials.set(x.id, { ...x }); return materials.get(x.id); },
    async getMaterial(id) { return materials.get(id) || null; },
    async listMaterials(courseId) { return [...materials.values()].filter(x => x.courseId === courseId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); },
    async claimConversion(id, now, fields) { const m=materials.get(id); if(!claimable(m,now))return null; Object.assign(m,fields);return {...m}; },
    async failConversion(id, token, now, code) { const m=materials.get(id);if(!owns(m,token,now))return null;Object.assign(m,{conversionStatus:'failed',conversionErrorCode:code});return {...m}; },
    async publishConversion(id, token, now, value) { const m=materials.get(id);if(!owns(m,token,now))return null;const content=contentFor(id,value);converted.set(id,content);Object.assign(m,{conversionStatus:'ready',conversionErrorCode:null});return {...m}; },
    async setMaterialConversionState(id, expected, update) { const value = materials.get(id); if (!value || value.conversionStatus !== expected) return null; Object.assign(value, update, { updatedAt: new Date().toISOString() }); return value; },
    async storeConvertedContent(x) { converted.set(x.materialId, { ...x }); return converted.get(x.materialId); },
    async getConvertedContent(id) { return converted.get(id) || null; },
    async createQuizSnapshot(x) { if (quizzes.has(x.id) || [...quizzes.values()].some(existing => existing.studentId === x.studentId && existing.generationOperationId && existing.generationOperationId === x.generationOperationId)) throw Object.assign(new Error('duplicate quiz operation'), { code: 11000 }); quizzes.set(x.id, { ...x }); return quizzes.get(x.id); },
    async getQuiz(id) { return quizzes.get(id) || null; },
    async listQuizzes(studentId) { return [...quizzes.values()].filter(x => x.studentId === studentId).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))); },
    async findQuizForOperation(studentId, op, courseId, materialId) { return [...quizzes.values()].find(x => x.studentId === studentId && x.generationOperationId === op && (!courseId || x.courseId === courseId) && (!materialId || x.materialId === materialId)) || null; },
    async getSafeQuiz(id, studentId) { const q = quizzes.get(id); if (!q || q.studentId !== studentId) return null; return { ...q, items: q.items.map(({ correctOptionId, explanation, ...safe }) => safe) }; },
    async getOrCreateAttempt(quizId, studentId) { let value = [...attempts.values()].find(x => x.quizId === quizId && x.studentId === studentId); if (!value) { value = { id: `attempt-${crypto.randomUUID()}`, quizId, studentId, state: 'draft', revision: 0, answers: {}, createdAt: new Date().toISOString() }; attempts.set(value.id, value); } return value; },
    async getAttemptByQuiz(quizId, studentId) { return [...attempts.values()].find(x => x.quizId === quizId && x.studentId === studentId) || null; },
    async replaceDraftAnswers(id, revision, answers) { const value = attempts.get(id); if (!value || value.state !== 'draft' || value.revision !== revision) return null; Object.assign(value, { answers: { ...answers }, revision: revision + 1, updatedAt: new Date().toISOString() }); return value; },
    async getAttempt(id) { return attempts.get(id) || null; },
    async getResultByAttempt(id) { return [...results.values()].find(x => x.attemptId === id) || null; },
    async listSubmittedResultsByCourse(courseId, query) {
      const byIds = (map, ids) => ids.map(id => map.get(id)).filter(Boolean);
      return listSubmittedResultsByCourse({
        results: async (course, student, after, limit) => [...results.values()]
          .filter(row => row.courseId === course && (student === undefined || row.studentId === student) && (!after || comparePosition(row, after) < 0))
          .sort((a, b) => comparePosition(b, a)).slice(0, limit),
        quizzes: async ids => byIds(quizzes, ids), attempts: async ids => byIds(attempts, ids),
        users: async ids => byIds(users, ids), materials: async ids => byIds(materials, ids),
      }, courseId, query);
    },
    async getResultById(id) { return results.get(id) || null; },
    async finalizeAttemptOnce({ attemptId, expectedRevision, answers, result }) { const existing = await this.getResultByAttempt(attemptId); if (existing) throw Object.assign(new Error('conflict'), { code: 'ATTEMPT_CONFLICT' }); const value = attempts.get(attemptId); if (!value || value.state !== 'draft' || value.revision !== expectedRevision) throw Object.assign(new Error('conflict'), { code: 'ATTEMPT_CONFLICT' }); Object.assign(value, { state: 'submitted', answers: { ...answers }, resultId: result.id, submittedAt: result.submittedAt, revision: expectedRevision + 1 }); results.set(result.id, { ...result }); return result; },
    async listDeadlines(courseId) { return [...deadlines.values()].filter(x => x.courseId === courseId).sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))); },
    async createDeadline(x) { deadlines.set(x.id, { ...x }); return deadlines.get(x.id); },
    async updateDeadline(id, revision, update) { const value = deadlines.get(id); if (!value || value.revision !== revision) return null; Object.assign(value, update, { revision: revision + 1, updatedAt: new Date().toISOString() }); return value; },
    async deleteDeadline(id, courseId) { const value = deadlines.get(id); if (!value || value.courseId !== courseId) return false; return deadlines.delete(id); },
    _state: { users, courses, memberships, topics, materials, converted, quizzes, attempts, results, deadlines },
  };
}

module.exports = { createMemoryRepositories };

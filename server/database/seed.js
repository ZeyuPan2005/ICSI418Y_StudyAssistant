const crypto = require('node:crypto');

function passwordHash(password, salt) { return crypto.scryptSync(password, salt, 32).toString('hex'); }
function seedData({ studentPassword = 'student-pass', teacherPassword = 'teacher-pass' } = {}) {
  const users = [
    { id: 'user-student-1', displayName: 'Maya Chen', email: 'student@example.test', normalizedEmail: 'student@example.test', role: 'Student', accountState: 'active', salt: 'study-assistant-dev-student', passwordHash: passwordHash(studentPassword, 'study-assistant-dev-student') },
    { id: 'user-teacher-1', displayName: 'Jordan Reed', email: 'teacher@example.test', normalizedEmail: 'teacher@example.test', role: 'Teacher', accountState: 'active', salt: 'study-assistant-dev-teacher', passwordHash: passwordHash(teacherPassword, 'study-assistant-dev-teacher') },
  ];
  const courses = [{ id: 'course-fall-2026', courseId: 'course-fall-2026', code: 'ICSI418Y', name: 'Software Engineering', academicYear: '2026', term: 'Fall', section: '01', calendarTimezone: 'America/New_York', state: 'active' }];
  const memberships = [
    { id: 'membership-student-course-fall-2026', userId: 'user-student-1', courseId: 'course-fall-2026', state: 'active', assignedAt: '2026-01-01T00:00:00.000Z' },
    { id: 'membership-teacher-course-fall-2026', userId: 'user-teacher-1', courseId: 'course-fall-2026', state: 'active', assignedAt: '2026-01-01T00:00:00.000Z' },
  ];
  const topics = [{ id: 'topic-intro', topicId: 'topic-intro', courseId: 'course-fall-2026', name: 'Introduction', normalizedName: 'introduction', state: 'active' }];
  return { users, courses, memberships, topics };
}

async function seedRepositories(repositories, data = seedData()) {
  for (const user of data.users) if (!(await repositories.findUserByEmailAnyState(user.normalizedEmail))) await repositories.createUser(user);
  for (const course of data.courses) if (!(await repositories.findCourseAnyState(course.id))) await repositories.createCourse(course);
  for (const membership of data.memberships) if (!(await repositories.findCourseMembershipAnyState(membership.userId, membership.courseId))) await repositories.createMembership(membership);
  for (const topic of data.topics) if (!(await repositories.listTopicsAnyState(topic.courseId)).some(existing => existing.id === topic.id || existing.topicId === topic.topicId || existing.normalizedName === topic.normalizedName)) await repositories.createTopic(topic);
  return data;
}

module.exports = { seedData, seedRepositories };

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
  for (const user of data.users) {
    const existing=await repositories.findUserById(user.id); if(existing){if(existing.role!==user.role)throw new Error('Seed User ID conflicts with a different role.');continue;}
    const byEmail=await repositories.findUserByEmailAnyState(user.normalizedEmail);if(byEmail)throw new Error('Seed email conflicts with a different User ID.');
    await repositories.createUser(user);
  }
  for (const course of data.courses) if (!(await repositories.findCourseAnyState(course.id))) await repositories.createCourse(course);
  for (const membership of data.memberships) { const existing=await repositories.findCourseMembershipAnyState(membership.userId,membership.courseId); if(existing){if(existing.id!==membership.id)throw new Error('Seed Membership pair conflicts with a different Membership ID.');continue;} await repositories.createMembership(membership); }
  for (const topic of data.topics) {
    const existing=await repositories.listTopicsAnyState(topic.courseId); if(existing.some(t=>t.id===topic.id||t.topicId===topic.topicId))continue;
    if(existing.some(t=>t.normalizedName===topic.normalizedName))throw new Error('Seed Topic name conflicts with a different Topic ID.');
    await repositories.createTopic(topic);
  }
  return data;
}

module.exports = { seedData, seedRepositories };

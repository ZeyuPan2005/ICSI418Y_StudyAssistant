const crypto = require('node:crypto');
function seedData() {
  const users=[{id:'user-student-1',displayName:'Maya Chen',email:'student@example.test',normalizedEmail:'student@example.test',role:'Student',accountState:'active',passwordHash:'<inject-password-hash>'},{id:'user-teacher-1',displayName:'Jordan Reed',email:'teacher@example.test',normalizedEmail:'teacher@example.test',role:'Teacher',accountState:'active',passwordHash:'<inject-password-hash>'}];
  const courses=[{id:'course-fall-2026',code:'ICSI418Y',name:'Software Engineering',academicYear:'2026',term:'Fall',section:'01',calendarTimezone:'America/New_York',state:'active'}];
  const memberships=[{id:crypto.randomUUID(),userId:'user-student-1',courseId:'course-fall-2026',state:'active',assignedAt:new Date().toISOString()},{id:crypto.randomUUID(),userId:'user-teacher-1',courseId:'course-fall-2026',state:'active',assignedAt:new Date().toISOString()}];
  return { users, courses, memberships };
}
async function seedRepositories(repositories, data = seedData()) { for (const user of data.users) { if (!(await repositories.findUserByEmail(user.normalizedEmail))) await repositories.createUser(user); } return data; }
module.exports = { seedData, seedRepositories };

// The current application supports only Student and Teacher. Admin has a separate future app.
export function supportsCourseRole(role) {
  return role === 'Student' || role === 'Teacher'
}

export function resolveCourseContext(actor, courses, routeCourse, savedCourse) {
  if (!actor) return { kind: 'signedOut' }
  if (!supportsCourseRole(actor.role)) return { kind: 'unsupportedRole' }
  const current = courses.find(c => c.id === routeCourse)
    || courses.find(c => c.id === savedCourse)
    || courses[0]
  return current ? { kind: 'course', current } : { kind: 'noCourses' }
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { resolveCourseContext } from '../src/state/courseContext.js'
import { createRealService } from '../src/services/real.js'

const actor = { id: 'new-student', role: 'Student' }
const courses = [{ id: 'a' }, { id: 'b' }]
test('course context safely distinguishes signed out, no courses and unsupported roles', () => {
  assert.equal(resolveCourseContext(null, [], 'old', null).kind, 'signedOut')
  for (const role of ['Student', 'Teacher']) assert.equal(resolveCourseContext({ ...actor, role }, [], 'old', 'old').kind, 'noCourses')
  for (const role of ['Admin', 'Other', undefined]) assert.equal(resolveCourseContext({ ...actor, role }, courses, 'a', 'a').kind, 'unsupportedRole')
})
test('course context prefers authorized route, then saved, then first assigned course', () => {
  assert.equal(resolveCourseContext(actor, courses, 'b', 'a').current.id, 'b')
  assert.equal(resolveCourseContext(actor, courses, 'foreign', 'b').current.id, 'b')
  assert.equal(resolveCourseContext(actor, courses, 'foreign', 'old').current.id, 'a')
})
const data = value => ({ data: value })
const list = items => data({ items })
function fixture(role = 'Student') {
  let assigned = [], calls = []
  const api = {
    me: async () => data({ user: { userId: actor.id, role } }),
    login: async () => {}, logout: async () => {},
    courses: async () => { calls.push('courses'); return list(assigned) },
    materials: async id => { calls.push(`materials:${id}`); return list([]) },
    deadlines: async id => { calls.push(`deadlines:${id}`); return list([]) },
    topics: async id => { calls.push(`topics:${id}`); return list([]) },
    quizzes: async () => { calls.push('quizzes'); return list([]) }
  }
  return { svc: createRealService(api), calls, assign: () => { assigned = [{ courseId: 'a' }] } }
}
test('new student can log in without membership, refresh after assignment, and sign out', async () => {
  const { svc, calls, assign } = fixture()
  await svc.login('student@example.test', 'password')
  assert.equal(svc.session().actor.id, actor.id)
  assert.equal(svc.loading, false)
  assert.deepEqual(calls, ['courses'])
  assert.equal(resolveCourseContext(svc.session().actor, svc.session().courses, 'old', svc.session().course).kind, 'noCourses')
  assert.throws(() => svc.materials('old'), /access to this course/)
  assign(); await svc.bootstrap()
  assert.equal(svc.session().course, 'a')
  assert.deepEqual(svc.materials('a'), [])
  assert.equal(resolveCourseContext(svc.session().actor, svc.session().courses, 'old', svc.session().course).kind, 'course')
  await svc.logout(); assert.equal(svc.session().actor, null)
})
test('unsupported role neither loads course resources nor gains course access', async () => {
  const { svc, calls, assign } = fixture('Admin'); assign(); await svc.bootstrap()
  assert.equal(svc.session().actor.role, 'Admin')
  assert.deepEqual(calls, [])
  assert.throws(() => svc.access('a'), /role is unavailable/)
  await svc.logout(); assert.equal(svc.session().actor, null)
})

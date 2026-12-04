const test = require('node:test');
const assert = require('node:assert/strict');
const {createMemoryRepositories} = require('../database/memory-repositories');
const {createMongoRepositories} = require('../database/mongo-repositories');
const {seedData,seedRepositories} = require('../database/seed');
test('lifecycle: any-state seed preserves disabled, archived and revoked records', async () => {
 const d=seedData(), r=createMemoryRepositories(d); const u=d.users[0], c=d.courses[0], m=d.memberships[0], t=d.topics[0];
 r._state.users.get(u.id).accountState='disabled'; r._state.courses.get(c.id).state='archived'; r._state.memberships.get(`${m.userId}:${m.courseId}`).state='revoked'; r._state.topics.get(t.id).state='archived';
 await seedRepositories(r,d); await seedRepositories(r,d);
 assert.equal(await r.findUserByEmail(u.email),null); assert.equal((await r.findUserByEmailAnyState(u.email)).accountState,'disabled');
 assert.equal(await r.findCourse(c.id),null); assert.equal((await r.findCourseAnyState(c.id)).state,'archived');
 assert.equal(await r.findCourseMembership(m.userId,m.courseId),null); assert.equal((await r.findCourseMembershipAnyState(m.userId,m.courseId)).state,'revoked');
 assert.deepEqual(await r.listTopics(c.id),[]); assert.equal((await r.listTopicsAnyState(c.id))[0].state,'archived'); assert.deepEqual(await r.findAssignedCourses(u.id),[]);
 for(const [fn,value] of [['createUser',{...u,id:'other'}],['createCourse',{...c,id:'other'}],['createMembership',{...m,id:'other'}],['createTopic',{...t,id:'other'}]]) await assert.rejects(r[fn](value),{code:11000});
});
test('lifecycle: unknown states fail closed in memory and Mongo queries require active',async()=>{
 const d=seedData(), r=createMemoryRepositories(d); const u=d.users[0], c=d.courses[0];
 r._state.users.get(u.id).accountState='unknown'; r._state.courses.get(c.id).state='unknown';
 assert.equal(await r.findUserByEmail(u.email),null); assert.equal(await r.findCourse(c.id),null); assert.deepEqual(await r.findAssignedCourses(u.id),[]);
 const calls=[]; const mongo=createMongoRepositories({collection:name=>({findOne:async q=>{calls.push([name,q]);return null;},find:q=>{calls.push([name,q]);return {toArray:async()=>[],sort:()=>({toArray:async()=>[]})};}})});
 await mongo.findUserByEmail(u.email); await mongo.findUserByEmailAnyState(u.email); await mongo.findCourse(c.id); await mongo.findCourseAnyState(c.id); await mongo.findCourseMembership(u.id,c.id); await mongo.findCourseMembershipAnyState(u.id,c.id); await mongo.findAssignedCourses(u.id); await mongo.listTopics(c.id); await mongo.listTopicsAnyState(c.id);
 assert.deepEqual(calls.map(([,q])=>q.accountState??q.state??null),['active',null,'active',null,'active',null,'active','active','active',null]);
});

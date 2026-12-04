const test=require('node:test'); const assert=require('node:assert/strict'); const {createAuthContext}=require('../auth-context');
test('auth context validates exact distinct origins, namespaces and explicit production config',()=>{
 const c=createAuthContext({}); const s=c.contextFor('student'), t=c.contextFor('teacher'), a=c.contextFor('admin');
 assert.deepEqual([s.cookie,t.cookie,a.cookie],['study_student_session','study_teacher_session','study_admin_session']); assert.equal(c.contextFor('unknown'),null); assert.equal(c.contextFor(''),null); assert.equal(c.contextFor('__proto__'),null);
 assert.equal(c.requestAllowed(s,undefined,'GET'),true); assert.equal(c.requestAllowed(s,undefined,'POST'),false); assert.equal(c.requestAllowed(s,t.origin,'GET'),false); assert.equal(c.requestAllowed(s,'null','GET'),false); assert.equal(c.requestAllowed(s,s.origin,'POST'),true); assert.equal(c.roleAllowed(s,'Teacher'),false); assert.equal(c.roleAllowed(a,'Admin'),true); assert.equal(c.roleAllowed(c.contextFor(undefined),'Admin'),false);
 assert.equal(createAuthContext({AUTH_LEGACY_ENABLED:'false'}).contextFor(undefined),null); assert.throws(()=>createAuthContext({TEACHER_PUBLIC_ORIGIN:s.origin})); assert.throws(()=>createAuthContext({STUDENT_PUBLIC_ORIGIN:'*'})); assert.throws(()=>createAuthContext({NODE_ENV:'production'}));
 const prod=createAuthContext({NODE_ENV:'production',STUDENT_PUBLIC_ORIGIN:'https://student.example.test',TEACHER_PUBLIC_ORIGIN:'https://teacher.example.test',ADMIN_PUBLIC_ORIGIN:'https://admin.example.test'}); assert.equal(prod.contextFor(undefined),null);
});

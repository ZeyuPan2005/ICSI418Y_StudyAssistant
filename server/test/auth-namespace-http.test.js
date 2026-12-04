const test=require('node:test');const assert=require('node:assert/strict');const crypto=require('node:crypto');const {once}=require('node:events');const {createApp}=require('../server');const {createMemoryRepositories}=require('../database/memory-repositories');const {seedData}=require('../database/seed');
test('namespaced HTTP: three independent sessions, exact origins, CSRF rotation and role denial',async t=>{
 const data=seedData();data.users.push({id:'admin-test',role:'Admin',displayName:'Admin Test',email:'admin@example.test',normalizedEmail:'admin@example.test',accountState:'active',salt:'test-salt',passwordHash:crypto.scryptSync('admin-test-password','test-salt',32).toString('hex')});
 const repo=createMemoryRepositories(data), server=createApp({repositories:repo,aiClient:{}}).listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>new Promise(r=>server.close(r)));const base=`http://127.0.0.1:${server.address().port}`;
 const contexts={student:5173,teacher:5174,admin:5175};const headers=app=>({'X-Study-App':app,Origin:`http://localhost:${contexts[app]}`});const cookie=r=>r.headers.getSetCookie()[0].split(';')[0];
 async function boot(app){const r=await fetch(base+'/api/auth/csrf',{headers:headers(app)});assert.equal(r.status,200);return {Cookie:cookie(r),'X-CSRF-Token':(await r.json()).data.csrfToken};}
 async function login(app,email,password,old,status=200){const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{...headers(app),...old,'Content-Type':'application/json'},body:JSON.stringify({email,password})});assert.equal(r.status,status);if(status===200)return {Cookie:cookie(r),'X-CSRF-Token':(await r.json()).data.csrfToken};}
 const anon=await boot('student');await login('student','teacher@example.test','teacher-pass',anon,401);const s=await login('student','student@example.test','student-pass',anon);assert.notEqual(s.Cookie,anon.Cookie);assert.notEqual(s['X-CSRF-Token'],anon['X-CSRF-Token']);
 const teacher=await login('teacher','teacher@example.test','teacher-pass',await boot('teacher'));const admin=await login('admin','admin@example.test','admin-test-password',await boot('admin'));
 for(const [app,auth,role] of [['student',s,'Student'],['teacher',teacher,'Teacher'],['admin',admin,'Admin']]) {const r=await fetch(base+'/api/auth/me',{headers:{...headers(app),Cookie:[s.Cookie,teacher.Cookie,admin.Cookie].join('; ')}});assert.equal(r.status,200);assert.equal((await r.json()).data.user.role,role);assert.ok(auth.Cookie.startsWith(`study_${app}_session=`));}
 assert.equal((await fetch(base+'/api/auth/me',{headers:{...headers('student'),Cookie:anon.Cookie}})).status,401);
 assert.equal((await fetch(base+'/api/auth/me',{headers:{...headers('student'),Cookie:teacher.Cookie.replace('study_teacher_session','study_student_session')}})).status,401);
 assert.equal((await fetch(base+'/api/auth/me',{headers:{...headers('student'),Origin:'http://localhost:5174',Cookie:s.Cookie}})).status,403);
 assert.equal((await fetch(base+'/api/auth/csrf',{headers:{'X-Study-App':'fake'}})).status,400);
 assert.equal((await fetch(base+'/api/auth/logout',{method:'POST',headers:{'X-Study-App':'student',...s}})).status,403);
 assert.equal((await fetch(base+'/api/auth/logout',{method:'POST',headers:{...headers('student'),...s,'X-CSRF-Token':teacher['X-CSRF-Token']}})).status,403);
 assert.equal((await fetch(base+'/api/auth/logout',{method:'POST',headers:{...headers('student'),...s}})).status,204);
 assert.equal((await fetch(base+'/api/auth/me',{headers:{...headers('teacher'),...teacher}})).status,200);
 const u=repo._state.users.get('user-teacher-1');u.authVersion=1;assert.equal((await fetch(base+'/api/auth/me',{headers:{...headers('teacher'),...teacher}})).status,401);
});

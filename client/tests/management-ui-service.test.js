import {test} from 'node:test'
import assert from 'node:assert/strict'
import {managementPath,managementPage} from '../src/services/management.js'
import {createRealService} from '../src/services/real.js'
test('management paths allow only Admin domains and assigned Teacher topics',()=>{
  assert.equal(managementPath('Admin','memberships','c/1','u/2'),'/api/admin/courses/c%2F1/memberships/u%2F2')
  assert.equal(managementPath('Teacher','topics','c/1'),'/api/courses/c%2F1/topics')
  assert.throws(()=>managementPath('Teacher','users'));assert.throws(()=>managementPath('Student','topics','c'));assert.throws(()=>managementPath('Admin','topics'));assert.throws(()=>managementPath('Admin','../users'))
  assert.throws(()=>managementPage({data:{items:[]}}));assert.deepEqual(managementPage({data:{items:[]},page:{nextCursor:null}}),{items:[],nextCursor:null})
})
test('Admin restores without course reads and management response is rejected after logout',async()=>{
  let resolve;const gate=new Promise(r=>resolve=r);const seen=[]
  const service=createRealService({me:async()=>({data:{user:{userId:'a',role:'Admin'}}}),logout:async()=>{},request:async(path,options)=>{seen.push([path,options]);return gate}})
  await service.bootstrap();assert.equal(service.session().actor.role,'Admin');assert.deepEqual(service.session().courses,[])
  const pending=service.managementList('users');const rejected=assert.rejects(pending,{code:'SESSION_CHANGED'});await service.logout();resolve({data:{items:[]},page:{nextCursor:null}});await rejected;assert.equal(seen[0][0],'/api/admin/users?limit=50');await assert.rejects(service.managementList('users'))
})
test('Student registration sends only name email password and does not sign in automatically',async()=>{
  let sent;const service=createRealService({register:async(...args)=>{sent=args;return {data:{user:{role:'Student'}}}}});await service.register('Name','a@example.test','long-password');assert.deepEqual(sent,['Name','a@example.test','long-password']);assert.equal(service.session().actor,null)
})

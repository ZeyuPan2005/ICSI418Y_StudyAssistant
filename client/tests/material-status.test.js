import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRealService } from '../src/services/real.js'
import { realMaterialStatus } from '../src/state/materialStatus.js'
const data = value => ({data:value}), list = items => data({items})
function fixture(role = 'Student') {
  let status = 'notStarted', failRead = false
  const material = () => ({materialId:'m',courseId:'c',filename:'lecture.pdf',byteSize:100,conversionStatus:status})
  const api = {me:async()=>data({user:{userId:'u',role}}), courses:async()=>list([{courseId:'c'}]), materials:async()=>{if(failRead) throw Error('offline');return list([material()])}, deadlines:async()=>list([]), topics:async()=>list([]), quizzes:async()=>list([]), processMaterial:async()=>{status='failed';throw Error('AI conversion unavailable.')}}
  return {svc:createRealService(api), api, failRead:()=>{failRead=true}, setStatus:s=>{status=s}}
}
test('real conversion failure reconciles persistent failed status for Student and Teacher',async()=>{
  for(const role of ['Student','Teacher']) {const {svc}=fixture(role);await svc.bootstrap();await assert.rejects(svc.process('c','m'),/AI conversion unavailable/);assert.equal(svc.lecture('c','m').status,'unusable')}
})
test('ambiguous conversion failure does not assume retryable status if refresh fails',async()=>{
  const {svc,failRead}=fixture();await svc.bootstrap();failRead();await assert.rejects(svc.process('c','m'),/AI conversion unavailable/);assert.equal(svc.lecture('c','m').status,'unknown')
})
test('conversion status labels accurately gate processing and report failure',()=>{
  for(const status of ['ready','processing','unusable','unknown',undefined]) assert.equal(realMaterialStatus(status).canProcess,false)
  assert.equal(realMaterialStatus('notStarted').canProcess,true);assert.equal(realMaterialStatus('unusable').error,true);assert.equal(realMaterialStatus('unknown').error,true)
})
test('conversion request rejection may still leave material ready on server',async()=>{
  const {svc,api,setStatus}=fixture();await svc.bootstrap();api.processMaterial=async()=>{setStatus('ready');throw Error('connection lost')};await assert.rejects(svc.process('c','m'),/connection lost/);assert.equal(svc.lecture('c','m').status,'ready')
})

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createApiClient} from '../src/services/api.js'
const json=(body)=>new Response(JSON.stringify(body),{headers:{'content-type':'application/json'}})
test('fixed app context is applied to CSRF, login, reads and file fetch; callers cannot override it',async()=>{
 const seen=[];const api=createApiClient({app:'student',fetchImpl:async(url,opts)=>{seen.push([url,opts]);return url.endsWith('/file')?new Response('pdf'):json({data:{csrfToken:'token'}})}})
 await api.login('student@example.test','student-pass');await api.request('/api/courses',{headers:{'x-study-app':'admin'}});const blob=await api.fetchMaterialFile('course/1','material/2');assert.equal(await blob.text(),'pdf');assert.ok(seen.every(([,opts])=>opts.headers['X-Study-App']==='student'&&opts.headers['x-study-app']===undefined&&opts.credentials==='include'));assert.ok(seen.at(-1)[0].endsWith('/course%2F1/materials/material%2F2/file'));assert.throws(()=>createApiClient({app:'unknown'}));
})
test('protected file response is rejected after an authentication epoch changes',async()=>{let resolve;const gate=new Promise(r=>resolve=r);const api=createApiClient({app:'teacher',fetchImpl:async(url)=>url.endsWith('/file')?gate:json({data:{csrfToken:'token'}})});const rejected=assert.rejects(api.fetchMaterialFile('c','m'),{code:'SESSION_CHANGED'});await api.logout();resolve(new Response('old private file'));await rejected;})

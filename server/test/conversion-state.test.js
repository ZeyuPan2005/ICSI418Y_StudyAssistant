const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { contentFor, claimFields, claimable } = require('../conversion-state');
const { createMemoryRepositories } = require('../database/memory-repositories');
const { createMongoRepositories } = require('../database/mongo-repositories');
const { createMaterialRepository } = require('../material-repository');
const { createPersistentMaterialRepository } = require('../database/material-adapter');
const { createAIClient } = require('../ai-client');
const content = () => ({ language:'en', plainText:'Lecture notes', sections:[{sectionId:'s1',title:'Introduction',text:'Lecture notes'}], warnings:[], transcript:{text:'Raw lecture',segments:[{segmentId:'seg-1',startSeconds:0,endSeconds:1.25,text:'Raw lecture'}]} });

test('M5 conversion content validates identity, bounded sections and authentic timestamps; old documents remain readable', () => {
  const value = content(); value.private = 'secret'; value.transcript.segments[0].private = 'secret'; value.sections[0].private = 'secret';
  const result = contentFor('m',value);
  assert.equal(result.materialId,'m');assert.equal(result.transcript.segments[0].endSeconds,1.25);assert.ok(!JSON.stringify(result).includes('secret'));
  const document = content(); delete document.transcript; assert.ok(!('transcript' in contentFor('m',document)));
  const textOnly = content(); textOnly.transcript.segments=[]; assert.deepEqual(contentFor('m',textOnly).transcript.segments,[]);
  for(const mutate of [v=>v.materialId='wrong',v=>v.sections=[],v=>v.sections.push(v.sections[0]),v=>v.transcript.segments[0].startSeconds=-1,v=>v.transcript.segments[0].endSeconds=Infinity,v=>v.transcript.segments[0].endSeconds=602,v=>v.transcript.segments.push(v.transcript.segments[0]),v=>v.transcript.text=' ',v=>v.warnings=[{}],v=>v.plainText='x'.repeat(8*1024*1024)]){
    const invalid=content();mutate(invalid);assert.throws(()=>contentFor('m',invalid),{code:'AI_INVALID_OUTPUT'});
  }
});

test('M5 Memory conversion claim, failure, retry and stale lease cannot overwrite current or ready content', async () => {
  const repo=createMemoryRepositories();const now=Date.now();await repo.createMaterialAndFileReference({id:'m',conversionStatus:'notStarted'});
  const first=claimFields(now,1000);assert.ok(await repo.claimConversion('m',now,first));assert.equal(await repo.claimConversion('m',now,claimFields(now,1000)),null);
  assert.ok(await repo.failConversion('m',first.processingAttemptId,now,'AI_BUSY'));assert.equal((await repo.getMaterial('m')).conversionStatus,'failed');
  const second=claimFields(now,1000);assert.ok(await repo.claimConversion('m',now,second));assert.equal(await repo.publishConversion('m',first.processingAttemptId,now,content()),null);
  await assert.rejects(repo.publishConversion('m',second.processingAttemptId,now,{...content(),sections:[]}),{code:'AI_INVALID_OUTPUT'});assert.equal(await repo.getConvertedContent('m'),null);
  const later=now+1001;const third=claimFields(later,1000);assert.ok(await repo.claimConversion('m',later,third));assert.equal(await repo.failConversion('m',second.processingAttemptId,later,'AI_BUSY'),null);assert.equal(await repo.publishConversion('m',second.processingAttemptId,later,content()),null);
  assert.ok(await repo.publishConversion('m',third.processingAttemptId,later,content()));assert.equal((await repo.getMaterial('m')).conversionStatus,'ready');assert.deepEqual(await repo.getConvertedContent('m'),contentFor('m',content()));assert.equal(await repo.claimConversion('m',later,claimFields(later,1000)),null);
  assert.equal(claimable({conversionStatus:'processing'},later),false);
});

test('M5 material adapters publish content only when ready and preserve protected original bytes', async () => {
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'study-conversion-test-'));
  try {
    const repositories=createMemoryRepositories();
    for(const adapter of [createMaterialRepository({root}),createPersistentMaterialRepository({repositories,root})]) {
      const m=await adapter.put({courseId:'c',uploaderId:'u',file:{originalname:'lecture.wav',buffer:Buffer.from('fixture'),mimetype:'audio/wav'},topicIds:['t'],operationId:'op'});const id=m.materialId||m.id;const now=Date.now(),fields=claimFields(now,5000);
      assert.ok(await adapter.claimConversion(id,now,fields));assert.equal((await adapter.get(id)).convertedContent,undefined);
      assert.ok(await adapter.publishConversion(id,fields.processingAttemptId,now,content()));assert.equal((await adapter.get(id)).convertedContent.transcript.text,'Raw lecture');assert.equal((await adapter.readFile(m)).toString(),'fixture');
      assert.equal(await adapter.failConversion(id,fields.processingAttemptId,now,'AI_BUSY'),null);
    }
  } finally {await fs.rm(root,{recursive:true,force:true});}
});

// Transaction double: verify conditional filters, rollback, session use and uncertain commit reconciliation.
function mongoFixture() {
  const now=Date.now();let material={id:'m',conversionStatus:'notStarted'},stored=null,mode='normal';const calls=[];
  const matches=(q)=>{
    if(q.id && q.id!==material.id)return false;
    if(q.conversionStatus && q.conversionStatus!==material.conversionStatus)return false;
    if(q.processingAttemptId!==undefined && q.processingAttemptId!==material.processingAttemptId)return false;
    if(q.processingLeaseUntil?.$gt && !(material.processingLeaseUntil>q.processingLeaseUntil.$gt))return false;
    if(q.$or && !(['notStarted','failed'].includes(material.conversionStatus) || (material.conversionStatus==='processing' && typeof material.processingLeaseUntil==='string' && material.processingLeaseUntil<=q.$or[1].processingLeaseUntil.$lte)))return false;
    return true;
  };
  const session={async withTransaction(fn){const before=structuredClone(material),old=structuredClone(stored);try{await fn();}catch(e){material=before;stored=old;throw e;}if(mode==='ambiguous')throw Error('commit acknowledgement lost');},async endSession(){calls.push('end');}};
  const db={_studyAssistantClient:{startSession:()=>session},collection:name=>name==='lectureMaterials'?{
    async findOneAndUpdate(q,u,o){calls.push({q,u,o});if(!matches(q))return null;material={...material,...u.$set};return {...material};},async findOne(q){return matches(q)?{...material}:null;}
  }:{async replaceOne(q,value,options){assert.equal(options.session,session);assert.equal(q.materialId,'m');if(mode==='fail')throw Error('write failed');stored=structuredClone(value);},async findOne(){return stored;}}};
  return {repo:createMongoRepositories(db),now,calls,session,state:()=>({material,stored}),setMode:v=>{mode=v;}};
}
test('M5 Mongo conversion uses conditional claims and transactional publication with rollback and ambiguous commit reconciliation', async () => {
  const {repo,now,calls,session,state,setMode}=mongoFixture();const fields=claimFields(now,60000);assert.ok(await repo.claimConversion('m',now,fields));assert.equal(await repo.claimConversion('m',now,claimFields(now,60000)),null);assert.equal(await repo.publishConversion('m','stale',now,content()),null);
  setMode('fail');await assert.rejects(repo.publishConversion('m',fields.processingAttemptId,now,content()),/write failed/);assert.equal(state().material.conversionStatus,'processing');assert.equal(state().stored,null);
  setMode('ambiguous');assert.ok(await repo.publishConversion('m',fields.processingAttemptId,now,content()));assert.equal(state().material.conversionStatus,'ready');assert.deepEqual(state().stored,contentFor('m',content()));assert.equal(await repo.failConversion('m',fields.processingAttemptId,now,'AI_BUSY'),null);assert.ok(calls.some(x=>x.o?.session===session));assert.equal(calls.filter(x=>x==='end').length,3);
});

test('M5 AI client correlates material, preserves timeout/size codes, and excludes separate transcript from regular quiz request', async () => {
  const input={bytes:Buffer.from('x'),filename:'x.wav',mimeType:'audio/wav',materialId:'m'};
  for(const id of [undefined,'other']) {const client=createAIClient({fetchImpl:async()=>new Response(JSON.stringify({data:{...content(),materialId:id}}))});await assert.rejects(client.convertMaterial(input),{code:'AI_INVALID_RESPONSE'});}
  for(const [status,code] of [[504,'AI_SERVICE_TIMEOUT'],[413,'FILE_TOO_LARGE'],[503,'AI_BUSY']]) {const client=createAIClient({fetchImpl:async()=>new Response(JSON.stringify({error:{code,message:'private'}}),{status})});await assert.rejects(client.convertMaterial(input),e=>e.status===status&&e.code===code&&!e.message.includes('private'));}
  let payload;const client=createAIClient({fetchImpl:async(_url,options)=>{payload=JSON.parse(options.body);return new Response(JSON.stringify({data:{questions:[]}}));}});
  await client.generateQuiz({materialId:'m',courseId:'c',topicIds:['t'],content:content()});assert.equal(payload.content.plainText,'Lecture notes');assert.ok(!('transcript' in payload.content));
});

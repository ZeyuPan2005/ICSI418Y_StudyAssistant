import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateFile, supportedFormats } from '../src/services/demo.js'
import { realMaterialStatus } from '../src/state/materialStatus.js'
import { lectureContentView, formatTimestamp } from '../src/state/lectureContent.js'

test('M5 real-only MP4 upload validates size and known MIME without modifying legacy demo scope',()=>{
  const file={name:'lecture.MP4',size:1024,type:'video/mp4'}
  assert.ok(supportedFormats(true).includes('mp4'));assert.ok(!supportedFormats(false).includes('mp4'))
  assert.doesNotThrow(()=>validateFile(file,true));assert.throws(()=>validateFile(file),/Unsupported/)
  assert.throws(()=>validateFile({...file,type:'audio/wav'},true),/Unsupported/);assert.throws(()=>validateFile({...file,size:0},true),/empty/);assert.throws(()=>validateFile({...file,size:25*1024*1024+1},true),/size/)
  assert.doesNotThrow(()=>validateFile({name:'slides.pdf',size:1,type:'application/pdf'},true))
})
test('M5 retry UI requires server-authoritative eligibility and keeps unknown or ready states protected',()=>{
  assert.equal(realMaterialStatus('unusable',true,'AI_BUSY').canProcess,true);assert.match(realMaterialStatus('unusable',true,'AI_BUSY').message,/worker is busy/)
  assert.equal(realMaterialStatus('processing',true).canProcess,true);assert.equal(realMaterialStatus('processing',false).canProcess,false)
  assert.equal(realMaterialStatus('unusable',undefined).canProcess,false);assert.equal(realMaterialStatus('unknown',true).canProcess,false);assert.equal(realMaterialStatus('ready',true).canProcess,false)
})
test('M5 lecture view preserves source text, authentic timestamps and text-only/document compatibility',()=>{
  const document={language:'en',plainText:'Notes',sections:[{sectionId:'s1',title:'Lesson',text:'Notes'}],warnings:[]}
  assert.equal(lectureContentView(document).transcript,null)
  const content={...document,transcript:{text:'Original speech',segments:[{segmentId:'seg-1',startSeconds:0,endSeconds:1.25,text:'Original speech'}]}}
  assert.equal(lectureContentView(content).transcript.text,'Original speech');assert.equal(lectureContentView(content).transcript.segments[0].label,'00:00.000 – 00:01.250')
  assert.deepEqual(lectureContentView({...document,transcript:{text:'Original speech',segments:[]}}).transcript.segments,[])
  assert.equal(formatTimestamp(61.25),'01:01.250');assert.equal(formatTimestamp(NaN),null)
  assert.equal(lectureContentView({...document,transcript:{text:'Original speech',segments:[{segmentId:'s',startSeconds:-1,endSeconds:0,text:'bad'}]}}),null)
})

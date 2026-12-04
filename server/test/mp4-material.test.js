const test=require('node:test');
const assert=require('node:assert/strict');
const {validateUpload,materialLimit}=require('../material-repository');
test('M5 MP4 upload accepts only matching video/mp4 MIME, preserves legacy formats and rejects empty or oversized files',()=>{
  const file=(name,type,bytes=4)=>({originalname:name,mimetype:type,buffer:Buffer.alloc(bytes)});
  for(const [name,mime] of [['lecture.MP4','video/mp4'],['lecture.wav','audio/wav'],['lecture.wav','audio/x-wav'],['lecture.mp3','audio/mpeg'],['lecture.pdf','application/pdf'],['slides.pptx','application/vnd.openxmlformats-officedocument.presentationml.presentation']])assert.doesNotThrow(()=>validateUpload(file(name,mime),['topic']));
  for(const [name,mime] of [['lecture.mp4','audio/wav'],['lecture.mp4','application/octet-stream'],['lecture.exe','video/mp4']])assert.throws(()=>validateUpload(file(name,mime),['topic']),{code:'UNSUPPORTED_FILE_TYPE'});
  const old=process.env.MATERIAL_MAX_BYTES;try{process.env.MATERIAL_MAX_BYTES='NaN';assert.throws(()=>materialLimit(),/Invalid/);process.env.MATERIAL_MAX_BYTES=String(25*1024*1024+1);assert.throws(()=>materialLimit(),/Invalid/);}finally{if(old===undefined)delete process.env.MATERIAL_MAX_BYTES;else process.env.MATERIAL_MAX_BYTES=old;}
  assert.throws(()=>validateUpload(file('lecture.mp4','video/mp4',0),['topic']),{code:'INVALID_FILE'});assert.throws(()=>validateUpload(file('lecture.mp4','video/mp4'),['topic'],3),{code:'FILE_TOO_LARGE'});
});

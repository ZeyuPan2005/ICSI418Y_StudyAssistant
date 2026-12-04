const { claimable, owns, contentFor } = require('./conversion-state');
const path = require('node:path');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');

const formats = new Map([
  ['.pdf', new Set(['application/pdf'])],
  ['.pptx', new Set(['application/vnd.openxmlformats-officedocument.presentationml.presentation'])],
  ['.mp3', new Set(['audio/mpeg'])],
  ['.wav', new Set(['audio/wav', 'audio/x-wav'])],
  ['.mp4', new Set(['video/mp4'])],
]);

function safeFilename(filename) { return path.basename(filename || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120); }
const MAX_MATERIAL_BYTES = 25 * 1024 * 1024;
function materialLimit() {
  const bytes = Number(process.env.MATERIAL_MAX_BYTES || MAX_MATERIAL_BYTES);
  if (!Number.isSafeInteger(bytes) || bytes <= 0 || bytes > MAX_MATERIAL_BYTES) throw Error('Invalid material file size limit.');
  return bytes;
}
function validateUpload(file, topicIds, maxBytes = materialLimit()) {
  if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) throw Object.assign(new Error('A non-empty file is required.'), { code: 'INVALID_FILE', status: 400 });
  if (file.buffer.length > maxBytes) throw Object.assign(new Error('File exceeds the maximum supported size.'), { code: 'FILE_TOO_LARGE', status: 413 });
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!formats.has(ext) || !formats.get(ext).has(file.mimetype)) throw Object.assign(new Error('Unsupported or invalid file type.'), { code: 'UNSUPPORTED_FILE_TYPE', status: 415 });
  if (!Array.isArray(topicIds) || topicIds.length < 1 || topicIds.some(id => typeof id !== 'string' || !id.trim())) throw Object.assign(new Error('At least one valid topic is required.'), { code: 'INVALID_TOPIC_SELECTION', status: 422 });
}

function createMaterialRepository({ root = process.env.MATERIAL_STORAGE_ROOT || path.join(require('node:os').tmpdir(), 'study-assistant-materials') } = {}) {
  const materials = new Map();
  const quizzes = new Map();
  async function put({ courseId, uploaderId, file, topicIds, operationId }) {
    await fs.mkdir(root, { recursive: true });
    const materialId = randomUUID(); const storageKey = `${materialId}-${safeFilename(file.originalname)}`; const filePath = path.join(root, storageKey);
    await fs.writeFile(filePath, file.buffer, { flag: 'wx' });
    const material = { materialId, courseId, uploaderId, filename: safeFilename(file.originalname), format: path.extname(file.originalname).slice(1).toUpperCase(), byteSize: file.buffer.length, topicIds: [...new Set(topicIds)], storageKey, filePath, storageState: 'stored', conversionStatus: 'notStarted', operationId, createdAt: new Date().toISOString() };
    materials.set(materialId, material); return material;
  }
  return { materials, quizzes, put,
    async claimConversion(id,now,fields){const m=materials.get(id);if(!claimable(m,now))return null;Object.assign(m,fields);return {...m};},
    async failConversion(id,token,now,code){const m=materials.get(id);if(!owns(m,token,now))return null;Object.assign(m,{conversionStatus:'failed',conversionErrorCode:code});return {...m};},
    async publishConversion(id,token,now,value){const m=materials.get(id);if(!owns(m,token,now))return null;const content=contentFor(id,value);Object.assign(m,{conversionStatus:'ready',convertedContent:content,conversionErrorCode:null});return {...m};}, get: id => materials.get(id), list: courseId => [...materials.values()].filter(x => x.courseId === courseId), async readFile(material) { return fs.readFile(material.filePath); }, createQuiz(quiz) { quizzes.set(quiz.quizId || quiz.id, quiz); return quiz; }, findQuizForOperation: async (studentId, operationId, courseId, materialId) => [...quizzes.values()].find(x => x.studentId === studentId && x.generationOperationId === operationId && (!courseId || x.courseId === courseId) && (!materialId || x.materialId === materialId)) || null };
}

module.exports = { createMaterialRepository, validateUpload, materialLimit, formats };

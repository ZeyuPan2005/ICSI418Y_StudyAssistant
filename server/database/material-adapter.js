const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { validateUpload } = require('../material-repository');

function createPersistentMaterialRepository({ repositories, root = process.env.MATERIAL_STORAGE_ROOT || path.join(os.tmpdir(), 'study-assistant-materials') } = {}) {
  if (!repositories) throw new Error('repositories are required');
  const filePath = material => path.join(root, material.storageKey);
  const hydrate = async material => { if (!material) return null; const converted = material.conversionStatus === 'ready' ? await repositories.getConvertedContent(material.id || material.materialId) : null; return { ...material, materialId: material.materialId || material.id, ...(converted ? { convertedContent: converted } : {}) }; };
  return {
    async put({ courseId, uploaderId, file, topicIds, operationId }) {
      await fs.mkdir(root, { recursive: true });
      const id = randomUUID(); const storageKey = `${id}-${String(file.originalname || 'material').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)}`;
      await fs.writeFile(path.join(root, storageKey), file.buffer, { flag: 'wx' });
      const material = { id, materialId: id, courseId, uploaderId, filename: path.basename(file.originalname), format: path.extname(file.originalname).slice(1).toUpperCase(), byteSize: file.buffer.length, topicIds: [...new Set(topicIds)], storageKey, storageState: 'stored', conversionStatus: 'notStarted', operationId, createdAt: new Date().toISOString() };
      try { return await repositories.createMaterialAndFileReference(material); } catch (error) { await fs.rm(path.join(root, storageKey), { force: true }); throw error; }
    },
    async get(id) { return hydrate(await repositories.getMaterial(id)); },
    async list(courseId) { return Promise.all((await repositories.listMaterials(courseId)).map(hydrate)); },
    async listTopics(courseId) { return repositories.listTopics(courseId); },
    async readFile(material) { return fs.readFile(filePath(material)); },
    async claimConversion(id, now, fields) {return hydrate(await repositories.claimConversion(id,now,fields));},
    async failConversion(id, token, now, code) {return hydrate(await repositories.failConversion(id,token,now,code));},
    async publishConversion(id, token, now, value) {return hydrate(await repositories.publishConversion(id,token,now,value));},
    async setConversionState(id, expected, update) { return hydrate(await repositories.setMaterialConversionState(id, expected, update)); },
    async storeConvertedContent(content) { await repositories.storeConvertedContent(content); return hydrate(await repositories.getMaterial(content.materialId)); },
    async createQuiz(quiz) { return repositories.createQuizSnapshot(quiz); },
    async findQuizForOperation(studentId, operationId, courseId, materialId) { return repositories.findQuizForOperation(studentId, operationId, courseId, materialId); },
    async getSafeQuiz(id, studentId) { return repositories.getSafeQuiz(id, studentId); },
    validateUpload,
  };
}

module.exports = { createPersistentMaterialRepository };

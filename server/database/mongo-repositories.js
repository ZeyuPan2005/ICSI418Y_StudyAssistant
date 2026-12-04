const { contentFor, conflict } = require('../conversion-state');
const crypto = require('node:crypto');
const { listSubmittedResultsByCourse } = require('./submitted-results-query');
const { mongoPage } = require('./management-query');

const COLLECTIONS = ['users','courses','courseMemberships','topics','lectureMaterials','convertedContents','questions','quizzes','attempts','results','deadlines'];

async function connectMongo({ uri = process.env.MONGO_URI, dbName = process.env.MONGO_DB_NAME || 'study_assistant' } = {}) {
  if (!uri) throw new Error('MONGO_URI is required for MongoDB repositories.');
  const { MongoClient } = require('mongodb');
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: Number(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS || 5000), maxPoolSize: Number(process.env.MONGO_MAX_POOL_SIZE || 10) });
  await client.connect();
  const db = client.db(dbName); db._studyAssistantClient = client;
  return { client, db, close: () => client.close() };
}

async function ensureIndexes(db) {
  await Promise.all([
    ...['users','courses','courseMemberships','topics'].map(name=>db.collection(name).createIndex({id:1},{unique:true})),
    db.collection('users').createIndex({ normalizedEmail: 1 }, { unique: true }),
    db.collection('courses').createIndex({ code: 1, academicYear: 1, term: 1, section: 1 }, { unique: true }),
    db.collection('courseMemberships').createIndex({ userId: 1, courseId: 1 }, { unique: true }),
    db.collection('topics').createIndex({ courseId: 1, normalizedName: 1 }, { unique: true }),
    db.collection('lectureMaterials').createIndex({ courseId: 1, createdAt: -1 }),
    db.collection('lectureMaterials').createIndex({ uploaderId: 1, courseId: 1, operationId: 1 }, { unique: true }),
    db.collection('convertedContents').createIndex({ materialId: 1 }, { unique: true }),
    db.collection('quizzes').createIndex({ studentId: 1, courseId: 1, createdAt: -1 }),
    db.collection('quizzes').createIndex({ studentId: 1, generationOperationId: 1 }, { unique: true, sparse: true }),
    db.collection('attempts').createIndex({ quizId: 1 }, { unique: true }),
    db.collection('results').createIndex({ attemptId: 1 }, { unique: true }),
    db.collection('results').createIndex({ studentId: 1, courseId: 1, submittedAt: -1 }),
    db.collection('deadlines').createIndex({ courseId: 1, dueDate: 1 }),
  ]);
}

function createMongoRepositories(db) {
  const unwrap = result => result && Object.prototype.hasOwnProperty.call(result, 'value') ? result.value : result;
  const after = result => unwrap(result) || null;
  const c = name => db.collection(name);
  return {
    async findUserByEmailAnyState(email) { return c('users').findOne({ normalizedEmail: String(email).trim().toLowerCase() }); },
    async findUserByEmail(email) { return c('users').findOne({ normalizedEmail: email.trim().toLowerCase(), accountState: 'active' }); },
    async findUserById(userId) { return c('users').findOne({ id: userId }); },
    async createUser(user) { await c('users').insertOne(user); return user; },
    async listUsersForManagement(query) { return mongoPage(c('users'),query,['displayName','normalizedEmail'],{_id:0,salt:0,passwordHash:0,authVersion:0}); },
    async updateUserForManagement(id,expected,fields) {
      const query={id,role:{$in:['Student','Teacher']},accountState:expected.accountState,normalizedEmail:expected.normalizedEmail,...(expected.authVersion===0?{$or:[{authVersion:0},{authVersion:{$exists:false}}]}:{authVersion:expected.authVersion})};
      const allowed=Object.fromEntries(Object.entries(fields).filter(([k])=>['displayName','email','normalizedEmail','accountState','authVersion'].includes(k)));
      return after(await c('users').findOneAndUpdate(query,{$set:allowed},{returnDocument:'after'}));
    },
    async findAssignedCourses(userId) { const memberships = await c('courseMemberships').find({ userId, state: 'active' }).toArray(); return c('courses').find({ id: { $in: memberships.map(x => x.courseId) }, state: 'active' }).toArray(); },
    async findCourseMembershipAnyState(userId, courseId) { return c('courseMemberships').findOne({ userId, courseId }); },
    async findCourseMembership(userId, courseId) { return c('courseMemberships').findOne({ userId, courseId, state: 'active' }); },
    async findCourseAnyState(courseId) { return c('courses').findOne({ id: courseId }); },
    async findCourse(courseId) { return c('courses').findOne({ id: courseId, state: 'active' }); },
    async createCourse(course) { await c('courses').insertOne(course); return course; },
    async listCoursesForManagement(query) { return mongoPage(c('courses'),query,['code','name','academicYear','section'],{_id:0}); },
    async updateCourseForManagement(id,expected,fields) { const allowed=Object.fromEntries(Object.entries(fields).filter(([k])=>['name','state'].includes(k))); return after(await c('courses').findOneAndUpdate({id,state:expected.state,name:expected.name},{$set:allowed},{returnDocument:'after'})); },
    async createMembership(membership) { await c('courseMemberships').insertOne(membership); return membership; },
    async createTopic(topic) { await c('topics').insertOne(topic); return topic; },
    async listTopicsAnyState(courseId) { return c('topics').find({ courseId }).sort({ normalizedName: 1 }).toArray(); },
    async listTopics(courseId) { return c('topics').find({ courseId, state: 'active' }).sort({ normalizedName: 1 }).toArray(); },
    async findTopicAnyState(courseId,id) { return c('topics').findOne({courseId,id}); },
    async listTopicsForManagement(query) { return mongoPage(c('topics'),query,['name','normalizedName'],{_id:0}); },
    async updateTopicForManagement(courseId,id,expected,fields) { const allowed=Object.fromEntries(Object.entries(fields).filter(([k])=>['name','normalizedName','state'].includes(k)));return after(await c('topics').findOneAndUpdate({courseId,id,state:expected.state,normalizedName:expected.normalizedName},{$set:allowed},{returnDocument:'after'})); },
    async listMembershipsForManagement(query) { return mongoPage(c('courseMemberships'),query,[],{_id:0}); },
    async getUsersForManagement(ids) { return ids.length?c('users').find({id:{$in:ids}},{projection:{_id:0,id:1,displayName:1,email:1,role:1,accountState:1}}).toArray():[]; },
    async updateMembershipForManagement(courseId,userId,expectedState,state) { return after(await c('courseMemberships').findOneAndUpdate({courseId,userId,state:expectedState},{$set:{state}},{returnDocument:'after'})); },
    async createMaterialAndFileReference(material) { await c('lectureMaterials').insertOne(material); return material; },
    async getMaterial(materialId) { return c('lectureMaterials').findOne({ id: materialId }); },
    async listMaterials(courseId) { return c('lectureMaterials').find({ courseId }).sort({ createdAt: -1 }).toArray(); },
    async claimConversion(id, now, fields) {return after(await c('lectureMaterials').findOneAndUpdate({id,$or:[{conversionStatus:{$in:['notStarted','failed']}},{conversionStatus:'processing',processingLeaseUntil:{$type:'string',$lte:new Date(now).toISOString()}}]},{$set:fields},{returnDocument:'after'}));},
    async failConversion(id, token, now, code) {return after(await c('lectureMaterials').findOneAndUpdate({id,conversionStatus:'processing',processingAttemptId:token,processingLeaseUntil:{$gt:new Date(now).toISOString()}},{$set:{conversionStatus:'failed',conversionErrorCode:code}},{returnDocument:'after'}));},
    async publishConversion(id, token, now, value) {
      const content=contentFor(id,value);const client=db._studyAssistantClient;if(!client)throw Error('Mongo conversion requires a transaction-capable client.');
      const session=client.startSession();let output=null;
      try {await session.withTransaction(async()=>{output=null;const m=after(await c('lectureMaterials').findOneAndUpdate({id,conversionStatus:'processing',processingAttemptId:token,processingLeaseUntil:{$gt:new Date(Math.max(now,Date.now())).toISOString()}},{$set:{conversionStatus:'ready',conversionErrorCode:null}},{session,returnDocument:'after'}));if(!m)throw conflict();await c('convertedContents').replaceOne({materialId:id},content,{upsert:true,session});output=m;});return output;}
      catch(e){const m=await c('lectureMaterials').findOne({id,conversionStatus:'ready',processingAttemptId:token});if(m&&await c('convertedContents').findOne({materialId:id}))return m;if(e.code==='CONVERSION_CONFLICT')return null;throw e;}
      finally{await session.endSession();}
    },
    async setMaterialConversionState(materialId, expectedState, update) { const result = await c('lectureMaterials').findOneAndUpdate({ id: materialId, conversionStatus: expectedState }, { $set: { ...update, updatedAt: new Date().toISOString() } }, { returnDocument: 'after' }); return after(result); },
    async storeConvertedContent(content) { await c('convertedContents').replaceOne({ materialId: content.materialId }, content, { upsert: true }); return content; },
    async getConvertedContent(materialId) { return c('convertedContents').findOne({ materialId }); },
    async createQuizSnapshot(quiz) { await c('quizzes').insertOne(quiz); return quiz; },
    async getQuiz(id) { return c('quizzes').findOne({ id }); },
    async listQuizzes(studentId) { return c('quizzes').find({ studentId }).sort({ createdAt: -1 }).toArray(); },
    async findQuizForOperation(studentId, operationId, courseId, materialId) { return c('quizzes').findOne({ studentId, generationOperationId: operationId, ...(courseId ? { courseId } : {}), ...(materialId ? { materialId } : {}) }); },
    async getSafeQuiz(quizId, studentId) { const quiz = await c('quizzes').findOne({ id: quizId, studentId }); if (!quiz) return null; return { ...quiz, items: quiz.items.map(({ correctOptionId, explanation, ...safe }) => safe) }; },
    async getOrCreateAttempt(quizId, studentId) { const result = await c('attempts').findOneAndUpdate({ quizId, studentId }, { $setOnInsert: { id: `attempt-${crypto.randomUUID()}`, quizId, studentId, state: 'draft', revision: 0, answers: {}, createdAt: new Date().toISOString() } }, { upsert: true, returnDocument: 'after' }); return after(result); },
    async getAttemptByQuiz(quizId, studentId) { return c('attempts').findOne({ quizId, studentId }); },
    async replaceDraftAnswers(attemptId, expectedRevision, answers) { const result = await c('attempts').findOneAndUpdate({ id: attemptId, state: 'draft', revision: expectedRevision }, { $set: { answers, revision: expectedRevision + 1, updatedAt: new Date().toISOString() } }, { returnDocument: 'after' }); return after(result); },
    async getAttempt(attemptId) { return c('attempts').findOne({ id: attemptId }); },
    async getResultByAttempt(attemptId) { return c('results').findOne({ attemptId }); },
    async listSubmittedResultsByCourse(courseId, query) {
      const batch = (name, ids, projection) => ids.length ? c(name).find({ id: { $in: ids } }, { projection, collation: { locale: 'simple' } }).toArray() : Promise.resolve([]);
      return listSubmittedResultsByCourse({
        results: async (course, student, after, limit) => c('results').find({
          courseId: course, ...(student === undefined ? {} : { studentId: student }),
          ...(after ? { $or: [{ submittedAt: { $lt: after.submittedAt } }, { submittedAt: after.submittedAt, id: { $lt: after.id } }] } : {}),
        }, { projection: { _id: 0, id: 1, courseId: 1, quizId: 1, attemptId: 1, studentId: 1, score: 1, total: 1, percentage: 1, submittedAt: 1 }, collation: { locale: 'simple' } }).sort({ submittedAt: -1, id: -1 }).limit(limit).toArray(),
        quizzes: ids => batch('quizzes', ids, { _id: 0, id: 1, courseId: 1, studentId: 1, materialId: 1, title: 1, kind: 1 }),
        attempts: ids => batch('attempts', ids, { _id: 0, id: 1, quizId: 1, studentId: 1, state: 1, resultId: 1, submittedAt: 1 }),
        users: ids => batch('users', ids, { _id: 0, id: 1, displayName: 1, role: 1 }),
        materials: ids => batch('lectureMaterials', ids, { _id: 0, id: 1, courseId: 1, filename: 1 }),
      }, courseId, query);
    },
    async getResultById(resultId) { return c('results').findOne({ id: resultId }); },
    async finalizeAttemptOnce({ attemptId, studentId, expectedRevision, answers, result }) {
      const client = db._studyAssistantClient;
      if (!client) throw new Error('Mongo repositories require a connected MongoClient for finalization.');
      const session = client.startSession();
      let output;
      try { await session.withTransaction(async () => {
        const updated = after(await c('attempts').findOneAndUpdate({ id: attemptId, studentId, state: 'draft', revision: expectedRevision }, { $set: { state: 'submitted', answers, resultId: result.id, submittedAt: result.submittedAt, revision: expectedRevision + 1 } }, { session, returnDocument: 'after' }));
        if (!updated) throw Object.assign(new Error('Attempt revision conflict or already submitted.'), { code: 'ATTEMPT_CONFLICT' });
        await c('results').insertOne(result, { session }); output = result;
      }); } catch (error) {
        if (error?.code === 11000) return (await c('results').findOne({ attemptId })) || null;
        throw error;
      } finally { await session.endSession(); }
      return output;
    },
    async listDeadlines(courseId) { return c('deadlines').find({ courseId }).sort({ dueDate: 1 }).toArray(); },
    async createDeadline(deadline) { await c('deadlines').insertOne(deadline); return deadline; },
    async updateDeadline(deadlineId, expectedRevision, update) { const result = await c('deadlines').findOneAndUpdate({ id: deadlineId, courseId: update.courseId, revision: expectedRevision }, { $set: { ...update, revision: expectedRevision + 1, updatedAt: new Date().toISOString() } }, { returnDocument: 'after' }); return after(result); },
    async deleteDeadline(deadlineId, courseId) { const result = await c('deadlines').deleteOne({ id: deadlineId, courseId }); return result.deletedCount === 1; },
  };
}

module.exports = { COLLECTIONS, connectMongo, ensureIndexes, createMongoRepositories };

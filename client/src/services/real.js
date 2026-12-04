import { createApiClient, ApiError } from './api.js'
import { validateFile, deadlineErrors } from './demo.js'
import { managementPath, managementPage } from './management.js'
import { supportsCourseRole } from '../state/courseContext.js'

const id = value => value || ''
const uuid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`

export function createRealService(api = createApiClient({ baseUrl: import.meta.env.VITE_API_BASE_URL || '' })) {
  const state = { user: null, courses: [], course: null, loading: true, materials: new Map(), quizzes: new Map(), results: new Map(), deadlines: new Map(), topics: new Map() }
  let revision = 0; const subscribers = new Set()
  function notify() { revision++; subscribers.forEach(fn => fn()) }
  let identityEpoch = 0
  let authBusy = false
  const practiceOperations = new Map(), practicePending = new Map()
  function assertIdentity(epoch) {
    if (epoch !== identityEpoch) throw new ApiError('The session changed. Please retry in your current session.', { code: 'SESSION_CHANGED' })
  }
  async function checked(epoch, request) {
    assertIdentity(epoch)
    try { const value = await request(); assertIdentity(epoch); return value }
    catch (error) { assertIdentity(epoch); throw error }
  }
  function clearIdentity() {
    state.user = null; state.courses = []; state.course = null; state.error = null
    for (const cache of [state.materials, state.quizzes, state.results, state.deadlines, state.topics, practiceOperations, practicePending]) cache.clear()
  }
  async function authTransition(action) {
    if (authBusy) throw new ApiError('An authentication operation is already running.', { code: 'AUTH_BUSY' })
    authBusy = true
    const epoch = ++identityEpoch
    clearIdentity(); state.loading = true; notify()
    try { return await action(epoch) }
    catch (error) { clearIdentity(); state.error = error; throw error }
    finally { authBusy = false; state.loading = false; notify() }
  }
  function courseView(value) { return { ...value, id: value.courseId || value.id, courseId: value.courseId || value.id, code: value.code || value.courseCode, name: value.name || value.title } }
  function materialView(value) { return { ...value, id: value.materialId || value.id, course: value.courseId, title: value.filename, filename: value.filename, size: value.byteSize, topicIds: value.topicIds || [], status: value.conversionStatus === 'ready' ? 'ready' : value.conversionStatus === 'failed' ? 'unusable' : value.conversionStatus, readyAt: null } }
  function quizView(value) {
    const items = (value.items || []).map(item => ({ id: item.snapshotQuestionId, topic: item.topicIds?.join(' · ') || '', prompt: item.prompt, options: (item.options || []).map(option => typeof option === 'string' ? option : option.text), optionIds: (item.options || []).map(option => typeof option === 'string' ? option : option.optionId) }))
    return { ...value, id: value.quizId || value.id, course: value.courseId, kind: value.kind || 'regular', title: value.title || (value.kind === 'practice' ? 'Practice quiz' : 'Lecture quiz'), sourceResult: value.sourceResultId || null, items: items.map(item => item.id), questions: items, attempt: value.attempt ? attemptView(value.attempt, items) : { id: null, status: 'draft', answers: {} }, resultId: value.attempt?.resultId || null }
  }
  function attemptView(value, questions = []) {
    const answerIds = value?.answers || {}; const answers = Object.fromEntries(Object.entries(answerIds).map(([questionId, optionId]) => { const question = questions.find(item => item.id === questionId); return [questionId, question ? question.optionIds.indexOf(optionId) : -1] }).filter(([, choice]) => choice >= 0))
    return { ...value, id: value.attemptId || value.id, status: value.state || value.status, answers }
  }
  function resultView(value, quiz = null) {
    const rows = (value.feedback || []).map(item => { const question = quiz?.questions?.find(row => row.id === item.snapshotQuestionId); const options = question?.options || [item.chosenOptionId || 'No answer', item.correctOptionId]; return { id: item.snapshotQuestionId, prompt: question?.prompt || item.snapshotQuestionId, topic: question?.topic || '', options, selected: question ? question.optionIds.indexOf(item.chosenOptionId) : 0, key: question ? question.optionIds.indexOf(item.correctOptionId) : 1, correct: item.correct } })
    const missedIds = value.missedQuestionIds || []; const missedTopics = missedIds.map(questionId => quiz?.questions?.find(question => question.id === questionId)?.topic || questionId); const hasTopics = missedIds.length > 0 && missedTopics.some((topic, index) => topic !== missedIds[index])
    return { ...value, id: value.resultId || value.id, student: value.studentId || state.user?.userId, course: value.courseId || quiz?.course, quiz: quiz ? { id: quiz.id, title: quiz.title, kind: quiz.kind || 'regular', course: quiz.course } : null, rows, missed: [...new Set(missedTopics)], missedLabel: hasTopics ? 'Missed topics' : 'Missed questions' }
  }
  function teacherSummary(value) {
    if (!value || typeof value.resultId !== 'string' || typeof value.studentName !== 'string' || typeof value.quizTitle !== 'string' || !['regular', 'practice'].includes(value.kind) || !Number.isInteger(value.total) || value.total < 1 || !Number.isInteger(value.score) || value.score < 0 || value.score > value.total || !Number.isFinite(value.percentage) || !Number.isFinite(Date.parse(value.submittedAt))) throw Error('Invalid result summary response.')
    return { id: value.resultId, studentId: value.studentId, studentName: value.studentName, quizId: value.quizId, quizTitle: value.quizTitle, kind: value.kind, score: value.score, total: value.total, percentage: value.percentage, submittedAt: value.submittedAt }
  }
  function teacherQuestion(value) {
    if (!value || typeof value.snapshotQuestionId !== 'string' || typeof value.prompt !== 'string' || !Array.isArray(value.options) || !Array.isArray(value.topicIds) || typeof value.correct !== 'boolean') throw Error('Invalid question response.')
    const ids = value.options.map(option => option.optionId), selected = ids.indexOf(value.chosenOptionId), key = ids.indexOf(value.correctOptionId)
    if (selected < 0 || key < 0 || new Set(ids).size !== ids.length || value.correct !== (selected === key)) throw Error('Invalid question answer response.')
    return { id: value.snapshotQuestionId, prompt: value.prompt, options: value.options.map(option => option.text), selected, key, correct: value.correct, topic: value.topicIds.join(' · '), explanation: value.explanation }
  }
  function topicView(value) { return { id: value.topicId || value.id, name: value.name || value.title || value.topicId || value.id } }
  function deadlineView(value) { return { ...value, id: value.deadlineId || value.id, course: value.courseId, date: value.dueDate } }
  function actor() { return state.user && { id: state.user.userId || state.user.id, name: state.user.displayName || state.user.name, role: state.user.role, email: state.user.email } }
  async function loadCourse(courseId, epoch = identityEpoch) {
    const [materials, deadlines, topics] = await checked(epoch, () => Promise.all([api.materials(courseId), api.deadlines(courseId), api.topics(courseId)]))
    assertIdentity(epoch)
    const quizzes = state.user?.role === 'Student' ? await checked(epoch, () => api.quizzes()) : { data: { items: [] } }
    assertIdentity(epoch)
    state.materials.set(courseId, (materials.data?.items || []).map(materialView)); state.deadlines.set(courseId, (deadlines.data?.items || []).map(deadlineView)); state.topics.set(courseId, topics.data?.items || [])
    const owned = (quizzes.data?.items || []).filter(value => value.courseId === courseId)
    for (const value of owned) { const detail = await checked(epoch, () => api.quiz(value.quizId)); assertIdentity(epoch); state.quizzes.set(value.quizId, quizView(detail.data)) }
    const courseQuizzes = [...state.quizzes.values()].filter(value => value.course === courseId)
    for (const value of courseQuizzes) if (value.resultId) {
      try { const result = await checked(epoch, () => api.result(value.resultId)); assertIdentity(epoch); state.results.set(value.resultId, resultView(result.data, value)) }
      catch (error) { assertIdentity(epoch); /* Keep the list usable when a result is unavailable. */ }
    }
    assertIdentity(epoch); notify()
  }
  async function restore(epoch, previous = null) {
    try { const me = await checked(epoch, () => api.me()); assertIdentity(epoch); state.user = me.data?.user || null }
    catch (error) { if (error instanceof ApiError && error.status === 401) state.user = null; else throw error }
    if (state.user && supportsCourseRole(state.user.role)) {
      const courses = await checked(epoch, () => api.courses()); assertIdentity(epoch); state.courses = (courses.data?.items || []).map(courseView)
      const sameUser = previous?.actor?.id === actor()?.id && previous?.actor?.role === actor()?.role
      state.course = sameUser && state.courses.some(value => value.id === previous.course) ? previous.course : state.courses[0]?.id
      if (state.course) await loadCourse(state.course, epoch)
    }
  }
  async function bootstrap() {
    const previous = service.session()
    await authTransition(async epoch => {
      try { await restore(epoch, previous) } catch (error) { clearIdentity(); state.error = error }
    })
  }
  const service = {
    mode: 'real', subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn) }, revision: () => revision,
    session() { return { actor: actor(), course: state.course, courses: state.courses } },
    get loading() { return state.loading }, get error() { return state.error },
    async login(email, password) { await authTransition(async epoch => { await checked(epoch, () => api.login(email, password)); await restore(epoch); if (!state.user) throw new ApiError('Unable to restore the authenticated session.', { status: 401 }) }) },
    async register(displayName, email, password) { if (authBusy || state.user) throw Error('Sign out before registering.'); return api.register(displayName, email, password) },
    async logout() { await authTransition(async epoch => { await checked(epoch, () => api.logout()) }) },
    async selectCourse(courseId) { service.access(courseId); const epoch = identityEpoch; state.course = courseId; notify(); await loadCourse(courseId, epoch); assertIdentity(epoch) },
    switchRole() { throw Error('Role switching is available only in Demo mode.') }, reset() { throw Error('Reset is available only in Demo mode.') },
    access(courseId, role) { if (authBusy || !state.user) throw Error('Authentication required.'); if (!supportsCourseRole(state.user.role)) throw Error('This role is unavailable in this application.'); if (role && state.user.role !== role) throw Error(role + ' access required.'); if (!state.courses.some(course => course.id === courseId)) throw Error('You do not have access to this course.') },
    materials(courseId) { service.access(courseId); return state.materials.get(courseId) || [] },
    topics(courseId) { service.access(courseId); return (state.topics.get(courseId) || []).map(topicView) },
    lecture(courseId, materialId) { const material = service.materials(courseId).find(value => value.id === materialId); if (!material) throw Error('This material is unavailable.'); return material },
    async upload(courseId, file, selectedTopicIds = []) { const epoch = identityEpoch;
      service.access(courseId); validateFile(file, true)
      if (!Array.isArray(selectedTopicIds) || selectedTopicIds.length === 0) throw Error('Select one or more Course Topics before uploading.')
      if (new Set(selectedTopicIds).size !== selectedTopicIds.length) throw Error('Duplicate Course Topics are not allowed.')
      const allowed = new Set(service.topics(courseId).map(topic => topic.id))
      if (selectedTopicIds.some(topicId => !allowed.has(topicId))) throw Error('One of the selected topics does not belong to this course.')
      const response = await checked(epoch, () => api.uploadMaterial(courseId, file, [...selectedTopicIds], uuid())); assertIdentity(epoch); const material = materialView(response.data); state.materials.set(courseId, [...service.materials(courseId), material]); notify(); return material.id
    },
    async process(courseId, materialId) {
      const epoch = identityEpoch; service.access(courseId)
      try {
        const response = await checked(epoch, () => api.processMaterial(courseId, materialId)); assertIdentity(epoch)
        const next = materialView(response.data); state.materials.set(courseId, service.materials(courseId).map(value => value.id === materialId ? next : value)); notify(); return next
      } catch (error) {
        assertIdentity(epoch)
        // A rejected conversion can still have changed persistent state. Reconcile, never assume failure or retryability.
        try {
          const response = await checked(epoch, () => api.materials(courseId)); assertIdentity(epoch)
          if (!Array.isArray(response.data?.items)) throw Error('Invalid material list.')
          const next = response.data.items.find(value => (value.materialId || value.id) === materialId)
          if (!next) throw Error('Material status unavailable.')
          state.materials.set(courseId, service.materials(courseId).map(value => value.id === materialId ? materialView(next) : value)); notify()
        } catch (refreshError) {
          assertIdentity(epoch)
          state.materials.set(courseId, service.materials(courseId).map(value => value.id === materialId ? { ...value, status: 'unknown' } : value)); notify()
        }
        throw error
      }
    },
    async generate(courseId, materialId) { const epoch = identityEpoch; service.access(courseId, 'Student'); const response = await checked(epoch, () => api.generateQuiz(courseId, materialId, uuid())); assertIdentity(epoch); const quiz = quizView(response.data); state.quizzes.set(quiz.id, quiz); notify(); return quiz.id },
    async practice(courseId, resultId) {
      service.access(courseId, 'Student'); const epoch = identityEpoch
      const result = service.result(courseId, resultId), source = service.quiz(courseId, result.quizId)
      if (source.kind !== 'regular') throw Error('Start practice from the original regular result.')
      if (!result.missed.length) return null
      const key = JSON.stringify([courseId, resultId])
      if (practicePending.has(key)) throw Error('Practice generation is already running.')
      const operationId = practiceOperations.get(key) || uuid(); practiceOperations.set(key, operationId)
      practicePending.set(key, operationId)
      try {
        const response = await checked(epoch, () => api.generatePractice(resultId, operationId)); assertIdentity(epoch); service.access(courseId, 'Student')
        const data = response?.data
        if (data?.practiceNeeded === false && data.reason === 'PERFECT_SCORE') { practiceOperations.delete(key); return null }
        const value = data?.quiz
        if (data?.practiceNeeded !== true || !value || typeof value.quizId !== 'string' || value.kind !== 'practice' || value.sourceResultId !== resultId || value.courseId !== courseId || value.materialId !== source.materialId || !Array.isArray(value.items) || value.items.length !== 10 || value.items.some(item => 'correctOptionId' in item || 'explanation' in item)) throw Error('Invalid practice quiz response.')
        const quiz = quizView(value); state.quizzes.set(quiz.id, quiz); practiceOperations.delete(key); notify(); return quiz.id
      } finally { if (epoch === identityEpoch) practicePending.delete(key) }
    },
    findQuizForMaterial(courseId, materialId) { service.access(courseId, 'Student'); return [...state.quizzes.values()].find(value => value.course === courseId && value.materialId === materialId && value.kind === 'regular') || null },
    quiz(courseId, quizId) { service.access(courseId, 'Student'); const value = state.quizzes.get(quizId); if (!value || value.course !== courseId) throw Error('This quiz is unavailable in this course.'); return value },
    async start(courseId, quizId) { const epoch = identityEpoch; service.access(courseId, 'Student'); const response = await checked(epoch, () => api.startAttempt(quizId)); assertIdentity(epoch); const quiz = quizView(response.data.quiz); state.quizzes.set(quizId, quiz); notify(); return quiz },
    drafts(courseId) { service.access(courseId, 'Student'); return [...state.quizzes.values()].filter(value => value.course === courseId && value.attempt.status === 'draft' && !value.resultId) },
    async answer(courseId, quizId, questionId, choice) { const epoch = identityEpoch; const quiz = service.quiz(courseId, quizId); const attempt = quiz.attempt; if (!attempt.id || attempt.status !== 'draft') throw Error('This attempt has already been submitted.'); const row = quiz.questions.find(value => value.id === questionId); if (!row || !Number.isInteger(choice) || !row.options[choice]) throw Error('Invalid answer selection.'); const answers = { ...attempt.answers, [questionId]: choice }; const answerIds = Object.fromEntries(Object.entries(answers).map(([key, value]) => [key, quiz.questions.find(rowValue => rowValue.id === key).optionIds[value]])); const response = await checked(epoch, () => api.saveDraft(attempt.id, attempt.revision, answerIds)); assertIdentity(epoch); const next = quizView(response.data.quiz); state.quizzes.set(quizId, next); notify() },
    async submit(courseId, quizId) { const epoch = identityEpoch; const quiz = service.quiz(courseId, quizId); const attempt = quiz.attempt; const answers = Object.fromEntries(Object.entries(attempt.answers).map(([key, value]) => [key, quiz.questions.find(row => row.id === key).optionIds[value]])); try { const response = await checked(epoch, () => api.submitAttempt(attempt.id, attempt.revision, answers)); assertIdentity(epoch); const next = { ...quiz, attempt: attemptView(response.attempt || { ...attempt, state: 'submitted', resultId: response.data.resultId }, quiz.questions), resultId: response.data.resultId }; const result = resultView(response.data, next); state.results.set(result.id, result); state.quizzes.set(quizId, next); notify(); return result.id } catch (error) { assertIdentity(epoch); if (error.details?.attempt) { const next = { ...quiz, attempt: attemptView(error.details.attempt, quiz.questions) }; state.quizzes.set(quizId, next); notify() } const mapped = new Error(error.message); mapped.missing = error.details?.unanswered || []; throw mapped } },
    async managementList(resource, courseId = null, cursor = null) {
      const epoch = identityEpoch, role = state.user?.role
      if (authBusy) throw Error('Authentication operation in progress.')
      if (role === 'Teacher') service.access(courseId, 'Teacher')
      const path = managementPath(role, resource, courseId)
      const query = new URLSearchParams({limit: '50'}); if (cursor) query.set('cursor', cursor)
      return managementPage(await checked(epoch, () => api.request(`${path}?${query}`)))
    },
    async membershipCandidates(role, search = '', cursor = null) {
      const epoch = identityEpoch
      if (authBusy || state.user?.role !== 'Admin') throw Error('Admin access is required.')
      if (!['Student','Teacher'].includes(role) || typeof search !== 'string' || search.trim().length > 100) throw Error('Invalid user search.')
      const query = new URLSearchParams({limit:'50', role, accountState:'active'})
      if (search.trim()) query.set('q',search.trim())
      if (cursor) query.set('cursor',cursor)
      const page = managementPage(await checked(epoch, () => api.request(`${managementPath('Admin','users')}?${query}`)))
      return {...page,items:page.items.filter(user=>user.role===role && user.accountState==='active' && typeof user.userId==='string' && user.userId.length>0)}
    },
    async managementSave(resource, courseId, itemId, body) {
      const epoch = identityEpoch, role = state.user?.role
      if (authBusy) throw Error('Authentication operation in progress.')
      if (role === 'Teacher') service.access(courseId, 'Teacher')
      const path = managementPath(role, resource, courseId, itemId)
      const response = await checked(epoch, () => api.request(path, {method: itemId == null ? 'POST' : 'PATCH', body}))
      if (role === 'Teacher') {
        const topics = await checked(epoch, () => api.topics(courseId)); assertIdentity(epoch)
        state.topics.set(courseId, topics.data?.items || []); notify()
      }
      return response.data
    },
    async teacherResults(courseId, query = {}) {
      service.access(courseId, 'Teacher'); const epoch = identityEpoch
      const response = await checked(epoch, () => api.teacherResults(courseId, query)); assertIdentity(epoch); service.access(courseId, 'Teacher')
      if (!Array.isArray(response?.data?.items) || !(response.page?.nextCursor === null || typeof response.page?.nextCursor === 'string')) throw Error('Invalid result list response.')
      return { items: response.data.items.map(teacherSummary), nextCursor: response.page.nextCursor }
    },
    async teacherResult(courseId, resultId) {
      service.access(courseId, 'Teacher'); const epoch = identityEpoch
      const response = await checked(epoch, () => api.teacherResult(courseId, resultId)); assertIdentity(epoch); service.access(courseId, 'Teacher')
      const summary = teacherSummary(response?.data)
      if (summary.id !== resultId || !Array.isArray(response.data.questions) || response.data.questions.length !== summary.total) throw Error('Invalid result detail response.')
      return { ...summary, rows: response.data.questions.map(teacherQuestion) }
    },
    results(courseId) { service.access(courseId); return [...state.results.values()].filter(value => value.course === courseId && (!state.user || value.student === state.user.userId)) },
    result(courseId, resultId) { service.access(courseId); const value = state.results.get(resultId); if (!value || value.course !== courseId) throw Error('This result is unavailable.'); return value },
    deadlines(courseId, management = false) { service.access(courseId, management ? 'Teacher' : undefined); return state.deadlines.get(courseId) || [] },
    async saveDeadline(courseId, fields, deadlineId = null) { const epoch = identityEpoch; service.access(courseId, 'Teacher'); const errors = deadlineErrors(fields); if (Object.keys(errors).length) throw Object.assign(Error('Check the highlighted deadline fields.'), { fields }); const response = deadlineId ? await checked(epoch, () => api.updateDeadline(courseId, deadlineId, { title: fields.title, type: fields.type, dueDate: fields.date })) : await checked(epoch, () => api.createDeadline(courseId, { title: fields.title, type: fields.type, dueDate: fields.date })); assertIdentity(epoch); const item = deadlineView(response.data); state.deadlines.set(courseId, service.deadlines(courseId, true).map(value => value.id === item.id ? item : value).concat(deadlineId ? [] : [item])); notify(); return item.id },
    async removeDeadline(courseId, deadlineId) { const epoch = identityEpoch; service.access(courseId, 'Teacher'); await checked(epoch, () => api.deleteDeadline(courseId, deadlineId)); assertIdentity(epoch); state.deadlines.set(courseId, service.deadlines(courseId, true).filter(value => value.id !== deadlineId)); notify() },
  }
  service.bootstrap = bootstrap
  return service
}

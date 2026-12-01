import { createApiClient, ApiError } from './api.js'
import { validateFile, deadlineErrors } from './demo.js'

const id = value => value || ''
const uuid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`

export function createRealService(api = createApiClient({ baseUrl: import.meta.env.VITE_API_BASE_URL || '' })) {
  const state = { user: null, courses: [], course: null, loading: true, materials: new Map(), quizzes: new Map(), results: new Map(), deadlines: new Map(), topics: new Map() }
  let revision = 0; const subscribers = new Set()
  function notify() { revision++; subscribers.forEach(fn => fn()) }
  function courseView(value) { return { ...value, id: value.courseId || value.id, courseId: value.courseId || value.id, code: value.code || value.courseCode, name: value.name || value.title } }
  function materialView(value) { return { ...value, id: value.materialId || value.id, course: value.courseId, title: value.filename, filename: value.filename, size: value.byteSize, topicIds: value.topicIds || [], status: value.conversionStatus === 'ready' ? 'ready' : value.conversionStatus === 'failed' ? 'unusable' : value.conversionStatus, readyAt: null } }
  function quizView(value) {
    const items = (value.items || []).map(item => ({ id: item.snapshotQuestionId, topic: item.topicIds?.join(' · ') || '', prompt: item.prompt, options: (item.options || []).map(option => typeof option === 'string' ? option : option.text), optionIds: (item.options || []).map(option => typeof option === 'string' ? option : option.optionId) }))
    return { ...value, id: value.quizId || value.id, course: value.courseId, title: value.title || 'Lecture quiz', items: items.map(item => item.id), questions: items, attempt: value.attempt ? attemptView(value.attempt, items) : { id: null, status: 'draft', answers: {} }, resultId: value.attempt?.resultId || null }
  }
  function attemptView(value, questions = []) {
    const answerIds = value?.answers || {}; const answers = Object.fromEntries(Object.entries(answerIds).map(([questionId, optionId]) => { const question = questions.find(item => item.id === questionId); return [questionId, question ? question.optionIds.indexOf(optionId) : -1] }).filter(([, choice]) => choice >= 0))
    return { ...value, id: value.attemptId || value.id, status: value.state || value.status, answers }
  }
  function resultView(value, quiz = null) {
    const rows = (value.feedback || []).map(item => { const question = quiz?.questions?.find(row => row.id === item.snapshotQuestionId); const options = question?.options || [item.chosenOptionId || 'No answer', item.correctOptionId]; return { id: item.snapshotQuestionId, prompt: question?.prompt || item.snapshotQuestionId, topic: question?.topic || '', options, selected: question ? question.optionIds.indexOf(item.chosenOptionId) : 0, key: question ? question.optionIds.indexOf(item.correctOptionId) : 1, correct: item.correct } })
    const missedIds = value.missedQuestionIds || []; const missedTopics = missedIds.map(questionId => quiz?.questions?.find(question => question.id === questionId)?.topic || questionId); const hasTopics = missedIds.length > 0 && missedTopics.some((topic, index) => topic !== missedIds[index])
    return { ...value, id: value.resultId || value.id, student: value.studentId || state.user?.userId, course: value.courseId || quiz?.course, quiz: quiz ? { id: quiz.id, title: quiz.title, kind: quiz.kind || 'Lecture', course: quiz.course } : null, rows, missed: [...new Set(missedTopics)], missedLabel: hasTopics ? 'Missed topics' : 'Missed questions' }
  }
  function topicView(value) { return { id: value.topicId || value.id, name: value.name || value.title || value.topicId || value.id } }
  function deadlineView(value) { return { ...value, id: value.deadlineId || value.id, course: value.courseId, date: value.dueDate } }
  function actor() { return state.user && { id: state.user.userId || state.user.id, name: state.user.displayName || state.user.name, role: state.user.role, email: state.user.email } }
  async function loadCourse(courseId) {
    const [materials, deadlines, topics] = await Promise.all([api.materials(courseId), api.deadlines(courseId), api.topics(courseId)])
    const quizzes = state.user?.role === 'Student' ? await api.quizzes() : { data: { items: [] } }
    state.materials.set(courseId, (materials.data?.items || []).map(materialView)); state.deadlines.set(courseId, (deadlines.data?.items || []).map(deadlineView)); state.topics.set(courseId, topics.data?.items || [])
    const owned = (quizzes.data?.items || []).filter(value => value.courseId === courseId)
    for (const value of owned) { const detail = await api.quiz(value.quizId); state.quizzes.set(value.quizId, quizView(detail.data)) }
    const courseQuizzes = [...state.quizzes.values()].filter(value => value.course === courseId)
    for (const value of courseQuizzes) if (value.resultId) { try { const result = await api.result(value.resultId); state.results.set(value.resultId, resultView(result.data, value)) } catch { /* The list remains usable if a previously submitted Result is unavailable. */ } }
    notify()
  }
  async function bootstrap() {
    state.loading = true; state.error = null; notify()
    try {
      try { const me = await api.me(); state.user = me.data?.user || null } catch (error) { if (error instanceof ApiError && error.status === 401) state.user = null; else throw error }
      if (state.user) { const courses = await api.courses(); state.courses = (courses.data?.items || []).map(courseView); state.course = state.course && state.courses.some(value => value.id === state.course) ? state.course : state.courses[0]?.id; if (state.course) await loadCourse(state.course) }
    } catch (error) { state.error = error }
    finally { state.loading = false; notify() }
  }
  const service = {
    mode: 'real', subscribe(fn) { subscribers.add(fn); return () => subscribers.delete(fn) }, revision: () => revision,
    session() { return { actor: actor(), course: state.course, courses: state.courses } },
    get loading() { return state.loading }, get error() { return state.error },
    async login(email, password) { await api.login(email, password); await bootstrap() },
    async logout() { await api.logout(); state.user = null; state.courses = []; state.course = null; notify() },
    async selectCourse(courseId) { service.access(courseId); state.course = courseId; notify(); await loadCourse(courseId) },
    switchRole() { throw Error('Role switching is available only in Demo mode.') }, reset() { throw Error('Reset is available only in Demo mode.') },
    access(courseId, role) { if (!state.user) throw Error('Authentication required.'); if (role && state.user.role !== role) throw Error(role + ' access required.'); if (!state.courses.some(course => course.id === courseId)) throw Error('You do not have access to this course.') },
    materials(courseId) { service.access(courseId); return state.materials.get(courseId) || [] },
    topics(courseId) { service.access(courseId); return (state.topics.get(courseId) || []).map(topicView) },
    lecture(courseId, materialId) { const material = service.materials(courseId).find(value => value.id === materialId); if (!material) throw Error('This material is unavailable.'); return material },
    async upload(courseId, file, selectedTopicIds = []) {
      service.access(courseId); validateFile(file)
      if (!Array.isArray(selectedTopicIds) || selectedTopicIds.length === 0) throw Error('Select one or more Course Topics before uploading.')
      if (new Set(selectedTopicIds).size !== selectedTopicIds.length) throw Error('Duplicate Course Topics are not allowed.')
      const allowed = new Set(service.topics(courseId).map(topic => topic.id))
      if (selectedTopicIds.some(topicId => !allowed.has(topicId))) throw Error('One of the selected topics does not belong to this course.')
      const response = await api.uploadMaterial(courseId, file, [...selectedTopicIds], uuid()); const material = materialView(response.data); state.materials.set(courseId, [...service.materials(courseId), material]); notify(); return material.id
    },
    async process(courseId, materialId) { service.access(courseId); const response = await api.processMaterial(courseId, materialId); const next = materialView(response.data); state.materials.set(courseId, service.materials(courseId).map(value => value.id === materialId ? next : value)); notify(); return next },
    async generate(courseId, materialId) { service.access(courseId, 'Student'); const response = await api.generateQuiz(courseId, materialId, uuid()); const quiz = quizView(response.data); state.quizzes.set(quiz.id, quiz); notify(); return quiz.id },
    findQuizForMaterial(courseId, materialId) { service.access(courseId, 'Student'); return [...state.quizzes.values()].find(value => value.course === courseId && value.materialId === materialId) || null },
    quiz(courseId, quizId) { service.access(courseId, 'Student'); const value = state.quizzes.get(quizId); if (!value || value.course !== courseId) throw Error('This quiz is unavailable in this course.'); return value },
    async start(courseId, quizId) { service.access(courseId, 'Student'); const response = await api.startAttempt(quizId); const quiz = quizView(response.data.quiz); state.quizzes.set(quizId, quiz); notify(); return quiz },
    drafts(courseId) { service.access(courseId, 'Student'); return [...state.quizzes.values()].filter(value => value.course === courseId && value.attempt.status === 'draft' && !value.resultId) },
    async answer(courseId, quizId, questionId, choice) { const quiz = service.quiz(courseId, quizId); const attempt = quiz.attempt; if (!attempt.id || attempt.status !== 'draft') throw Error('This attempt has already been submitted.'); const row = quiz.questions.find(value => value.id === questionId); if (!row || !Number.isInteger(choice) || !row.options[choice]) throw Error('Invalid answer selection.'); const answers = { ...attempt.answers, [questionId]: choice }; const answerIds = Object.fromEntries(Object.entries(answers).map(([key, value]) => [key, quiz.questions.find(rowValue => rowValue.id === key).optionIds[value]])); const response = await api.saveDraft(attempt.id, attempt.revision, answerIds); const next = quizView(response.data.quiz); state.quizzes.set(quizId, next); notify() },
    async submit(courseId, quizId) { const quiz = service.quiz(courseId, quizId); const attempt = quiz.attempt; const answers = Object.fromEntries(Object.entries(attempt.answers).map(([key, value]) => [key, quiz.questions.find(row => row.id === key).optionIds[value]])); try { const response = await api.submitAttempt(attempt.id, attempt.revision, answers); const next = { ...quiz, attempt: attemptView(response.attempt || { ...attempt, state: 'submitted', resultId: response.data.resultId }, quiz.questions), resultId: response.data.resultId }; const result = resultView(response.data, next); state.results.set(result.id, result); state.quizzes.set(quizId, next); notify(); return result.id } catch (error) { if (error.details?.attempt) { const next = { ...quiz, attempt: attemptView(error.details.attempt, quiz.questions) }; state.quizzes.set(quizId, next); notify() } const mapped = new Error(error.message); mapped.missing = error.details?.unanswered || []; throw mapped } },
    results(courseId) { service.access(courseId); return [...state.results.values()].filter(value => value.course === courseId && (!state.user || value.student === state.user.userId)) },
    result(courseId, resultId) { service.access(courseId); const value = state.results.get(resultId); if (!value || value.course !== courseId) throw Error('This result is unavailable.'); return value },
    deadlines(courseId, management = false) { service.access(courseId, management ? 'Teacher' : undefined); return state.deadlines.get(courseId) || [] },
    async saveDeadline(courseId, fields, deadlineId = null) { service.access(courseId, 'Teacher'); const errors = deadlineErrors(fields); if (Object.keys(errors).length) throw Object.assign(Error('Check the highlighted deadline fields.'), { fields }); const response = deadlineId ? await api.updateDeadline(courseId, deadlineId, { title: fields.title, type: fields.type, dueDate: fields.date }) : await api.createDeadline(courseId, { title: fields.title, type: fields.type, dueDate: fields.date }); const item = deadlineView(response.data); state.deadlines.set(courseId, service.deadlines(courseId, true).map(value => value.id === item.id ? item : value).concat(deadlineId ? [] : [item])); notify(); return item.id },
    async removeDeadline(courseId, deadlineId) { service.access(courseId, 'Teacher'); await api.deleteDeadline(courseId, deadlineId); state.deadlines.set(courseId, service.deadlines(courseId, true).filter(value => value.id !== deadlineId)); notify() },
  }
  service.bootstrap = bootstrap
  return service
}

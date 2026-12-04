import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { formats } from '../data/fixtures'
import { validateFile } from '../services/demo'
import { useDemo } from '../state/Demo'
import { Heading, CourseLink, Notice, Questions } from '../components/Common'
import { realMaterialStatus } from '../state/materialStatus.js'

export function Upload() {
  const { course } = useParams(), service = useDemo()
  const [file, setFile] = useState(null), [error, setError] = useState(''), [id, setId] = useState(''), [selectedTopics, setSelectedTopics] = useState(() => service.mode === 'real' ? [] : (service.topics?.(course) || []).map(topic => topic.id))
  const [topicError, setTopicError] = useState('')
  const material = id && service.lecture(course, id)
  const topics = service.topics?.(course) || []
  useEffect(() => {
    const available = service.topics?.(course) || []
    setSelectedTopics(service.mode === 'real' ? [] : available.map(topic => topic.id))
    setFile(null); setId(''); setError(''); setTopicError('')
  }, [course, service])
  function toggleTopic(topicId) {
    setTopicError('')
    setSelectedTopics(current => current.includes(topicId) ? current.filter(id => id !== topicId) : [...current, topicId])
  }
  function resetUpload() {
    setFile(null); setId(''); setTopicError('')
    setSelectedTopics(service.mode === 'real' ? [] : topics.map(topic => topic.id))
  }
  function select(value) {
    setFile(value); setError(''); setTopicError('')
    try { validateFile(value) } catch (e) { setError(e.message) }
  }
  async function upload(e) {
    e.preventDefault()
    if (!selectedTopics.length) { setTopicError('Select at least one Course Topic before uploading.'); document.getElementById('topic-0')?.focus(); return }
    try { setId(await service.upload(course, file, selectedTopics)); setError('') } catch (e) { setError(e.message) }
  }
  return <><Heading id="UI-02" title="Upload lecture material" detail="Choose a course in the sidebar, then select an audio recording or a slide file."/>
    <section><h2>Lecture file</h2><p>Accepted formats: {formats.join(', ').toUpperCase()}.</p>
    <p className="muted">{service.mode === 'real' ? 'The file is uploaded to the Express backend and its processing status is retrieved from the API.' : 'Only file details are saved locally. Processing uses sample course content. Audio and slides are never analyzed.'}</p>
    {!material ? <form onSubmit={upload}><label className="button file-choice">Choose file<input title="Choose lecture file" type="file" accept={formats.map(f => '.' + f).join(',')} onChange={e => select(e.target.files[0])}/></label>
    {file ? <p>Selected: <strong>{file.name}</strong> · {file.size.toLocaleString('en-US')} bytes</p> : <p>No file selected.</p>}
    <fieldset className="topic-picker" aria-describedby={topicError || (!selectedTopics.length && topics.length) ? 'topic-error' : undefined}><legend>Course Topics (choose at least one)</legend>{topics.length ? topics.map((topic, index) => <label className="check" key={topic.id}><input type="checkbox" id={'topic-' + index} checked={selectedTopics.includes(topic.id)} onChange={() => toggleTopic(topic.id)}/>{topic.name}</label>) : <p className="muted">No active Topics are available for this Course.</p>}{(topicError || (!selectedTopics.length && topics.length > 0)) && <span className="field-error" id="topic-error" role="alert">{topicError || 'Select at least one Course Topic before uploading.'}</span>}</fieldset>
    <Notice error>{error}</Notice><button className="primary" disabled={service.mode === 'real' && (!file || !topics.length || !selectedTopics.length)}>Confirm upload</button></form> :
    <><Notice error={service.mode === 'real' && realMaterialStatus(material.status).error}>Upload accepted. {service.mode === 'demo' ? (material.status === 'processing' ? 'Simulated processing in progress…' : 'Ready for quiz generation using sample course content.') : realMaterialStatus(material.status).message}</Notice>
    <p>{material.filename} · {material.size.toLocaleString('en-US')} bytes</p>{material.topicIds?.length > 0 && <p>Topics: {material.topicIds.join(' · ')}</p>}<div className="actions"><CourseLink to={'/lectures/' + id} button>Open lecture</CourseLink><button onClick={resetUpload}>Upload another file</button></div></>}</section></>
}

export function Lecture() {
  const { course, id } = useParams(), service = useDemo()
  const l = service.lecture(course, id), student = service.session().actor.role === 'Student'
  const existingQuiz = student ? service.findQuizForMaterial?.(course, id) : null, [busy, setBusy] = useState(false), [processing, setProcessing] = useState(false), [error, setError] = useState(''), [quizId, setQuiz] = useState(existingQuiz?.id || '')
  async function generate() {
    setBusy(true); setError('')
    try { if (service.mode === 'demo') await new Promise(resolve => setTimeout(resolve, 1400)); setQuiz(await service.generate(course, id)) } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  async function process() { setProcessing(true); setError(''); try { await service.process(course, id) } catch (e) { setError(e.message) } finally { setProcessing(false) } }
  const quiz = quizId && service.quiz(course, quizId)
  const conversion = realMaterialStatus(l.status)
  return <><Heading id="UI-03" title={l.title} detail="Lecture details and quiz generation"/>
    <section><h2>Lecture content</h2><p>{l.filename} · {(l.size / 1024).toFixed(1)} KB</p>
    <p className="muted">{service.mode === 'real' ? 'Converted lecture content is provided by the configured backend processing service.' : 'Fixture-based sample content. The demo does not read or analyze the file.'}</p>
    {l.status === 'ready' && <><p><span className="tag">Ready</span></p><p>{l.topicIds?.length ? 'Topics: ' + l.topicIds.join(' · ') : 'Converted lecture content is ready.'}</p></>}
    {l.status !== 'ready' && <><Notice error={service.mode === 'real' ? conversion.error : l.status === 'unusable'}>{service.mode === 'real' ? conversion.message : l.status === 'unusable' ? 'No usable lecture content. Select a ready lecture to generate a quiz.' : 'Upload accepted. Process the material before generating a quiz.'}</Notice>{service.process && (service.mode !== 'real' || conversion.canProcess) && <button onClick={process} disabled={processing}>{processing ? 'Processing…' : 'Process material'}</button>}</>}
    {service.mode === 'real' && <Notice error>{error}</Notice>}</section>
    {student && l.status === 'ready' && <section><h2>{quiz ? 'Quiz preview' : 'Lecture quiz'}</h2>
    {quiz ? <><Notice>Quiz available · {quiz.items.length} {service.mode === 'real' ? 'generated' : 'fixture-based'} questions.</Notice><CourseLink to={'/quizzes/' + quiz.id} button>Start quiz</CourseLink><Questions rows={quiz.questions}/></> :
    <><p>{service.mode === 'real' ? 'Generate ten questions from the converted lecture material.' : 'Generate ten questions from the course’s sample question bank.'}</p>{service.mode !== 'real' && <Notice error>{error}</Notice>}{busy && <Notice>{service.mode === 'real' ? 'Generating quiz…' : 'Generating sample quiz…'}</Notice>}
      <button className="primary" disabled={busy} onClick={generate}>{error ? 'Retry generation' : 'Generate quiz'}</button></>}</section>}
    <CourseLink to="?view=materials">Back to lecture materials</CourseLink></>
}

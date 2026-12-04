import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { validateFile, supportedFormats } from '../services/demo'
import { useDemo } from '../state/Demo'
import { Heading, CourseLink, Notice, Questions } from '../components/Common'
import { realMaterialStatus } from '../state/materialStatus.js'
import { lectureContentView } from '../state/lectureContent.js'
import { Glyph } from '../components/Workspace.jsx'

export function Upload() {
  const { course } = useParams(), service = useDemo()
  const [file, setFile] = useState(null), [error, setError] = useState(''), [id, setId] = useState(''), [selectedTopics, setSelectedTopics] = useState(() => service.mode === 'real' ? [] : (service.topics?.(course) || []).map(topic => topic.id))
  const [topicError, setTopicError] = useState('')
  const formats = supportedFormats(service.mode === 'real')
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
    try { validateFile(value, service.mode === 'real') } catch (e) { setError(e.message) }
  }
  async function upload(e) {
    e.preventDefault()
    if (!selectedTopics.length) { setTopicError('Select at least one Course Topic before uploading.'); document.getElementById('topic-0')?.focus(); return }
    try { setId(await service.upload(course, file, selectedTopics)); setError('') } catch (e) { setError(e.message) }
  }
  return <><Heading id="UI-02" title="Upload lecture material" detail="Choose a course in the sidebar, then select a recording or a document."/>
    <section className="upload-panel"><div className="step-label">01 / SOURCE MATERIAL</div><h2>Lecture file</h2><p>Accepted formats: {formats.join(', ').toUpperCase()}.</p>
    <p className="muted">{service.mode === 'real' ? 'Add a recording or slide document, then choose its course topics.' : 'Only file details are saved locally. Processing uses sample course content. Audio and slides are never analyzed.'}</p>
    {!material ? <form onSubmit={upload}><div className="file-drop" onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();select(e.dataTransfer.files[0])}}><span className="file-drop-icon"><Glyph name="upload" size={28}/></span><p>Drag a file here or browse your device</p><label className="button file-choice">Choose file<input title="Choose lecture file" type="file" accept={formats.map(f => '.' + f).join(',')} onChange={e => select(e.target.files[0])}/></label>
    {file ? <p>Selected: <strong>{file.name}</strong> · {file.size.toLocaleString('en-US')} bytes</p> : <p>No file selected.</p>}</div><div className="step-label">02 / COURSE TOPICS</div>
    <fieldset className="topic-picker" aria-describedby={topicError || (!selectedTopics.length && topics.length) ? 'topic-error' : undefined}><legend>Course Topics (choose at least one)</legend>{topics.length ? topics.map((topic, index) => <label className="check" key={topic.id}><input type="checkbox" id={'topic-' + index} checked={selectedTopics.includes(topic.id)} onChange={() => toggleTopic(topic.id)}/>{topic.name}</label>) : <p className="muted">No active Topics are available for this Course.</p>}{(topicError || (!selectedTopics.length && topics.length > 0)) && <span className="field-error" id="topic-error" role="alert">{topicError || 'Select at least one Course Topic before uploading.'}</span>}</fieldset>
    <Notice error>{error}</Notice><div className="step-label">03 / ADD TO COURSE</div><button className="primary" disabled={service.mode === 'real' && (!file || !topics.length || !selectedTopics.length)}>Confirm upload</button></form> :
    <><Notice error={service.mode === 'real' && realMaterialStatus(material.status, material.canRetryConversion, material.conversionErrorCode).error}>Upload accepted. {service.mode === 'demo' ? (material.status === 'processing' ? 'Simulated processing in progress…' : 'Ready for quiz generation using sample course content.') : realMaterialStatus(material.status, material.canRetryConversion, material.conversionErrorCode).message}</Notice>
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
  const conversion = realMaterialStatus(l.status, l.canRetryConversion, l.conversionErrorCode)
  return <><Heading id="UI-03" title={l.title} detail="Lecture details and quiz generation"/>
    <div className="lecture-layout"><div className="lecture-rail"><section className="source-panel"><span className="file-icon"><Glyph name="file" size={24}/></span><h2>Lecture content</h2><p>{l.filename} · {(l.size / 1024).toFixed(1)} KB</p>
    <p className="muted">{service.mode === 'real' ? 'Original lecture material and its processing status.' : 'Fixture-based sample content. The demo does not read or analyze the file.'}</p>
    {l.status === 'ready' && <><p><span className="tag">Ready</span></p><p>{l.topicIds?.length ? 'Topics: ' + l.topicIds.join(' · ') : 'Converted lecture content is ready.'}</p></>}
    {l.status !== 'ready' && <><Notice error={service.mode === 'real' ? conversion.error : l.status === 'unusable'}>{service.mode === 'real' ? conversion.message : l.status === 'unusable' ? 'No usable lecture content. Select a ready lecture to generate a quiz.' : 'Upload accepted. Process the material before generating a quiz.'}</Notice>{service.process && (service.mode !== 'real' || conversion.canProcess) && <button onClick={process} disabled={processing}>{processing ? 'Processing…' : l.status === 'notStarted' || service.mode !== 'real' ? 'Process material' : 'Retry conversion'}</button>}</>}
    {service.mode === 'real' && <Notice error>{error}</Notice>}</section>

    {student && l.status === 'ready' && <section className="study-actions"><h2>{quiz ? 'Quiz preview' : 'Lecture quiz'}</h2>
    {quiz ? <><Notice>Quiz available · {quiz.items.length} {service.mode === 'real' ? 'generated' : 'fixture-based'} questions.</Notice><CourseLink to={'/quizzes/' + quiz.id} button>Start quiz</CourseLink></> :
    <><p>{service.mode === 'real' ? 'Generate ten questions from the converted lecture material.' : 'Generate ten questions from the course’s sample question bank.'}</p>{service.mode !== 'real' && <Notice error>{error}</Notice>}{busy && <Notice>{service.mode === 'real' ? 'Generating quiz…' : 'Generating sample quiz…'}</Notice>}
      <button className="primary" disabled={busy} onClick={generate}>{error ? 'Retry generation' : 'Generate quiz'}</button></>}</section>}
    </div><div className="lecture-reading">{service.mode === 'real' && l.status === 'ready' ? <ConvertedLecture content={l.convertedContent}/> : <section><h2>Study workspace</h2><p className="muted">{service.mode==='demo'?"The demo uses sample course content.":"Your structured notes will appear after processing completes."}</p></section>}{student && quiz && <section className="quiz-preview-panel"><h2>Review questions</h2><Questions rows={quiz.questions}/></section>}</div></div><CourseLink to="?view=materials">Back to lecture materials</CourseLink></>
}

function ConvertedLecture({ content }) {
  const view = lectureContentView(content)
  if (!view) return <section><Notice error>Converted content is unavailable. Refresh the page or contact course staff.</Notice></section>
  return <>
    <section className="reading-notes"><div className="step-label">AI-GENERATED</div><h2>Structured lecture notes</h2><p className="muted">AI-generated organization of the supplied material. Language: {view.language}</p>
      {view.sections.map(section => <article key={section.sectionId}><h3>{section.title}</h3><p className="lecture-text">{section.text}</p></article>)}
      <details><summary>Full converted text</summary><p className="lecture-text">{view.plainText}</p></details>
      {view.warnings.length > 0 && <><h3>Conversion warnings</h3><ul>{view.warnings.map((warning,index) => <li key={index}>{warning}</li>)}</ul></>}
    </section>
    {view.transcript && <section className="reading-transcript"><div className="step-label">SOURCE TRANSCRIPTION</div><h2>Original transcript</h2><p className="muted">Speech recognition output, separate from the structured notes. Review it for possible recognition errors.</p><p className="lecture-text">{view.transcript.text}</p>
      {view.transcript.segments.length ? <><h3>Transcript timestamps</h3><ol className="transcript-segments">{view.transcript.segments.map(segment => <li key={segment.segmentId}><strong>{segment.label}</strong><p className="lecture-text">{segment.text}</p></li>)}</ol></> : <p className="muted">Timestamp segments are not available from this transcription provider.</p>}
    </section>}
  </>
}

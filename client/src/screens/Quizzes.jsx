import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useDemo } from '../state/Demo'
import { CourseLink, Heading, Notice, Questions, usePath } from '../components/Common'

export function Taking() {
  const { course, id } = useParams(), service = useDemo(), navigate = useNavigate(), path = usePath()
  const quiz = service.quiz(course, id)
  const [missing, setMissing] = useState([]), [error, setError] = useState(''), [interrupt, setInterrupt] = useState(false)
  useEffect(() => { if (service.start && !quiz.attempt.id) service.start(course, id).catch(error => setError(error.message)) }, [service, course, id, quiz.attempt.id])
  if (!quiz.attempt.id) return <><Heading id="UI-04" title={quiz.title}/><Notice error>{error}</Notice>{!error && <Notice>Starting or restoring your attempt…</Notice>}</>
  if (quiz.resultId) return <><Heading id="UI-04" title={quiz.title}/><Notice>Quiz already submitted.</Notice><CourseLink to={'/results/' + quiz.resultId}>View saved result</CourseLink></>
  async function answer(qid, choice) {
    try { await service.answer(course, id, qid, choice) } catch (error) { setError(error.message); return }
    const left = missing.filter(x => x !== qid)
    setMissing(left)
    if (!left.length) setError('')
  }
  async function submit(e) {
    e.preventDefault()
    try { const rid = await service.submit(course, id, interrupt); navigate(path('/results/' + rid)) }
    catch (err) {
      setError(err.message); setMissing(err.missing || [])
      if (err.missing) document.getElementsByName(err.missing[0])[0]?.focus()
      else setInterrupt(false)
    }
  }
  return <><Heading id="UI-04" title={quiz.title} detail={quiz.kind + ' quiz · Choose one answer per question.'}/>
    <form className="quiz-layout" onSubmit={submit}><div className="quiz-main"><div className="section-head"><h2>Your answers</h2><span>{Object.keys(quiz.attempt.answers).length} of {quiz.items.length} answered</span></div>
    <Notice error>{error}</Notice><Questions rows={quiz.questions} answers={quiz.attempt.answers} onAnswer={answer} missing={missing}/></div><aside className="quiz-navigator"><h2>Question navigator</h2><progress max={quiz.items.length} value={Object.keys(quiz.attempt.answers).length} aria-label="Quiz progress"/><div className="question-map">{quiz.questions.map((q,index)=><button type="button" key={q.id} className={Object.hasOwn(quiz.attempt.answers,q.id)?"answered":""} aria-label={`Go to question ${index+1}${Object.hasOwn(quiz.attempt.answers,q.id)?", answered":", unanswered"}`} onClick={()=>document.getElementsByName(q.id)[0]?.focus()}>{index+1}</button>)}</div><p className="muted">Review your selections before submitting.</p>
    {service.mode === 'demo' && <details className="demo-control"><summary>Demo controls</summary><label className="option"><input type="checkbox" checked={interrupt} onChange={e => setInterrupt(e.target.checked)}/>Simulate one interrupted submission</label></details>}
    <button className="primary">Submit answers</button></aside></form></>
}
export function Results() {
  const service = useDemo(), { course, id } = useParams()
  const result = service.result(course, id), quiz = service.quiz(course, result.quizId)
  return <><Heading id="UI-05" title="Quiz results" detail={quiz.title + ' · ' + quiz.kind + ' quiz'}/><section className="result-summary"><Notice>Quiz submitted. {service.mode === 'real' ? 'Answers and feedback were saved by the backend.' : 'Answers and feedback saved locally.'}</Notice>
    <div className="result-overview"><div className="result-score-block"><div className="score-ring" style={{"--score":`${result.rows.length?Math.max(0,Math.min(100,100*result.score/result.rows.length)):0}%`}}><div><strong>{result.rows.length?Math.round(100*result.score/result.rows.length):0}%</strong><small>Score</small></div></div><div className="score"><strong>{result.score} / {result.rows.length}</strong><span>correct answers</span></div></div>
    <div className="result-next">{quiz.sourceResult && <p><CourseLink to={'/results/' + quiz.sourceResult}>View original result</CourseLink></p>}
    {result.missed.length ? <><p>{result.missedLabel || 'Missed topics'}: {result.missed.join(' · ')}</p>{(quiz.kind === 'Lecture' || quiz.kind === 'regular') && <CourseLink to={'/practice/' + id} button>Review weak topics</CourseLink>}</> : <p>No weak topics. You answered every question correctly.</p>}</div></div></section>
    <h2>Answer feedback</h2><Questions rows={result.rows} review/></>
}
export function Practice() {
  const service = useDemo(), { course, id } = useParams()
  const result = service.result(course, id), [quizId, setQuiz] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [noPractice, setNoPractice] = useState(false)
  const parent = service.quiz(course, result.quizId).sourceResult
  if (parent) return <><Heading id="UI-06" title="Follow-up practice"/><p>Start practice from the original lecture result.</p><CourseLink to={'/results/' + parent}>View original result</CourseLink></>
  const quiz = quizId && service.quiz(course, quizId)
  async function generate() {
    if (busy) return
    setBusy(true); setError('')
    try { const next = await service.practice(course, id); if (next) setQuiz(next); else setNoPractice(true) } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <><Heading id="UI-06" title="Follow-up practice" detail="Practice the topics you missed on the original quiz."/>
    <section className="practice-summary"><div className="step-label">FOCUSED REVIEW</div><h2>Weak topics</h2>{result.missed.length ? <p>{result.missed.join(' · ')}</p> : <Notice>No weak topics. Targeted practice is unnecessary.</Notice>}
    <p><CourseLink to={'/results/' + result.id}>View original result</CourseLink> · {result.score} / {result.rows.length}</p>
    {result.missed.length > 0 && !quiz && !noPractice && <button className="primary" disabled={busy} onClick={generate}>{busy ? 'Generating practice…' : error ? 'Retry generation' : 'Generate practice quiz'}</button>}{noPractice && <Notice>No weak topics. Targeted practice is unnecessary.</Notice>}<Notice error>{error}</Notice></section>
    {quiz && <section><h2>Practice preview</h2><Notice>Practice quiz generated · {quiz.items.length} new questions.</Notice><CourseLink to={'/quizzes/' + quiz.id} button>Start practice</CourseLink><Questions rows={quiz.questions}/>{service.mode === 'real' && <button onClick={() => { setQuiz(''); setError('') }}>Generate another practice quiz</button>}</section>}</>
}

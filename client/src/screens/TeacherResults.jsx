import { useEffect, useState } from 'react'
import { Notice } from '../components/Common'

const denied = error => [401, 403, 404].includes(error?.status) || error?.code === 'SESSION_CHANGED'
const initial = { items: [], nextCursor: null, loading: true, error: '' }

// Page-scoped data only: never mix teacher records into Student result caches.
// The parent keys this component by identity and course; cleanup rejects late UI updates.
export function TeacherResults({ service, course }) {
  const [query, setQuery] = useState({ cursor: null, version: 0 })
  const [page, setPage] = useState(initial)
  const [selected, setSelected] = useState(null)
  const [detail, setDetail] = useState({ loading: false, error: '', value: null })
  function load(cursor = null) {
    setSelected(null); setDetail({ loading: false, error: '', value: null }); setPage(initial)
    setQuery(previous => ({ cursor, version: previous.version + 1 }))
  }
  useEffect(() => {
    let active = true
    service.teacherResults(course, { cursor: query.cursor, limit: 50 }).then(value => {
      if (active) setPage({ ...value, loading: false, error: '' })
    }).catch(error => {
      if (active) setPage({ ...initial, loading: false, error: error.message || 'Unable to load results.' })
    })
    return () => { active = false }
  }, [service, course, query])
  useEffect(() => {
    if (!selected) return
    let active = true
    service.teacherResult(course, selected).then(value => {
      if (active) setDetail({ value, loading: false, error: '' })
    }).catch(error => {
      if (!active) return
      if (denied(error)) { setSelected(null); setPage({ ...initial, loading: false, error: error.message || 'Result access unavailable.' }) }
      setDetail({ value: null, loading: false, error: error.message || 'Unable to load answer details.' })
    })
    return () => { active = false }
  }, [service, course, selected])
  function toggle(id) {
    setDetail({ value: null, loading: selected !== id, error: '' })
    setSelected(selected === id ? null : id)
  }
  return <section className="teacher-results"><div className="section-head"><h2>Student quiz results</h2><button onClick={() => load()} disabled={page.loading}>Refresh results</button></div>
    {page.loading ? <Notice>Loading submitted results…</Notice> : page.error ? <Notice error>{page.error}</Notice> : !page.items.length ? <p>No submitted results.</p> : <ul className="rows">{page.items.map(result => <li key={result.id}><div>
      <strong>{result.studentName} · {result.quizTitle}</strong><small>{result.kind === 'regular' ? 'Regular' : 'Practice'} quiz · Submitted <time dateTime={result.submittedAt}>{new Date(result.submittedAt).toLocaleString()}</time></small>
      <p>{result.score} / {result.total} · {result.percentage}%</p>
      <button aria-expanded={selected === result.id} onClick={() => toggle(result.id)}>{selected === result.id ? 'Hide answers' : 'View answers'}</button>
      {selected === result.id && <div>{detail.loading ? <Notice>Loading answer details…</Notice> : detail.error ? <><Notice error>{detail.error}</Notice><button onClick={() => { setSelected(null); setDetail({ value: null, loading: false, error: '' }) }}>Close details</button></> : detail.value && <div className="questions">{detail.value.rows.map((row, i) => <fieldset key={row.id} className={row.correct ? '' : 'flagged'}><legend>{i + 1}. {row.prompt}</legend><small>{row.topic}</small><ul>{row.options.map((option, index) => <li key={index}>{option}</li>)}</ul><strong>{row.correct ? 'Correct' : 'Incorrect'}</strong><p>Student answer: {row.options[row.selected]}</p><p>Correct answer: {row.options[row.key]}</p>{row.explanation && <p>{row.explanation}</p>}</fieldset>)}</div>}</div>}
    </div></li>)}</ul>}
    <div className="actions">{query.cursor && <button disabled={page.loading} onClick={() => load()}>First page</button>}{page.nextCursor && <button disabled={page.loading} onClick={() => load(page.nextCursor)}>Next page</button>}</div>
  </section>
}

import { useState } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { useDemo } from '../state/Demo'
import { TeacherResults } from './TeacherResults.jsx'
import { CourseLink, DeadlineList, Heading, Questions } from '../components/Common'
import { Glyph } from '../components/Workspace.jsx'

export function Dashboard() {
  const service = useDemo(), { course } = useParams(), [query] = useSearchParams()
  const student = service.session().actor.role === 'Student'
  const view = query.get('view') || 'overview'
  const overview = view === 'overview'
  const [search, setSearch] = useState('')
  const titles = { overview: 'Course dashboard', materials: 'Lecture materials', quizzes: 'Quizzes / Results', results: 'Student quiz results' }
  const lectures = service.materials(course), realTeacher = !student && service.mode === 'real', results = realTeacher ? [] : service.results(course)
  const visibleLectures = view === 'materials' ? lectures.filter(l=>l.title.toLowerCase().includes(search.trim().toLowerCase())) : lectures
  const drafts = student ? service.drafts(course) : []
  const deadlines = student && overview ? service.deadlines(course) : []
  const metrics = student ? [["Materials",lectures.length,"files"],["Open quizzes",drafts.length,"quiz"],["Saved results",results.length,"book"],["Upcoming dates",deadlines.filter(d=>d.upcoming).length,"calendar"]] : [["Course materials",lectures.length,"files"],["Ready materials",lectures.filter(l=>l.status==='ready').length,"book"]]
  return <><Heading id={view === 'results' ? 'UI-01T' : 'UI-01'} title={titles[view]}/>{overview && <div className="overview-intro"><div><span className="eyebrow">{student?"YOUR LEARNING SPACE":"YOUR TEACHING SPACE"}</span><p>{student?"Keep learning from the materials in this course.":"Organize course content and review student work."}</p></div></div>}{overview && <div className="metric-grid">{metrics.map(([label,value,icon])=><div className="metric" key={label}><Glyph name={icon}/><strong>{value}</strong><span>{label}</span></div>)}</div>}{overview && student && !lectures.length && <section className="getting-started"><div><span className="eyebrow">GET STARTED</span><h2>Start with a lecture material</h2><p>Upload a document or recording, choose course topics, then study the notes and generate a quiz when the material is ready.</p></div><CourseLink to="/upload" button>Upload your first material</CourseLink></section>}{overview && !student && <div className="quick-actions" aria-label="Teaching actions"><CourseLink to="/manage"><Glyph name="calendar"/>Manage course deadlines</CourseLink>{realTeacher && <CourseLink to="/topics"><Glyph name="topics"/>Manage topics</CourseLink>}<CourseLink to="?view=results"><Glyph name="quiz"/>Review student results</CourseLink></div>}{overview && student && drafts.length>0 && <section className="continue-card"><div><span className="eyebrow">CONTINUE LEARNING</span><h2>{drafts[0].title}</h2><p>Pick up an unsubmitted quiz.</p></div><CourseLink to={"/quizzes/"+drafts[0].id} button>Resume quiz</CourseLink></section>}<div className={overview && student?"dashboard-grid":"dashboard-stack"}>
    {(overview || view === 'materials') && <section><div className="section-head"><h2>Lecture materials</h2><CourseLink to="/upload" button>Upload material</CourseLink></div>
    {view === 'materials' && <div className="library-toolbar"><label>Search materials<input type="search" placeholder="Search by title" value={search} onChange={event=>setSearch(event.target.value)}/></label><small>{visibleLectures.length} of {lectures.length} materials</small></div>}{!lectures.length && <p className="empty">No lecture materials yet. Upload a file to get started.</p>}{lectures.length>0 && !visibleLectures.length && <p className="empty">No materials match your search.</p>}<ul className="rows material-rows">{visibleLectures.map(l => <li key={l.id}><span className="file-icon"><Glyph name="file"/></span><div className="material-row-title"><CourseLink to={'/lectures/' + l.id}>{l.title}</CourseLink><small>{service.mode === 'real' ? `${(l.filename||l.title).split('.').pop().toUpperCase()} · ${Math.round((l.size||0)/1024)} KB` : l.failNext ? 'Fixture · first generation fails' : 'Fixture-based lecture content'}</small></div><span className={"tag status-"+l.status}>{l.status === 'unusable' ? (service.mode === 'real' ? 'Conversion failed' : 'No content') : l.status === 'ready' ? 'Ready' : service.mode === 'real' && l.status === 'notStarted' ? 'Not processed' : service.mode === 'real' && l.status !== 'processing' ? 'Status unknown' : 'Processing'}</span></li>)}</ul></section>}
    {student && overview && <section><div className="section-head"><h2>Course deadlines</h2><CourseLink to="/deadlines">View deadlines</CourseLink></div><DeadlineList items={deadlines}/></section>}

    {realTeacher && (overview || view === 'results') && <TeacherResults key={service.session().actor.id + ':' + course} service={service} course={course}/>}
    {!realTeacher && (overview || view === 'quizzes' || view === 'results') && <section>{student && <><h2>Unsubmitted quizzes</h2>
      {drafts.length ? <ul className="rows">{drafts.map(q => <li key={q.id}><div><CourseLink to={'/quizzes/' + q.id}>{q.title}</CourseLink><small>{q.kind} quiz · Draft</small></div></li>)}</ul> : <p>No unsubmitted quizzes.</p>}</>}
      <h2>{student ? 'Submitted results' : 'Student quiz results'}</h2>
      {results.length ? <ul className="rows">{results.map(r => <li key={r.id}>{student ? <><div><CourseLink to={'/results/' + r.id}>{r.quiz.title}</CourseLink><small>{r.quiz.kind} quiz · Submitted</small></div><strong>{r.score} / {r.rows.length}</strong></> :
        <details><summary>{r.studentName} · {r.quiz.title} · {r.score} / {r.rows.length}</summary><Questions rows={r.rows} review/></details>}</li>)}</ul> : <p>No submitted results.</p>}</section>}</div></>
}

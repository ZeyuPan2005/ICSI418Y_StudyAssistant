import { useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useDemo } from './state/Demo'
import { resolveCourseContext } from './state/courseContext.js'
import { Heading, Notice } from './components/Common'
import { ThemeControl } from './theme/ThemeControl.jsx'
import { AuthFrame, Brand, NavGlyph } from './components/Workspace.jsx'
import { Dashboard } from './screens/Dashboard'
import { Upload, Lecture } from './screens/Materials'
import { Taking, Results, Practice } from './screens/Quizzes'
import { TeacherTopics } from './screens/ManagementPanel.jsx'
import { Management, Deadlines } from './screens/Deadlines'

function CourseScreen({ Page, screen, role, home, student }) {
  const service = useDemo(), { course, id } = useParams(), location = useLocation()
  try {
    service.access(course, role)
    if (Page === Lecture) service.lecture(course, id)
    if (Page === Taking) service.quiz(course, id)
    if (Page === Results || Page === Practice) service.result(course, id)
    if (Page === Dashboard) {
      const view = new URLSearchParams(location.search).get('view') || 'overview'
      if (!['overview', 'materials', student ? 'quizzes' : 'results'].includes(view))
        throw Error('This dashboard section is unavailable for your role.')
    }
  } catch (error) {
    return <><Heading id={screen} title="Access unavailable"/><Notice error>{error.message}</Notice>
      <Link to={home}>Return to accessible dashboard</Link>{student && <> · <Link to={home + '/deadlines'}>View course deadlines</Link></>}</>
  }
  return <Page/>
}
export function Login({ expectedRole }) {
  const service = useDemo(), navigate = useNavigate()
  const [email, setEmail] = useState(expectedRole ? '' : 'student@example.test'), [password, setPassword] = useState(expectedRole ? '' : 'student-pass'), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const [registering, setRegistering] = useState(false), [displayName, setDisplayName] = useState(''), [message, setMessage] = useState('')
  async function submit(event) { event.preventDefault(); setBusy(true); setError(''); setMessage(''); try { if (registering) { await service.register(displayName, email, password); setRegistering(false); setPassword(''); setMessage('Account created. Sign in to view assigned courses.') } else { await service.login(email, password); const { actor, course } = service.session(); navigate(actor?.role === 'Admin' ? '/users' : course ? '/c/' + encodeURIComponent(course) : '/', { replace: true }) } } catch (e) { setError(e.message) } finally { setBusy(false) } }
  return <AuthFrame role={expectedRole || "Student"}><Heading id="AUTH" title={registering ? "Create Student account" : expectedRole ? `${expectedRole} sign in` : "Sign in to Study Assistant"} detail={registering ? "Create your student profile to get started." : "Welcome back. Sign in to your workspace."}/><section><form onSubmit={submit}>{registering && <><label htmlFor="register-name">Display name</label><input id="register-name" required value={displayName} onChange={e => setDisplayName(e.target.value)}/></>}<label htmlFor="login-email">Email</label><input id="login-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} autoComplete="username"/><label htmlFor="login-password">Password</label><input id="login-password" type="password" required value={password} onChange={e => setPassword(e.target.value)} autoComplete={registering ? "new-password" : "current-password"}/><Notice>{message}</Notice><Notice error>{error || service.error?.message}</Notice><button className="primary" disabled={busy}>{busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}</button></form>{expectedRole === 'Student' && <button disabled={busy} onClick={() => { setRegistering(!registering); setError(''); setMessage(''); setPassword('') }}>{registering ? 'Return to sign in' : 'Register as Student'}</button>}{!expectedRole && <p className="muted">Development accounts: student@example.test / student-pass and teacher@example.test / teacher-pass.</p>}</section></AuthFrame>
}
export function AccountWithoutCourse({ service, actor, unsupported }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function run(action) {
    setBusy(true); setError('')
    try { await action() } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  return <main id="main" className="login" tabIndex="-1">
    <ThemeControl/><Heading id="ACCOUNT" title={unsupported ? 'Access unavailable for this role' : 'No courses assigned yet'}/>
    <section>
      <p>Signed in as {actor.name || actor.email || actor.id}.</p>
      <Notice>{unsupported ? 'This account role is unavailable in this application.' : 'Your account is ready. Contact your administrator to be assigned to a course, then refresh your courses.'}</Notice>
      <Notice error>{error || service.error?.message}</Notice>
      {!unsupported && service.mode === 'real' && <button className="primary" disabled={busy} onClick={() => run(() => service.bootstrap())}>Refresh courses</button>}
      {service.mode === 'real' && <button className="text-button" disabled={busy} onClick={() => run(() => service.logout())}>Sign out</button>}
    </section>
  </main>
}
const screens = [
  ['', 'UI-01', Dashboard], ['upload', 'UI-02', Upload], ['lectures/:id', 'UI-03', Lecture],
  ['quizzes/:id', 'UI-04', Taking, 'Student'], ['results/:id', 'UI-05', Results, 'Student'],
  ['practice/:id', 'UI-06', Practice, 'Student'], ['manage', 'UI-07', Management, 'Teacher'], ['topics', 'TOPICS', TeacherTopics, 'Teacher'], ['deadlines', 'UI-08', Deadlines, 'Student']
]
export default function App({ expectedRole = null }) {
  const service = useDemo(), { actor, courses, course: saved } = service.session(), location = useLocation(), navigate = useNavigate()
  const [confirm, setConfirm] = useState(false), [notice, setNotice] = useState('')
  if (service.mode === 'real' && service.loading) return <main id="main" className="login"><Heading id="LOAD" title="Loading Study Assistant"/><Notice>Restoring your session and assigned courses…</Notice></main>
  if (!actor) return service.mode === 'real' ? <Login expectedRole={expectedRole}/> : <Navigate replace to="/c/se"/>
  if (expectedRole && actor.role !== expectedRole) return <AccountWithoutCourse key={actor.id} service={service} actor={actor} unsupported/>
  const routeCourse = location.pathname.split('/')[2]
  const context = resolveCourseContext(actor, courses, routeCourse, saved)
  if (context.kind !== 'course') return <AccountWithoutCourse key={actor.id} service={service} actor={actor} unsupported={context.kind === 'unsupportedRole'}/>
  const { current } = context
  const base = '/c/' + current.id
  const student = actor.role === 'Student'
  const nav = [['Course Dashboard', ''], ['Lecture Materials', '?view=materials'],
    ...(student ? [['Quizzes / Results', '?view=quizzes'], ['Upcoming Deadlines', '/deadlines']] : [['Deadline Management', '/manage'], ['Student Quiz Results', '?view=results'], ...(expectedRole === 'Teacher' ? [['Topic Management', '/topics']] : [])])]
  function home() { navigate('/c/' + service.session().course); setConfirm(false) }
  return <><a className="skip" href="#main">Skip to content</a><header className="top"><Brand to={base}/><span className="demo-label">{service.mode === 'real' ? (expectedRole ? `${expectedRole} workspace` : 'Real API · Express backend') : 'Demo · local sample data'}</span><ThemeControl/>{service.mode === 'demo' ? <label className="switcher">Demo role <select value={actor.role} onChange={e => { service.switchRole(e.target.value); setNotice(''); home() }}><option>Student</option><option>Teacher</option></select></label> : <button className="text-button" onClick={() => service.logout()}>Sign out</button>}</header>
    <div className={"workspace " + (student ? "student-workspace" : "teacher-workspace") + (service.mode === "demo" ? " demo-workspace" : "")}><aside><label className="side-label" htmlFor="course">Course</label><select id="course" value={current.id} onChange={e => { service.selectCourse(e.target.value); setNotice(''); home() }}>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <span className="nav-caption">WORKSPACE</span><nav aria-label="Course navigation">{nav.map(([name, tail]) => {
        const active = location.pathname + location.search === base + tail
        return <Link key={name} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined} to={base + tail}><NavGlyph name={name}/><span>{name}</span></Link>
      })}</nav><div className="persona"><span className="avatar" aria-hidden="true">{(actor.name || actor.role).slice(0,1).toUpperCase()}</span><div className="persona-name"><strong>{actor.name}</strong><small>{actor.role} {service.mode === 'real' ? 'workspace' : 'demo profile'}</small></div>
      {service.mode === 'demo' && (confirm ? <div><p>Restore sample data and discard demo changes?</p><button onClick={() => { service.reset(); setNotice('Demo data restored.'); home() }}>Confirm reset</button> <button onClick={() => setConfirm(false)}>Cancel</button></div> : <button className="text-button" onClick={() => setConfirm(true)}>Reset demo data</button>)}</div></aside>
      <main id="main" tabIndex="-1"><div className="breadcrumb">{current.code} <span>/</span> {current.name}</div>{notice && <Notice>{notice} <button className="text-button" onClick={() => setNotice('')}>Dismiss</button></Notice>}
      <Routes><Route path="/" element={<Navigate replace to={base}/>}/>
      {screens.filter(([tail]) => tail !== 'topics' || expectedRole === 'Teacher').map(([tail,id,Page,role]) => <Route key={id} path={'/c/:course' + (tail ? '/' + tail : '')} element={<CourseScreen key={location.key + actor.id} Page={Page} screen={id} role={role} home={base} student={student}/>}/>)}
      <Route path="*" element={<><h1>Page unavailable</h1><Link to={base}>Course dashboard</Link></>}/></Routes></main></div></>
}

import { createRoot } from 'react-dom/client'
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { DemoProvider, useDemo } from '../../src/state/Demo.jsx'
import { createRealService } from '../../src/services/real.js'
import { createApiClient } from '../../src/services/api.js'
import { Login, AccountWithoutCourse } from '../../src/App.jsx'
import { ManagementPanel } from '../../src/screens/ManagementPanel.jsx'
import { Heading, Notice } from '../../src/components/Common.jsx'
import { ThemeControl } from '../../src/theme/ThemeControl.jsx'
import { Brand, Glyph } from '../../src/components/Workspace.jsx'
import '../../src/styles/app.css'
import '../../src/styles/design-system.css'
import '../../src/styles/workspace.css'
function AdminApp(){
  const service=useDemo(), actor=service.session().actor, location=useLocation()
  if(service.loading)return <main><Heading id="LOAD" title="Loading Admin session"/></main>
  if(!actor)return <Login expectedRole="Admin"/>
  if(actor.role!=='Admin')return <AccountWithoutCourse service={service} actor={actor} unsupported/>
  return <><a className="skip" href="#main">Skip to content</a><header className="top"><Brand to="/"/><span className="demo-label">Administration</span><ThemeControl/><button className="text-button" onClick={()=>service.logout().catch(()=>{})}>Sign out</button></header><div className="workspace admin-workspace"><aside><span className="nav-caption">ADMINISTRATION</span><nav aria-label="Administration"><NavLink to="/users"><Glyph name="users"/>Users</NavLink><NavLink to="/courses"><Glyph name="book"/>Courses</NavLink></nav><div className="persona">{actor.name}<small>Administrator</small></div></aside><main id="main" tabIndex="-1"><Routes><Route path="/" element={<Navigate replace to="/users"/>}/>{[['/users','users'],['/courses','courses'],['/courses/:course/topics','topics'],['/courses/:course/memberships','memberships']].map(([path,resource])=><Route key={path} path={path} element={<ManagementPanel key={actor.id+location.pathname} resource={resource}/>}/>)}<Route path="*" element={<Notice error>Page unavailable.</Notice>}/></Routes></main></div></>
}
const service=createRealService(createApiClient({app:'admin',baseUrl:import.meta.env.VITE_API_BASE_URL||''}))
createRoot(document.getElementById('root')).render(<DemoProvider providedService={service}><BrowserRouter><AdminApp/></BrowserRouter></DemoProvider>)

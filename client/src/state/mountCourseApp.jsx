import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from '../App.jsx'
import { DemoProvider } from './Demo.jsx'
import { createRealService } from '../services/real.js'
import { createApiClient } from '../services/api.js'
import '../styles/app.css'
import '../styles/design-system.css'
import '../styles/workspace.css'
export function mountCourseApp(role) {
  const api = createApiClient({ app: role, baseUrl: import.meta.env.VITE_API_BASE_URL || '' })
  const service = createRealService(api)
  createRoot(document.getElementById('root')).render(<DemoProvider providedService={service}><BrowserRouter><App expectedRole={role === 'student' ? 'Student' : 'Teacher'}/></BrowserRouter></DemoProvider>)
}

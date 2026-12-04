import { createContext, useContext, useEffect, useMemo, useSyncExternalStore } from 'react'
import { createDemo, storageKey } from '../services/demo.js'
import { createRealService } from '../services/real.js'

const Context = createContext(null)
export function DemoProvider({ children, providedService }) {
  const mode = import.meta.env.MODE !== 'demo' && import.meta.env.VITE_API_MODE === 'real' ? 'real' : 'demo'
  const service = useMemo(() => providedService || (mode === 'real' ? createRealService() : createDemo(window.localStorage)), [mode, providedService])
  const version = useSyncExternalStore(service.subscribe, service.revision)
  const { course } = service.session()
  useEffect(() => { if (service.mode === 'real') service.bootstrap().catch(() => {}) }, [service])
  useEffect(() => {
    if (service.mode === 'real') return undefined
    const onStorage = event => { if (event.key === storageKey || event.key === null) service.refresh() }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  useEffect(() => {
    if (service.mode === 'real') return undefined
    const pending = service.session().courses.flatMap(c => service.materials(c.id)).filter(l => l.status === 'processing')
    if (!pending.length) return
    const next = Math.min(...pending.map(l => l.readyAt))
    const timer = setTimeout(service.refresh, Math.max(1, next - Date.now() + 10))
    return () => clearTimeout(timer)
  }, [version, course, service])
  return <Context.Provider value={{ service, version }}>{children}</Context.Provider>
}
export function useDemo() { return useContext(Context).service }

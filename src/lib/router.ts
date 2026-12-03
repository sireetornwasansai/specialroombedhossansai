import { useEffect, useState } from 'react'
export function useHash() {
  const [h, setH] = useState(() => location.hash || '#/')
  useEffect(() => { const f = () => setH(location.hash || '#/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h.split('?')[0]
}
export type SbxRole = '' | 'patient' | 'staff' | 'director' | 'admin'
export type Route = { page: 'landing'; section?: string } | { page: 'login' } | { page: 'register' } | { page: 'admin'; view: string } | { page: 'sandbox'; role: SbxRole; view: string }
export function parseRoute(h: string): Route {
  const p = h.replace(/^#\/?/, '')
  if (p === 'login') return { page: 'login' }
  if (p === 'register' || p === 'signup') return { page: 'register' }
  if (p === 'sandbox' || p.startsWith('sandbox/')) { const [, r = '', v = ''] = p.split('/'); return { page: 'sandbox', role: (['patient', 'staff', 'director', 'admin'].includes(r) ? r : '') as SbxRole, view: v || 'dash' } }
  if (p === 'admin' || p.startsWith('admin/')) return { page: 'admin', view: p.split('/')[1] || 'dash' }
  if (['book', 'track', 'survey', 'rooms', 'done'].includes(p)) return { page: 'landing', section: p === 'done' ? 'book' : p }
  return { page: 'landing' }
}
export const go = (path: string) => { location.hash = path }

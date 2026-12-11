import { useEffect, useState } from 'react'
export function useHash() {
  const [h, setH] = useState(() => location.hash || '#/')
  useEffect(() => { const f = () => setH(location.hash || '#/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h.split('?')[0]
}
export type SbxRole = '' | 'patient' | 'staff' | 'booker' | 'director' | 'admin'
export type Route = { page: 'landing'; section?: string } | { page: 'login' } | { page: 'register' } | { page: 'forgot' } | { page: 'reset'; token: string } | { page: 'admin'; view: string } | { page: 'sandbox'; role: SbxRole; view: string }
export function parseRoute(h: string): Route {
  const p = h.replace(/^#\/?/, '')
  if (p === 'login') return { page: 'login' }
  if (p === 'forgot') return { page: 'forgot' }
  if (p.startsWith('reset/')) return { page: 'reset', token: p.slice(6).replace(/[^a-f0-9]/gi, '') }
  if (p === 'register' || p === 'signup') return { page: 'register' }
  if (p === 'sandbox' || p.startsWith('sandbox/')) { const [, r = '', v = ''] = p.split('/'); return { page: 'sandbox', role: (['patient', 'staff', 'booker', 'director', 'admin'].includes(r) ? r : '') as SbxRole, view: v } }
  if (p === 'admin' || p.startsWith('admin/')) return { page: 'admin', view: p.split('/')[1] || '' }
  if (['book', 'track', 'survey', 'rooms', 'done'].includes(p)) return { page: 'landing', section: p === 'done' ? 'book' : p }
  return { page: 'landing' }
}
export const go = (path: string) => { location.hash = path }

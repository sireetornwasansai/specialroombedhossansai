import { useEffect, useState } from 'react'
export function useHash() {
  const [h, setH] = useState(() => location.hash || '#/')
  useEffect(() => { const f = () => setH(location.hash || '#/'); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h.split('?')[0]
}
export type Route = { page: 'landing'; section?: string } | { page: 'login' } | { page: 'admin'; view: string } | { page: 'sandbox'; view: string } | { page: 'register' }
export function parseRoute(h: string): Route {
  const p = h.replace(/^#\/?/, '')
  if (p === 'login') return { page: 'login' }
  if (p === 'register') return { page: 'register' }
  if (p === 'sandbox' || p.startsWith('sandbox/')) return { page: 'sandbox', view: p.split('/')[1] || 'dash' }
  if (p === 'admin' || p.startsWith('admin/')) return { page: 'admin', view: p.split('/')[1] || 'dash' }
  if (['book', 'track', 'survey', 'rooms', 'done'].includes(p)) return { page: 'landing', section: p === 'done' ? 'book' : p }
  return { page: 'landing' }
}
export const go = (path: string) => { location.hash = path }

/** ฐานของลิงก์เมนูหลังบ้าน: ระบบจริง #/admin/ , โหมดจำลอง #/sandbox/ */
export const adminBase = () => (location.hash.startsWith('#/sandbox') ? '#/sandbox/' : '#/admin/')
/** เข้า/ออก Sandbox ต้องโหลดหน้าใหม่ เพื่อให้การเชื่อมต่อของระบบจริงกับระบบจำลองแยกขาดจากกัน */
export const goSandbox = (path = '#/sandbox') => { location.hash = path; location.reload() }
export const leaveSandbox = (path = '#/admin/sim') => { location.hash = path; location.reload() }

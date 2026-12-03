import * as React from 'react'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { Toaster } from '@/components/ui/toast'
import { parseRoute, useHash } from '@/lib/router'
import LandingPage from '@/components/landing/LandingPage'
import CookieConsent from '@/components/ui/cookie-consent'
import { isSandbox } from '@/lib/supabase'

const AdminApp = React.lazy(() => import('@/pages/AdminApp'))
const Login = React.lazy(() => import('@/pages/Login'))
const Register = React.lazy(() => import('@/pages/Register'))
const SandboxApp = React.lazy(() => import('@/pages/SandboxApp'))

/** โหมด Sandbox กับระบบจริงใช้การเชื่อมต่อคนละชุด — ถ้าเปลี่ยนโหมดระหว่างใช้งานให้โหลดหน้าใหม่ */
const START_MODE = isSandbox()

function Router() {
  const hash = useHash(); const route = parseRoute(hash); const { ready } = useAuth()
  React.useEffect(() => { if (isSandbox() !== START_MODE) location.reload() }, [hash])
  React.useEffect(() => { document.documentElement.classList.toggle('dark', route.page === 'admin' ? localStorage.getItem('theme') === 'dark' : false) }, [route.page])
  const fallback = <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">กำลังโหลด…</div>
  if (route.page === 'sandbox') return fallback
  if (route.page === 'register') return <React.Suspense fallback={fallback}><Register /></React.Suspense>
  if (route.page === 'landing') return <LandingPage section={route.section} />
  if (!ready) return fallback
  return <React.Suspense fallback={fallback}>{route.page === 'login' ? <Login /> : <AdminApp view={route.view} />}</React.Suspense>
}
export default function App() {
  const hash = useHash(); const admin = hash.startsWith('#/admin')
  if (START_MODE) {
    if (!isSandbox()) { location.reload(); return null }
    return <><React.Suspense fallback={<div className="grid min-h-screen place-items-center text-sm text-muted-foreground">กำลังโหลด Sandbox…</div>}><SandboxApp view={parseRoute(hash).page === 'sandbox' ? (parseRoute(hash) as { view: string }).view : 'dash'} /></React.Suspense><Toaster /></>
  }
  return <AuthProvider><Router />{!admin && <CookieConsent />}<Toaster /></AuthProvider>
}

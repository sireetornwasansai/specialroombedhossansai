import * as React from 'react'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { Toaster } from '@/components/ui/toast'
import { parseRoute, useHash } from '@/lib/router'
import LandingPage from '@/components/landing/LandingPage'
import CookieConsent from '@/components/ui/cookie-consent'
import InstallApp from '@/components/ui/install-app'
import { sandbox } from '@/lib/sandbox'

const AdminApp = React.lazy(() => import('@/pages/AdminApp'))
const Login = React.lazy(() => import('@/pages/Login'))
const Register = React.lazy(() => import('@/pages/Register'))
const ForgotPassword = React.lazy(() => import('@/pages/ForgotPassword'))
const ResetPassword = React.lazy(() => import('@/pages/ResetPassword'))
const SandboxApp = React.lazy(() => import('@/pages/SandboxApp'))

function Router() {
  const hash = useHash(); const route = parseRoute(hash); const { ready } = useAuth()
  /* สลับ client เป็นระบบจำลองก่อน render ลูก เพื่อให้ข้อมูลที่โหลดตอน mount มาจากถูกแหล่ง */
  if (route.page === 'sandbox') sandbox.activate(route.role === '' ? 'admin' : route.role); else sandbox.deactivate()
  const staffView = route.page === 'admin' || (route.page === 'sandbox' && route.role !== '' && route.role !== 'patient')
  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', staffView ? localStorage.getItem('theme') === 'dark' : false)
    document.documentElement.classList.toggle('sandbox-mode', route.page === 'sandbox')
  }, [staffView, route.page])
  const fallback = <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">กำลังโหลด…</div>
  if (route.page === 'landing') return <LandingPage section={route.section} />
  if (route.page === 'sandbox') return <React.Suspense fallback={fallback}><SandboxApp role={route.role} view={route.view} /></React.Suspense>
  if (!ready) return fallback
  return <React.Suspense fallback={fallback}>{route.page === 'login' ? <Login /> : route.page === 'register' ? <Register /> : route.page === 'forgot' ? <ForgotPassword /> : route.page === 'reset' ? <ResetPassword token={route.token} /> : <AdminApp view={route.view} />}</React.Suspense>
}
export default function App() {
  const h = useHash(); const admin = h.startsWith('#/admin') || h.startsWith('#/sandbox')
  return <AuthProvider><Router />{!admin && <CookieConsent />}<InstallApp /><Toaster /></AuthProvider>
}

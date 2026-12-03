import * as React from 'react'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { Toaster } from '@/components/ui/toast'
import { parseRoute, useHash } from '@/lib/router'
import LandingPage from '@/components/landing/LandingPage'
import CookieConsent from '@/components/ui/cookie-consent'

const AdminApp = React.lazy(() => import('@/pages/AdminApp'))
const Login = React.lazy(() => import('@/pages/Login'))
const SandboxApp = React.lazy(() => import('@/pages/SandboxApp'))

function Router() {
  const hash = useHash(); const route = parseRoute(hash); const { ready } = useAuth()
  React.useEffect(() => { document.documentElement.classList.toggle('dark', route.page === 'admin' || (route.page === 'sandbox' && route.view !== 'patient') ? localStorage.getItem('theme') === 'dark' : false) }, [route.page, route.page === 'sandbox' && route.view])
  const fallback = <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">กำลังโหลด…</div>
  if (route.page === 'landing') return <LandingPage section={route.section} />
  if (route.page === 'sandbox') return <React.Suspense fallback={fallback}><SandboxApp view={route.view} /></React.Suspense>
  if (!ready) return fallback
  return <React.Suspense fallback={fallback}>{route.page === 'login' ? <Login /> : <AdminApp view={route.view} />}</React.Suspense>
}
export default function App() { const admin = /^#\/(admin|sandbox)/.test(useHash()); return <AuthProvider><Router />{!admin && <CookieConsent />}<Toaster /></AuthProvider> }

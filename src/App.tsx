import * as React from 'react'
import { AuthProvider, useAuth } from '@/hooks/useAuth'
import { Toaster } from '@/components/ui/toast'
import { parseRoute, useHash } from '@/lib/router'
import LandingPage from '@/components/landing/LandingPage'
import CookieConsent from '@/components/ui/cookie-consent'
import InstallApp from '@/components/ui/install-app'

const AdminApp = React.lazy(() => import('@/pages/AdminApp'))
const Login = React.lazy(() => import('@/pages/Login'))

function Router() {
  const hash = useHash(); const route = parseRoute(hash); const { ready } = useAuth()
  React.useEffect(() => { document.documentElement.classList.toggle('dark', route.page === 'admin' ? localStorage.getItem('theme') === 'dark' : false) }, [route.page])
  const fallback = <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">กำลังโหลด…</div>
  if (route.page === 'landing') return <LandingPage section={route.section} />
  if (!ready) return fallback
  return <React.Suspense fallback={fallback}>{route.page === 'login' ? <Login /> : <AdminApp view={route.view} />}</React.Suspense>
}
export default function App() { const admin = useHash().startsWith('#/admin'); return <AuthProvider><Router />{!admin && <CookieConsent />}<InstallApp /><Toaster /></AuthProvider> }

import * as React from 'react'
import { AuthCtx, type AuthValue } from '@/hooks/useAuth'
import { sandbox, SANDBOX_ROLES } from '@/lib/sandbox/engine'
import { leaveSandbox } from '@/lib/router'
import LandingPage from '@/components/landing/LandingPage'
import { PrivacyNoticeDialog, openPrivacyEvent } from '@/components/ui/cookie-consent'
import { SandboxBar } from '@/components/admin/SandboxBar'
import AdminApp from '@/pages/AdminApp'
import type { Profile } from '@/lib/types'

const SECTIONS = ['book', 'track', 'survey', 'rooms', 'done']

/** Sandbox: ระบบจำลองแยกจากฐานข้อมูลจริง — บทบาท “ผู้ป่วย/ญาติ” เห็นหน้าจอง/ติดตามสถานะ บทบาทอื่นเห็นหลังบ้านชุดเดียวกับของจริง
 *  ไม่เรียก Supabase, ไม่ใช้บัญชีจริง, ข้อมูลอยู่ใน localStorage ของเบราว์เซอร์นี้ */
export default function SandboxApp({ view }: { view: string }) {
  const ui = React.useSyncExternalStore(sandbox.subscribe, sandbox.ui)
  React.useEffect(() => { document.documentElement.classList.add('sandbox-mode'); document.documentElement.classList.remove('dark'); return () => document.documentElement.classList.remove('sandbox-mode') }, [])
  const patient = ui.role === 'patient'

  React.useEffect(() => {
    if (view === 'staff') { sandbox.setRole('staff'); location.hash = '#/sandbox/dash' }       // ลิงก์ “เจ้าหน้าที่” จากหน้าผู้ป่วย
    else if (view === 'privacy' || view === 'cookies') { dispatchEvent(new Event(openPrivacyEvent)); location.hash = '#/sandbox' }
  }, [view])

  const label = SANDBOX_ROLES.find((r) => r.id === ui.role)
  const user: Profile | null = patient ? null : { id: `sandbox-${ui.role}`, role: ui.role as Profile['role'], name: `${label?.label ?? ''} (จำลอง)`, username: `${ui.role}.demo`, active: true }
  const auth: AuthValue = React.useMemo(() => ({
    user, ready: true, canAct: !!user && (user.role === 'admin' || user.role === 'staff'), isAdmin: user?.role === 'admin',
    signIn: async () => null, signOut: async () => { leaveSandbox('#/') },
  }), [ui.role]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AuthCtx.Provider value={auth}>
      {patient ? <><LandingPage section={SECTIONS.includes(view) ? (view === 'done' ? 'book' : view) : undefined} /><PrivacyNoticeDialog /></> : <AdminApp key={ui.role} view={view === 'staff' ? 'dash' : view} />}
      <SandboxBar role={ui.role} auto={ui.auto} seeded={ui.seeded} />
    </AuthCtx.Provider>)
}

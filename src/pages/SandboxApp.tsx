import * as React from 'react'
import { SandboxProvider } from '@/hooks/useSandbox'
import { SandboxBar } from '@/components/admin/SandboxBar'
import { PrivacyNoticeDialog } from '@/components/ui/cookie-consent'
import LandingPage from '@/components/landing/LandingPage'
import AdminApp from '@/pages/AdminApp'

/** หน้า Sandbox แยกระบบ: #/sandbox/<เมนู> = มุมมองเจ้าหน้าที่/ผู้บริหาร/แอดมิน · #/sandbox/patient = หน้าจองของผู้ป่วยบนข้อมูลจำลอง */
export default function SandboxApp({ view }: { view: string }) {
  const patient = view === 'patient'
  React.useEffect(() => { document.title = 'SANDBOX · จองห้องพิเศษ รพ.สันทราย'; return () => { document.title = 'จองห้องพิเศษออนไลน์ · โรงพยาบาลสันทราย' } }, [])
  return (
    <SandboxProvider patient={patient}>
      {patient ? <><LandingPage sandbox /><PrivacyNoticeDialog /><SandboxBar variant="floating" /></> : <AdminApp view={view} sandbox />}
    </SandboxProvider>)
}

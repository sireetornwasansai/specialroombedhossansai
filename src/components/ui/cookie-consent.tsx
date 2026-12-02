'use client'

import * as React from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PRIVACY_SECTIONS } from '@/lib/privacy'
import { getConsent, saveConsent, type CookieChoice } from '@/lib/consent'
import { PRIVACY_VERSION } from '@/lib/consent'

export const openPrivacyEvent = 'sansai:open-privacy'
export const openCookieEvent = 'sansai:open-cookie'

export function PrivacyNoticeDialog() {
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => { const f = () => setOpen(true); addEventListener(openPrivacyEvent, f); return () => removeEventListener(openPrivacyEvent, f) }, [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>ประกาศความเป็นส่วนตัว (Privacy Notice)</DialogTitle>
          <DialogDescription>ตาม พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 · เวอร์ชัน {PRIVACY_VERSION}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 text-[15px] leading-relaxed">
          {PRIVACY_SECTIONS.map((s) => (
            <section key={s.h}><h3 className="mb-1 font-semibold">{s.h}</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-foreground/85">{s.p.map((t) => <li key={t}>{t}</li>)}</ul></section>))}
        </div>
        <DialogFooter><Button onClick={() => setOpen(false)}>รับทราบ</Button></DialogFooter>
      </DialogContent>
    </Dialog>)
}

function Row({ title, text, checked, locked, onChange }: { title: string; text: string; checked: boolean; locked?: boolean; onChange?: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 has-[:disabled]:cursor-default">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[hsl(var(--primary))]" checked={checked} disabled={locked} onChange={(e) => onChange?.(e.target.checked)} />
      <span><b className="block text-[15px]">{title}{locked && <span className="ml-2 text-xs font-normal text-muted-foreground">(ปิดไม่ได้)</span>}</b><span className="text-sm leading-relaxed text-muted-foreground">{text}</span></span>
    </label>)
}

/** การขอความยินยอมคุกกี้: ปุ่ม “ยอมรับทั้งหมด” และ “ปฏิเสธที่ไม่จำเป็น” น้ำหนักเท่ากัน ไม่ติ๊กไว้ล่วงหน้า เปลี่ยนใจได้จากลิงก์ท้ายเว็บ */
export default function CookieConsentBlock() {
  const [open, setOpen] = React.useState(() => !getConsent())
  const [manage, setManage] = React.useState(false)
  const [c, setC] = React.useState<CookieChoice>({ necessary: true, preferences: false, analytics: false })
  const decided = !!getConsent()

  React.useEffect(() => {
    const f = () => { const g = getConsent(); if (g) setC(g.c); setManage(true); setOpen(true) }
    const h = () => { if (location.hash === '#/cookies') { f(); history.replaceState(null, '', '#/') } else if (location.hash === '#/privacy') { dispatchEvent(new Event(openPrivacyEvent)); history.replaceState(null, '', '#/') } }
    addEventListener(openCookieEvent, f); addEventListener('hashchange', h); h()
    return () => { removeEventListener(openCookieEvent, f); removeEventListener('hashchange', h) }
  }, [])
  const save = (v: CookieChoice) => { saveConsent(v); setOpen(false); setManage(false) }

  return (<>
    <PrivacyNoticeDialog />
    <Dialog open={open} onOpenChange={(o) => { if (!o && decided) { setOpen(false); setManage(false) } }} modal>
      <DialogContent showCloseButton={false} onInteractOutside={(e) => { if (!decided) e.preventDefault() }} onEscapeKeyDown={(e) => { if (!decided) e.preventDefault() }}>
        <DialogHeader>
          <div className="flex size-11 items-center justify-center rounded-lg border bg-muted"><ShieldCheck className="size-6" aria-hidden="true" /></div>
          <DialogTitle className="mt-3 text-xl">{manage ? 'ตั้งค่าคุกกี้' : 'เว็บไซต์นี้ใช้คุกกี้'}</DialogTitle>
          <DialogDescription>
            {manage ? 'เลือกประเภทที่ยินยอมได้เอง การเปลี่ยนใจทำได้ทุกเมื่อที่ลิงก์ “ตั้งค่าคุกกี้” ท้ายหน้า'
              : <>เราใช้คุกกี้ที่จำเป็นเพื่อให้ระบบจองทำงานได้ และจะใช้คุกกี้อื่นต่อเมื่อท่านยินยอมเท่านั้น อ่านรายละเอียดใน <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={() => dispatchEvent(new Event(openPrivacyEvent))}>ประกาศความเป็นส่วนตัว</button></>}
          </DialogDescription>
        </DialogHeader>
        {manage && (
          <div className="grid gap-2.5">
            <Row locked checked title="คุกกี้ที่จำเป็น" text="ใช้เก็บสถานะการเข้าสู่ระบบของเจ้าหน้าที่และบันทึกการตัดสินใจเรื่องคุกกี้นี้ ระบบทำงานไม่ได้หากไม่มี" />
            <Row checked={c.preferences} onChange={(v) => setC({ ...c, preferences: v })} title="คุกกี้การตั้งค่า" text="จำธีมสว่าง/มืด และข้อมูลที่ช่วยให้ท่านติดตามสถานะการจองครั้งล่าสุดได้เร็วขึ้น" />
            <Row checked={c.analytics} onChange={(v) => setC({ ...c, analytics: v })} title="คุกกี้สถิติการใช้งาน" text="ปัจจุบันยังไม่มีการเก็บสถิติ หากเปิดใช้ในอนาคตจะทำงานเมื่อท่านเลือกอนุญาตข้อนี้เท่านั้น" />
          </div>)}
        <DialogFooter className="mt-1 flex-col gap-2 sm:flex-col sm:space-x-0">
          {manage ? (<>
            <Button size="lg" className="w-full" onClick={() => save(c)}>บันทึกตัวเลือกของฉัน</Button>
            <div className="flex gap-2">
              <Button size="lg" variant="outline" className="flex-1" onClick={() => save({ necessary: true, preferences: true, analytics: true })}>ยอมรับทั้งหมด</Button>
              <Button size="lg" variant="outline" className="flex-1" onClick={() => save({ necessary: true, preferences: false, analytics: false })}>ปฏิเสธที่ไม่จำเป็น</Button>
            </div></>) : (<>
            <div className="flex gap-2">
              <Button size="lg" className="flex-1" onClick={() => save({ necessary: true, preferences: true, analytics: true })}>ยอมรับทั้งหมด</Button>
              <Button size="lg" className="flex-1" onClick={() => save({ necessary: true, preferences: false, analytics: false })}>ปฏิเสธที่ไม่จำเป็น</Button>
            </div>
            <Button size="lg" variant="outline" className="w-full" onClick={() => setManage(true)}>ตั้งค่าเอง</Button></>)}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>)
}

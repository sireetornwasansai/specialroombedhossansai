'use client'

import * as React from 'react'
import { ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PRIVACY_SECTIONS } from '@/lib/privacy'
import { PRIVACY_SECTIONS_EN, useLang } from '@/lib/i18n'
import { getConsent, saveConsent, type CookieChoice } from '@/lib/consent'
import { PRIVACY_VERSION } from '@/lib/consent'

export const openPrivacyEvent = 'sansai:open-privacy'
export const openCookieEvent = 'sansai:open-cookie'

export function PrivacyNoticeDialog() {
  const { t, lang } = useLang()
  const sections = lang === 'en' ? PRIVACY_SECTIONS_EN : PRIVACY_SECTIONS
  const [open, setOpen] = React.useState(false)
  React.useEffect(() => { const f = () => setOpen(true); addEventListener(openPrivacyEvent, f); return () => removeEventListener(openPrivacyEvent, f) }, [])
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-2xl" closeLabel={t('common.close')}>
        <DialogHeader>
          <DialogTitle>{t('pn.title')}</DialogTitle>
          <DialogDescription>{t('pn.sub', { v: PRIVACY_VERSION })}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 text-[15px] leading-relaxed">
          {sections.map((s) => (
            <section key={s.h}><h3 className="mb-1 font-semibold">{s.h}</h3>
              <ul className="list-disc space-y-0.5 pl-5 text-foreground/85">{s.p.map((t) => <li key={t}>{t}</li>)}</ul></section>))}
          {lang === 'en' && <p className="text-sm text-muted-foreground">{t('pn.courtesy')}</p>}
        </div>
        <DialogFooter><Button onClick={() => setOpen(false)}>{t('pn.ok')}</Button></DialogFooter>
      </DialogContent>
    </Dialog>)
}

function Row({ title, text, checked, locked, onChange }: { title: string; text: string; checked: boolean; locked?: boolean; onChange?: (v: boolean) => void }) {
  const { t } = useLang()
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 has-[:disabled]:cursor-default">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-[hsl(var(--primary))]" checked={checked} disabled={locked} onChange={(e) => onChange?.(e.target.checked)} />
      <span><b className="block text-[15px]">{title}{locked && <span className="ml-2 text-xs font-normal text-muted-foreground">{t('ck.locked')}</span>}</b><span className="text-sm leading-relaxed text-muted-foreground">{text}</span></span>
    </label>)
}

/** การขอความยินยอมคุกกี้: ปุ่ม “ยอมรับทั้งหมด” และ “ปฏิเสธที่ไม่จำเป็น” น้ำหนักเท่ากัน ไม่ติ๊กไว้ล่วงหน้า เปลี่ยนใจได้จากลิงก์ท้ายเว็บ */
export default function CookieConsentBlock() {
  const { t } = useLang()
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
          <DialogTitle className="mt-3 text-xl">{manage ? t('ck.titleManage') : t('ck.title')}</DialogTitle>
          <DialogDescription>
            {manage ? t('ck.manageText')
              : <>{t('ck.text')} <button type="button" className="font-medium text-primary underline underline-offset-4" onClick={() => dispatchEvent(new Event(openPrivacyEvent))}>{t('ft.privacy')}</button></>}
          </DialogDescription>
        </DialogHeader>
        {manage && (
          <div className="grid gap-2.5">
            <Row locked checked title={t('ck.necessary')} text={t('ck.necessaryText')} />
            <Row checked={c.preferences} onChange={(v) => setC({ ...c, preferences: v })} title={t('ck.pref')} text={t('ck.prefText')} />
            <Row checked={c.analytics} onChange={(v) => setC({ ...c, analytics: v })} title={t('ck.analytics')} text={t('ck.analyticsText')} />
          </div>)}
        <DialogFooter className="mt-1 flex-col gap-2 sm:flex-col sm:space-x-0">
          {manage ? (<>
            <Button size="lg" className="w-full" onClick={() => save(c)}>{t('ck.saveMine')}</Button>
            <div className="flex gap-2">
              <Button size="lg" variant="outline" className="flex-1" onClick={() => save({ necessary: true, preferences: true, analytics: true })}>{t('ck.acceptAll')}</Button>
              <Button size="lg" variant="outline" className="flex-1" onClick={() => save({ necessary: true, preferences: false, analytics: false })}>{t('ck.rejectOpt')}</Button>
            </div></>) : (<>
            <div className="flex gap-2">
              <Button size="lg" className="flex-1" onClick={() => save({ necessary: true, preferences: true, analytics: true })}>{t('ck.acceptAll')}</Button>
              <Button size="lg" className="flex-1" onClick={() => save({ necessary: true, preferences: false, analytics: false })}>{t('ck.rejectOpt')}</Button>
            </div>
            <Button size="lg" variant="outline" className="w-full" onClick={() => setManage(true)}>{t('ck.custom')}</Button></>)}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>)
}

import * as React from 'react'
import { CheckCircle2, Send, Check, Info } from 'lucide-react'
import { sb } from '@/lib/supabase'
import { toast } from '@/components/ui/toast'
import { INSURANCE, PATIENT_TYPES, ROOM_POSTERS, TITLES, WARDS } from '@/lib/constants'
import { rpcCompat } from '@/lib/rpc-compat'
import '@/styles/booking-form.css'
import { baht, iso, fmtDate } from '@/lib/format'
import { DateField } from '@/components/ui/date-field'
import { PRIVACY_VERSION } from '@/lib/consent'
import { openPrivacyEvent } from '@/components/ui/cookie-consent'
import { useRoomTypes, usePublicSettings, roomName, roomDetail } from '@/hooks/usePublic'
import { optLabel, useLang, type TFn, type Lang } from '@/lib/i18n'
import type { DictKey } from '@/lib/i18n-dict'
import { HN_PATTERN, cleanHn, validHn } from '@/lib/hn'
import { Slot, SlotHead } from './parts'

const ERR_KEYS = ['bad date', 'bad name', 'consent required', 'booking closed', 'bad hn']
const errMsg = (e: { message?: string } | null, t: TFn) => (e?.message && ERR_KEYS.includes(e.message) ? t(('err.' + e.message) as DictKey) : e?.message?.includes('check constraint') ? t('err.constraint') : t('common.error'))

const Req = () => <span className="bk-req" aria-hidden="true">*</span>
const Section = ({ n, children, title }: { n: number; title: string; children: React.ReactNode }) => (
  <section className="bk-card" aria-labelledby={`bk-s${n}`} data-stt-reveal="">
    <header className="bk-head"><span className="bk-step" aria-hidden="true">{n}</span><h3 id={`bk-s${n}`}>{title}</h3></header>
    <div className="bk-body">{children}</div>
  </section>)
const Field = ({ label, req, hint, className = '', children }: { label: string; req?: boolean; hint?: React.ReactNode; className?: string; children: React.ReactNode }) => (
  <label className={'bk-field ' + className}><span className="bk-label">{label}{req && <Req />}</span>{children}{hint && <span className="bk-hint">{hint}</span>}</label>)
/* ค่าที่ส่งเข้าฐานข้อมูลยังเป็นไทย (value) แต่ข้อความที่แสดงตามภาษา */
const opts = (a: string[], lang: Lang) => a.map((x) => <option key={x} value={x}>{optLabel(x, lang)}</option>)
const Choice = ({ name, value, required, children }: { name: string; value: string; required?: boolean; children: React.ReactNode }) => (
  <label className="bk-choice"><input type="radio" name={name} value={value} required={required} /><span>{children}</span></label>)

export interface LastBooking { code: string; phone: string }

export function BookingSection({ type, setType, onDone, last, onTrack }: { type: string; setType: (t: string) => void; onDone: (b: LastBooking) => void; last: LastBooking | null; onTrack: () => void }) {
  const { list } = useRoomTypes()
  const cfg = usePublicSettings()
  const { t, lang } = useLang(); const en = lang === 'en'
  const [busy, setBusy] = React.useState(false)
  const [done, setDone] = React.useState(false)
  const formRef = React.useRef<HTMLFormElement>(null)
  const today = new Date(), max = new Date(Date.now() + cfg.booking_window_days * 864e5)

  /* มีห้องประเภทเดียว เลือกให้เลย */
  React.useEffect(() => { if (list.length === 1 && !type) setType(list[0].code) }, [list, type, setType])

  const usePatient = () => {
    const f = formRef.current; if (!f) return
    const v = (n: string) => f.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement
    v('btitle').value = v('title').value; v('bfname').value = v('fname').value; v('blname').value = v('lname').value
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!type) { toast(t('bk.pickRoom'), 'warn'); return }
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? ''); const phone = g('phone')
    if (!validHn(cleanHn(g('hn')))) { toast(errMsg({ message: 'bad hn' }, t), 'error'); return }
    setBusy(true)
    const { data, error } = await rpcCompat('create_booking_v5', { p_hn: cleanHn(g('hn')) || null, p_ptype: g('ptype') || null, p_doctor: g('doctor').trim() || null,
      p_title: g('title'), p_fname: g('fname').trim(), p_lname: g('lname').trim(), p_insurance: g('ins'), p_ward: g('ward'),
      p_date: g('date'), p_type: type, p_bname: `${g('btitle')} ${g('bfname')} ${g('blname')}`, p_smc: g('smc') === '1', p_phone: phone, p_consent: PRIVACY_VERSION }, 'create_booking_v4', ['p_ptype', 'p_doctor'])
    setBusy(false)
    if (error) { toast(errMsg(error, t), 'error'); return }
    onDone({ code: String(data), phone }); setDone(true)
  }

  if (done && last) return (
    <Slot id="book"><div className="bk">
      <div className="bk-card bk-done" role="status" data-stt-reveal="">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-700" aria-hidden="true" />
        <h3>{t('bk.doneT')}</h3>
        <p>{t('bk.doneRef')}</p>
        <div className="bk-code">{last.code}</div>
        <p>{t('bk.doneTrack', { p: last.phone })}</p>
        <div className="bk-actions" style={{ marginTop: 28 }}>
          <button type="button" className="bk-btn bk-btn-primary" onClick={onTrack}>{t('bk.doneBtnTrack')}</button>
          <button type="button" className="bk-btn bk-btn-ghost" onClick={() => setDone(false)}>{t('bk.doneBtnNew')}</button>
        </div>
      </div>
    </div></Slot>)

  const roomChoices = [...list.map((p) => ({ code: p.code, name: roomName(p, lang), sub: t('rooms.perNight', { p: baht(p.price) }), thumb: ROOM_POSTERS[p.code]?.thumb })), ...(list.length > 1 ? [{ code: 'doctor', name: t('rooms.doctorName'), sub: t('rooms.doctorSub'), thumb: undefined as string | undefined }] : [])]

  return (
    <Slot id="book">
      <SlotHead label={t('bk.label')} title={t('bk.title')} text={t('bk.text')} id="book-t" />
      {!cfg.booking_open ? (
        <div className="bk"><div className="bk-card bk-closed"><Info className="mx-auto mb-2 h-8 w-8" aria-hidden="true" />{t('bk.closed')}{cfg.hotline ? t('bk.closedCall', { h: cfg.hotline }) : t('bk.closedStaff')}</div></div>
      ) : (
        <form ref={formRef} onSubmit={submit} className="bk" aria-labelledby="book-t">
          <Section n={1} title={t('bk.s1')}>
            <div className="bk-row">
              <Field label={t('bk.titleField')} req><select name="title" required className="bk-input" defaultValue=""><option value="" disabled>{t('common.select')}</option>{opts(TITLES, lang)}</select></Field>
              <Field label={t('bk.fname')} req><input name="fname" required maxLength={60} autoComplete="off" className="bk-input" /></Field>
              <Field label={t('bk.lname')} req><input name="lname" required maxLength={60} autoComplete="off" className="bk-input" /></Field>
            </div>
            <div className="bk-group">
              <p className="bk-sub">{t('bk.more')} <span>{t('bk.moreNote')}</span></p>
              <div className="bk-row">
                <Field label={t('bk.hn')} hint={t('bk.hnHint')}><input name="hn" maxLength={20} pattern={HN_PATTERN} autoComplete="off" placeholder={t('bk.hnEx')} className="bk-input" /></Field>
                <Field label={t('bk.ptype')}><select name="ptype" className="bk-input" defaultValue=""><option value="">{t('bk.notSpecified')}</option>{opts(PATIENT_TYPES, lang)}</select></Field>
                <Field label={t('bk.doctor')}><input name="doctor" maxLength={120} autoComplete="off" placeholder={t('bk.doctorEx')} className="bk-input" /></Field>
              </div>
            </div>
            <fieldset className="bk-set">
              <legend className="bk-label">{t('bk.coverage')}<Req /></legend>
              <div className="bk-choices">{INSURANCE.map((x, i) => <Choice key={x} name="ins" value={x} required={i === 0}>{optLabel(x, lang)}</Choice>)}</div>
            </fieldset>
            <div className="bk-row bk-row-2">
              <Field label={t('bk.ward')} req hint={t('bk.wardHint')}><select name="ward" required className="bk-input" defaultValue=""><option value="" disabled>{t('common.select')}</option>{opts(WARDS, lang)}</select></Field>
              <Field label={t('bk.date')} req hint={<>{t('bk.dateHint', { d: fmtDate(today, en) })}<br />{t('bk.window', { n: cfg.booking_window_days })}</>}><DateField i18n name="date" required min={iso(today)} max={iso(max)} className="bk-input" /></Field>

            </div>
          </Section>
          <Section n={2} title={t('bk.s2')}>
            <fieldset className="bk-set">
              <legend className="bk-label">{t('bk.roomType')}<Req /></legend>
              <div className="bk-rooms">
                {roomChoices.map((t) => (
                  <label key={t.code} className="bk-choice bk-room">
                    <input type="radio" name="roomtype" value={t.code} checked={type === t.code} onChange={() => setType(t.code)} />
                    {t.thumb && <img src={t.thumb} alt="" loading="lazy" decoding="async" />}
                    <span><span className="bk-room-t">{t.name}</span><span className="bk-room-s">{t.sub}</span></span>
                  </label>))}
              </div>
              {list.length === 1 && roomDetail(list[0], lang) && <p className="bk-hint">{roomDetail(list[0], lang)}</p>}
              <p className="bk-hint">{t('bk.roomHint')}</p>
            </fieldset>
          </Section>
          <Section n={3} title={t('bk.s3')}>
            <button type="button" onClick={usePatient} className="bk-pick"><Check className="h-5 w-5" aria-hidden="true" /> {t('bk.samePatient')}</button>
            <div className="bk-row">
              <Field label={t('bk.titleField')} req><select name="btitle" required className="bk-input" defaultValue=""><option value="" disabled>{t('common.select')}</option>{opts(TITLES, lang)}</select></Field>
              <Field label={t('bk.fname')} req><input name="bfname" required maxLength={60} className="bk-input" /></Field>
              <Field label={t('bk.lname')} req><input name="blname" required maxLength={60} className="bk-input" /></Field>
            </div>
            <div className="bk-row bk-row-2">
              <fieldset className="bk-set">
                <legend className="bk-label">{t('bk.smc')}<Req /></legend>
                <div style={{ display: 'grid', gap: 10 }}><Choice name="smc" value="1" required>{t('bk.smcYes')}</Choice><Choice name="smc" value="0" required>{t('bk.smcNo')}</Choice></div>
              </fieldset>
              <Field label={t('bk.phone')} req hint={t('bk.phoneHint')}><input name="phone" required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="08xxxxxxxx" autoComplete="tel" className="bk-input" /></Field>
            </div>
          </Section>
          <div className="bk-consent" data-stt-reveal="">
            <h4>{t('bk.consentH')}</h4>
            {t('bk.consentPre')}{' '}
            <button type="button" className="bk-link" onClick={() => dispatchEvent(new Event(openPrivacyEvent))}>{t('bk.consentLink')}</button> {t('bk.consentPost')}
            <label className="bk-choice"><input type="checkbox" name="consent" required /><span>{t('bk.consentBox')}</span></label>
          </div>
          <div className="bk-actions" data-stt-reveal="">
            <button type="reset" onClick={() => setType('')} className="bk-btn bk-btn-ghost">{t('bk.reset')}</button>
            <button type="submit" disabled={busy} className="bk-btn bk-btn-primary"><Send className="h-5 w-5" aria-hidden="true" /> {busy ? t('bk.sending') : t('bk.submit')}</button>
          </div>
          <p className="bk-note">{t('bk.note')}</p>
        </form>)}
    </Slot>)
}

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
import { useRoomTypes, usePublicSettings } from '@/hooks/usePublic'
import { HN_PATTERN, cleanHn, validHn } from '@/lib/hn'
import { Slot, SlotHead } from './parts'

const ERR: Record<string, string> = { 'bad date': 'วันที่นัดไม่ถูกต้อง', 'bad name': 'กรุณากรอกชื่อ-นามสกุล', 'consent required': 'กรุณาติ๊กยินยอมการเก็บข้อมูลส่วนบุคคลก่อนส่ง', 'booking closed': 'ขณะนี้ปิดรับจองออนไลน์ชั่วคราว', 'bad hn': 'รูปแบบ HN ไม่ถูกต้อง (ตัวเลข/อังกฤษ/ขีด/ทับ ไม่เกิน 20 ตัว)' }
const errMsg = (e: { message?: string } | null) => (e?.message && ERR[e.message]) || (e?.message?.includes('check constraint') ? 'ข้อมูลไม่ถูกต้อง ตรวจเบอร์โทร (10 หลัก)' : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง')

const Req = () => <span className="bk-req" aria-hidden="true">*</span>
const Section = ({ n, children, title }: { n: number; title: string; children: React.ReactNode }) => (
  <section className="bk-card" aria-labelledby={`bk-s${n}`} data-stt-reveal="">
    <header className="bk-head"><span className="bk-step" aria-hidden="true">{n}</span><h3 id={`bk-s${n}`}>{title}</h3></header>
    <div className="bk-body">{children}</div>
  </section>)
const Field = ({ label, req, hint, className = '', children }: { label: string; req?: boolean; hint?: React.ReactNode; className?: string; children: React.ReactNode }) => (
  <label className={'bk-field ' + className}><span className="bk-label">{label}{req && <Req />}</span>{children}{hint && <span className="bk-hint">{hint}</span>}</label>)
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>)
const Choice = ({ name, value, required, children }: { name: string; value: string; required?: boolean; children: React.ReactNode }) => (
  <label className="bk-choice"><input type="radio" name={name} value={value} required={required} /><span>{children}</span></label>)

export interface LastBooking { code: string; phone: string }

export function BookingSection({ type, setType, onDone, last, onTrack }: { type: string; setType: (t: string) => void; onDone: (b: LastBooking) => void; last: LastBooking | null; onTrack: () => void }) {
  const { list } = useRoomTypes()
  const cfg = usePublicSettings()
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
    if (!type) { toast('กรุณาเลือกห้องพิเศษที่ต้องการ', 'warn'); return }
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? ''); const phone = g('phone')
    if (!validHn(cleanHn(g('hn')))) { toast(errMsg({ message: 'bad hn' }), 'error'); return }
    setBusy(true)
    const { data, error } = await rpcCompat('create_booking_v5', { p_hn: cleanHn(g('hn')) || null, p_ptype: g('ptype') || null, p_doctor: g('doctor').trim() || null,
      p_title: g('title'), p_fname: g('fname').trim(), p_lname: g('lname').trim(), p_insurance: g('ins'), p_ward: g('ward'),
      p_date: g('date'), p_type: type, p_bname: `${g('btitle')} ${g('bfname')} ${g('blname')}`, p_smc: g('smc') === '1', p_phone: phone, p_consent: PRIVACY_VERSION }, 'create_booking_v4', ['p_ptype', 'p_doctor'])
    setBusy(false)
    if (error) { toast(errMsg(error), 'error'); return }
    onDone({ code: String(data), phone }); setDone(true)
  }

  if (done && last) return (
    <Slot id="book"><div className="bk">
      <div className="bk-card bk-done" role="status" data-stt-reveal="">
        <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-700" aria-hidden="true" />
        <h3>ส่งคำขอจองแล้ว</h3>
        <p>รหัสอ้างอิงการจองของคุณ</p>
        <div className="bk-code">{last.code}</div>
        <p>ติดตามสถานะได้ด้วยเบอร์โทร {last.phone} เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p>
        <div className="bk-actions" style={{ marginTop: 28 }}>
          <button type="button" className="bk-btn bk-btn-primary" onClick={onTrack}>ติดตามสถานะ</button>
          <button type="button" className="bk-btn bk-btn-ghost" onClick={() => setDone(false)}>จองรายการใหม่</button>
        </div>
      </div>
    </div></Slot>)

  const roomChoices = [...list.map((t) => ({ code: t.code, name: t.name, sub: `${baht(t.price)} บาท / คืน`, thumb: ROOM_POSTERS[t.code]?.thumb })), ...(list.length > 1 ? [{ code: 'doctor', name: 'ให้แพทย์พิจารณา', sub: 'เจ้าหน้าที่จะแนะนำห้องที่เหมาะสม', thumb: undefined as string | undefined }] : [])]

  return (
    <Slot id="book">
      <SlotHead label="จองห้อง" title="แบบฟอร์มจองห้องพิเศษ" text="กรอกข้อมูลในหน้านี้ได้เลย ไม่ต้องเข้าสู่ระบบ ไม่เก็บเลขบัตรประชาชน ช่องที่มีเครื่องหมาย * จำเป็นต้องกรอก" id="book-t" />
      {!cfg.booking_open ? (
        <div className="bk"><div className="bk-card bk-closed"><Info className="mx-auto mb-2 h-8 w-8" aria-hidden="true" />ขณะนี้ปิดรับจองออนไลน์ชั่วคราว{cfg.hotline ? ` — โปรดติดต่อ ${cfg.hotline}` : ' — โปรดติดต่อเจ้าหน้าที่'}</div></div>
      ) : (
        <form ref={formRef} onSubmit={submit} className="bk" aria-labelledby="book-t">
          <Section n={1} title="ข้อมูลผู้ป่วย">
            <div className="bk-row">
              <Field label="คำนำหน้า" req><select name="title" required className="bk-input" defaultValue=""><option value="" disabled>เลือก</option>{opts(TITLES)}</select></Field>
              <Field label="ชื่อ" req><input name="fname" required maxLength={60} autoComplete="off" className="bk-input" /></Field>
              <Field label="นามสกุล" req><input name="lname" required maxLength={60} autoComplete="off" className="bk-input" /></Field>
            </div>
            <div className="bk-group">
              <p className="bk-sub">ข้อมูลเพิ่มเติม <span>(ไม่บังคับ — กรอกเท่าที่ทราบ)</span></p>
              <div className="bk-row">
                <Field label="HN" hint="เลขประจำตัวผู้ป่วยของโรงพยาบาล (ถ้าทราบ)"><input name="hn" maxLength={20} pattern={HN_PATTERN} autoComplete="off" placeholder="เช่น 12-345678" className="bk-input" /></Field>
                <Field label="ประเภทผู้ป่วย"><select name="ptype" className="bk-input" defaultValue=""><option value="">ไม่ระบุ</option>{opts(PATIENT_TYPES)}</select></Field>
                <Field label="แพทย์เจ้าของไข้"><input name="doctor" maxLength={120} autoComplete="off" placeholder="เช่น นพ.สมชาย ใจดี" className="bk-input" /></Field>
              </div>
            </div>
            <fieldset className="bk-set">
              <legend className="bk-label">สิทธิการรักษา<Req /></legend>
              <div className="bk-choices">{INSURANCE.map((x, i) => <Choice key={x} name="ins" value={x} required={i === 0}>{x}</Choice>)}</div>
            </fieldset>
            <div className="bk-row bk-row-2">
              <Field label="อาคารที่พักรักษาปัจจุบัน" req hint="ไม่ทราบให้เลือก “ไม่ระบุอาคาร”"><select name="ward" required className="bk-input" defaultValue=""><option value="" disabled>เลือก</option>{opts(WARDS)}</select></Field>
              <Field label="วันที่จะเข้ารักษา" req hint={<>รูปแบบ วัน/เดือน/ปี (พ.ศ.) เช่น {fmtDate(today)}<br />จองล่วงหน้าได้ไม่เกิน {cfg.booking_window_days} วัน</>}><DateField name="date" required min={iso(today)} max={iso(max)} className="bk-input" /></Field>
            </div>
          </Section>
          <Section n={2} title="ห้องพิเศษที่ต้องการ">
            <fieldset className="bk-set">
              <legend className="bk-label">เลือกประเภทห้อง<Req /></legend>
              <div className="bk-rooms">
                {roomChoices.map((t) => (
                  <label key={t.code} className="bk-choice bk-room">
                    <input type="radio" name="roomtype" value={t.code} checked={type === t.code} onChange={() => setType(t.code)} />
                    {t.thumb && <img src={t.thumb} alt="" loading="lazy" decoding="async" />}
                    <span><span className="bk-room-t">{t.name}</span><span className="bk-room-s">{t.sub}</span></span>
                  </label>))}
              </div>
              {list.length === 1 && list[0].detail && <p className="bk-hint">{list[0].detail}</p>}
              <p className="bk-hint">ดูภาพห้องได้ที่ส่วน “ห้องพิเศษ” ด้านบน หรือเลือกจากรายการนี้</p>
            </fieldset>
          </Section>
          <Section n={3} title="ข้อมูลผู้จอง">
            <button type="button" onClick={usePatient} className="bk-pick"><Check className="h-5 w-5" aria-hidden="true" /> ผู้จองคือผู้ป่วย (คัดลอกชื่อจากข้อมูลผู้ป่วย)</button>
            <div className="bk-row">
              <Field label="คำนำหน้า" req><select name="btitle" required className="bk-input" defaultValue=""><option value="" disabled>เลือก</option>{opts(TITLES)}</select></Field>
              <Field label="ชื่อ" req><input name="bfname" required maxLength={60} className="bk-input" /></Field>
              <Field label="นามสกุล" req><input name="blname" required maxLength={60} className="bk-input" /></Field>
            </div>
            <div className="bk-row bk-row-2">
              <fieldset className="bk-set">
                <legend className="bk-label">เป็นผู้ป่วยจากคลินิกนอกเวลา (SMC)<Req /></legend>
                <div style={{ display: 'grid', gap: 10 }}><Choice name="smc" value="1" required>ใช่ SMC</Choice><Choice name="smc" value="0" required>ไม่ใช่</Choice></div>
              </fieldset>
              <Field label="เบอร์โทรศัพท์" req hint="ใช้ติดต่อกลับและตรวจสอบสถานะ (ตัวเลข 10 หลัก)"><input name="phone" required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="08xxxxxxxx" autoComplete="tel" className="bk-input" /></Field>
            </div>
          </Section>
          <div className="bk-consent" data-stt-reveal="">
            <h4>การยินยอมเก็บรวบรวมข้อมูลส่วนบุคคล</h4>
            ข้าพเจ้ายินยอมให้โรงพยาบาลสันทรายเก็บรวบรวม ใช้ และเปิดเผยข้อมูลส่วนบุคคลของข้าพเจ้า เพื่อการจองห้อง การติดต่อกลับ และแสดงสถานะการจอง (ไม่เก็บเลขบัตรประชาชน) ข้าพเจ้าอ่านและเข้าใจ{' '}
            <button type="button" className="bk-link" onClick={() => dispatchEvent(new Event(openPrivacyEvent))}>ประกาศความเป็นส่วนตัว</button> แล้ว และทราบว่าถอนความยินยอมได้ทุกเมื่อ
            <label className="bk-choice"><input type="checkbox" name="consent" required /><span>ข้าพเจ้า “ยอมรับ และ ยินยอม” การเก็บข้อมูลตามประกาศความเป็นส่วนตัว</span></label>
          </div>
          <div className="bk-actions" data-stt-reveal="">
            <button type="reset" onClick={() => setType('')} className="bk-btn bk-btn-ghost">ล้างแบบฟอร์ม</button>
            <button type="submit" disabled={busy} className="bk-btn bk-btn-primary"><Send className="h-5 w-5" aria-hidden="true" /> {busy ? 'กำลังส่ง…' : 'ส่งข้อมูลจอง'}</button>
          </div>
          <p className="bk-note">การจองเป็นการแสดงความประสงค์และจัดคิว เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p>
        </form>)}
    </Slot>)
}

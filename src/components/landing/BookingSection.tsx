import * as React from 'react'
import { CheckCircle2, Send, Check, Info } from 'lucide-react'
import { toast } from '@/components/ui/toast'
import { INSURANCE, TITLES, WARDS } from '@/lib/constants'
import { baht, iso, fmtDate } from '@/lib/format'
import { missingFn } from '@/lib/rpc'
import { DateField } from '@/components/ui/date-field'
import { PRIVACY_VERSION } from '@/lib/consent'
import { openPrivacyEvent } from '@/components/ui/cookie-consent'
import { useRoomTypes, usePublicSettings, usePublicRpc } from '@/hooks/usePublic'
import { Slot, SlotHead } from './parts'

const ERR: Record<string, string> = { 'bad date': 'วันที่นัดไม่ถูกต้อง', 'bad name': 'กรุณากรอกชื่อ-นามสกุล', 'bad hn': 'HN ไม่ถูกต้อง (ตัวเลข/ตัวอักษร ไม่เกิน 20 ตัว ไม่มีเว้นวรรค)', 'consent required': 'กรุณาติ๊กยินยอมการเก็บข้อมูลส่วนบุคคลก่อนส่ง', 'booking closed': 'ขณะนี้ปิดรับจองออนไลน์ชั่วคราว' }
const errMsg = (e: { message?: string } | null) => (e?.message && ERR[e.message]) || (e?.message?.includes('check constraint') ? 'ข้อมูลไม่ถูกต้อง ตรวจเบอร์โทร (10 หลัก)' : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง')

const Req = () => <span className="text-rose-600"> *</span>
const Section = ({ n, children, title }: { n: number; title: string; children: React.ReactNode }) => (
  <div className="stt-glass p-6 sm:p-8" data-stt-reveal="">
    <h3 className="psk-title mb-5 flex items-center gap-3 text-slate-900"><span className="grid h-10 w-10 place-items-center rounded-full bg-violet-600 text-[22px] font-bold text-white">{n}</span>{title}</h3>
    {children}
  </div>)
const opts = (a: string[]) => a.map((x) => <option key={x}>{x}</option>)

export interface LastBooking { code: string; phone: string }

/** แบบฟอร์มจองห้องพิเศษ — ใช้ฟอนต์ TH Sarabun PSK (คลาส .psk) เฉพาะส่วนนี้ */
export function BookingSection({ type, setType, onDone, last, onTrack }: { type: string; setType: (t: string) => void; onDone: (b: LastBooking) => void; last: LastBooking | null; onTrack: () => void }) {
  const { list } = useRoomTypes()
  const cfg = usePublicSettings()
  const rpc = usePublicRpc()
  const [busy, setBusy] = React.useState(false)
  const [done, setDone] = React.useState(false)
  const formRef = React.useRef<HTMLFormElement>(null)
  const today = new Date(), max = new Date(Date.now() + cfg.booking_window_days * 864e5)

  const usePatient = () => {
    const f = formRef.current; if (!f) return
    const v = (n: string) => f.elements.namedItem(n) as HTMLInputElement | HTMLSelectElement
    v('btitle').value = v('title').value; v('bfname').value = v('fname').value; v('blname').value = v('lname').value
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!type) { toast('กรุณาเลือกห้องพิเศษที่ต้องการ', 'warn'); return }
    const f = new FormData(e.currentTarget); const g = (k: string) => String(f.get(k) ?? ''); const phone = g('phone')
    setBusy(true)
    const args = {
      p_title: g('title'), p_fname: g('fname').trim(), p_lname: g('lname').trim(), p_insurance: g('ins'), p_ward: g('ward'),
      p_date: g('date'), p_type: type, p_bname: `${g('btitle')} ${g('bfname')} ${g('blname')}`, p_smc: g('smc') === '1', p_phone: phone, p_consent: PRIVACY_VERSION }
    let { data, error } = await rpc('create_booking_v4', { ...args, p_hn: g('hn').trim() || null })
    if (error && missingFn(error)) ({ data, error } = await rpc('create_booking_v3', args)) // ฐานข้อมูลยังไม่รัน 006: จองได้ตามเดิม (ไม่บันทึก HN)
    setBusy(false)
    if (error) { toast(errMsg(error), 'error'); return }
    onDone({ code: String(data), phone }); setDone(true)
  }

  if (done && last) return (
    <Slot id="book">
      <div className="psk">
        <div className="stt-glass mx-auto max-w-2xl p-8 text-center" data-stt-reveal="">
          <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
          <h3 className="mt-3 text-[40px] font-bold text-slate-900">ส่งคำขอจองแล้ว</h3>
          <p className="psk-body mt-2 text-slate-700">รหัสอ้างอิงการจองของคุณ</p>
          <div className="mt-1 text-6xl font-bold tracking-[.25em] text-violet-800">{last.code}</div>
          <p className="psk-body mt-3 text-slate-700">ติดตามสถานะได้ด้วยเบอร์โทร {last.phone} เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button className="stt-btn stt-btn-light" onClick={onTrack}>ติดตามสถานะ</button>
            <button className="stt-btn stt-btn-ghost" onClick={() => setDone(false)}>จองรายการใหม่</button>
          </div>
        </div>
      </div>
    </Slot>)

  return (
    <Slot id="book">
      <div className="psk">
        <SlotHead label="จองห้อง" title="แบบฟอร์มจองห้องพิเศษ" text="กรอกข้อมูลในหน้านี้ได้เลย ไม่ต้องเข้าสู่ระบบ ไม่เก็บเลขบัตรประชาชน" id="book-t" />
        {!cfg.booking_open ? (
          <div className="stt-glass psk-body mt-10 p-8 text-center text-slate-700"><Info className="mx-auto mb-2 h-8 w-8" />ขณะนี้ปิดรับจองออนไลน์ชั่วคราว{cfg.hotline ? ` — โปรดติดต่อ ${cfg.hotline}` : ' — โปรดติดต่อเจ้าหน้าที่'}</div>
        ) : (
          <form ref={formRef} onSubmit={submit} className="mx-auto mt-12 grid max-w-5xl gap-6">
            <Section n={1} title="ข้อมูลผู้ป่วย">
              <div className="grid gap-5 md:grid-cols-3">
                <div><label className="lbl">คำนำหน้า<Req /></label><select name="title" required className="fld" defaultValue=""><option value="" disabled>เลือก</option>{opts(TITLES)}</select></div>
                <div><label className="lbl">ชื่อ<Req /></label><input name="fname" required maxLength={60} autoComplete="off" className="fld" /></div>
                <div><label className="lbl">นามสกุล<Req /></label><input name="lname" required maxLength={60} autoComplete="off" className="fld" /></div>
                <div><label className="lbl">HN (เลขประจำตัวผู้ป่วย)</label><input name="hn" maxLength={20} pattern="[0-9A-Za-z/\-]{1,20}" autoComplete="off" placeholder="ถ้าทราบ" className="fld" /><p className="hint">ไม่บังคับ — ผู้ป่วยใหม่ที่ยังไม่มี HN เว้นว่างได้</p></div>
                <div><label className="lbl">อาคารที่พักรักษาปัจจุบัน<Req /></label><select name="ward" required className="fld" defaultValue=""><option value="" disabled>เลือก</option>{opts(WARDS)}</select><p className="hint">ไม่ทราบให้เลือก “ไม่ระบุอาคาร”</p></div>
                <div><label className="lbl">วันที่จะเข้ารักษา<Req /></label><DateField name="date" required min={iso(today)} max={iso(max)} className="fld" /><p className="hint">รูปแบบ วัน/เดือน/ปี (พ.ศ.) เช่น {fmtDate(today)} · จองล่วงหน้าได้ไม่เกิน {cfg.booking_window_days} วัน</p></div>
                <div className="md:col-span-3">
                  <label className="lbl">สิทธิการรักษา<Req /></label>
                  <div className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">{INSURANCE.map((x, i) => (
                    <label key={x} className="psk-opt flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-slate-800 hover:bg-violet-50"><input type="radio" name="ins" value={x} required={i === 0} className="h-5 w-5 accent-violet-600" /> {x}</label>))}</div>
                </div>
              </div>
            </Section>
            <Section n={2} title="ห้องพิเศษที่ต้องการ">
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="ห้องพิเศษที่ต้องการ">
                {[...list.map((t) => ({ code: t.code, name: t.name, sub: `${baht(t.price)} บาท / คืน` })), { code: 'doctor', name: 'ให้แพทย์พิจารณา', sub: 'เจ้าหน้าที่จะแนะนำห้องที่เหมาะสม' }].map((t) => (
                  <button type="button" key={t.code} role="radio" aria-checked={type === t.code} onClick={() => setType(t.code)}
                    className={'flex items-start gap-3 rounded-xl p-4 text-left ring-1 transition ' + (type === t.code ? 'bg-violet-50 ring-2 ring-violet-600' : 'bg-white ring-violet-200 hover:bg-violet-50')}>
                    <span className={'mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full ring-1 ' + (type === t.code ? 'bg-violet-600 text-white ring-violet-600' : 'ring-slate-400')}>{type === t.code && <Check className="h-3.5 w-3.5" />}</span>
                    <span><b className="psk-opt block text-slate-900">{t.name}</b><small className="psk-sub text-slate-600">{t.sub}</small></span>
                  </button>))}
              </div>
              {!type && <p className="psk-body mt-3 text-amber-700">เลือกห้องจากการ์ดด้านบน หรือเลือกที่นี่</p>}
            </Section>
            <Section n={3} title="ข้อมูลผู้จอง">
              <button type="button" onClick={usePatient} className="psk-opt mb-5 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-300 py-3 font-bold text-amber-950 hover:bg-amber-200"><Check className="h-5 w-5" /> ผู้จอง (ใช้ข้อมูลผู้ป่วย)</button>
              <div className="grid gap-5 md:grid-cols-3">
                <div><label className="lbl">คำนำหน้า<Req /></label><select name="btitle" required className="fld" defaultValue=""><option value="" disabled>เลือก</option>{opts(TITLES)}</select></div>
                <div><label className="lbl">ชื่อ<Req /></label><input name="bfname" required maxLength={60} className="fld" /></div>
                <div><label className="lbl">นามสกุล<Req /></label><input name="blname" required maxLength={60} className="fld" /></div>
                <div>
                  <label className="lbl">เป็นผู้ป่วยจากคลินิกนอกเวลา (SMC)<Req /></label>
                  <label className="psk-opt flex items-center gap-2.5 px-2 py-1.5 text-slate-800"><input type="radio" name="smc" value="1" required className="h-5 w-5 accent-violet-600" /> ใช่ SMC</label>
                  <label className="psk-opt flex items-center gap-2.5 px-2 py-1.5 text-slate-800"><input type="radio" name="smc" value="0" required className="h-5 w-5 accent-violet-600" /> ไม่ใช่</label>
                </div>
                <div className="md:col-span-2"><label className="lbl">เบอร์โทรศัพท์<Req /></label><input name="phone" required inputMode="numeric" pattern="[0-9]{10}" maxLength={10} placeholder="08xxxxxxxx" className="fld" /><p className="hint">ใช้ติดต่อกลับและตรวจสอบสถานะ</p></div>
              </div>
            </Section>
            <div className="psk-body rounded-2xl bg-amber-50 p-5 text-amber-950 ring-1 ring-amber-300" data-stt-reveal="">
              <b className="mb-1 block text-[27px]">การยินยอมเก็บรวบรวมข้อมูลส่วนบุคคล</b>
              ข้าพเจ้ายินยอมให้โรงพยาบาลสันทรายเก็บรวบรวม ใช้ และเปิดเผยข้อมูลส่วนบุคคลของข้าพเจ้า เพื่อการจองห้อง การติดต่อกลับ และแสดงสถานะการจอง (ไม่เก็บเลขบัตรประชาชน) ข้าพเจ้าอ่านและเข้าใจ{' '}
              <button type="button" className="font-bold underline underline-offset-4" onClick={() => dispatchEvent(new Event(openPrivacyEvent))}>ประกาศความเป็นส่วนตัว</button> แล้ว และทราบว่าถอนความยินยอมได้ทุกเมื่อ
              <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl bg-white p-3 font-bold ring-1 ring-amber-300"><input type="checkbox" name="consent" required className="mt-1.5 h-6 w-6 shrink-0 accent-violet-600" /> <span>ข้าพเจ้า “ยอมรับ และ ยินยอม” การเก็บข้อมูลตามประกาศความเป็นส่วนตัว</span></label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2" data-stt-reveal="">
              <button type="reset" onClick={() => setType('')} className="stt-btn stt-btn-ghost !h-14">ล้างแบบฟอร์ม</button>
              <button type="submit" disabled={busy} className="stt-btn stt-btn-light !h-14"><Send className="h-4 w-4" /> {busy ? 'กำลังส่ง…' : 'ส่งข้อมูลจอง'}</button>
            </div>
            <p className="hint text-center">การจองเป็นการแสดงความประสงค์และจัดคิว เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p>
          </form>)}
      </div>
    </Slot>)
}

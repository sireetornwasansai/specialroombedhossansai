import * as React from 'react'
import D, { type DictKey } from './i18n-dict'
import { consentEvent, hasConsent } from './consent'

/** ภาษาของหน้าผู้ป่วย/ญาติ (หน้าเจ้าหน้าที่เป็นภาษาไทยเสมอ ไม่ใช้ระบบนี้) */
export type Lang = 'th' | 'en'
const KEY = 'sansai_lang'

/* ภาษาที่เลือกจะถูกจำไว้ในเครื่อง "เฉพาะเมื่อผู้ใช้ยินยอมคุกกี้การตั้งค่า" เท่านั้น ถ้าไม่ยินยอมจะจำแค่ระหว่างเปิดหน้านี้ */
const readStored = (): Lang => { try { const v = localStorage.getItem(KEY); return hasConsent('preferences') && (v === 'en' || v === 'th') ? v : 'th' } catch { return 'th' } }
const writeStored = (l: Lang) => { try { if (hasConsent('preferences')) localStorage.setItem(KEY, l); else localStorage.removeItem(KEY) } catch { /* private mode */ } }

type Vars = Record<string, string | number>
export type TFn = (key: DictKey, vars?: Vars) => string
interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: TFn }

export const makeT = (lang: Lang): TFn => (key, vars) => {
  let s: string = D[key][lang] || D[key].th
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]))
  return s
}
const Context = React.createContext<Ctx>({ lang: 'th', setLang: () => {}, t: makeT('th') })

export function LangProvider({ children }: { children: React.ReactNode }) {
  const [lang, setL] = React.useState<Lang>(readStored)
  const setLang = React.useCallback((l: Lang) => { setL(l); writeStored(l) }, [])
  /* เมื่อผู้ใช้เปลี่ยนความยินยอมคุกกี้ ให้บันทึก/ลบภาษาที่จำไว้ตามนั้น */
  React.useEffect(() => { const f = () => writeStored(lang); addEventListener(consentEvent, f); return () => removeEventListener(consentEvent, f) }, [lang])
  const value = React.useMemo(() => ({ lang, setLang, t: makeT(lang) }), [lang, setLang])
  return <Context.Provider value={value}>{children}</Context.Provider>
}
export const useLang = () => React.useContext(Context)

/* ===== ตัวเลือกในฟอร์ม: ค่า (value) ที่ส่งเข้าฐานข้อมูลยังเป็นภาษาไทยเสมอ (ระบบจัดห้องอ่านค่าไทย) แปลเฉพาะข้อความที่แสดง ===== */
const OPT_EN: Record<string, string> = {
  'นาย': 'Mr.', 'นาง': 'Mrs.', 'นางสาว': 'Miss', 'ด.ญ.': 'Girl', 'ด.ช.': 'Boy', 'พระ': 'Buddhist monk', 'แม่ชี': 'Mae chi (nun)',
  'ข้าราชการ เบิกต้นสังกัด': 'Civil servant (reimbursed by agency)', 'ประกันสุขภาพถ้วนหน้า (บัตร 30 บาท)': 'Universal Coverage Scheme (30-baht card)',
  'ประกันสังคม': 'Social Security', 'อาสาสมัครสาธารณสุข (อสม.)': 'Village health volunteer (VHV)', 'ครอบครัว อสม.': 'VHV family member', 'จ่ายเอง': 'Self-pay', 'ชาวต่างชาติ': 'Foreign national',
  'อายุรกรรม': 'Internal medicine', 'ศัลยกรรม': 'Surgery', 'ศัลยกรรมกระดูกและข้อ': 'Orthopedics', 'ผู้ป่วยผ่าตัด (ก่อน/หลังผ่าตัด)': 'Surgical patient (pre/post-op)', 'สูติ-นรีเวชกรรม': 'Obstetrics & gynecology',
  'กุมารเวชกรรม': 'Pediatrics', 'จักษุ': 'Ophthalmology', 'โสต ศอ นาสิก': 'Ear, nose & throat (ENT)', 'ทันตกรรม': 'Dentistry', 'แพทย์แผนไทย': 'Thai traditional medicine', 'อื่น ๆ': 'Other',
  'ไม่ระบุอาคาร': 'Not specified', 'หอผู้ป่วยศัลยกรรม': 'Surgical ward', 'หอผู้ป่วยอายุรกรรม': 'Medical ward', 'หอผู้ป่วยสูติ-นรีเวช': 'Obstetrics & gynecology ward', 'หอผู้ป่วยเด็ก': 'Pediatric ward', 'หอผู้ป่วยกระดูกและข้อ': 'Orthopedic ward',
  'บุคลากรภายใน': 'Hospital staff', 'บุคคลทั่วไป': 'General public', 'นักศึกษา/นักเรียน': 'Student',
}
/** ข้อความที่แสดงของตัวเลือก (ค่า value ยังเป็นไทย) */
export const optLabel = (v: string, lang: Lang) => (lang === 'en' && OPT_EN[v]) || v

export const SURVEY_Q_EN = ['Visual appeal and comfort of use', 'Ease of access to the system', 'Short, simple and uncomplicated steps', 'Page loading and processing speed', 'Ease of use on mobile phones/tablets', 'Clarity of room information and details']
export const BOOKING_STATUS_EN: Record<string, string> = {
  pending: 'Pending review', approved: 'Approved, awaiting room', assigned: 'Room assigned, awaiting admission', admitted: 'Admitted', discharged: 'Discharged', cancelled: 'Cancelled',
}

/** ข้อความประกาศความเป็นส่วนตัวฉบับภาษาอังกฤษ (แปลให้ตรงกับ PRIVACY_SECTIONS ภาษาไทย ทีละหัวข้อ — ควรให้ผู้รับผิดชอบด้านข้อมูลส่วนบุคคลของ รพ. ตรวจก่อนใช้จริง) */
export const PRIVACY_SECTIONS_EN: { h: string; p: string[] }[] = [
  { h: 'Data controller', p: ['Sansai Hospital, Chiang Mai Province'] },
  { h: 'Data we collect', p: ['Name and title of the patient and the person booking', 'Phone number', 'Treatment coverage and the ward/building where the patient is currently staying', 'Admission date and the room type requested', 'The system does not collect national ID numbers'] },
  { h: 'Purposes', p: ['To accept bookings and manage the special room queue', 'To contact you back to confirm eligibility and appointments', 'To show the booking status so you can check it yourself', 'To improve service quality (as aggregated statistics)'] },
  { h: 'Legal basis', p: ['Your consent (ticking the consent box on the form). You may withdraw your consent at any time without affecting the care you are entitled to receive.'] },
  { h: 'Disclosure and retention', p: ['Disclosed only to hospital staff involved in room allocation. We do not sell or pass your data to third parties for marketing.', 'Kept only as long as necessary for the purposes above and for the period required by law or hospital regulations.'] },
  { h: 'Your rights', p: ['To access, obtain a copy of, correct, delete, restrict the use of, object to the processing of, or withdraw consent for your data', 'To lodge a complaint with the Personal Data Protection Committee Office (PDPC) if you believe the processing is unlawful'] },
]

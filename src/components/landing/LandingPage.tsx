import * as React from 'react'
import SummitTeamsTemplate, { type SttLogo, type SttStep } from '@/components/ui/summit-teams-template'
import { IMG } from '@/lib/constants'
import { usePublicSettings } from '@/hooks/usePublic'
import { RoomShowcase } from './RoomShowcase'
import { BookingSection, type LastBooking } from './BookingSection'
import { TrackSection } from './TrackSection'
import { SurveySection, openSurveyEvent } from './SurveySection'
import { StepCode, StepFill, StepRoom, StepTrack } from './StepCards'
import { scrollToSection } from './parts'

const ACCENT = '#a78bfa'
const LOGOS: SttLogo[] = [
  { name: 'ห้องพิเศษ 53 ห้อง', glyph: 'ring', style: 'bold' }, { name: 'ตึกแสงเดือน', glyph: 'drop', style: 'light' }, { name: 'ตึก 7 ชั้น', glyph: 'burst', style: 'bold' },
  { name: 'จองออนไลน์ได้ตลอด 24 ชั่วโมง', glyph: 'wave', style: 'light' }, { name: 'ติดตามสถานะด้วยเบอร์โทร', glyph: 'bolt', style: 'bold' }, { name: 'ไม่เก็บเลขบัตรประชาชน', glyph: 'ring', style: 'light' },
]

export default function LandingPage({ section, sandbox }: { section?: string; sandbox?: boolean }) {
  const home = sandbox ? '#/sandbox/patient' : ''
  const cfg = usePublicSettings()
  const [type, setType] = React.useState('')
  const [last, setLast] = React.useState<LastBooking | null>(null)
  const [preset, setPreset] = React.useState<LastBooking | null>(null)

  React.useEffect(() => {
    if (!section) return
    const t = window.setTimeout(() => { scrollToSection(section); if (section === 'survey') dispatchEvent(new Event(openSurveyEvent)) }, 450)
    return () => clearTimeout(t)
  }, [section])
  const pick = (code: string) => { setType(code); scrollToSection('book') }

  const steps: SttStep[] = [
    { title: 'กรอกข้อมูลผู้ป่วย', text: 'ชื่อ สิทธิการรักษา และวันที่จะเข้ารักษา กรอกในหน้านี้ได้เลย ไม่ต้องสมัครสมาชิก', card: 'invite', node: <StepFill /> },
    { title: 'เลือกห้องพิเศษ', text: 'ดูภาพและราคาห้องแต่ละประเภทก่อนเลือก หรือให้แพทย์พิจารณาห้องที่เหมาะสมให้', card: 'roles', node: <StepRoom /> },
    { title: 'รับรหัสอ้างอิง', text: 'ส่งคำขอแล้วจะได้รหัสอ้างอิงทันที และติดตามสถานะด้วยเบอร์โทรที่ใช้จอง', card: 'metrics', node: <StepCode /> },
    { title: 'ติดตามสถานะ', text: 'ดูว่าเจ้าหน้าที่อนุมัติ จัดห้อง และรับเข้าพักแล้วหรือยัง ได้ตลอดเวลา', card: 'access', node: <StepTrack /> },
  ]

  return (
    <SummitTeamsTemplate
      accent={ACCENT}
      brand={{ name: cfg.hospital_name, tagline: 'ระบบจองห้องพิเศษออนไลน์', logo: IMG.logo }}
      nav={[{ label: 'ขั้นตอน', to: 'how' }, { label: 'ห้องพิเศษ', to: 'rooms' }, { label: 'จองห้อง', to: 'book' }, { label: 'ติดตามสถานะ', to: 'track' }, { label: 'ติดต่อ', to: 'footer' }]}
      login="เจ้าหน้าที่" loginHref={sandbox ? '#/sandbox/staff' : '#/login'}
      hero={{
        eyebrow: 'ระบบจองห้องพิเศษออนไลน์', eyebrowTag: 'สำหรับผู้ป่วยและญาติ', eyebrowFaces: [],
        title: ['จองห้องพิเศษล่วงหน้า', 'ง่าย รวดเร็ว ติดตามได้'],
        text: 'กรอกข้อมูลเพียงไม่กี่ขั้นตอน แล้วติดตามสถานะด้วยเบอร์โทรได้ตลอด เจ้าหน้าที่ของโรงพยาบาลสันทรายจะติดต่อกลับเพื่อยืนยันสิทธิ์',
        cta: 'เริ่มจองห้องพิเศษ',
        photo: { src: IMG.aerial, alt: 'ภาพมุมสูงโรงพยาบาลสันทราย จังหวัดเชียงใหม่', focus: '50% 55%' },
      }}
      logos={LOGOS}
      how={{ label: 'ขั้นตอนการจอง', title: 'จองห้องพิเศษ ใน 4 ขั้นตอน', text: 'ทุกขั้นตอนอยู่ในหน้าเดียว ใช้ได้ทั้งบนมือถือและคอมพิวเตอร์ ไม่ต้องติดตั้งแอปหรือสมัครสมาชิก', cta: 'ดูห้องพิเศษ',
        photo: { src: IMG.front, alt: 'อาคารผู้ป่วยโรงพยาบาลสันทราย', focus: '40% 50%' } }}
      steps={steps}
      features={null} pricing={null} testimonials={null}
      extraSections={[
        { id: 'rooms', node: <RoomShowcase onPick={pick} /> },
        { id: 'book', node: <BookingSection type={type} setType={setType} last={last} onDone={(b) => setLast(b)} onTrack={() => { if (last) setPreset({ ...last }); scrollToSection('track') }} /> },
        { id: 'track', node: <TrackSection preset={preset} /> },
        { id: 'survey', node: <SurveySection /> },
      ]}
      onHeroCta={() => scrollToSection('book')}
      cta={{ title: 'พร้อมจองห้องพิเศษแล้วใช่ไหม', text: 'จองล่วงหน้าได้ทุกวัน ทุกเวลา แล้วรอเจ้าหน้าที่ติดต่อกลับ', primary: 'เริ่มจองเลย', secondary: 'ติดตามสถานะ',
        photo: { src: IMG.front, alt: 'โรงพยาบาลสันทราย', focus: '50% 40%' }, flags: false }}
      onCta={(w) => scrollToSection(w === 'primary' ? 'book' : 'track')}
      footer={{
        compact: true,
        credit: <>
          <b>ผู้จัดทำระบบ</b> นายจันทกรณ์ จีกัน (Chanthakon Chikan) นักวิชาการสาธารณสุขชำนาญการ กลุ่มงานพัฒนาคุณภาพบริการและมาตรฐาน โรงพยาบาลสันทราย จังหวัดเชียงใหม่ · โทรศัพท์ <a href="tel:053921199,168">053-921-199 ต่อ 168</a><br />
          ซอฟต์แวร์นี้เผยแพร่ภายใต้ <a href="https://github.com/sireetornwasansai/specialroombedhossansai/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">สัญญาอนุญาต MIT</a> · Copyright © 2026 Chanthakon Chikan, Sansai Hospital
        </>,
        text: `${cfg.hospital_name} จังหวัดเชียงใหม่ · ระบบจองห้องพิเศษออนไลน์${cfg.hotline ? ' · โทร ' + cfg.hotline : ''}`, backToTop: 'กลับขึ้นด้านบน',
        columns: [
          { title: 'บริการ', links: [{ label: 'จองห้องพิเศษ', href: home || '#/book' }, { label: 'ติดตามสถานะ', href: home || '#/track' }, { label: 'แบบสำรวจความพึงพอใจ', href: home || '#/survey' }] },
          { title: 'ความเป็นส่วนตัว', links: [{ label: 'ประกาศความเป็นส่วนตัว', href: home || '#/privacy' }, { label: 'ตั้งค่าคุกกี้', href: home || '#/cookies' }] },
          { title: 'สำหรับเจ้าหน้าที่', links: [{ label: sandbox ? 'เข้าโหมดเจ้าหน้าที่ (จำลอง)' : 'เข้าสู่ระบบ', href: sandbox ? '#/sandbox/staff' : '#/login' }] },
        ],
        social: [], legal: 'เผยแพร่ภายใต้สัญญาอนุญาต MIT', photo: { src: IMG.aerial, alt: 'โรงพยาบาลสันทราย', focus: '50% 60%' },
      }}
    />)
}

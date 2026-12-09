import * as React from 'react'
import SummitTeamsTemplate, { type SttLogo, type SttStep } from '@/components/ui/summit-teams-template'
import { IMG } from '@/lib/constants'
import { usePublicSettings } from '@/hooks/usePublic'
import { useLang } from '@/lib/i18n'
import { RoomShowcase } from './RoomShowcase'
import { BookingSection, type LastBooking } from './BookingSection'
import { TrackSection } from './TrackSection'
import { SurveySection, openSurveyEvent } from './SurveySection'
import { StepCode, StepFill, StepRoom, StepTrack } from './StepCards'
import { LangSwitch } from './LangSwitch'
import { scrollToSection } from './parts'

const ACCENT = '#a78bfa'

export default function LandingPage({ section, sandbox }: { section?: string; sandbox?: boolean }) {
  const { lang, t } = useLang(); const en = lang === 'en'
  const home = sandbox ? '#/sandbox/patient' : ''
  const cfg = usePublicSettings()
  const hospital = en ? cfg.hospital_name_en : cfg.hospital_name
  const [type, setType] = React.useState('')
  const [last, setLast] = React.useState<LastBooking | null>(null)
  const [preset, setPreset] = React.useState<LastBooking | null>(null)

  React.useEffect(() => {
    if (!section) return
    const id = window.setTimeout(() => { scrollToSection(section); if (section === 'survey') dispatchEvent(new Event(openSurveyEvent)) }, 450)
    return () => clearTimeout(id)
  }, [section])
  const pick = (code: string) => { setType(code); scrollToSection('book') }

  const LOGOS: SttLogo[] = [
    { name: t('logo.1'), glyph: 'ring', style: 'bold' }, { name: t('logo.2'), glyph: 'drop', style: 'light' }, { name: t('logo.3'), glyph: 'burst', style: 'bold' },
    { name: t('logo.4'), glyph: 'wave', style: 'light' }, { name: t('logo.5'), glyph: 'bolt', style: 'bold' }, { name: t('logo.6'), glyph: 'ring', style: 'light' },
  ]
  const steps: SttStep[] = [
    { title: t('step.1.t'), text: t('step.1.p'), card: 'invite', node: <StepFill /> },
    { title: t('step.2.t'), text: t('step.2.p'), card: 'roles', node: <StepRoom /> },
    { title: t('step.3.t'), text: t('step.3.p'), card: 'metrics', node: <StepCode /> },
    { title: t('step.4.t'), text: t('step.4.p'), card: 'access', node: <StepTrack /> },
  ]

  return (
    <SummitTeamsTemplate
      accent={ACCENT}
      brand={{ name: hospital, tagline: t('brand.tagline'), logo: IMG.logo }}
      nav={[{ label: t('nav.how'), to: 'how' }, { label: t('nav.rooms'), to: 'rooms' }, { label: t('nav.book'), to: 'book' }, { label: t('nav.track'), to: 'track' }, { label: t('nav.contact'), to: 'footer' }]}
      login={t('nav.staff')} loginHref={sandbox ? '#/sandbox/staff' : '#/login'}
      navExtra={<LangSwitch />}
      labels={{ primary: t('nav.primary'), top: t('nav.top'), menuOpen: t('nav.menuOpen'), menuClose: t('nav.menuClose'), scrollCue: t('nav.scrollCue'), logos: t('nav.logos') }}
      hero={{
        eyebrow: t('hero.eyebrow'), eyebrowTag: t('hero.tag'), eyebrowFaces: [],
        title: [t('hero.title1'), t('hero.title2')],
        text: t('hero.text'),
        cta: t('hero.cta'),
        photo: { src: IMG.aerial, alt: t('hero.photoAlt'), focus: '50% 55%' },
      }}
      logos={LOGOS}
      how={{ label: t('how.label'), title: t('how.title'), text: t('how.text'), cta: t('how.cta'),
        photo: { src: IMG.front, alt: t('how.photoAlt'), focus: '40% 50%' } }}
      steps={steps}
      features={null} pricing={null} testimonials={null}
      extraSections={[
        { id: 'rooms', node: <RoomShowcase onPick={pick} /> },
        { id: 'book', node: <BookingSection type={type} setType={setType} last={last} onDone={(b) => setLast(b)} onTrack={() => { if (last) setPreset({ ...last }); scrollToSection('track') }} /> },
        { id: 'track', node: <TrackSection preset={preset} /> },
        { id: 'survey', node: <SurveySection /> },
      ]}
      onHeroCta={() => scrollToSection('book')}
      cta={{ title: t('cta.title'), text: t('cta.text'), primary: t('cta.primary'), secondary: t('cta.secondary'),
        photo: { src: IMG.front, alt: t('cta.photoAlt'), focus: '50% 40%' }, flags: false }}
      onCta={(w) => scrollToSection(w === 'primary' ? 'book' : 'track')}
      footer={{
        compact: true,
        credit: en ? <>
          <b>System developer</b> Mr. Chanthakon Chikan, Public Health Technical Officer (Professional Level), Quality Development and Standards Unit, Sansai Hospital, Chiang Mai · Tel <a href="tel:053921199,168">053-921-199 ext. 168</a><br />
          Released under the <a href="https://github.com/sireetornwasansai/specialroombedhossansai/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">MIT License</a> · Copyright © 2026 Chanthakon Chikan, Sansai Hospital
        </> : <>
          <b>ผู้จัดทำระบบ</b> นายจันทกรณ์ จีกัน (Chanthakon Chikan) นักวิชาการสาธารณสุขชำนาญการ กลุ่มงานพัฒนาคุณภาพบริการและมาตรฐาน โรงพยาบาลสันทราย จังหวัดเชียงใหม่ · โทรศัพท์ <a href="tel:053921199,168">053-921-199 ต่อ 168</a><br />
          ซอฟต์แวร์นี้เผยแพร่ภายใต้ <a href="https://github.com/sireetornwasansai/specialroombedhossansai/blob/main/LICENSE" target="_blank" rel="noopener noreferrer">สัญญาอนุญาต MIT</a> · Copyright © 2026 Chanthakon Chikan, Sansai Hospital
        </>,
        text: `${hospital} ${t('ft.text')}${cfg.hotline ? t('ft.call', { h: cfg.hotline }) : ''}`, backToTop: t('nav.top').replace(/^./, (c) => c.toUpperCase()),
        columns: [
          { title: t('ft.service'), links: [{ label: t('ft.book'), href: home || '#/book' }, { label: t('nav.track'), href: home || '#/track' }, { label: t('ft.survey'), href: home || '#/survey' }] },
          { title: t('ft.privacyCol'), links: [{ label: t('ft.privacy'), href: home || '#/privacy' }, { label: t('ft.cookies'), href: home || '#/cookies' }] },
          { title: t('ft.staffCol'), links: [{ label: sandbox ? t('ft.loginSandbox') : t('ft.login'), href: sandbox ? '#/sandbox/staff' : '#/login' }] },
        ],
        social: [], legal: t('ft.legal'), photo: { src: IMG.aerial, alt: t('cta.photoAlt'), focus: '50% 60%' },
      }}
    />)
}

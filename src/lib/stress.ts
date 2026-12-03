/**
 * Stress test (จำลอง Traffic หนัก / Worst case) สำหรับ Sandbox เท่านั้น
 * 1 รอบ (tick) = cfg.minPerTick นาทีในเวลาจำลอง · ทุกตัวเลขในหน้าสรุปเป็นเวลาจำลอง ไม่ใช่เวลาจริง
 */
import { sandbox } from './sandbox'

export interface StressCfg {
  id: string; label: string; desc: string; tone: 'green' | 'amber' | 'orange' | 'red'
  minPerTick: number; ticks: number
  arrive: number                 // คำขอจองใหม่เฉลี่ยต่อรอบ
  burst: number; burstAt: number // ผู้ป่วยทะลักพร้อมกัน (จำนวน, รอบที่เกิด)
  mix: Record<string, number>    // สัดส่วนประเภทห้อง
  doctor: number                 // สัดส่วน "ให้แพทย์พิจารณา"
  staff: number                  // จำนวนงานที่เจ้าหน้าที่ทำได้ต่อรอบ (อนุมัติ/จัดห้อง)
  crew: number                   // จำนวนห้องที่ทีมทำความสะอาดทำได้ต่อรอบ
  outP: number; readyP: number; admitP: number; cancelP: number // ความน่าจะเป็นต่อรอบ
  rebook: number                 // ยกเลิกแล้วจองซ้ำทันที
  dupe: number                   // จองซ้ำชื่อ/เบอร์เดิม (กดส่งหลายรอบ)
  offline: number                // สัดส่วนห้องที่ใช้ไม่ได้ครึ่งแรกของการทดสอบ
  slaMin: number                 // รอเกินกี่นาทีถือว่าช้าเกินเกณฑ์
}

const base = { minPerTick: 30, burst: 0, burstAt: -1, mix: { shared: 0.4, special: 0.45, vip: 0.15 }, doctor: 0.1, crew: 2, readyP: 0.5, admitP: 0.25, cancelP: 0.004, rebook: 0, dupe: 0, offline: 0, slaMin: 480 }
export const SCENARIOS: StressCfg[] = [
  { ...base, id: 'normal', label: 'วันปกติ', tone: 'green', desc: 'ผู้ป่วยเข้าสม่ำเสมอ เจ้าหน้าที่ 2 คน ใช้เป็นฐานเทียบ', ticks: 144, arrive: 0.1, staff: 2, outP: 0.012 },
  { ...base, id: 'rush', label: 'ช่วงเร่งด่วน (เช้าวันจันทร์)', tone: 'amber', desc: 'คำขอจองเข้ามาถี่ขึ้น 3 เท่า แต่เจ้าหน้าที่เท่าเดิม', ticks: 96, arrive: 0.3, staff: 2, outP: 0.012 },
  { ...base, id: 'flu', label: 'โรคระบาด / ไข้หวัดใหญ่', tone: 'orange', desc: 'ผู้ป่วยทะลักต่อเนื่อง เน้นห้องรวม นอนนานขึ้น ยกเลิกมากขึ้น', ticks: 144, arrive: 1.2, staff: 2, outP: 0.006, cancelP: 0.008, mix: { shared: 0.7, special: 0.25, vip: 0.05 } },
  { ...base, id: 'mass', label: 'อุบัติเหตุหมู่', tone: 'orange', desc: 'ผู้ป่วย 30 รายเข้ามาพร้อมกันในครั้งเดียว ทุกคนต้องการห้องทันที', ticks: 96, arrive: 0.2, staff: 2, crew: 1, burst: 30, burstAt: 6, outP: 0.006, admitP: 0.5 },
  { ...base, id: 'worst', label: 'Worst case: ทุกอย่างพร้อมกัน', tone: 'red', desc: 'ผู้ป่วยทะลัก + ผู้ป่วยเข้าเป็นระลอก + เจ้าหน้าที่ 1 คน + ห้อง 25% ใช้ไม่ได้ + ไม่มีคนออก + ยกเลิกแล้วจองซ้ำ + กดส่งฟอร์มซ้ำ', ticks: 144, arrive: 1.5, staff: 1, crew: 1, burst: 50, burstAt: 8, outP: 0.003, readyP: 0.35, cancelP: 0.015, rebook: 0.6, dupe: 0.15, offline: 0.25, slaMin: 240, mix: { shared: 0.55, special: 0.3, vip: 0.15 } },
]

export interface StressRun {
  tick: number; mult: number
  created: number; approved: number; assigned: number; admitted: number; discharged: number; cancelled: number; noRoom: number; dupes: number
  sumWait: number; waitN: number; maxWait: number
  peakQueue: number; peakOcc: number; peakAge: number; sla: Set<string>; blocked: Set<string>
  full: Record<string, number>; typeTicks: Record<string, number>
  born: Map<string, number>; cleanT: Map<string, number>; offline: Set<string>
  queue: number; occ: number; age: number; free: number
  series: { t: number; q: number; occ: number; age: number }[]; stride: number
  last: { patient: string; hn: string | null; phone: string } | null
}
export const newRun = (mult: number): StressRun => ({
  tick: 0, mult, created: 0, approved: 0, assigned: 0, admitted: 0, discharged: 0, cancelled: 0, noRoom: 0, dupes: 0,
  sumWait: 0, waitN: 0, maxWait: 0, peakQueue: 0, peakOcc: 0, peakAge: 0, sla: new Set(), blocked: new Set(), full: {}, typeTicks: {},
  born: new Map(), cleanT: new Map(), offline: new Set(), queue: 0, occ: 0, age: 0, free: 0, series: [], stride: 1, last: null,
})

export type StressState = 'idle' | 'running' | 'paused' | 'done'
class Stress {
  cfg: StressCfg = SCENARIOS[0]; run: StressRun = newRun(1); state: StressState = 'idle'; speed = 2
  private timer = 0; private subs = new Set<() => void>(); private ver = 0
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f) } }
  version = () => this.ver
  private emit() { this.ver++; this.subs.forEach((f) => f()) }
  /** เริ่มการทดสอบใหม่ (fresh = เริ่มจากข้อมูลตัวอย่างที่มีผู้ป่วยอยู่ครึ่งหนึ่ง) */
  start(cfg: StressCfg, o: { mult: number; staff: number; speed: number; fresh: boolean }) {
    this.stopTimer(); if (o.fresh) sandbox.seed()
    this.cfg = { ...cfg, staff: o.staff }; this.run = newRun(o.mult); this.speed = o.speed; this.state = 'running'; this.loop(); this.emit()
  }
  setSpeed(n: number) { this.speed = n; this.emit() }
  pause() { if (this.state === 'running') { this.stopTimer(); this.state = 'paused'; this.emit() } }
  resume() { if (this.state === 'paused') { this.state = 'running'; this.loop(); this.emit() } }
  stop() { if (this.state === 'running' || this.state === 'paused') { this.stopTimer(); this.state = 'done'; this.emit() } }
  reset() { this.stopTimer(); this.state = 'idle'; this.run = newRun(1); this.emit() }
  private stopTimer() { if (this.timer) { clearInterval(this.timer); this.timer = 0 } }
  private loop() {
    this.stopTimer()
    this.timer = window.setInterval(() => {
      for (let i = 0; i < this.speed && this.run.tick < this.cfg.ticks; i++) sandbox.stressTick(this.cfg, this.run)
      sandbox.touch()
      if (this.run.tick >= this.cfg.ticks) { this.stopTimer(); this.state = 'done' }
      this.emit()
    }, 400)
  }
}
export const stress = new Stress()

/** เวลาจำลอง เช่น "วันที่ 2 14:30" */
export const simClock = (tick: number, minPerTick: number) => { const m = tick * minPerTick; return `วันที่ ${Math.floor(m / 1440) + 1} ${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
export const simDur = (min: number) => (min >= 120 ? `${(min / 60).toFixed(1)} ชม.` : `${Math.round(min)} นาที`)

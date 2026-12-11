export type RoomStatus = 'free' | 'reserved' | 'occupied' | 'cleaning' | 'maintenance' | 'disabled'
/** สถานะย่อยของ “เตรียมห้อง” */
export type CleanSub = 'wait_clean' | 'wait_repair'
export type BookingStatus = 'pending' | 'approved' | 'assigned' | 'admitted' | 'discharged' | 'cancelled'
/** staff = ผู้จัดการเตียง (F6) · booker = จุดจอง (จอง/แก้ไข/ลบของตนเองได้ จัดห้องไม่ได้) */
export type Role = 'admin' | 'director' | 'staff' | 'booker'
export interface Room {
  id: string; type: string; status: RoomStatus; since: string
  /** ห้องสำรอง (null = ใช้ทั่วไป) · หออ่านจากเลขห้อง ดู lib/wards.ts */
  reserve?: import('./wards').Reserve | null
  /** การเปิดเตียงสำรองฉุกเฉิน */ reserve_opened_at?: string | null; reserve_opened_by?: string | null; reserve_open_reason?: string | null
  /** ข้อมูลผู้ขอจอง เมื่อย้ายเตียงว่างไปสถานะ "จองไว้" โดยตรง (ไม่ผ่านคิวจอง) */
  /** สถานะย่อย (เฉพาะ cleaning) และหมายเหตุของสถานะ (cleaning/maintenance/disabled) */
  sub?: CleanSub | null; note?: string | null
  /** ติดดาวเคสที่ต้องดูแลเป็นพิเศษ (ดาวหลุดเองเมื่อห้องไม่ใช่จองไว้/มีผู้พัก) */
  starred?: boolean; star_note?: string | null; starred_at?: string | null; starred_by?: string | null
  image_url?: string | null
  hold_phone?: string | null; hold_staff?: boolean | null; hold_patient?: string | null; hold_hn?: string | null; hold_at?: string | null
}
export interface Booking {
  code: string; patient: string; phone: string | null; room_type: string; expected_date: string; reason: string | null
  status: BookingStatus; room_id: string | null; created_at: string; approved_at: string | null; assigned_at: string | null
  admitted_at: string | null; is_demo: boolean; title?: string | null; insurance?: string | null; ward?: string | null
  booker_name?: string | null; booker_smc?: boolean | null
  /** ประเภทผู้ป่วย (อายุรกรรม/ศัลยกรรม/…) และแพทย์เจ้าของไข้ — ไม่บังคับ */
  patient_type?: string | null; doctor?: string | null
  /** ลำดับความสำคัญ 1–4 ตามหลักเกณฑ์การจัดสรรเตียง (null = ให้ระบบเดา) */ priority?: number | null
  /** เคสผ่าตัดล่วงหน้า (confirm_status ไม่ว่าง = เป็นเคสผ่าตัด) */
  surgery_name?: string | null; stay_mode?: 'preop' | 'postop' | 'both' | null; surgery_at?: string | null; patient_age?: number | null; phone2?: string | null
  fee_informed_at?: string | null; fee_informed_by?: string | null; elective_override?: boolean | null
  confirm_status?: 'pending' | 'confirmed' | 'postponed' | 'cancelled' | null; confirmed_at?: string | null
  /** การโทรเรียกคิว: เวลาโทรครั้งแรก/ล่าสุด จำนวนครั้ง เวลาที่ผู้ป่วยตอบรับ และจำนวนครั้งที่ถูกข้ามคิว */
  first_call_at?: string | null; last_call_at?: string | null; call_count?: number | null; responded_at?: string | null; skip_count?: number | null; skipped_at?: string | null
  /** การวินิจฉัยโรค · ผู้สร้างรายการ (ใช้กำหนดสิทธิ์แก้ไข/ลบของจุดจอง) */ diagnosis?: string | null; created_by?: string | null
  hn?: string | null; discharged_at?: string | null; chain_prev?: string | null; los_days?: number | null; source?: string | null; consent_version?: string | null; consent_at?: string | null
}
/** name_en / detail_en = ข้อความภาษาอังกฤษสำหรับหน้าผู้ป่วย/ญาติ (ว่าง = ใช้ข้อความไทย) */
export interface RoomType { code: string; name: string; price: number; detail: string | null; image_url: string | null; sort: number; active: boolean; name_en?: string | null; detail_en?: string | null }
export interface Profile { id: string; role: Role; name: string | null; username: string | null; active?: boolean | null
  title?: string | null; position?: string | null; department?: string | null; usage_note?: string | null; photo_path?: string | null; contact_email?: string | null
  /** หอประจำ (MB6/MB7/F6/F7) — ว่าง = ส่วนกลาง */ unit?: string | null }
export interface OccPoint { at: string; total: number; occupied: number }
export interface Survey { id: number; created_at: string; user_type: string; ratings: number[]; comment: string | null }
export interface AuditRow { id: number; at: string; actor_name: string | null; actor_role: string | null; action: string; entity: string | null; entity_id: string | null; detail: string | null }
export interface TrackRow { status: BookingStatus; room_type: string; expected_date: string; created_at: string; approved_at: string | null; assigned_at: string | null; admitted_at: string | null; ahead: number }

export type RoomStatus = 'free' | 'reserved' | 'occupied' | 'cleaning'
export type BookingStatus = 'pending' | 'approved' | 'assigned' | 'admitted' | 'cancelled'
export type Role = 'admin' | 'director' | 'staff'
export interface Room {
  id: string; type: string; status: RoomStatus; since: string
  /** ข้อมูลการ “จองไว้” ที่เจ้าหน้าที่ย้ายสถานะเอง (ไม่ผ่านคิวจอง) */
  hold_phone?: string | null; hold_staff?: boolean | null; hold_patient?: string | null; hold_hn?: string | null; hold_at?: string | null
}
export interface Booking {
  code: string; patient: string; phone: string; room_type: string; expected_date: string; reason: string | null
  status: BookingStatus; room_id: string | null; created_at: string; approved_at: string | null; assigned_at: string | null
  admitted_at: string | null; is_demo: boolean; title?: string | null; insurance?: string | null; ward?: string | null
  booker_name?: string | null; booker_smc?: boolean | null
  los_days?: number | null; source?: string | null; consent_version?: string | null; consent_at?: string | null
  /** เลขประจำตัวผู้ป่วยของโรงพยาบาล (Hospital Number) */
  hn?: string | null
}
export interface RoomType { code: string; name: string; price: number; detail: string | null; image_url: string | null; sort: number; active: boolean }
export interface Profile { id: string; role: Role; name: string | null; username: string | null; active?: boolean | null; created_at?: string | null
  title?: string | null; position?: string | null; department?: string | null; usage_note?: string | null; photo_path?: string | null }
export interface OccPoint { at: string; total: number; occupied: number }
export interface Survey { id: number; created_at: string; user_type: string; ratings: number[]; comment: string | null }
export interface AuditRow { id: number; at: string; actor_name: string | null; actor_role: string | null; action: string; entity: string | null; entity_id: string | null; detail: string | null }
export interface TrackRow { status: BookingStatus; room_type: string; expected_date: string; created_at: string; approved_at: string | null; assigned_at: string | null; admitted_at: string | null; ahead: number }

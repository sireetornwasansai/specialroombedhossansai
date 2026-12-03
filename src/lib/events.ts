/** เหตุการณ์ระดับหน้าต่าง (window) ที่ใช้เปิดหน้าต่างต่าง ๆ ของฝั่งเจ้าหน้าที่ — แยกไฟล์เพื่อไม่ให้ import วนกัน */
export const openBookingEvent = 'sansai:open-booking'
export const openBedEvent = 'sansai:open-bed'
export const openStaffBookEvent = 'sansai:open-staff-book'
export const openHoldEvent = 'sansai:open-hold'
export const openRoomStateEvent = 'sansai:open-room-state'
export const openBooking = (code: string) => dispatchEvent(new CustomEvent(openBookingEvent, { detail: code }))
export const openBed = (id: string) => dispatchEvent(new CustomEvent(openBedEvent, { detail: id }))
/** ขอเปิดหน้าต่างกรอกข้อมูลผู้ขอจอง ก่อนย้ายเตียงว่างไปสถานะ "จองไว้" */
export const openHold = (id: string) => dispatchEvent(new CustomEvent(openHoldEvent, { detail: id }))
/** ขอเปิดหน้าต่างเปลี่ยนสถานะที่ต้องระบุรายละเอียด/ยืนยัน (เตรียมห้อง · ปรับปรุง · ปิดใช้งาน · พร้อมใช้งาน) */
export const openRoomState = (id: string, to: string) => dispatchEvent(new CustomEvent(openRoomStateEvent, { detail: { id, to } }))
/** ข้อมูลตั้งต้นของหน้าต่าง “จองห้องให้ผู้ป่วย” (เช่น คลิกช่องว่างในปฏิทิน) */
export interface StaffBookPrefill { date?: string; type?: string; room?: string }
export const openStaffBook = (p?: StaffBookPrefill) => dispatchEvent(new CustomEvent(openStaffBookEvent, { detail: p ?? null }))

-- 007a: เพิ่มสถานะห้องใหม่ (ต้องรันแยกและ commit ก่อน 007b)
alter type room_status add value if not exists 'maintenance';  -- อยู่ระหว่างปรับปรุง
alter type room_status add value if not exists 'disabled';     -- ปิดการใช้งาน

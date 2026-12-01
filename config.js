/* ค่าตั้งต้นฝั่งหน้าเว็บ — ใช้ publishable key ได้ (ออกแบบให้เปิดเผยได้) ห้ามใส่ service_role หรือรหัสผ่านที่นี่ */
window.CFG = {
  SUPABASE_URL: 'https://zkvjkbwveynakoylkbxp.supabase.co',
  SUPABASE_KEY: 'sb_publishable_UbAPPH9NDun4Vbxmgjq0Ug_L1opxeY4',
  // Cloudflare Turnstile site key (ว่างไว้ = ไม่แสดงช่องตรวจโรบอต) ต้องเปิด CAPTCHA ใน Supabase → Auth → Attack Protection ด้วย
  TURNSTILE_SITEKEY: '',
  // โดเมนอีเมลภายในสำหรับล็อกอินด้วย username
  USERNAME_DOMAIN: 'bed.sansai.local',
  TARGET: 80
};

// Edge Function: password-reset  (deploy ด้วย verify_jwt = false เพราะผู้ใช้ยังไม่ได้ล็อกอิน)
// รับ { username } → ให้ฐานข้อมูลสร้างโทเคนแบบใช้ครั้งเดียว → ส่งลิงก์ไปยังอีเมลที่ผู้ใช้กรอกตอนสมัคร
// ตอบ { ok: true } เหมือนกันเสมอ ไม่ว่าชื่อผู้ใช้จะมีอยู่หรือไม่ (กันการเดาชื่อผู้ใช้)
// ส่งอีเมล 2 แบบ (เลือกอัตโนมัติ):
//  A) SMTP (ใช้เมลบ็อกซ์ที่มีอยู่ เช่น Google Workspace): ตั้ง SMTP_USER, SMTP_PASS (App Password) [SMTP_HOST=smtp.gmail.com, SMTP_PORT=465 ค่าเริ่มต้น] [MAIL_FROM ไม่บังคับ]
//     หมายเหตุ: Supabase บล็อกพอร์ต 25/587 จึงต้องใช้ 465 (TLS ตั้งแต่ต้น)
//  B) Resend: ตั้ง RESEND_API_KEY, MAIL_FROM (โดเมนต้องยืนยันกับ Resend)
// SITE_URL (ไม่บังคับ)
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts'

const SITE = (Deno.env.get('SITE_URL') || 'https://s-room-sansai.vercel.app').replace(/\/+$/, '')
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' }
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  let username = ''
  try { username = String((await req.json()).username ?? '').trim().toLowerCase().slice(0, 60) } catch { return json({ error: 'bad request' }, 400) }
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) return json({ ok: true })

  const key = Deno.env.get('RESEND_API_KEY'), smtpUser = Deno.env.get('SMTP_USER'), smtpPass = Deno.env.get('SMTP_PASS')
  const from = Deno.env.get('MAIL_FROM') || (smtpUser ? `SANSAI Special Room <${smtpUser}>` : '')
  if (!(smtpUser && smtpPass) && !(key && from)) { console.error('password-reset: set SMTP_USER+SMTP_PASS or RESEND_API_KEY+MAIL_FROM'); return json({ error: 'mail_not_configured' }, 503) }

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
  const { data, error } = await admin.rpc('create_password_reset', { p_username: username })
  if (error) { console.error('create_password_reset', error.message); return json({ error: 'server' }, 500) }
  const row = Array.isArray(data) ? data[0] : null
  if (!row) return json({ ok: true })   // ไม่พบ / ไม่มีอีเมล / ขอถี่เกิน → ตอบเหมือนสำเร็จ

  const link = `${SITE}/#/reset/${row.token}`
  const html = `<div style="font-family:Segoe UI,Tahoma,sans-serif;max-width:480px;margin:auto;color:#17233a">
    <h2 style="color:#0f2447">รีเซ็ตรหัสผ่าน — ระบบจองห้องพิเศษ โรงพยาบาลสันทราย</h2>
    <p>เรียน ${esc(row.display_name)}</p>
    <p>มีการขอรีเซ็ตรหัสผ่านของชื่อผู้ใช้ <b>${esc(username)}</b> กดปุ่มด้านล่างเพื่อตั้งรหัสผ่านใหม่ (ลิงก์ใช้ได้ครั้งเดียว และหมดอายุใน 30 นาที)</p>
    <p style="margin:24px 0"><a href="${link}" style="background:#1b3a6e;color:#fff;padding:12px 22px;border-radius:8px;text-decoration:none;font-weight:600">ตั้งรหัสผ่านใหม่</a></p>
    <p style="font-size:13px;color:#566177">หากปุ่มกดไม่ได้ ให้คัดลอกลิงก์นี้ไปเปิดในเบราว์เซอร์:<br>${link}</p>
    <p style="font-size:13px;color:#566177">ถ้าท่านไม่ได้เป็นผู้ขอ ให้ละเว้นอีเมลนี้ รหัสผ่านเดิมจะไม่ถูกเปลี่ยน</p></div>`
  const subject = 'รีเซ็ตรหัสผ่าน — ระบบจองห้องพิเศษ รพ.สันทราย'
  if (smtpUser && smtpPass) {
    try {
      const c = new SMTPClient({ connection: { hostname: Deno.env.get('SMTP_HOST') || 'smtp.gmail.com', port: Number(Deno.env.get('SMTP_PORT') || 465), tls: true, auth: { username: smtpUser, password: smtpPass } } })
      await c.send({ from, to: row.email, subject, content: 'กรุณาเปิดอีเมลนี้ด้วยโปรแกรมที่รองรับ HTML เพื่อกดลิงก์ตั้งรหัสผ่านใหม่: ' + link, html })
      await c.close()
    } catch (e) { console.error('smtp', String(e).slice(0, 300)); return json({ error: 'mail_failed' }, 502) }
    return json({ ok: true })
  }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [row.email], subject, html }),
  })
  if (!r.ok) { console.error('resend', r.status, (await r.text()).slice(0, 300)); return json({ error: 'mail_failed' }, 502) }
  return json({ ok: true })
})

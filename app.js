'use strict';
/* จองห้องพิเศษออนไลน์ · รพ.สันทราย
   ข้อมูลทั้งหมดอยู่ใน Supabase; สิทธิ์ตรวจที่ฝั่งฐานข้อมูล (RLS + ฟังก์ชัน) ไม่มีรหัสผ่านในโค้ดนี้ */
const $ = s => document.querySelector(s),
  esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const H = 36e5, MIN = 6e4, TARGET = CFG.TARGET;
const sb = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, { realtime: { params: { eventsPerSecond: 10 } } });

const TYPES = { shared: { n: 'ห้องพิเศษรวม', p: 800 }, special: { n: 'ห้องพิเศษ', p: 1600 }, vip: { n: 'ห้อง VIP', p: 2400 } };
const ST = { pending: ['รอตรวจสอบ', 'amber'], approved: ['อนุมัติแล้ว รอจัดห้อง', 'blue'], assigned: ['จัดห้องแล้ว รอเข้าพัก', 'blue'], admitted: ['เข้าพักแล้ว', 'green'], cancelled: ['ยกเลิก', 'red'] };
const RS = { free: ['ว่าง', 'green'], reserved: ['จองไว้', 'blue'], occupied: ['มีผู้พัก', 'red'], cleaning: ['เตรียมห้อง', 'amber'] };
const ROLES = { admin: 'แอดมิน', director: 'ผู้บริหาร', staff: 'เจ้าหน้าที่ประสานงาน' };
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const fmtH = h => h < 1 ? Math.round(h * 60) + ' นาที' : h < 48 ? h.toFixed(1) + ' ชม.' : (h / 24).toFixed(1) + ' วัน';
const fmtT = t => t ? new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–';
const ts = t => t ? new Date(t).getTime() : 0;
const badge = (m, k) => `<span class="badge ${m[k][1]}">${m[k][0]}</span>`;

let S = { rooms: [], bookings: [], prep: [], occ: [] }, U = null, TR = null, auto = null, ready = false, lastH = '', channel = null, reloadTimer = null, tsToken = '';
const canAct = () => U && (U.role === 'admin' || U.role === 'staff');
const route = () => (location.hash || '#/').split('?')[0].slice(2) || 'home';
const LIVE = ['dash', 'rooms', 'queue', 'sim', 'users', 'qr', 'roomtypes', 'surveys'];

function toast(m, k = 'success') { const d = document.createElement('div'); d.className = 'toast ' + k; d.textContent = m; $('#toasts').append(d); setTimeout(() => d.remove(), 3500) }
const ERR = { forbidden: 'ไม่มีสิทธิ์ทำรายการนี้', 'real data exists': 'มีข้อมูลจริงอยู่ในระบบ จึงไม่อนุญาตให้จำลอง', 'bad date': 'วันที่นัดไม่ถูกต้อง', 'bad name': 'กรุณากรอกชื่อ-นามสกุล' };
const errMsg = e => ERR[e?.message] || (e?.message?.includes('check constraint') ? 'ข้อมูลไม่ถูกต้อง ตรวจเบอร์โทร (10 หลัก)' : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง');

/* ---------- โหลดข้อมูล + realtime ---------- */
async function loadAll() {
  if (!U) return;
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const [r, b, p, o] = await Promise.all([
    sb.from('rooms').select('*').order('id'),
    sb.from('bookings').select('*').order('created_at', { ascending: false }).limit(500),
    sb.from('prep_log').select('minutes,at').order('at', { ascending: false }).limit(200),
    sb.from('occupancy_log').select('at,total,occupied').gte('at', since).order('at').limit(3000)]);
  if (r.error || b.error) { toast('โหลดข้อมูลไม่สำเร็จ', 'error'); return }
  S = { rooms: r.data, bookings: b.data, prep: (p.data || []).map(x => +x.minutes), occ: o.data || [] };
  render();
}
function scheduleReload() { clearTimeout(reloadTimer); reloadTimer = setTimeout(loadAll, 400) }
function subscribe() {
  if (channel) sb.removeChannel(channel);
  channel = sb.channel('rt');
  ['rooms', 'bookings', 'prep_log'].forEach(t => channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, scheduleReload));
  channel.subscribe();
}
setInterval(() => { if (U && LIVE.includes(route())) loadAll(); if (route() === 'track' && TR?.row) doTrackFetch() }, 30000);

/* ---------- เข้าสู่ระบบ ---------- */
async function setUser(session) {
  if (!session) { U = null; if (channel) { sb.removeChannel(channel); channel = null } return }
  const { data } = await sb.from('profiles').select('role,name,username').eq('id', session.user.id).maybeSingle();
  if (!data) { await sb.auth.signOut(); U = null; toast('บัญชีนี้ยังไม่ได้รับอนุญาตให้ใช้งาน', 'error'); return }
  U = data; subscribe(); await loadAll();
}
sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { U = null; S = { rooms: [], bookings: [], prep: [], occ: [] }; render() } });
async function init() {
  const { data: { session } } = await sb.auth.getSession();
  await setUser(session); ready = true; render();
}
async function doLogin(e) {
  e.preventDefault();
  const f = new FormData(e.target), id = f.get('id').trim().toLowerCase(), pw = f.get('pw');
  const email = id.includes('@') ? id : `${id}@${CFG.USERNAME_DOMAIN}`;
  if (CFG.TURNSTILE_SITEKEY && !tsToken) { toast('กรุณายืนยันว่าไม่ใช่โรบอต', 'error'); return false }
  const btn = e.target.querySelector('button'); btn.disabled = true;
  const { data, error } = await sb.auth.signInWithPassword({ email, password: pw, options: CFG.TURNSTILE_SITEKEY ? { captchaToken: tsToken } : undefined });
  btn.disabled = false;
  if (error) { tsToken = ''; if (window.turnstile) turnstile.reset(); toast('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', 'error'); return false }
  await setUser(data.session);
  if (U) location.hash = '#/dash';
  render(); return false;
}
async function logout() { if (auto) simAct('auto'); await sb.auth.signOut(); location.hash = '#/' }

/* ---------- การทำรายการ (ผ่านฟังก์ชันฝั่งเซิร์ฟเวอร์เท่านั้น) ---------- */
async function act(k, id) {
  if (!canAct()) return toast('บทบาทนี้ดูได้อย่างเดียว', 'error');
  const { data, error } = await sb.rpc('staff_action', { p_action: k, p_id: id });
  if (error) return toast(errMsg(error), 'error');
  if (data === 'no_room') return toast('ไม่มีห้องว่างประเภทนี้', 'error');
  if (data === 'stale') toast('สถานะเปลี่ยนไปแล้ว รีเฟรชข้อมูลให้แล้ว', 'warn'); else toast('บันทึกแล้ว');
  loadAll();
}
async function simAct(k) {
  if (k === 'auto') {
    if (auto) { clearInterval(auto); auto = null } else { auto = setInterval(() => sb.rpc('admin_sim_step').then(r => { if (r.error) { simAct('auto'); toast(errMsg(r.error), 'error') } }), 3000) }
    return render();
  }
  const fn = { seed: 'admin_seed_demo', step: 'admin_sim_step', clear: 'admin_clear_demo' }[k];
  if (k === 'clear' && auto) await simAct('auto');
  const { error } = await sb.rpc(fn);
  if (error) return toast(errMsg(error), 'error');
  toast(k === 'seed' ? 'โหลดข้อมูลจำลองแล้ว' : k === 'clear' ? 'ล้างข้อมูลจำลองแล้ว' : 'เกิดเหตุการณ์จำลอง');
  loadAll();
}

/* ---------- ตัวชี้วัด ---------- */
function metrics() {
  const tot = S.rooms.length, occ = S.rooms.filter(r => r.status === 'occupied').length;
  const adm = S.bookings.filter(b => b.admitted_at), queue = S.bookings.filter(b => ['pending', 'approved', 'assigned'].includes(b.status));
  const pts = S.occ.filter(o => o.total > 0).map(o => o.occupied / o.total * 100);
  return {
    tot, occ, pct: tot ? Math.round(occ / tot * 100) : 0,
    wait: avg(adm.map(b => (ts(b.admitted_at) - ts(b.created_at)) / H)),
    queue, oldest: queue.length ? (Date.now() - Math.min(...queue.map(b => ts(b.created_at)))) / H : 0,
    prep: avg(S.prep), cleaning: S.rooms.filter(r => r.status === 'cleaning').length,
    avg7: avg(pts), above: pts.length ? Math.round(pts.filter(p => p >= TARGET).length / pts.length * 100) : 0
  }
}
function chart() {
  if (S.occ.length < 2) return '<p class="muted">ยังไม่มีประวัติเพียงพอ</p>';
  const W = 720, Hh = 220, L = 34, B = 24, T = 10, R = 8, t0 = ts(S.occ[0].at), t1 = ts(S.occ[S.occ.length - 1].at) || t0 + 1;
  const x = t => L + (t - t0) / Math.max(1, t1 - t0) * (W - L - R), y = v => T + (100 - v) / 100 * (Hh - T - B);
  const bucket = 3 * H, pts = []; let cur = -1;
  S.occ.forEach(o => { const k = Math.floor(ts(o.at) / bucket); const v = o.total ? o.occupied / o.total * 100 : 0; if (k === cur) pts[pts.length - 1] = [ts(o.at), v]; else { pts.push([ts(o.at), v]); cur = k } });
  const d = pts.map(([t, v], i) => (i ? 'L' : 'M') + x(t).toFixed(1) + ' ' + y(v).toFixed(1)).join(' ');
  const days = []; for (let t = new Date(t0).setHours(24, 0, 0, 0); t < t1; t += 864e5) days.push(t);
  return `<svg class="chart" viewBox="0 0 ${W} ${Hh}" role="img" aria-label="อัตราครองเตียงย้อนหลัง 7 วัน">
${[0, 50, 100].map(v => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 4}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`).join('')}
<line class="tgt" x1="${L}" x2="${W - R}" y1="${y(TARGET)}" y2="${y(TARGET)}"/><text x="${L + 6}" y="${y(TARGET) - 5}" text-anchor="start">เป้า ${TARGET}%</text>
${days.map(t => `<text x="${x(t)}" y="${Hh - 6}" text-anchor="middle">${new Date(t).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</text>`).join('')}
<path class="line" d="${d}"/></svg>`;
}

/* ---------- หน้าจอ ---------- */
function nav(h) {
  const L = [['dash', 'ภาพรวม', 'chart-line'], ['rooms', 'ห้อง', 'bed'], ['queue', 'คิวจอง', 'list-check']];
  L.push(['surveys', 'แบบสำรวจ', 'star']);
  if (U.role === 'admin') L.push(['roomtypes', 'ห้อง/รูปภาพ', 'images'], ['sim', 'จำลองข้อมูล', 'flask'], ['users', 'บัญชีผู้ใช้', 'users'], ['qr', 'QR', 'qrcode']);
  return L.map(([k, t, i]) => `<a class="btn sm ${h === k ? 'primary' : 'ghost'}" href="#/${k}"><i class="fas fa-${i}"></i> ${t}</a>`).join('')
}
const topbar = h => `<header class="topbar"><div class="tb-left"><a class="brand" href="#/"><img src="assets/logo-mark.png" alt="โลโก้โรงพยาบาลสันทราย">
<div class="brand-word">จองห้องพิเศษ<small>โรงพยาบาลสันทราย</small></div></a>${U ? nav(h) : ''}</div>
<div class="tb-right">${U ? `<span class="badge dark">${ROLES[U.role]}</span><button class="btn sm" onclick="logout()">ออกจากระบบ</button>`
  : `<a class="btn sm" href="#/login"><i class="fas fa-user-lock"></i> เจ้าหน้าที่</a>`}</div></header>`;
function home() {
  return `<div class="lp"><section class="lp-hero"><div class="lp-in"><div><span class="lp-tag"><i class="fas fa-bed-pulse"></i> ระบบจองห้องพิเศษออนไลน์</span>
<h1>จองห้องพิเศษ<br><span>ล่วงหน้า ง่าย รวดเร็ว</span></h1><p>กรอกข้อมูลเพียงไม่กี่ขั้นตอน รับรหัสจอง แล้วติดตามสถานะได้ตลอด เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p>
<div class="lp-cta"><a class="btn primary lg" href="#/book"><i class="fas fa-pen-to-square"></i> เริ่มจองห้องพิเศษ</a><a class="btn lg" href="#/track"><i class="fas fa-magnifying-glass"></i> ติดตามสถานะ</a></div></div>
<div class="lp-logo"><img src="assets/logo.png" alt="โรงพยาบาลสันทราย Sansai Hospital"></div></div></section>
<section class="lp-sec"><h2>ขั้นตอนการจอง</h2><div class="lp-grid">
<div class="lp-step"><b class="n">1</b><div><b>กรอกข้อมูลผู้ป่วย</b><p>ชื่อ สิทธิการรักษา วันที่จะเข้ารักษา</p></div></div>
<div class="lp-step"><b class="n">2</b><div><b>เลือกห้องพิเศษ</b><p>ดูรูปและราคาแต่ละห้องก่อนเลือก</p></div></div>
<div class="lp-step"><b class="n">3</b><div><b>รับรหัสจอง</b><p>เก็บรหัสไว้ติดตามสถานะพร้อมเบอร์โทร</p></div></div></div></section>
<section class="lp-sec" style="padding-top:0"><div class="lp-grid">
<div class="lp-card"><i class="fas fa-pen-to-square big"></i><h3>จองห้องพิเศษ</h3><p>สำหรับผู้ป่วยที่ยังไม่ได้ Admit</p><a class="btn primary" href="#/book">เริ่มจอง</a></div>
<div class="lp-card"><i class="fas fa-magnifying-glass big"></i><h3>ติดตามสถานะ</h3><p>ใช้รหัสจองและเบอร์โทรที่ลงไว้</p><a class="btn" href="#/track">ตรวจสอบ</a></div>
<div class="lp-card"><i class="fas fa-star big"></i><h3>แบบสำรวจความพึงพอใจ</h3><p>ช่วยเราปรับปรุงระบบให้ดียิ่งขึ้น</p><a class="btn" href="#/survey">ทำแบบสำรวจ</a></div></div></section></div>`
}
const foot2 = () => `<footer class="foot2"><img src="assets/logo.png" alt="โรงพยาบาลสันทราย"><div>© 2026 โรงพยาบาลสันทราย · ระบบจองห้องพิเศษออนไลน์</div></footer>`;
const TITLES = ['นาย','นาง','นางสาว','ด.ญ.','ด.ช.','พระ','แม่ชี','Mr.','Ms.'];
const INS = ['ข้าราชการ เบิกต้นสังกัด','ประกันสุขภาพถ้วนหน้า (บัตร 30 บาท)','ประกันสังคม','อาสาสมัครสาธารณสุข (อสม.)','จ่ายเอง'];
const WARDS = ['ไม่ระบุอาคาร','หอผู้ป่วยศัลยกรรม','หอผู้ป่วยอายุรกรรม','หอผู้ป่วยสูติ-นรีเวช','หอผู้ป่วยเด็ก','หอผู้ป่วยกระดูกและข้อ','อื่น ๆ'];
let RT = [];
async function loadRT() {
  const { data } = await sb.from('room_types').select('*').eq('active', true).order('sort');
  if (data && data.length) { RT = data; data.forEach(t => TYPES[t.code] = { n: t.name, p: t.price }) }
  if (['book', 'roomtypes'].includes(route())) render();
}
const roomList = () => RT.length ? RT : Object.entries(TYPES).map(([code, v]) => ({ code, name: v.n, price: v.p }));
const iso = dt => new Date(dt.getTime() - dt.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
function showImg(code) {
  const t = roomList().find(x => x.code === code); if (!t) return;
  const o = document.createElement('div'); o.className = 'lb'; o.onclick = () => o.remove();
  o.innerHTML = `<div onclick="event.stopPropagation()">${t.image_url ? `<img src="${esc(t.image_url)}" alt="${esc(t.name)}">` : ''}<h3>${esc(t.name)}</h3><p>${esc(t.detail || '')}</p><p><b>${t.price.toLocaleString()} บาท / คืน</b></p>
<button class="btn primary" onclick="document.getElementById('rm_${esc(t.code)}').checked=true;this.closest('.lb').remove()">เลือกห้องนี้</button> <button class="btn" onclick="this.closest('.lb').remove()">ปิด</button></div>`;
  document.body.append(o);
}
function usePatient() {
  const f = document.forms.bk; f.btitle.value = f.title.value; f.bfname.value = f.fname.value; f.blname.value = f.lname.value;
}
function book() {
  const t0 = new Date(), t7 = new Date(Date.now() + 7 * 864e5), n = (i, t) => `<span class="stepno">${i}</span>${t} <span style="color:var(--red)">*</span>`;
  const opts = a => a.map(x => `<option>${x}</option>`).join('');
  return `<div class="wide"><div class="page-head"><h2>แบบฟอร์มจองห้องพิเศษ</h2></div>
<form name="bk" onsubmit="return submitBook(event)">
<section class="card"><h3>ข้อมูลผู้ป่วย</h3><div class="g3">
<div class="field"><label>${n(1, 'คำนำหน้า')}</label><select name="title" required><option value="">เลือก</option>${opts(TITLES)}</select></div>
<div class="field"><label>${n(2, 'ชื่อ')}</label><input name="fname" required maxlength="60" autocomplete="off"></div>
<div class="field"><label>${n(3, 'นามสกุล')}</label><input name="lname" required maxlength="60" autocomplete="off"></div>
<div class="field"><label>${n(4, 'สิทธิการรักษา')}</label>${INS.map(x => `<label class="opt"><input type="radio" name="ins" value="${x}" required> ${x}</label>`).join('')}</div>
<div class="field"><label>${n(5, 'อาคารที่พักรักษาปัจจุบัน')}</label><select name="ward" required><option value="">เลือก</option>${opts(WARDS)}</select><span class="muted small">ไม่ทราบให้เลือก “ไม่ระบุอาคาร”</span></div>
<div class="field"><label>${n(6, 'วันที่จะเข้ารักษา')}</label><input type="date" name="date" required min="${iso(t0)}" max="${iso(t7)}"><span class="muted small">จองล่วงหน้าได้ไม่เกิน 7 วัน</span></div></div></section>
<section class="card" style="margin-top:14px"><h3>${n(7, 'ห้องพิเศษที่ต้องการ')}</h3><div class="roomgrid">
${roomList().map(t => `<label class="rc"><input type="radio" id="rm_${esc(t.code)}" name="type" value="${esc(t.code)}" required style="margin-top:4px;width:20px;height:20px;accent-color:var(--brand)">
<div style="flex:1"><b>${esc(t.name)}</b><small>${t.price.toLocaleString()} บาท / คืน</small>${t.detail ? `<small style="display:block">${esc(t.detail)}</small>` : ''}<button type="button" class="btn sm ghost" onclick="event.preventDefault();showImg('${esc(t.code)}')"><i class="fas fa-image"></i> ดูรูปห้อง</button></div>
${t.image_url ? `<img src="${esc(t.image_url)}" alt="" loading="lazy" onclick="event.preventDefault();showImg('${esc(t.code)}')">` : '<div class="ph"><i class="fas fa-bed fa-2x"></i></div>'}</label>`).join('')}
<label class="rc"><input type="radio" name="type" value="doctor" required style="margin-top:4px;width:20px;height:20px;accent-color:var(--brand)"><div><b>ให้แพทย์พิจารณา</b><small>เจ้าหน้าที่จะแนะนำห้องที่เหมาะสม</small></div></label></div></section>
<section class="card" style="margin-top:14px"><h3>ข้อมูลผู้จอง</h3><button type="button" class="btn yel" onclick="usePatient()"><i class="fas fa-check"></i> ผู้จอง (ใช้ข้อมูลผู้ป่วย)</button><div class="g3" style="margin-top:12px">
<div class="field"><label>${n(8, 'คำนำหน้า')}</label><select name="btitle" required><option value="">เลือก</option>${opts(TITLES)}</select></div>
<div class="field"><label>${n(9, 'ชื่อ')}</label><input name="bfname" required maxlength="60"></div>
<div class="field"><label>${n(10, 'นามสกุล')}</label><input name="blname" required maxlength="60"></div>
<div class="field"><label>${n(11, 'เป็นผู้ป่วยจากคลินิกนอกเวลา (SMC)')}</label><label class="opt"><input type="radio" name="smc" value="1" required> ใช่ SMC</label><label class="opt"><input type="radio" name="smc" value="0" required> ไม่ใช่</label></div>
<div class="field"><label>${n(12, 'เบอร์โทรศัพท์')}</label><input name="phone" required inputmode="numeric" pattern="[0-9]{10}" maxlength="10" placeholder="08xxxxxxxx"><span class="muted small">ใช้ติดต่อกลับและตรวจสอบสถานะ</span></div></div></section>
<div class="consent" style="margin-top:14px">"ข้าพเจ้าตกลงและยินยอมให้โรงพยาบาลสันทราย เก็บรวบรวม ใช้ และเปิดเผยข้อมูลส่วนบุคคลของข้าพเจ้า เพื่อวัตถุประสงค์ในการจอง การติดต่อกลับ และการปรับปรุงการให้บริการ (ไม่เก็บเลขบัตรประชาชน)"</div>
<label class="opt" style="justify-content:flex-end;font-weight:700"><input type="checkbox" required> ข้าพเจ้า "ยอมรับ และ ยินยอม"</label>
<div class="actions2"><button class="btn" type="reset"><i class="fas fa-xmark"></i> ยกเลิก</button><button class="btn primary" type="submit"><i class="fas fa-paper-plane"></i> ส่งข้อมูล</button></div>
<p class="muted small">การจองเป็นการแสดงความประสงค์และจัดคิว เจ้าหน้าที่จะติดต่อกลับเพื่อยืนยันสิทธิ์</p></form></div>`
}
async function submitBook(e) {
  e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
  const phone = f.get('phone'), bname = `${f.get('btitle')} ${f.get('bfname')} ${f.get('blname')}`;
  let { data, error } = await sb.rpc('create_booking_v2', { p_title: f.get('title'), p_fname: f.get('fname').trim(), p_lname: f.get('lname').trim(), p_insurance: f.get('ins'), p_ward: f.get('ward'), p_date: f.get('date'), p_type: f.get('type'), p_bname: bname, p_smc: f.get('smc') === '1', p_phone: phone });
  if (error && error.code === 'PGRST202') ({ data, error } = await sb.rpc('create_booking', { p_name: `${f.get('title')} ${f.get('fname')} ${f.get('lname')}`, p_phone: phone, p_type: f.get('type'), p_date: f.get('date'), p_reason: 'จองออนไลน์' }));
  btn.disabled = false;
  if (error) { toast(errMsg(error), 'error'); return false }
  sessionStorage.setItem('last', JSON.stringify({ code: data, phone })); location.hash = '#/done'; return false
}
function done() {
  const l = JSON.parse(sessionStorage.getItem('last') || 'null'); if (!l) return book();
  return `<div class="narrow"><div class="card" style="text-align:center"><i class="fas fa-circle-check" style="font-size:3rem;color:var(--green)"></i>
<h2>ส่งคำขอจองแล้ว</h2><p>รหัสจองของคุณ</p><h1 style="letter-spacing:4px">${esc(l.code)}</h1><p class="muted">จดรหัสนี้ไว้ ใช้คู่กับเบอร์โทรเพื่อติดตามสถานะ</p>
<a class="btn" href="#/survey">ทำแบบสำรวจความพึงพอใจ</a> <a class="btn primary" href="#/track" onclick="TR={code:'${esc(l.code)}',phone:'${esc(l.phone)}'};doTrackFetch()">ติดตามสถานะ</a></div></div>`
}
async function doTrackFetch() {
  if (!TR) return;
  const { data, error } = await sb.rpc('track_booking', { p_code: TR.code, p_phone: TR.phone });
  if (error) { toast(errMsg(error), 'error'); return }
  TR.row = data?.[0] || null; TR.done = true; if (route() === 'track') render();
}
function track() {
  let r = '';
  if (TR?.done && !TR.row) r = '<div class="alert warn">ไม่พบรายการ ตรวจรหัสและเบอร์โทรอีกครั้ง</div>';
  if (TR?.row) {
    const b = TR.row, t = { created: b.created_at, approved: b.approved_at, assigned: b.assigned_at, admitted: b.admitted_at };
    const steps = [['created', 'ส่งคำขอ'], ['approved', 'อนุมัติ'], ['assigned', 'จัดห้อง'], ['admitted', 'เข้าพัก']];
    r = `<div class="card mt"><p>${badge(ST, b.status)} ${TYPES[b.room_type]?.n || ''} · นัด ${esc(b.expected_date)}</p>
${steps.map(([k, n]) => `<div class="step ${t[k] ? '' : 'off'}"><i class="fas fa-${t[k] ? 'circle-check' : 'circle'}"></i><span>${n}</span><span class="muted small" style="margin-left:auto">${fmtT(t[k])}</span></div>`).join('')}
${['pending', 'approved'].includes(b.status) ? `<p class="muted small mt">มีคำขอห้องประเภทเดียวกันที่ยื่นก่อนหน้าและยังรอจัดห้อง ${b.ahead} รายการ</p>` : ''}</div>`
  }
  return `<div class="narrow"><div class="page-head"><h2>ติดตามสถานะการจอง</h2></div><form class="card" onsubmit="return doTrack(event)"><div class="form-grid">
<div class="field"><label>รหัสจอง</label><input name="code" required value="${esc(TR?.code)}" maxlength="8"></div>
<div class="field"><label>เบอร์โทร</label><input name="phone" required inputmode="numeric" value="${esc(TR?.phone)}" maxlength="10"></div>
<div class="full"><button class="btn primary">ตรวจสอบ</button></div></div></form>${r}</div>`
}
function doTrack(e) { e.preventDefault(); const f = new FormData(e.target); TR = { code: f.get('code').trim(), phone: f.get('phone').trim() }; doTrackFetch(); return false }

function login() {
  if (U) { location.hash = '#/dash'; return '' }
  if (CFG.TURNSTILE_SITEKEY) setTimeout(() => {
    if (window.turnstile) return turnstile.render('#ts', { sitekey: CFG.TURNSTILE_SITEKEY, callback: t => tsToken = t });
    const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.onload = () => turnstile.render('#ts', { sitekey: CFG.TURNSTILE_SITEKEY, callback: t => tsToken = t }); document.head.append(s)
  }, 0);
  return `<div class="narrow"><div class="page-head"><h2>เข้าสู่ระบบเจ้าหน้าที่</h2></div><form class="card" onsubmit="return doLogin(event)"><img class="login-logo" src="assets/logo.png" alt="โรงพยาบาลสันทราย"><div class="form-grid">
<div class="field full"><label>ชื่อผู้ใช้ หรืออีเมล</label><input name="id" required autocomplete="username" autocapitalize="none"></div>
<div class="field full"><label>รหัสผ่าน</label><input name="pw" type="password" required autocomplete="current-password"></div>
${CFG.TURNSTILE_SITEKEY ? '<div class="full" id="ts"></div>' : ''}
<div class="full"><button class="btn primary" type="submit"><i class="fas fa-right-to-bracket"></i> เข้าสู่ระบบ</button></div></div></form></div>`
}

const kpi = (l, v, s, i, w) => `<div class="card kpi ${w ? 'warn' : ''}"><div class="kpi-text"><span class="kpi-label">${l}</span><span class="kpi-val">${v}</span><span class="kpi-sub">${s}</span></div><span class="icon-box"><i class="fas fa-${i}"></i></span></div>`;
const demoBanner = () => S.bookings.some(b => b.is_demo) ? '<div class="alert info"><i class="fas fa-flask"></i> กำลังแสดงข้อมูลจำลองเพื่อการนำเสนอ</div>' : '';
function dash() {
  const m = metrics();
  if (!m.tot) return `<div class="card" style="text-align:center"><h3>ยังไม่มีข้อมูลห้อง</h3></div>`;
  const rows = Object.entries(TYPES).map(([k, v]) => { const R = S.rooms.filter(r => r.type === k), o = R.filter(r => r.status === 'occupied').length;
    return `<tr><td>${v.n}</td><td class="num">${R.length}</td><td class="num">${o}</td><td class="num">${R.filter(r => r.status === 'free').length}</td><td class="num">${R.length ? Math.round(o / R.length * 100) : 0}%</td></tr>` }).join('');
  return `${demoBanner()}<section class="hero"><div class="eyebrow"><i></i>REALTIME</div><h1>อัตราครองเตียง <span>${m.pct}%</span></h1>
<p>เป้าหมาย ≥ ${TARGET}% · ${m.pct >= TARGET ? 'ถึงเป้าแล้ว' : `ต่ำกว่าเป้า ${TARGET - m.pct} จุด`}</p></section>
<div class="cards">${kpi('ครองเตียง', m.pct + '%', `${m.occ}/${m.tot} ห้อง · เป้า ≥${TARGET}%`, 'bed', m.pct < TARGET)}
${kpi('รอคอยเฉลี่ย', m.wait ? fmtH(m.wait) : '–', 'ส่งคำขอ → เข้าพัก', 'hourglass-half')}
${kpi('คิวรอ', m.queue.length + ' ราย', m.queue.length ? 'นานสุด ' + fmtH(m.oldest) : 'ไม่มีคิวค้าง', 'list-check', m.queue.length && m.oldest > 24)}
${kpi('เตรียมห้องเฉลี่ย', m.prep ? Math.round(m.prep) + ' นาที' : '–', `กำลังเตรียม ${m.cleaning} ห้อง`, 'broom')}</div>
<div class="card mt"><h3>อัตราครองเตียงย้อนหลัง 7 วัน</h3><p class="muted small">เฉลี่ย ${Math.round(m.avg7)}% · อยู่ที่หรือสูงกว่าเป้า ${m.above}% ของเวลา</p>${chart()}</div>
<div class="card table-card mt"><div class="table-wrap"><table class="table"><thead><tr><th>ประเภทห้อง</th><th class="num">ทั้งหมด</th><th class="num">มีผู้พัก</th><th class="num">ว่าง</th><th class="num">ครองเตียง</th></tr></thead><tbody>${rows}</tbody></table></div></div>`
}
function rooms() {
  if (!S.rooms.length) return dash();
  return `${demoBanner()}<div class="page-head"><h2>สถานะห้อง</h2></div><div class="rg">${S.rooms.map(r => `<div class="rm"><b>${esc(r.id)}</b><span class="muted small">${TYPES[r.type].n}</span>${badge(RS, r.status)}
<span class="muted small">ตั้งแต่ ${fmtT(r.since)}</span>${canAct() && r.status === 'occupied' ? `<button class="btn sm" onclick="act('out','${esc(r.id)}')">จำหน่าย → เตรียมห้อง</button>` : ''}
${canAct() && r.status === 'cleaning' ? `<button class="btn sm primary" onclick="act('ready','${esc(r.id)}')">พร้อมเข้าพัก</button>` : ''}</div>`).join('')}</div>`
}
function queue() {
  const L = S.bookings.filter(b => b.status !== 'cancelled');
  const btn = b => !canAct() ? '' : b.status === 'pending' ? `<button class="btn sm primary" onclick="act('approve','${esc(b.code)}')">อนุมัติ</button>`
    : b.status === 'approved' ? `<button class="btn sm primary" onclick="act('assign','${esc(b.code)}')">จัดห้อง</button>`
      : b.status === 'assigned' ? `<button class="btn sm primary" onclick="act('admit','${esc(b.code)}')">รับเข้าพัก</button>` : '';
  return `${demoBanner()}<div class="page-head"><h2>คิวจองห้อง</h2></div><div class="card table-card"><div class="table-wrap"><table class="table"><thead><tr><th>รหัส</th><th>ผู้ป่วย</th><th>ห้อง</th><th>นัด</th><th>สถานะ</th><th>รอมาแล้ว</th><th></th></tr></thead><tbody>
${L.map(b => `<tr><td>${esc(b.code)}</td><td>${esc(b.patient)}<br><span class="muted small">${esc(b.phone)} · ${esc(b.reason)}</span></td><td>${TYPES[b.room_type]?.n || ''}${b.room_id ? ' · ' + esc(b.room_id) : ''}</td><td>${esc(b.expected_date)}</td><td>${badge(ST, b.status)}</td>
<td>${fmtH(((b.admitted_at ? ts(b.admitted_at) : Date.now()) - ts(b.created_at)) / H)}</td><td>${btn(b)}${canAct() && ['pending', 'approved', 'assigned'].includes(b.status) ? ` <button class="btn sm danger ghost" onclick="act('cancel','${esc(b.code)}')">ยกเลิก</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">ไม่มีรายการ</td></tr>'}
</tbody></table></div></div>`
}
function sim() {
  const real = S.bookings.some(b => !b.is_demo);
  return `<div class="page-head"><h2>จำลองข้อมูล</h2><p class="muted">ข้อมูลจำลองเขียนลงฐานข้อมูลจริงและทุกอุปกรณ์เห็นพร้อมกัน แยกด้วยป้ายข้อมูลจำลอง ล้างได้ด้วยปุ่มเดียว</p></div>
${real ? '<div class="alert warn"><i class="fas fa-triangle-exclamation"></i> มีรายการจองจริงในระบบ ปุ่มจำลองถูกปิดเพื่อป้องกันข้อมูลปนกัน</div>' : ''}
<div class="card" style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" ${real ? 'disabled' : ''} onclick="simAct('seed')"><i class="fas fa-database"></i> โหลดข้อมูลตัวอย่าง (${S.rooms.length} ห้อง)</button>
<button class="btn" ${real ? 'disabled' : ''} onclick="simAct('step')"><i class="fas fa-forward-step"></i> เกิดเหตุการณ์ 1 ครั้ง</button>
<button class="btn ${auto ? 'danger' : ''}" ${real ? 'disabled' : ''} onclick="simAct('auto')"><i class="fas fa-${auto ? 'stop' : 'play'}"></i> ${auto ? 'หยุด' : 'เล่นอัตโนมัติ'} (ทุก 3 วินาที)</button>
<button class="btn danger ghost" ${real ? 'disabled' : ''} onclick="if(confirm('ล้างข้อมูลจำลองและรีเซ็ตห้องเป็นว่างทั้งหมด?'))simAct('clear')"><i class="fas fa-trash"></i> ล้างข้อมูลจำลอง</button></div>
<p class="muted small mt">ทดสอบฝั่งคนไข้: เปิดหน้าแรกในอีกแท็บแล้วจอง (ถ้าจองจริงระหว่างจำลอง ปุ่มจำลองจะถูกปิดจนกว่าจะล้างข้อมูล)</p>`
}
async function users() {
  const { data } = await sb.from('profiles').select('username,name,role').order('role');
  $('#app').querySelector('main').innerHTML = `<div class="page-head"><h2>บัญชีผู้ใช้</h2><p class="muted">แสดงอย่างเดียว เพิ่มหรือเปลี่ยนรหัสผ่านที่ Supabase → Authentication → Users แล้วเพิ่มแถวใน profiles</p></div>
<div class="card table-card"><div class="table-wrap"><table class="table"><thead><tr><th>ชื่อผู้ใช้</th><th>ชื่อ</th><th>บทบาท</th></tr></thead><tbody>${(data || []).map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.name)}</td><td>${esc(ROLES[u.role])}</td></tr>`).join('')}</tbody></table></div></div>`;
}
function qr() {
  setTimeout(() => { const el = $('#qr'); if (el && window.QRCode) { el.innerHTML = ''; new QRCode(el, { text: location.origin + location.pathname, width: 240, height: 240 }) } }, 0);
  return `<div class="qrbox"><h2>QR สำหรับคนไข้และญาติ</h2><div id="qr"></div><p class="muted">${esc(location.origin + location.pathname)}</p><button class="btn primary noprint" onclick="print()"><i class="fas fa-print"></i> พิมพ์</button></div>`
}

const SURVEY_Q = ['ความสวยงามและสบายตาในการใช้งาน','ความสะดวกในการเข้าถึงระบบ','ขั้นตอนสั้น กระชับ ไม่ซับซ้อน','ความเร็วในการโหลดหน้าและประมวลผล','ความสะดวกบนโทรศัพท์มือถือ/แท็บเล็ต','ความง่ายในการเข้าใจข้อมูลห้องและรายละเอียด'];
function survey() {
  return `<div class="narrow"><div class="page-head"><h2>แบบสำรวจความพึงพอใจ</h2></div><form class="card" onsubmit="return submitSurvey(event)">
<p class="muted">แบบสอบถามนี้ใช้รวบรวมความคิดเห็นของผู้ใช้ระบบจองห้องพิเศษออนไลน์ เพื่อนำไปปรับปรุงให้ใช้งานสะดวกและรวดเร็วขึ้น</p>
<div class="field"><label>ประเภทผู้ใช้งาน <span style="color:var(--red)">*</span></label>${['บุคลากรภายใน','บุคคลทั่วไป','นักศึกษา/นักเรียน','อื่น ๆ'].map(x => `<label class="opt"><input type="radio" name="ut" value="${x}" required> ${x}</label>`).join('')}</div>
<p><b>ให้คะแนนแต่ละข้อ</b> <span class="muted small">1 = น้อยที่สุด, 5 = มากที่สุด</span></p>
<div class="rate-scroll"><table class="rate"><tr><th></th>${[1, 2, 3, 4, 5].map(i => `<th>${i}</th>`).join('')}</tr>
${SURVEY_Q.map((q, i) => `<tr><td>${q}</td>${[1, 2, 3, 4, 5].map(v => `<td><input type="radio" name="q${i}" value="${v}" required aria-label="${q} ${v}"></td>`).join('')}</tr>`).join('')}</table></div>
<div class="field" style="margin-top:12px"><label>คำแนะนำอื่น ๆ</label><textarea name="comment" rows="3" maxlength="1000"></textarea></div>
<button class="btn primary" type="submit"><i class="fas fa-paper-plane"></i> ส่งแบบสำรวจ</button></form></div>`
}
async function submitSurvey(e) {
  e.preventDefault(); const f = new FormData(e.target), btn = e.target.querySelector('button[type=submit]'); btn.disabled = true;
  const r = SURVEY_Q.map((_, i) => +f.get('q' + i));
  const { error } = await sb.rpc('submit_survey', { p_user_type: f.get('ut'), p_ratings: r, p_comment: f.get('comment') || '' });
  btn.disabled = false; if (error) { toast('ส่งไม่สำเร็จ ลองใหม่อีกครั้ง', 'error'); return false }
  e.target.reset(); toast('ขอบคุณสำหรับความคิดเห็น'); location.hash = '#/'; return false
}
function roomtypes() {
  return `<div class="page-head"><h2>จัดการห้องและรูปภาพ</h2></div><p class="muted">แนบรูปและแก้ไขรายละเอียด/ราคาของแต่ละประเภทห้อง รูปจะแสดงในฟอร์มจองทันที</p>
<div style="display:grid;gap:12px">${roomList().map(t => `<form class="card" data-code="${esc(t.code)}" onsubmit="return saveRT(event)"><div style="display:flex;gap:14px;flex-wrap:wrap;align-items:flex-start">
${t.image_url ? `<img class="thumb" src="${esc(t.image_url)}" alt="">` : '<div class="thumb" style="display:grid;place-items:center;color:var(--brand)"><i class="fas fa-image fa-2x"></i></div>'}
<div style="flex:1;min-width:220px;display:grid;gap:8px"><input name="name" value="${esc(t.name)}" required aria-label="ชื่อห้อง"><input name="price" type="number" min="0" value="${t.price}" required aria-label="ราคาต่อคืน">
<textarea name="detail" rows="2" placeholder="รายละเอียดห้อง" aria-label="รายละเอียด">${esc(t.detail || '')}</textarea><input type="file" name="img" accept="image/*" aria-label="แนบรูป">
<button class="btn primary" type="submit">บันทึก</button></div></div></form>`).join('')}</div>`
}
async function saveRT(e) {
  e.preventDefault(); const form = e.target, f = new FormData(form), code = form.dataset.code, btn = form.querySelector('button'); btn.disabled = true;
  const row = { code, name: f.get('name'), price: +f.get('price'), detail: f.get('detail'), sort: ['shared', 'special', 'vip'].indexOf(code) + 1 };
  const file = f.get('img');
  if (file && file.size) {
    if (file.size > 5e6) { toast('รูปใหญ่เกิน 5 MB', 'error'); btn.disabled = false; return false }
    const path = `${code}-${Date.now()}.${(file.name.split('.').pop() || 'jpg').toLowerCase()}`;
    const up = await sb.storage.from('room-images').upload(path, file, { contentType: file.type });
    if (up.error) { toast('อัปโหลดรูปไม่สำเร็จ', 'error'); btn.disabled = false; return false }
    row.image_url = sb.storage.from('room-images').getPublicUrl(path).data.publicUrl;
  }
  const { error } = await sb.from('room_types').upsert(row);
  btn.disabled = false; if (error) { toast(errMsg(error), 'error'); return false }
  toast('บันทึกแล้ว'); await loadRT(); render(); return false
}
let SV = [];
function surveys() {
  sb.from('surveys').select('*').order('created_at', { ascending: false }).limit(300).then(r => { if (r.data && r.data.length !== SV.length) { SV = r.data; render() } });
  const m = SURVEY_Q.map((_, i) => avg(SV.map(x => x.ratings[i])));
  return `<div class="page-head"><h2>ผลแบบสำรวจความพึงพอใจ</h2></div><div class="card"><p><b>${SV.length}</b> ความคิดเห็น</p>
${SV.length ? SURVEY_Q.map((q, i) => `<div class="step"><span style="flex:1">${q}</span><b>${m[i].toFixed(2)}</b> / 5</div>`).join('') : '<p class="muted">ยังไม่มีผู้ตอบแบบสำรวจ</p>'}</div>
${SV.filter(x => x.comment).slice(0, 20).map(x => `<div class="card" style="margin-top:8px"><span class="muted small">${esc(x.user_type)} · ${fmtT(x.created_at)}</span><p>${esc(x.comment)}</p></div>`).join('')}`
}
const V = { survey, roomtypes, surveys, home, book, done, track, login, dash, rooms, queue, sim, users, qr };
function render() {
  if (!ready) { $('#app').innerHTML = '<div class="view"><div class="skeleton" style="height:200px"></div></div>'; return }
  let h = route();
  if (LIVE.includes(h) && !U) { location.hash = '#/login'; return }
  if (['sim', 'users', 'qr', 'roomtypes'].includes(h) && U.role !== 'admin') { location.hash = '#/dash'; return }
  if (!V[h]) h = 'home';
  const ae = document.activeElement; if (ae && ae.closest && ae.closest('form') && LIVE.includes(h)) return;
  const html = V[h]();
  if (typeof html !== 'string') { /* users() เติมเนื้อหาเอง */ $('#app').innerHTML = topbar(h) + '<main class="view"></main>'; html.then?.(() => { }); }
  else $('#app').innerHTML = topbar(h) + (h === 'home' ? '' : '<main class="view">') + html + (h === 'home' ? '' : '</main>') + foot2();
  if (h !== lastH) { window.scrollTo(0, 0); lastH = h }
}
addEventListener('hashchange', render);
loadRT();
init();

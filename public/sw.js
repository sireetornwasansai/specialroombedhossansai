/* Service worker: ทำให้ติดตั้งเป็นแอปได้ + เปิดหน้าเปล่าได้แม้ออฟไลน์
   ข้อมูลผู้ป่วย/Supabase ไม่ถูกแคชเด็ดขาด (ผ่านเครือข่ายเสมอ) */
const VER = 'sansai-pwa-v1'
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/images/logo-mark.png']
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VER).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())) })
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VER).map((k) => caches.delete(k)))).then(() => self.clients.claim())) })
self.addEventListener('message', (e) => { if (e.data === 'skipWaiting') self.skipWaiting() })
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return // Supabase/ภายนอก: ไม่แตะ
  if (req.mode === 'navigate') { // หน้าเว็บ: เครือข่ายก่อน ตกลงมาใช้แคชเมื่อออฟไลน์
    e.respondWith(fetch(req).then((r) => { const cp = r.clone(); caches.open(VER).then((c) => c.put('/', cp)); return r }).catch(() => caches.match('/')))
    return
  }
  if (/^\/(assets|fonts|images|icons)\//.test(url.pathname)) { // ไฟล์คงที่ (assets มี hash): แคชก่อน
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) { const cp = r.clone(); caches.open(VER).then((c) => c.put(req, cp)) } return r })))
  }
})

import * as React from 'react'
import QRCode from 'qrcode'
import { Copy, Printer, Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { toast } from '@/components/ui/toast'
import { PageHead } from '@/components/admin/common'
import { IMG } from '@/lib/constants'

export default function QrPage() {
  const url = location.origin + location.pathname + '#/book'
  const [src, setSrc] = React.useState('')
  React.useEffect(() => { QRCode.toDataURL(url, { width: 640, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#1e1b4b', light: '#ffffff' } }).then(setSrc) }, [url])
  return (<>
    <PageHead title="QR สำหรับผู้ป่วยและญาติ" sub="สแกนแล้วไปที่ส่วนจองห้องพิเศษบนหน้าแรกทันที พิมพ์ติดที่จุดบริการ/หอผู้ป่วยได้" />
    <Card className="mx-auto max-w-md p-8 text-center print:border-0 print:shadow-none">
      <img src={IMG.logo} alt="โรงพยาบาลสันทราย" className="mx-auto h-16 object-contain" />
      <h2 className="mt-3 text-lg font-semibold">จองห้องพิเศษออนไลน์</h2><p className="text-sm text-muted-foreground">สแกนเพื่อจองห้อง · ติดตามสถานะคิว · ประเมินความพึงพอใจ</p>
      {src ? <img src={src} alt="QR code ลิงก์จองห้องพิเศษ" className="mx-auto my-4 h-64 w-64 rounded-xl border p-2" /> : <div className="mx-auto my-4 h-64 w-64 animate-pulse rounded-xl bg-muted" />}
      <p className="break-all text-xs text-muted-foreground">{url}</p>
      <div className="no-print mt-4 flex flex-wrap justify-center gap-2">
        <Button onClick={() => print()}><Printer className="h-4 w-4" /> พิมพ์</Button>
        <Button variant="outline" onClick={() => { const a = document.createElement('a'); a.href = src; a.download = 'sansai-special-room-qr.png'; a.click() }} disabled={!src}><Download className="h-4 w-4" /> ดาวน์โหลด PNG</Button>
        <Button variant="outline" onClick={() => navigator.clipboard.writeText(url).then(() => toast('คัดลอกลิงก์แล้ว'))}><Copy className="h-4 w-4" /> คัดลอกลิงก์</Button></div>
    </Card></>)
}

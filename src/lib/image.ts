/** ย่อรูปก่อนอัปโหลด (ด้านยาวสุด 1280px, JPEG) เพื่อประหยัดพื้นที่และโหลดเร็ว — ถ้าย่อไม่ได้ใช้ไฟล์เดิม */
export async function shrinkImage(file: File, max = 1280, quality = 0.82): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.()
    const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', quality))
    return blob && blob.size < file.size ? blob : file
  } catch { return file }
}

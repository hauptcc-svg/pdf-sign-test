import { PDFDocument } from 'pdf-lib'
import { supabaseAdmin } from '@/lib/supabase'

export interface SignField {
  id: string
  page: number
  type: 'signature' | 'initials'
  x: number
  y: number
  w: number
  h: number
  label: string
  required: boolean
}

function base64ToBytes(dataUrl: string): Uint8Array {
  const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

export async function embedSignatures(
  session: { token: string; file_url: string; sign_fields: SignField[] },
  fieldValues: Record<string, string>
): Promise<string> {
  const pdfBytes = await fetch(session.file_url).then(r => r.arrayBuffer())
  const pdfDoc = await PDFDocument.load(pdfBytes)

  for (const field of session.sign_fields) {
    const imgData = fieldValues[field.id]
    if (!imgData) continue
    const pngBytes = base64ToBytes(imgData)
    const img = await pdfDoc.embedPng(pngBytes)
    const page = pdfDoc.getPage(field.page - 1)
    const { width: pw, height: ph } = page.getSize()
    page.drawImage(img, {
      x: field.x * pw,
      y: ph - (field.y + field.h) * ph, // PDF origin is bottom-left
      width: field.w * pw,
      height: field.h * ph,
    })
  }

  const signedBytes = await pdfDoc.save()
  const path = `signed/${session.token}.pdf`
  const sb = supabaseAdmin()
  await sb.storage.from('sign-docs').upload(path, signedBytes, {
    contentType: 'application/pdf',
    upsert: true,
  })
  const { data } = sb.storage.from('sign-docs').getPublicUrl(path)
  return data.publicUrl
}

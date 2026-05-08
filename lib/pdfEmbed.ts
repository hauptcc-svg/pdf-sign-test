import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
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

async function appendCertificatePage(
  pdfDoc: PDFDocument,
  info: {
    title: string
    token: string
    signerName: string
    signedAt: string
    ipAddress: string
  }
) {
  const page = pdfDoc.addPage([595.28, 841.89]) // A4
  const { width, height } = page.getSize()

  const regular = await pdfDoc.embedFont(StandardFonts.Helvetica)
  const bold = await pdfDoc.embedFont(StandardFonts.HelveticaBold)

  const margin = 60
  const colMid = margin + (width - margin * 2) / 2
  const black = rgb(0, 0, 0)
  const dark = rgb(0.25, 0.25, 0.25)
  const muted = rgb(0.5, 0.5, 0.5)
  const rule = rgb(0.82, 0.82, 0.82)

  const drawRule = (y: number, thickness = 0.5) =>
    page.drawLine({ start: { x: margin, y }, end: { x: width - margin, y }, thickness, color: rule })

  const drawLabel = (text: string, x: number, y: number) =>
    page.drawText(text, { x, y, size: 8, font: bold, color: muted })

  let y = height - margin

  // Top rule
  drawRule(y, 1)
  y -= 32

  // Title
  page.drawText('SIGNATURE CERTIFICATE', { x: margin, y, size: 16, font: bold, color: black })
  y -= 10
  drawRule(y)
  y -= 28

  // Document
  drawLabel('DOCUMENT', margin, y)
  y -= 15
  page.drawText(info.title, { x: margin, y, size: 12, font: regular, color: black })
  y -= 22

  // Reference
  drawLabel('REFERENCE', margin, y)
  y -= 14
  page.drawText(info.token, { x: margin, y, size: 9, font: regular, color: dark })
  y -= 28

  drawRule(y)
  y -= 28

  // Signed by
  drawLabel('SIGNED BY', margin, y)
  y -= 17
  page.drawText(info.signerName, { x: margin, y, size: 15, font: bold, color: black })
  y -= 28

  // Date + IP — two column
  drawLabel('DATE & TIME (UTC)', margin, y)
  drawLabel('IP ADDRESS', colMid, y)
  y -= 15

  const d = new Date(info.signedAt)
  const dateStr = d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
  page.drawText(dateStr, { x: margin, y, size: 11, font: regular, color: black })
  page.drawText(info.ipAddress || 'unknown', { x: colMid, y, size: 11, font: regular, color: black })
  y -= 32

  drawRule(y)
  y -= 22

  // Legal text
  const legal = [
    'This document was electronically signed using an e-signature process. The signer\'s name,',
    'IP address, and timestamp above constitute an audit trail supporting legal validity under',
    'the Electronic Communications and Transactions Act 25 of 2002 (South Africa).',
  ]
  for (const line of legal) {
    page.drawText(line, { x: margin, y, size: 8, font: regular, color: muted })
    y -= 13
  }

  y -= 8
  drawRule(y, 1)
}

export async function embedSignatures(
  session: {
    token: string
    title: string
    file_url: string
    sign_fields: SignField[]
    signer_name: string
    signed_at: string
    ip_address: string
  },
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
      y: ph - (field.y + field.h) * ph,
      width: field.w * pw,
      height: field.h * ph,
    })
  }

  await appendCertificatePage(pdfDoc, {
    title: session.title,
    token: session.token,
    signerName: session.signer_name,
    signedAt: session.signed_at,
    ipAddress: session.ip_address,
  })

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

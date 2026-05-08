import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { embedSignatures, SignField } from '@/lib/pdfEmbed'

type RouteContext = { params: Promise<{ token: string }> }

export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { token } = await params
  const sb = supabaseAdmin()

  const { data, error } = await sb
    .from('sign_sessions')
    .select('token, title, file_url, page_count, status, signer_name, signed_at, initials_data, signature_data, ip_address, sign_fields, field_values, signed_pdf_url')
    .eq('token', token)
    .single()

  if (error || !data) {
    return NextResponse.json({ success: false, error: 'Session not found' }, { status: 404 })
  }

  return NextResponse.json({ success: true, data })
}

export async function POST(req: NextRequest, { params }: RouteContext) {
  const { token } = await params
  const sb = supabaseAdmin()

  const { data: session, error: fetchErr } = await sb
    .from('sign_sessions')
    .select('id, page_count, status, file_url, sign_fields, title')
    .eq('token', token)
    .single()

  if (fetchErr || !session) {
    return NextResponse.json({ success: false, error: 'Session not found' }, { status: 404 })
  }
  if (session.status === 'signed') {
    return NextResponse.json({ success: false, error: 'Already signed' }, { status: 409 })
  }

  const body = await req.json()
  const { signer_name, field_values } = body

  if (!signer_name?.trim()) {
    return NextResponse.json({ success: false, error: 'Signer name is required' }, { status: 400 })
  }
  if (!field_values || typeof field_values !== 'object') {
    return NextResponse.json({ success: false, error: 'field_values is required' }, { status: 400 })
  }

  const signFields: SignField[] = session.sign_fields || []
  const requiredFields = signFields.filter(f => f.required)
  const missingField = requiredFields.find(f => !field_values[f.id])
  if (missingField) {
    return NextResponse.json(
      { success: false, error: `Missing required field: ${missingField.label}` },
      { status: 400 }
    )
  }

  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'

  const signedAt = new Date().toISOString()

  const { error: updateErr } = await sb
    .from('sign_sessions')
    .update({
      status: 'signed',
      signer_name: signer_name.trim(),
      field_values,
      signed_at: signedAt,
      ip_address: ip,
    })
    .eq('token', token)

  if (updateErr) {
    console.error('Sign update error:', updateErr)
    return NextResponse.json({ success: false, error: 'Could not save signature' }, { status: 500 })
  }

  // Embed signatures into PDF (fire and await — small files are fast)
  let signedPdfUrl: string | null = null
  if (signFields.length > 0) {
    try {
      signedPdfUrl = await embedSignatures(
        {
          token,
          title: session.title || 'Document',
          file_url: session.file_url,
          sign_fields: signFields,
          signer_name: signer_name.trim(),
          signed_at: signedAt,
          ip_address: ip,
        },
        field_values
      )
      await sb.from('sign_sessions').update({ signed_pdf_url: signedPdfUrl }).eq('token', token)
    } catch (e) {
      console.error('PDF embed error:', e)
      // Non-fatal — signing still succeeded
    }
  }

  return NextResponse.json({ success: true, signed_pdf_url: signedPdfUrl })
}

export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { token } = await params
  const body = await req.json()
  const sb = supabaseAdmin()

  // Save sign_fields from setup editor
  if ('sign_fields' in body) {
    const { error } = await sb
      .from('sign_sessions')
      .update({ sign_fields: body.sign_fields })
      .eq('token', token)
    if (error) return NextResponse.json({ success: false, error: 'Could not save fields' }, { status: 500 })
    return NextResponse.json({ success: true })
  }

  // Update page_count after client renders
  const { page_count } = body
  if (!page_count || page_count < 1) {
    return NextResponse.json({ success: false, error: 'Invalid page count' }, { status: 400 })
  }
  const { error } = await sb
    .from('sign_sessions')
    .update({ page_count })
    .eq('token', token)
  if (error) return NextResponse.json({ success: false, error: 'Could not update page count' }, { status: 500 })
  return NextResponse.json({ success: true })
}

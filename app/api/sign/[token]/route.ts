import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

type RouteContext = { params: Promise<{ token: string }> }

export async function GET(_req: NextRequest, { params }: RouteContext) {
  const { token } = await params
  const sb = supabaseAdmin()

  const { data, error } = await sb
    .from('sign_sessions')
    .select('token, title, file_url, page_count, status, signer_name, signed_at, initials_data, signature_data, ip_address')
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

  // Fetch session
  const { data: session, error: fetchErr } = await sb
    .from('sign_sessions')
    .select('id, page_count, status')
    .eq('token', token)
    .single()

  if (fetchErr || !session) {
    return NextResponse.json({ success: false, error: 'Session not found' }, { status: 404 })
  }
  if (session.status === 'signed') {
    return NextResponse.json({ success: false, error: 'Already signed' }, { status: 409 })
  }

  const body = await req.json()
  const { signer_name, initials_data, signature_data } = body

  if (!signer_name?.trim()) {
    return NextResponse.json({ success: false, error: 'Signer name is required' }, { status: 400 })
  }
  if (!signature_data) {
    return NextResponse.json({ success: false, error: 'Signature is required' }, { status: 400 })
  }
  if (!Array.isArray(initials_data) || initials_data.length !== session.page_count) {
    return NextResponse.json(
      { success: false, error: `Initials required for all ${session.page_count} pages` },
      { status: 400 }
    )
  }

  // Get IP from forwarded headers
  const ip =
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    req.headers.get('x-real-ip') ||
    'unknown'

  const { error: updateErr } = await sb
    .from('sign_sessions')
    .update({
      status: 'signed',
      signer_name: signer_name.trim(),
      initials_data,
      signature_data,
      signed_at: new Date().toISOString(),
      ip_address: ip,
    })
    .eq('token', token)

  if (updateErr) {
    console.error('Sign update error:', updateErr)
    return NextResponse.json({ success: false, error: 'Could not save signature' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

// Update page_count after client renders the PDF
export async function PATCH(req: NextRequest, { params }: RouteContext) {
  const { token } = await params
  const { page_count } = await req.json()

  if (!page_count || page_count < 1) {
    return NextResponse.json({ success: false, error: 'Invalid page count' }, { status: 400 })
  }

  const sb = supabaseAdmin()
  const { error } = await sb
    .from('sign_sessions')
    .update({ page_count })
    .eq('token', token)

  if (error) {
    return NextResponse.json({ success: false, error: 'Could not update page count' }, { status: 500 })
  }

  return NextResponse.json({ success: true })
}

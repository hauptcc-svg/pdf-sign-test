import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  try {
    const { title, file_url } = await req.json()

    if (!file_url) {
      return NextResponse.json({ success: false, error: 'No file_url provided' }, { status: 400 })
    }

    const sb = supabaseAdmin()

    const { data: session, error: dbError } = await sb
      .from('sign_sessions')
      .insert({ title: title?.trim() || 'Document', file_url, page_count: 1 })
      .select('token')
      .single()

    if (dbError) {
      console.error('DB insert error:', dbError)
      return NextResponse.json({ success: false, error: 'Failed to create signing session' }, { status: 500 })
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://pdf-sign-test.vercel.app'
    return NextResponse.json({
      success: true,
      token: session.token,
      setup_url: `${appUrl}/sign/${session.token}/setup`,
      signing_url: `${appUrl}/sign/${session.token}`,
    })
  } catch (err) {
    console.error('Upload error:', err)
    return NextResponse.json({ success: false, error: 'Unexpected error' }, { status: 500 })
  }
}

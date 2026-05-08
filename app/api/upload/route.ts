import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

export async function POST(req: NextRequest) {
  try {
    const form = await req.formData()
    const file = form.get('file') as File | null
    const title = (form.get('title') as string | null)?.trim() || 'Document'

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 })
    }
    if (file.type !== 'application/pdf') {
      return NextResponse.json({ success: false, error: 'Only PDF files are supported' }, { status: 400 })
    }
    if (file.size > 20 * 1024 * 1024) {
      return NextResponse.json({ success: false, error: 'File too large — maximum 20 MB' }, { status: 400 })
    }

    const sb = supabaseAdmin()

    // Upload to Supabase Storage
    const fileId = crypto.randomUUID()
    const storagePath = `uploads/${fileId}.pdf`
    const bytes = await file.arrayBuffer()

    const { error: uploadError } = await sb.storage
      .from('sign-docs')
      .upload(storagePath, bytes, { contentType: 'application/pdf', upsert: false })

    if (uploadError) {
      console.error('Storage upload error:', uploadError)
      return NextResponse.json({ success: false, error: 'Failed to upload file' }, { status: 500 })
    }

    const { data: urlData } = sb.storage.from('sign-docs').getPublicUrl(storagePath)
    const fileUrl = urlData.publicUrl

    // Insert sign_sessions row with page_count = 1 (client will update after rendering)
    const { data: session, error: dbError } = await sb
      .from('sign_sessions')
      .insert({ title, file_url: fileUrl, page_count: 1 })
      .select('token')
      .single()

    if (dbError) {
      console.error('DB insert error:', dbError)
      return NextResponse.json({ success: false, error: 'Failed to create signing session' }, { status: 500 })
    }

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    return NextResponse.json({
      success: true,
      token: session.token,
      signing_url: `${appUrl}/sign/${session.token}`,
    })
  } catch (err) {
    console.error('Upload error:', err)
    return NextResponse.json({ success: false, error: 'Unexpected error' }, { status: 500 })
  }
}

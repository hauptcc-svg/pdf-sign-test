import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Browser / client components
export const supabase = createClient(url, anon)

// Server-only (API routes) — bypasses RLS
export function supabaseAdmin() {
  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  })
}

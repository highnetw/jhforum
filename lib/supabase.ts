// Server-only Supabase client. Never import this from a 'use client' file:
// it uses the service role key, which bypasses RLS.

import { createClient, SupabaseClient } from '@supabase/supabase-js'

export const PHOTO_BUCKET = 'jhf-photos'

let client: SupabaseClient | null = null

// Created lazily so a build without env vars does not fail at import time.
export function getSupabaseAdmin(): SupabaseClient {
  if (typeof window !== 'undefined') {
    throw new Error('lib/supabase must not be used in the browser')
  }
  if (client) return client
  const url = process.env.SUPABASE_URL
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set')
  }
  client = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
  return client
}

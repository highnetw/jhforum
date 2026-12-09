import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getSupabaseAdmin } from '@/lib/supabase'

// Returns every jhf_ table as one JSON document for the admin backup download.
export async function GET(request: NextRequest) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const supabase = getSupabaseAdmin()
  const results = await Promise.all([
    supabase.from('jhf_members').select('*').order('created_at'),
    supabase.from('jhf_venues').select('*').order('created_at'),
    supabase.from('jhf_meetings').select('*').order('meeting_date'),
    supabase.from('jhf_meeting_attendance').select('*'),
    supabase.from('jhf_photos').select('*'),
    supabase.from('jhf_moments').select('*').order('created_at'),
  ])

  const failed = results.find(r => r.error)
  if (failed?.error) return NextResponse.json({ error: failed.error.message }, { status: 500 })

  const [members, venues, meetings, attendance, photos, moments] = results.map(r => r.data ?? [])

  return NextResponse.json({
    backup_date: new Date().toISOString(),
    app: 'JH Forum',
    version: '1.0',
    data: {
      jhf_members: members,
      jhf_venues: venues,
      jhf_meetings: meetings,
      jhf_meeting_attendance: attendance,
      jhf_photos: photos,
      jhf_moments: moments,
    },
    summary: {
      members: members.length,
      venues: venues.length,
      meetings: meetings.length,
      attendance: attendance.length,
      photos: photos.length,
      moments: moments.length,
    },
  })
}

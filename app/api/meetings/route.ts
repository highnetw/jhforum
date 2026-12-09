import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getSupabaseAdmin, PHOTO_BUCKET } from '@/lib/supabase'
import { parseMeetingInput } from '@/lib/meeting-input'

const SIGNED_URL_TTL = 60 * 60 // seconds

type PhotoRow = { type: string; storage_path: string; order_index: number }

export async function GET(request: NextRequest) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const supabase = getSupabaseAdmin()
  const { data, error } = await supabase
    .from('jhf_meetings')
    .select(`
      *,
      jhf_venues!jhf_meetings_venue_id_fkey ( name, address, cuisine ),
      second_venue:jhf_venues!jhf_meetings_second_venue_id_fkey ( name, address, cuisine ),
      jhf_meeting_attendance ( jhf_members ( id, name ) ),
      jhf_photos ( type, storage_path, order_index ),
      jhf_moments ( content, member_id, jhf_members ( name ) )
    `)
    .order('meeting_date', { ascending: false })
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Attach short-lived signed URLs so photos work from a private bucket.
  const paths = data.flatMap(m => (m.jhf_photos as PhotoRow[] | null)?.map(p => p.storage_path) ?? [])
  const urlByPath = new Map<string, string>()
  if (paths.length > 0) {
    const { data: signed } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL)
    signed?.forEach(s => {
      if (s.path && s.signedUrl) urlByPath.set(s.path, s.signedUrl)
    })
  }

  const meetings = data.map(m => ({
    ...m,
    jhf_photos: ((m.jhf_photos as PhotoRow[] | null) ?? []).map(p => ({ ...p, url: urlByPath.get(p.storage_path) ?? '' })),
  }))
  return NextResponse.json(meetings)
}

export async function POST(request: NextRequest) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const input = parseMeetingInput(await request.json().catch(() => null))
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 })

  const supabase = getSupabaseAdmin()

  const { data: venue1, error: venue1Error } = await supabase
    .from('jhf_venues')
    .insert(input.venue)
    .select('id')
    .single()
  if (venue1Error) return NextResponse.json({ error: venue1Error.message }, { status: 500 })

  let venue2Id: string | null = null
  if (input.second_venue) {
    const { data: venue2, error: venue2Error } = await supabase
      .from('jhf_venues')
      .insert(input.second_venue)
      .select('id')
      .single()
    if (venue2Error) return NextResponse.json({ error: venue2Error.message }, { status: 500 })
    venue2Id = venue2.id
  }

  const { data: meeting, error: meetingError } = await supabase
    .from('jhf_meetings')
    .insert({
      meeting_date: input.meeting_date,
      venue_id: venue1.id,
      second_venue_id: venue2Id,
      food_name: input.food_name,
      food_review: input.food_review,
      total_cost: input.total_cost,
    })
    .select('id')
    .single()
  if (meetingError) return NextResponse.json({ error: meetingError.message }, { status: 500 })

  if (input.attendees.length > 0) {
    const { error } = await supabase
      .from('jhf_meeting_attendance')
      .insert(input.attendees.map(member_id => ({ meeting_id: meeting.id, member_id })))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  if (input.moments.length > 0) {
    const { error } = await supabase
      .from('jhf_moments')
      .insert(input.moments.map(m => ({ ...m, meeting_id: meeting.id })))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ id: meeting.id })
}

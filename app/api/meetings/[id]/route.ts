import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getSupabaseAdmin, PHOTO_BUCKET } from '@/lib/supabase'
import { parseMeetingInput } from '@/lib/meeting-input'

type Params = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Params) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const { id } = await params
  const input = parseMeetingInput(await request.json().catch(() => null))
  if (typeof input === 'string') return NextResponse.json({ error: input }, { status: 400 })

  const supabase = getSupabaseAdmin()

  const { data: existing, error: fetchError } = await supabase
    .from('jhf_meetings')
    .select('id, venue_id, second_venue_id, jhf_venues!jhf_meetings_venue_id_fkey ( name )')
    .eq('id', id)
    .maybeSingle()
  if (fetchError) return NextResponse.json({ error: fetchError.message }, { status: 500 })
  if (!existing) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

  // First venue: a new name creates a new venue row, the same name updates the existing one.
  const existingVenue = existing.jhf_venues as unknown as { name: string } | null
  let venue1Id: string | null = existing.venue_id
  if (!existing.venue_id || existingVenue?.name !== input.venue.name) {
    const { data: venue1, error } = await supabase.from('jhf_venues').insert(input.venue).select('id').single()
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    venue1Id = venue1.id
  } else {
    const { error } = await supabase.from('jhf_venues').update(input.venue).eq('id', existing.venue_id)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  // Second venue: keep the existing link when the name is left empty.
  let venue2Id: string | null = existing.second_venue_id
  if (input.second_venue) {
    if (!existing.second_venue_id) {
      const { data: venue2, error } = await supabase.from('jhf_venues').insert(input.second_venue).select('id').single()
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
      venue2Id = venue2.id
    } else {
      const { error } = await supabase.from('jhf_venues').update(input.second_venue).eq('id', existing.second_venue_id)
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }
  }

  const { error: updateError } = await supabase
    .from('jhf_meetings')
    .update({
      meeting_date: input.meeting_date,
      venue_id: venue1Id,
      second_venue_id: venue2Id,
      food_name: input.food_name,
      food_review: input.food_review,
      total_cost: input.total_cost,
    })
    .eq('id', id)
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 })

  // Attendance and moments are replaced wholesale.
  const { error: attDeleteError } = await supabase.from('jhf_meeting_attendance').delete().eq('meeting_id', id)
  if (attDeleteError) return NextResponse.json({ error: attDeleteError.message }, { status: 500 })
  if (input.attendees.length > 0) {
    const { error } = await supabase
      .from('jhf_meeting_attendance')
      .insert(input.attendees.map(member_id => ({ meeting_id: id, member_id })))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  const { error: momDeleteError } = await supabase.from('jhf_moments').delete().eq('meeting_id', id)
  if (momDeleteError) return NextResponse.json({ error: momDeleteError.message }, { status: 500 })
  if (input.moments.length > 0) {
    const { error } = await supabase.from('jhf_moments').insert(input.moments.map(m => ({ ...m, meeting_id: id })))
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ id })
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const { id } = await params
  const supabase = getSupabaseAdmin()

  // Collect photo files first so they can be removed from storage after the row is gone.
  const { data: photos } = await supabase.from('jhf_photos').select('storage_path').eq('meeting_id', id)

  const { error } = await supabase.from('jhf_meetings').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const paths = (photos ?? []).map(p => p.storage_path)
  if (paths.length > 0) await supabase.storage.from(PHOTO_BUCKET).remove(paths)

  return NextResponse.json({ ok: true })
}

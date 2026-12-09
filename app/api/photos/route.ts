import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { getSupabaseAdmin, PHOTO_BUCKET } from '@/lib/supabase'

const PHOTO_TYPES = ['food', 'restaurant', 'people']
const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20 MB (hosting limits may be lower)

// Uploads one photo (multipart/form-data: meetingId, type, orderIndex, file).
export async function POST(request: NextRequest) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const form = await request.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Expected multipart form data' }, { status: 400 })

  const meetingId = form.get('meetingId')
  const type = form.get('type')
  const orderIndex = Number(form.get('orderIndex') ?? 0)
  const file = form.get('file')

  if (typeof meetingId !== 'string' || !meetingId) {
    return NextResponse.json({ error: 'meetingId is required' }, { status: 400 })
  }
  if (typeof type !== 'string' || !PHOTO_TYPES.includes(type)) {
    return NextResponse.json({ error: 'Invalid photo type' }, { status: 400 })
  }
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: 'File is required' }, { status: 400 })
  }
  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'Only image files are allowed' }, { status: 400 })
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: 'File is too large (max 20 MB)' }, { status: 413 })
  }

  const supabase = getSupabaseAdmin()

  const { data: meeting } = await supabase.from('jhf_meetings').select('id').eq('id', meetingId).maybeSingle()
  if (!meeting) return NextResponse.json({ error: 'Meeting not found' }, { status: 404 })

  // The path is built on the server; a unique suffix keeps uploads from colliding.
  const rawExt = file.name.split('.').pop()?.toLowerCase() ?? ''
  const ext = /^[a-z0-9]{1,5}$/.test(rawExt) ? rawExt : 'jpg'
  const path = `${meetingId}/${type}_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.${ext}`

  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, file, { contentType: file.type })
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const { error: insertError } = await supabase.from('jhf_photos').insert({
    meeting_id: meetingId,
    type,
    storage_path: path,
    order_index: Number.isInteger(orderIndex) ? orderIndex : 0,
  })
  if (insertError) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path])
    return NextResponse.json({ error: insertError.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true, storage_path: path })
}

// Deletes one photo (JSON body: { storagePath }). Only paths recorded in jhf_photos can be deleted.
export async function DELETE(request: NextRequest) {
  const denied = await requireAuth(request)
  if (denied) return denied

  const body = await request.json().catch(() => null)
  const storagePath = typeof body?.storagePath === 'string' ? body.storagePath : ''
  if (!storagePath) return NextResponse.json({ error: 'storagePath is required' }, { status: 400 })

  const supabase = getSupabaseAdmin()

  const { data: photo } = await supabase
    .from('jhf_photos')
    .select('storage_path')
    .eq('storage_path', storagePath)
    .limit(1)
    .maybeSingle()
  if (!photo) return NextResponse.json({ error: 'Photo not found' }, { status: 404 })

  const { error: removeError } = await supabase.storage.from(PHOTO_BUCKET).remove([storagePath])
  if (removeError) return NextResponse.json({ error: removeError.message }, { status: 500 })

  const { error: deleteError } = await supabase.from('jhf_photos').delete().eq('storage_path', storagePath)
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}

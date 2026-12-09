// Parses and validates the meeting payload sent by the meeting form.

export type VenueInput = { name: string; address: string; cuisine: string }

export type MeetingInput = {
  meeting_date: string
  food_name: string
  food_review: string
  total_cost: number | null
  venue: VenueInput
  second_venue: VenueInput | null
  attendees: string[]
  moments: { member_id: string; content: string }[]
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function parseVenue(value: unknown): VenueInput | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  const name = str(v.name).trim()
  if (!name) return null
  return { name, address: str(v.address), cuisine: str(v.cuisine) }
}

export function parseMeetingInput(body: unknown): MeetingInput | string {
  if (!body || typeof body !== 'object') return 'Invalid request body'
  const b = body as Record<string, unknown>

  const meeting_date = str(b.meeting_date)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(meeting_date)) return 'A valid meeting date is required'

  const venue = parseVenue(b.venue)
  if (!venue) return 'The first venue name is required'

  let total_cost: number | null = null
  if (b.total_cost !== null && b.total_cost !== undefined && b.total_cost !== '') {
    total_cost = Number(b.total_cost)
    if (!Number.isFinite(total_cost)) return 'Total cost must be a number'
    total_cost = Math.trunc(total_cost)
  }

  const attendees = Array.isArray(b.attendees)
    ? b.attendees.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : []

  const moments = Array.isArray(b.moments)
    ? b.moments
        .map(m => ({ member_id: str(m?.member_id), content: str(m?.content).trim() }))
        .filter(m => m.member_id && m.content)
    : []

  return {
    meeting_date,
    food_name: str(b.food_name),
    food_review: str(b.food_review),
    total_cost,
    venue,
    second_venue: parseVenue(b.second_venue),
    attendees,
    moments,
  }
}

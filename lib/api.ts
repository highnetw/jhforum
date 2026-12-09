// Client-side helpers for calling the app's API routes.
// Photo resizing lives in lib/image.ts.

// Redirects to the login page (/) when the session is missing or expired.
// Errors carry a short, user-facing reason.
export async function apiFetch<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, init)
  } catch {
    throw new Error('Network error. Check your connection and try again.')
  }
  if (res.status === 401) {
    window.location.href = '/'
    throw new Error('Unauthorized')
  }
  // Platform errors (e.g. Vercel's 413) come back as plain text, not JSON
  const body = await res.json().catch(() => null)
  if (!res.ok) {
    if (typeof body?.error === 'string') throw new Error(body.error)
    if (res.status === 413) throw new Error('File is too large for the server (over 4.5 MB)')
    throw new Error(`Request failed (${res.status})`)
  }
  return body as T
}

export function jsonInit(method: string, data?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }
}

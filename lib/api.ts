// Client-side helpers for calling the app's API routes.

// Redirects to the login page (/) when the session is missing or expired.
export async function apiFetch<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init)
  if (res.status === 401) {
    window.location.href = '/'
    throw new Error('Unauthorized')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.error || `Request failed (${res.status})`)
  return body as T
}

export function jsonInit(method: string, data?: unknown): RequestInit {
  return {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  }
}

// Vercel rejects request bodies over 4.5 MB, so large photos are downscaled
// to JPEG before upload. Smaller files are sent untouched.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024

export async function shrinkImage(file: File): Promise<File> {
  if (file.size <= MAX_UPLOAD_BYTES) return file
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    return file // Unsupported format (e.g. HEIC on some browsers); let the server decide
  }

  const attempts = [
    { maxSide: 2560, quality: 0.85 },
    { maxSide: 2048, quality: 0.75 },
    { maxSide: 1600, quality: 0.7 },
  ]
  try {
    for (const { maxSide, quality } of attempts) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob && blob.size <= MAX_UPLOAD_BYTES) {
        const name = file.name.replace(/\.[^.]+$/, '') + '.jpg'
        return new File([blob], name, { type: 'image/jpeg' })
      }
    }
  } finally {
    bitmap.close()
  }
  return file
}

// Client-side photo resizing, run on every photo before upload.
// Keeps uploads well under Vercel's 4.5 MB request body limit.

export const MAX_SIDE = 1920 // px, longest edge
export const MAX_BYTES = 4 * 1024 * 1024
const QUALITIES = [0.8, 0.7, 0.6, 0.5, 0.4]

export class ImageResizeError extends Error {}

type Decoded = { source: CanvasImageSource; width: number; height: number; release: () => void }

// Both decoders apply the EXIF orientation, so the pixels come out upright.
// The re-encoded JPEG carries no EXIF, so it cannot be rotated a second time.
async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() }
    } catch {
      // Fall through to <img>, which some browsers decode more formats with (e.g. HEIC on Safari)
    }
  }

  const url = URL.createObjectURL(file)
  const img = new Image()
  try {
    img.src = url
    await img.decode()
  } catch {
    URL.revokeObjectURL(url)
    throw new ImageResizeError('Unsupported or damaged image (HEIC photos may need to be converted to JPEG)')
  }
  // naturalWidth/naturalHeight already reflect the EXIF orientation
  return { source: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) }
}

function toJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
}

// Returns a JPEG whose longest side is at most MAX_SIDE and whose size is at most MAX_BYTES.
// Throws ImageResizeError with a user-facing reason when that is not possible.
export async function resizeImage(file: File): Promise<File> {
  const image = await decode(file)
  const canvas = document.createElement('canvas')
  try {
    if (!image.width || !image.height) throw new ImageResizeError('Image has no pixels')

    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))

    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageResizeError('Browser could not prepare the image (out of memory?)')
    ctx.fillStyle = '#fff' // JPEG has no transparency; avoid black backgrounds for PNGs
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image.source, 0, 0, canvas.width, canvas.height)

    for (const quality of QUALITIES) {
      const blob = await toJpeg(canvas, quality)
      if (!blob) throw new ImageResizeError('Browser could not encode the image as JPEG')
      if (blob.size <= MAX_BYTES) {
        const name = file.name.replace(/\.[^.]*$/, '') + '.jpg'
        return new File([blob], name, { type: 'image/jpeg', lastModified: file.lastModified })
      }
    }
    throw new ImageResizeError('Still larger than 4 MB after compression')
  } finally {
    image.release()
    // Release the canvas backing store right away; matters on phones with many photos
    canvas.width = 0
    canvas.height = 0
  }
}

export function resizeErrorReason(error: unknown): string {
  if (error instanceof ImageResizeError) return error.message
  return 'Unexpected error while resizing'
}

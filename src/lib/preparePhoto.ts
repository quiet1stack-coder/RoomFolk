const MAX_SIDE = 2560
const JPEG_QUALITY = 0.88

// Redraws a photo as a new JPEG before upload. Only the picture itself is kept:
// hidden details such as GPS position, camera model and capture time are left
// behind. The photo's rotation is applied first, so it stays the right way up.
export async function preparePhoto(file: Blob): Promise<Blob> {
  let bitmap: ImageBitmap

  try {
    bitmap = await createImageBitmap(file, {
      imageOrientation: 'from-image',
    })
  } catch {
    throw new Error(
      'This photograph could not be read. Please try another one.'
    )
  }

  try {
    const scale = Math.min(
      1,
      MAX_SIDE / Math.max(bitmap.width, bitmap.height)
    )

    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))

    const context = canvas.getContext('2d')

    if (!context) {
      throw new Error('This browser could not prepare the photograph.')
    }

    // JPEG has no transparency, so see-through areas become white.
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)

    const photo = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY)
    )

    if (!photo) {
      throw new Error('This browser could not prepare the photograph.')
    }

    return photo
  } finally {
    bitmap.close()
  }
}

import { PlainError } from './errors'
import { preparePhoto } from './preparePhoto'
import { supabase } from './supabase'

const BUCKET = 'room-photos'

// Phone photos are often over 5 MB. They are made much smaller before upload.
const MAX_ORIGINAL_SIZE = 25 * 1024 * 1024

// Supabase refuses anything larger than this.
const MAX_UPLOAD_SIZE = 5 * 1024 * 1024

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

// Says why a chosen file can't be used, or null when it can.
export function photoProblem(file: File): string | null {
  if (!PHOTO_TYPES.includes(file.type)) {
    return 'Please use a JPG, PNG, or WebP photograph.'
  }

  if (file.size > MAX_ORIGINAL_SIZE) {
    return 'The photograph must be 25 MB or smaller.'
  }

  return null
}

// Uploads a photo under a new name and returns its path. A replacement never
// reuses the old name, so the room keeps working if a later step fails.
export async function uploadRoomPhoto(
  userId: string,
  file: File
): Promise<string> {
  // Remove hidden details, such as GPS position, before uploading.
  const photo = await preparePhoto(file)

  if (photo.size > MAX_UPLOAD_SIZE) {
    throw new PlainError(
      'This photograph is too detailed to upload. Please try another one.'
    )
  }

  const path = `${userId}/${crypto.randomUUID()}.jpg`

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, photo, {
      contentType: photo.type,
      upsert: false,
    })

  if (error) throw error

  return path
}

// Removes a photo that was uploaded for a change that was not saved.
export async function removeUnusedPhoto(path: string) {
  const { error } = await supabase.storage.from(BUCKET).remove([path])

  if (error) console.error('Unable to remove the photograph:', error)
}

// Removes the files of deleted rooms and replaced photos. The database keeps
// the list, so anything that fails here is tried again next time.
export async function removeOldPhotos() {
  try {
    const { data, error } = await supabase.rpc('my_old_photos')

    if (error) throw error

    const paths = data as string[]

    if (paths.length === 0) return

    const { error: removeError } = await supabase.storage
      .from(BUCKET)
      .remove(paths)

    if (removeError) throw removeError
  } catch (error) {
    console.error('Old photographs could not be removed yet:', error)
  }
}

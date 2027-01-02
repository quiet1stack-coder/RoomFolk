import { PlainError } from './errors'
import { preparePhoto } from './preparePhoto'
import type { ExtraPhoto } from './rooms'
import { supabase } from './supabase'

const BUCKET = 'room-photos'

// Phone photos are often over 5 MB. They are made much smaller before upload.
const MAX_ORIGINAL_SIZE = 25 * 1024 * 1024

// Supabase refuses anything larger than this.
const MAX_UPLOAD_SIZE = 5 * 1024 * 1024

export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export const MAX_ROOM_PHOTOS = 10

// The id is empty for a room's first photo, which is kept in the room itself.
export type RoomPhotoEntry = { id: string | null; path: string | null }

// Every photo of a room, in the order they are shown.
export function listPhotos(room: {
  photo_path: string | null
  room_photos: ExtraPhoto[]
}): RoomPhotoEntry[] {
  return [
    { id: null, path: room.photo_path },
    ...[...room.room_photos]
      .sort((a, b) => a.added_order - b.added_order)
      .map((photo) => ({ id: photo.id, path: photo.photo_path })),
  ]
}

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

// Makes a chosen file ready to upload, without hidden details such as GPS position.
export async function prepareRoomPhoto(file: File): Promise<Blob> {
  const problem = photoProblem(file)

  if (problem) throw new PlainError(problem)

  const photo = await preparePhoto(file)

  if (photo.size > MAX_UPLOAD_SIZE) {
    throw new PlainError(
      'This photograph is too detailed to upload. Please try another one.'
    )
  }

  return photo
}

// Uploads one photo under a new name and returns its path. A replacement never
// reuses the old name, so the room keeps working if a later step fails.
async function uploadRoomPhoto(userId: string, photo: Blob): Promise<string> {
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

// Uploads photos made by prepareRoomPhoto. If one fails, none are kept.
export async function uploadPreparedPhotos(
  userId: string,
  photos: Blob[],
  onProgress: (text: string) => void = () => {}
): Promise<string[]> {
  const paths: string[] = []

  try {
    for (const photo of photos) {
      if (photos.length > 1) {
        onProgress(
          `Uploading photograph ${paths.length + 1} of ${photos.length}...`
        )
      }

      paths.push(await uploadRoomPhoto(userId, photo))
    }

    return paths
  } catch (error) {
    await removeUnusedPhotos(paths)
    throw error
  }
}

// Prepares and uploads chosen files.
export async function uploadRoomPhotos(
  userId: string,
  files: File[],
  onProgress?: (text: string) => void
): Promise<string[]> {
  const photos: Blob[] = []

  for (const file of files) photos.push(await prepareRoomPhoto(file))

  return uploadPreparedPhotos(userId, photos, onProgress)
}

// Saves uploaded photos as a room's extra photos.
export async function addExtraPhotos(roomId: string, paths: string[]) {
  if (paths.length === 0) return

  const { error } = await supabase
    .from('room_photos')
    .insert(paths.map((path) => ({ room_id: roomId, photo_path: path })))

  if (!error) return

  // A dropped connection can lose the reply after the photos were saved, so
  // look before removing the files.
  const { data: saved, error: checkError } = await supabase
    .from('room_photos')
    .select('id')
    .in('photo_path', paths)

  if (saved?.length === paths.length) return
  if (!checkError) await removeUnusedPhotos(paths)

  throw error
}

// Removes photos that were uploaded for a change that was not saved.
export async function removeUnusedPhotos(paths: string[]) {
  if (paths.length === 0) return

  const { error } = await supabase.storage.from(BUCKET).remove(paths)

  if (error) console.error('Unable to remove the photographs:', error)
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

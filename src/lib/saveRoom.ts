import { PlainError } from './errors'
import {
  listPhotos,
  removeOldPhotos,
  removeUnusedPhotos,
  uploadRoomPhoto,
} from './roomPhotos'
import type { ExtraPhoto, ProductTag } from './rooms'
import { signedInUserId } from './signedInUserId'
import { supabase } from './supabase'

export type DraftTag = {
  key: string
  x: number
  y: number
  name: string
  retailer: string
  productUrl: string
}

// A photo in the room form. Nothing changed here is saved until the form is.
export type Draft = {
  key: string
  // A photo the room already has, or a new one that still has to be uploaded.
  source: { path: string } | { photo: Blob; url: string }
  tags: DraftTag[]
  // The furniture tag whose form is open, if any.
  open: DraftTag | null
  message: string
}

export type RoomDraft = { title: string; category: string; photos: Draft[] }

type Progress = (text: string) => void

const ROOM_COLUMNS =
  'title, category, photo_path, room_photos(id, photo_path, added_order), ' +
  'product_tags(id, photo_id, x_pct, y_pct, name, retailer, product_url)'

type SavedRoom = {
  title: string
  category: string
  photo_path: string | null
  room_photos: ExtraPhoto[]
  product_tags: ProductTag[]
}

const pathsOf = (room: SavedRoom) => listPhotos(room).map(({ path }) => path)

// Loads one of your own rooms for editing, or null when it isn't there.
// paths: its photos as they are now, so the save can tell if they changed.
export async function loadRoomDraft(
  roomId: string
): Promise<{ draft: RoomDraft; paths: (string | null)[] } | null> {
  const { data, error } = await supabase
    .from('rooms')
    .select(ROOM_COLUMNS)
    .eq('id', roomId)
    .eq('owner_id', await signedInUserId())
    .maybeSingle()

  if (error) throw error
  if (!data) return null

  const room = data as unknown as SavedRoom

  const photos = listPhotos(room).flatMap(({ id, path }): Draft[] =>
    path
      ? [
          {
            key: crypto.randomUUID(),
            source: { path },
            tags: room.product_tags
              .filter((tag) => tag.photo_id === id)
              .sort((a, b) => a.name.localeCompare(b.name))
              .map((tag) => ({
                key: tag.id,
                x: tag.x_pct,
                y: tag.y_pct,
                name: tag.name,
                retailer: tag.retailer ?? '',
                productUrl: tag.product_url ?? '',
              })),
            open: null,
            message: '',
          },
        ]
      : []
  )

  return {
    draft: { title: room.title, category: room.category, photos },
    paths: pathsOf(room),
  }
}

// Uploads the new photos, then saves everything in one database step. If that
// fails, the uploaded files are removed again and nothing has changed.
async function save(
  photos: Draft[],
  onProgress: Progress,
  write: (paths: string[], tags: object[]) => PromiseLike<{ error: unknown }>,
  wasSaved: (paths: string[]) => Promise<boolean>
) {
  const userId = await signedInUserId()
  const total = photos.filter(({ source }) => 'photo' in source).length
  const uploaded: string[] = []
  const paths: string[] = []

  try {
    for (const { source } of photos) {
      if ('path' in source) {
        paths.push(source.path)
        continue
      }

      if (total > 1) {
        onProgress(`Uploading photo ${uploaded.length + 1} of ${total}...`)
      }

      const path = await uploadRoomPhoto(userId, source.photo)

      uploaded.push(path)
      paths.push(path)
    }
  } catch (error) {
    await removeUnusedPhotos(uploaded)
    throw error
  }

  onProgress('Saving your room...')

  const tags = photos.flatMap((photo, index) =>
    photo.tags.map((tag) => ({
      photo: index + 1,
      x_pct: tag.x,
      y_pct: tag.y,
      name: tag.name,
      retailer: tag.retailer || null,
      product_url: tag.productUrl || null,
    }))
  )

  const { error } = await write(paths, tags)

  if (!error) return

  // A dropped connection can lose the reply after the room was saved, so
  // check before removing its photos.
  let saved: boolean

  try {
    saved = await wasSaved(paths)
  } catch (checkError) {
    console.error('Unable to save or check the room:', error, checkError)
    throw new PlainError(
      'RoomFolk could not confirm that your room was saved. Look in My Rooms before you try again.'
    )
  }

  if (saved) return

  await removeUnusedPhotos(uploaded)
  throw error
}

export async function createRoom(
  { title, category, photos }: RoomDraft,
  publish: boolean,
  onProgress: Progress
) {
  await save(
    photos,
    onProgress,
    (photo_paths, tags) =>
      supabase.rpc('create_room', {
        title,
        category,
        photo_paths,
        tags,
        publish,
      }),
    async (paths) => {
      const { data, error } = await supabase
        .from('rooms')
        .select('id')
        .eq('photo_path', paths[0])
        .limit(1)

      if (error) throw error

      return data.length > 0
    }
  )
}

export async function updateRoom(
  roomId: string,
  previousPaths: (string | null)[],
  { title, category, photos }: RoomDraft,
  onProgress: Progress
) {
  await save(
    photos,
    onProgress,
    async (photo_paths, tags) => {
      const { error } = await supabase.rpc('update_room', {
        target_room_id: roomId,
        title,
        category,
        previous_paths: previousPaths,
        photo_paths,
        tags,
      })

      // Both codes are set in database/rooms/4-update-room.sql.
      if (error?.code === 'RF002') {
        return { error: new PlainError('This room is no longer there.') }
      }

      if (error?.code === 'RF003') {
        return {
          error: new PlainError(
            'This room’s photos were changed somewhere else, such as another tab. Choose Cancel, then edit it again.'
          ),
        }
      }

      return { error }
    },
    async (paths) => {
      const sent = JSON.stringify(paths)

      // With the same photos as before there is nothing to tell them apart by,
      // and no upload to lose, so saving again is safe.
      if (sent === JSON.stringify(previousPaths)) return false

      const { data, error } = await supabase
        .from('rooms')
        .select(ROOM_COLUMNS)
        .eq('id', roomId)
        .maybeSingle()

      if (error) throw error

      return (
        data !== null &&
        JSON.stringify(pathsOf(data as unknown as SavedRoom)) === sent
      )
    }
  )

  // Photos that were taken out can go now. This can finish later.
  void removeOldPhotos()
}

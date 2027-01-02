import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import {
  addExtraPhotos,
  listPhotos,
  MAX_ROOM_PHOTOS,
  PHOTO_TYPES,
  photoProblem,
  removeOldPhotos,
  removeUnusedPhotos,
  uploadRoomPhotos,
} from './lib/roomPhotos'
import type { RoomPhotoEntry } from './lib/roomPhotos'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import type { Room } from './MyRooms'
import RoomPhoto from './RoomPhoto'

type EditPhotosProps = {
  room: Room
  disabled: boolean
  onSaving: (saving: boolean) => void
  // Loads the room again after a change, whether or not it fully worked.
  onChanged: () => Promise<void>
  onNotice: (text: string) => void
  // The photo changed under existing furniture markers.
  onCheckMarkers: (photoId: string | null) => void
}

// Puts a new file in place of a photo. The old file is only removed once the
// room has the new one, so a failure never leaves the room without a photo.
async function replacePhoto(
  room: Room,
  photo: RoomPhotoEntry,
  file: File,
  hidden: boolean
) {
  const [path] = await uploadRoomPhotos(
    await signedInUserId(),
    [file],
    () => {}
  )

  const table = photo.id ? 'room_photos' : 'rooms'

  try {
    if (photo.id && hidden) {
      const { error } = await supabase
        .from('rooms')
        .update({ is_public: false })
        .eq('id', room.id)

      if (error) throw error
    }

    const { data, error } = await supabase
      .from(table)
      .update(
        photo.id || !hidden
          ? { photo_path: path }
          : { photo_path: path, is_public: false }
      )
      .eq('id', photo.id ?? room.id)
      .select('id')

    if (error) throw error

    if (data.length === 0) {
      throw new PlainError(
        'This photograph is no longer there. Choose Refresh Rooms.'
      )
    }
  } catch (error) {
    // A dropped connection can lose the reply after the change was saved, so
    // look before removing the new file.
    const { data: saved, error: checkError } = await supabase
      .from(table)
      .select('id')
      .eq('photo_path', path)

    if (!saved?.length) {
      if (!checkError) await removeUnusedPhotos([path])
      throw error
    }
  }
}

// All photos of one room: replace, remove or add.
export default function EditPhotos({
  room,
  disabled,
  onSaving,
  onChanged,
  onNotice,
  onCheckMarkers,
}: EditPhotosProps) {
  // Which photos have markers. Until this arrives, assume they all do.
  const [tagged, setTagged] = useState<Set<string | null> | null>(null)

  const photos = listPhotos(room)
  const spaces = MAX_ROOM_PHOTOS - photos.length

  useEffect(() => {
    let active = true

    void supabase
      .from('product_tags')
      .select('photo_id')
      .eq('room_id', room.id)
      .then(({ data }) => {
        if (active && data) setTagged(new Set(data.map((tag) => tag.photo_id)))
      })

    return () => {
      active = false
    }
  }, [room.id])

  // Runs one change, then shows the room as it now is. Returns what went wrong.
  async function change(
    failure: string,
    work: () => Promise<void>
  ): Promise<string> {
    onSaving(true)

    try {
      await work()
      return ''
    } catch (error) {
      return explain(failure, error)
    } finally {
      await onChanged()
      onSaving(false)

      // Files that are no longer used can go. This can finish later.
      void removeOldPhotos()
    }
  }

  async function replace(photo: RoomPhotoEntry, file: File) {
    const checkMarkers = tagged?.has(photo.id) ?? true

    const problem = await change(
      'This photograph could not be replaced.',
      () => replacePhoto(room, photo, file, checkMarkers)
    )

    if (!problem) {
      if (checkMarkers) onCheckMarkers(photo.id)
      else onNotice('Your new photograph was saved.')
      return ''
    }

    // For an extra photo, the room was made private before the photo changed.
    return checkMarkers && photo.id && room.is_public
      ? `${problem} If the room now says Private, choose Publish Room to show it again.`
      : problem
  }

  async function remove(photo: RoomPhotoEntry) {
    const problem = await change(
      'This photograph could not be removed.',
      async () => {
        const { error } = await supabase
          .from('room_photos')
          .delete()
          .eq('id', photo.id)

        if (error) throw error
      }
    )

    if (!problem) onNotice('The photograph was removed.')

    return problem
  }

  async function add(files: File[]) {
    const problem = await change(
      'Your photographs could not be added.',
      async () => {
        const paths = await uploadRoomPhotos(
          await signedInUserId(),
          files,
          onNotice
        )

        await addExtraPhotos(room.id, paths)
      }
    )

    onNotice(
      problem
        ? ''
        : `${
            files.length === 1 ? 'Your photograph was' : 'Your photographs were'
          } added. Choose Edit Furniture Tags to mark the furniture.`
    )

    return problem
  }

  return (
    <div className="rf-edit-room">
      {photos.map((photo, index) => (
        <PhotoItem
          key={photo.id ?? 'first'}
          photo={photo}
          name={`Photo ${index + 1}`}
          hasMarkers={tagged?.has(photo.id) ?? true}
          isPublished={room.is_public}
          disabled={disabled}
          onReplace={(file) => replace(photo, file)}
          onRemove={photo.id ? () => remove(photo) : undefined}
        />
      ))}

      {room.photo_path && spaces > 0 && (
        <AddPhotos
          // A new key empties the file box after photos are added.
          key={photos.length}
          spaces={spaces}
          disabled={disabled}
          onAdd={add}
        />
      )}
    </div>
  )
}

function PhotoItem({
  photo,
  name,
  hasMarkers,
  isPublished,
  disabled,
  onReplace,
  onRemove,
}: {
  photo: RoomPhotoEntry
  name: string
  hasMarkers: boolean
  isPublished: boolean
  disabled: boolean
  onReplace: (file: File) => Promise<string>
  onRemove?: () => Promise<string>
}) {
  const [replacement, setReplacement] =
    useState<{ file: File; url: string } | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState('')

  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (replacement) URL.revokeObjectURL(replacement.url)
    }
  }, [replacement])

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    // Lets the same file be chosen again later.
    event.target.value = ''

    if (!file) return

    const problem = photoProblem(file)

    setError(problem ?? '')
    setRemoving(false)
    setReplacement(problem ? null : { file, url: URL.createObjectURL(file) })
  }

  return (
    <section className="rf-edit-photo" aria-label={name}>
      <p>
        <strong>{name}</strong>
        {!photo.id && ' (people see this one first)'}
      </p>

      {replacement ? (
        <img src={replacement.url} alt={`New ${name.toLowerCase()}`} />
      ) : (
        <RoomPhoto path={photo.path} title={name} cropped />
      )}

      <input
        ref={input}
        type="file"
        hidden
        aria-label={`New file for ${name}`}
        accept={PHOTO_TYPES.join(',')}
        onChange={choose}
      />

      {replacement && hasMarkers && photo.path && (
        <p role="status">
          Your furniture tags will be kept, but their markers may not match the
          new photograph.{' '}
          {isPublished
            ? 'The room will become private so you can check them, and you can publish it again when they look right.'
            : 'You can check them straight after saving.'}
        </p>
      )}

      {removing && (
        <p role="status">
          Remove this photograph{hasMarkers && ' and its furniture tags'}? It
          can’t be undone.
        </p>
      )}

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      <div className="rf-dialog-buttons">
        {replacement && (
          <button
            type="button"
            className="rf-primary-button"
            onClick={async () => {
              const problem = await onReplace(replacement.file)
              setError(problem)
              if (!problem) setReplacement(null)
            }}
            disabled={disabled}
          >
            {disabled ? 'Saving...' : 'Save New Photo'}
          </button>
        )}

        {removing && (
          <button
            type="button"
            className="rf-danger-button"
            onClick={async () => setError((await onRemove?.()) ?? '')}
            disabled={disabled}
          >
            {disabled ? 'Removing...' : 'Remove permanently'}
          </button>
        )}

        {replacement || removing ? (
          <button
            type="button"
            className="rf-secondary-button"
            onClick={() => {
              setReplacement(null)
              setRemoving(false)
              setError('')
            }}
            disabled={disabled}
          >
            Cancel
          </button>
        ) : (
          <>
            <button
              type="button"
              className="rf-secondary-button"
              aria-label={`${photo.path ? 'Replace' : 'Add'} ${name}`}
              onClick={() => input.current?.click()}
              disabled={disabled}
            >
              {photo.path ? 'Replace' : 'Add Photo'}
            </button>

            {onRemove && (
              <button
                type="button"
                className="rf-secondary-button"
                aria-label={`Remove ${name}`}
                onClick={() => {
                  setError('')
                  setRemoving(true)
                }}
                disabled={disabled}
              >
                Remove
              </button>
            )}
          </>
        )}
      </div>
    </section>
  )
}

function AddPhotos({
  spaces,
  disabled,
  onAdd,
}: {
  spaces: number
  disabled: boolean
  onAdd: (files: File[]) => Promise<string>
}) {
  const [files, setFiles] = useState<File[]>([])
  const [error, setError] = useState('')

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const chosen = [...(event.target.files ?? [])]

    const problem =
      chosen.length > spaces
        ? `There is room for ${spaces} more. Please choose fewer photographs.`
        : chosen.map(photoProblem).find(Boolean)

    setError(problem ?? '')
    setFiles(problem ? [] : chosen)
  }

  return (
    <section className="rf-edit-photo" aria-label="Add photos">
      <label>
        <strong>Add photos</strong> (up to {spaces} more)
        <input
          type="file"
          multiple
          accept={PHOTO_TYPES.join(',')}
          onChange={choose}
          disabled={disabled}
        />
      </label>

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      {files.length > 0 && (
        <button
          type="button"
          className="rf-primary-button"
          onClick={async () => setError(await onAdd(files))}
          disabled={disabled}
        >
          {disabled
            ? 'Adding...'
            : `Add ${files.length} ${files.length === 1 ? 'Photo' : 'Photos'}`}
        </button>
      )}
    </section>
  )
}

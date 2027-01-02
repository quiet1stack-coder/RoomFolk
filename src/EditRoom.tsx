import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import { ROOM_CATEGORIES } from './lib/roomCategories'
import {
  PHOTO_TYPES,
  photoProblem,
  removeOldPhotos,
  removeUnusedPhoto,
  uploadRoomPhoto,
} from './lib/roomPhotos'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import type { Room } from './MyRooms'

type EditRoomProps = {
  room: Room
  onSaving: (saving: boolean) => void
  // checkMarkers: the photo changed under existing furniture markers.
  onSaved: (room: Room, checkMarkers: boolean) => void
  onCancel: () => void
}

const ROOM_COLUMNS =
  'id, owner_id, title, category, photo_path, is_public, created_at'

// Early rooms were saved as "living room", and the list has "Living Room".
function listedCategory(category: string): string {
  return (
    ROOM_CATEGORIES.find(
      (listed) => listed.toLowerCase() === category.toLowerCase()
    ) ?? category
  )
}

export default function EditRoom({
  room,
  onSaving,
  onSaved,
  onCancel,
}: EditRoomProps) {
  const [title, setTitle] = useState(room.title)
  const [category, setCategory] = useState(listedCategory(room.category))
  const [photo, setPhoto] = useState<{ file: File; url: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // Until the count arrives, assume there are markers to check.
  const [hasTags, setHasTags] = useState(true)

  const categories = ROOM_CATEGORIES.includes(category)
    ? ROOM_CATEGORIES
    : [category, ...ROOM_CATEGORIES]

  useEffect(() => {
    let active = true

    void supabase
      .from('product_tags')
      .select('id')
      .eq('room_id', room.id)
      .limit(1)
      .then(({ data }) => {
        if (active && data) setHasTags(data.length > 0)
      })

    return () => {
      active = false
    }
  }, [room.id])

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo.url)
    }
  }, [photo])

  function choosePhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    const problem = file ? photoProblem(file) : null

    setError(problem ?? '')

    if (!file || problem) {
      event.target.value = ''
      setPhoto(null)
      return
    }

    setPhoto({ file, url: URL.createObjectURL(file) })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanTitle = title.trim()

    if (cleanTitle.length < 3 || cleanTitle.length > 100) {
      setError('Room title must contain 3 to 100 characters.')
      return
    }

    setSaving(true)
    onSaving(true)
    setError('')

    const checkMarkers = photo !== null && hasTags
    let uploadedPath: string | null = null

    try {
      const changes: Partial<Room> = { title: cleanTitle, category }

      if (photo) {
        uploadedPath = await uploadRoomPhoto(
          await signedInUserId(),
          photo.file
        )
        changes.photo_path = uploadedPath

        // Markers keep their place on the photo, which may now be wrong, so
        // nobody else sees the room until its owner has checked them.
        if (checkMarkers) changes.is_public = false
      }

      const { data, error: saveError } = await supabase
        .from('rooms')
        .update(changes)
        .eq('id', room.id)
        .select(ROOM_COLUMNS)
        .maybeSingle()

      if (saveError) throw saveError

      if (!data) {
        throw new PlainError(
          'This room is no longer there. Choose Refresh Rooms.'
        )
      }

      // The room has its new photo, so the old one can go. This can finish later.
      if (uploadedPath) void removeOldPhotos()

      onSaved(data, checkMarkers)
    } catch (err) {
      const text = explain('Your changes could not be saved.', err)

      if (!uploadedPath) {
        setError(text)
        return
      }

      // A dropped connection can lose the reply after the change was saved, so
      // look before removing the new photograph.
      const { data: current, error: checkError } = await supabase
        .from('rooms')
        .select(ROOM_COLUMNS)
        .eq('id', room.id)
        .maybeSingle()

      if (current?.photo_path === uploadedPath) {
        void removeOldPhotos()
        onSaved(current, checkMarkers)
        return
      }

      if (checkError) {
        setError(
          `${text} Choose Refresh Rooms first, in case they were saved after all.`
        )
        return
      }

      await removeUnusedPhoto(uploadedPath)
      setError(text)
    } finally {
      setSaving(false)
      onSaving(false)
    }
  }

  const id = (field: string) => `edit-room-${field}-${room.id}`

  return (
    <form className="rf-edit-room" onSubmit={(event) => void save(event)}>
      <label htmlFor={id('title')}>Room title</label>

      <input
        id={id('title')}
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        minLength={3}
        maxLength={100}
        required
        disabled={saving}
      />

      <label htmlFor={id('category')}>Category</label>

      <select
        id={id('category')}
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        disabled={saving}
      >
        {categories.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      <label htmlFor={id('photo')}>
        {room.photo_path ? 'Replace the photograph (optional)' : 'Photograph'}
      </label>

      <input
        id={id('photo')}
        type="file"
        accept={PHOTO_TYPES.join(',')}
        onChange={choosePhoto}
        disabled={saving}
      />

      {photo && <img src={photo.url} alt="Your new photograph" />}

      {photo && hasTags && (
        <p role="status">
          Your furniture tags will be kept, but their markers may not match
          the new photograph.{' '}
          {room.is_public
            ? 'The room will become private so you can check them, and you can publish it again when they look right.'
            : 'You can check them straight after saving.'}
        </p>
      )}

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      <div className="rf-dialog-buttons">
        <button
          type="submit"
          className="rf-primary-button"
          disabled={saving}
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </button>

        <button
          type="button"
          className="rf-secondary-button"
          onClick={onCancel}
          disabled={saving}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

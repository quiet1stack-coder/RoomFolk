import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import DraftPhoto from './DraftPhoto'
import type { Draft } from './DraftPhoto'
import { explain, PlainError } from './lib/errors'
import { ROOM_CATEGORIES } from './lib/roomCategories'
import {
  MAX_ROOM_PHOTOS,
  PHOTO_TYPES,
  prepareRoomPhoto,
  removeUnusedPhotos,
  uploadPreparedPhotos,
} from './lib/roomPhotos'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'

type CreateRoomPostProps = {
  onRoomCreated: (text: string) => void
}

// Saves the room, its photos and its tags together, or nothing at all.
async function saveRoom(
  title: string,
  category: string,
  drafts: Draft[],
  publish: boolean,
  onProgress: (text: string) => void
) {
  const paths = await uploadPreparedPhotos(
    await signedInUserId(),
    drafts.map((draft) => draft.photo),
    onProgress
  )

  onProgress('Creating your room post...')

  const { error } = await supabase.rpc('create_room', {
    title,
    category,
    photo_paths: paths,
    tags: drafts.flatMap((draft, index) =>
      draft.tags.map((tag) => ({
        photo: index + 1,
        x_pct: tag.x,
        y_pct: tag.y,
        name: tag.name,
        retailer: tag.retailer || null,
        product_url: tag.productUrl || null,
      }))
    ),
    publish,
  })

  if (!error) return

  // A dropped connection can lose the reply after the room was saved, so
  // check before removing its photographs.
  const { data: saved, error: checkError } = await supabase
    .from('rooms')
    .select('id')
    .eq('photo_path', paths[0])
    .limit(1)

  if (saved?.length) return

  if (checkError) {
    console.error('Unable to create or check the room:', error, checkError)
    throw new PlainError(
      'RoomFolk could not confirm that your room was created. Look in My Rooms before you try again.'
    )
  }

  await removeUnusedPhotos(paths)
  throw error
}

export default function CreateRoomPost({
  onRoomCreated,
}: CreateRoomPostProps) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Living Room')
  const [drafts, setDrafts] = useState<Draft[]>([])
  const [publish, setPublish] = useState(false)
  const [message, setMessage] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [saving, setSaving] = useState(false)

  const fileInput = useRef<HTMLInputElement>(null)

  const busy = saving || preparing
  const spaces = MAX_ROOM_PHOTOS - drafts.length
  const hasPhotos = drafts.length > 0

  // Ask before closing or reloading the tab would lose chosen photos and tags.
  useEffect(() => {
    if (!hasPhotos) return

    const warn = (event: BeforeUnloadEvent) => event.preventDefault()

    window.addEventListener('beforeunload', warn)

    return () => window.removeEventListener('beforeunload', warn)
  }, [hasPhotos])

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]

    // Lets a removed photo be chosen again.
    event.target.value = ''

    if (files.length === 0) return

    setMessage('')
    setPhotoMessage('')
    setPreparing(true)

    const problems: string[] = []

    for (const file of files.slice(0, spaces)) {
      try {
        const photo = await prepareRoomPhoto(file)

        const draft: Draft = {
          key: crypto.randomUUID(),
          photo,
          url: URL.createObjectURL(photo),
          tags: [],
          open: null,
          error: '',
        }

        setDrafts((current) => [...current, draft])
      } catch (error) {
        problems.push(
          `${file.name} was not added. ${explain('It could not be read.', error)}`
        )
      }
    }

    if (files.length > spaces) {
      problems.push(
        `A room can have ${MAX_ROOM_PHOTOS} photos, so only the first ${spaces} you chose were used.`
      )
    }

    setPhotoMessage(problems.join(' '))
    setPreparing(false)
  }

  function changeDraft(key: string, changes: Partial<Draft>) {
    setMessage('')
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { ...draft, ...changes } : draft
      )
    )
  }

  function removeDraft(removed: Draft) {
    URL.revokeObjectURL(removed.url)
    setMessage('')
    setPhotoMessage('')
    setDrafts((current) =>
      current.filter((draft) => draft.key !== removed.key)
    )
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (busy) return

    const cleanTitle = title.trim()

    if (cleanTitle.length < 3 || cleanTitle.length > 100) {
      setMessage('Room title must contain 3 to 100 characters.')
      return
    }

    if (!hasPhotos) {
      setMessage('Please add a photograph.')
      return
    }

    const unfinished = drafts.findIndex((draft) => draft.open)

    if (unfinished >= 0) {
      setMessage(
        `You have an unfinished furniture tag on photo ${unfinished + 1}. Save or cancel it first.`
      )
      return
    }

    setSaving(true)
    setMessage('Creating your room post...')

    try {
      await saveRoom(cleanTitle, category, drafts, publish, setMessage)

      drafts.forEach((draft) => URL.revokeObjectURL(draft.url))

      setTitle('')
      setCategory('Living Room')
      setDrafts([])
      setPublish(false)
      setMessage('')
      setPhotoMessage('')

      onRoomCreated(
        publish
          ? `“${cleanTitle}” was created and published.`
          : `“${cleanTitle}” was created. Only you can see it until you choose Publish Room.`
      )
    } catch (error) {
      // Everything chosen and typed stays on the page for another try.
      setMessage(explain('Your room could not be created.', error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rf-edit-room rf-create-room">
      <p>
        Add your photos, tag the furniture in them, then create the room.
        Nothing is saved until you do.
      </p>

      {/* The tag forms can't sit inside another form, so the button at the end
          of the page belongs to this one by name. */}
      <form id="create-room" onSubmit={(event) => void createRoom(event)}>
        <label htmlFor="room-title">Room title</label>

        <input
          id="room-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="My Cozy Living Room"
          minLength={3}
          maxLength={100}
          required
          disabled={saving}
        />

        <label htmlFor="room-category">Category</label>

        <select
          id="room-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          disabled={saving}
        >
          {ROOM_CATEGORIES.map((roomCategory) => (
            <option key={roomCategory} value={roomCategory}>
              {roomCategory}
            </option>
          ))}
        </select>
      </form>

      {drafts.map((draft, index) => (
        <DraftPhoto
          key={draft.key}
          draft={draft}
          number={index + 1}
          disabled={saving}
          onChange={(changes) => changeDraft(draft.key, changes)}
          onRemove={() => removeDraft(draft)}
        />
      ))}

      <input
        ref={fileInput}
        id="room-post-photo"
        type="file"
        hidden
        multiple
        aria-label="Photos for this room"
        accept={PHOTO_TYPES.join(',')}
        onChange={(event) => void addPhotos(event)}
      />

      {spaces > 0 && (
        <button
          type="button"
          className="rf-secondary-button"
          onClick={() => fileInput.current?.click()}
          disabled={busy}
        >
          {preparing
            ? 'Adding...'
            : hasPhotos
              ? `Add More Photos (up to ${spaces} more)`
              : `Add Photos (up to ${spaces})`}
        </button>
      )}

      {photoMessage && (
        <p role="alert" className="rf-error">
          {photoMessage}
        </p>
      )}

      <label className="rf-checkbox">
        <input
          type="checkbox"
          form="create-room"
          checked={publish}
          onChange={(event) => setPublish(event.target.checked)}
          disabled={saving}
        />
        Publish it now, so RoomFolk members can see it
      </label>

      <button
        type="submit"
        form="create-room"
        className="rf-primary-button"
        disabled={busy}
      >
        {saving
          ? 'Creating Room...'
          : publish
            ? 'Create and Publish Room'
            : 'Create Room Post'}
      </button>

      <p role="status">{message}</p>
    </div>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, ReactNode } from 'react'
import DraftPhoto from './DraftPhoto'
import { explain } from './lib/errors'
import { ROOM_CATEGORIES } from './lib/roomCategories'
import {
  MAX_ROOM_PHOTOS,
  PHOTO_TYPES,
  prepareRoomPhoto,
} from './lib/roomPhotos'
import type { Draft, RoomDraft } from './lib/saveRoom'

type RoomFormProps = {
  start: RoomDraft
  intro: string
  saveLabel: string
  // Says what didn't happen when saving fails.
  failure: string
  onSave: (
    room: RoomDraft,
    onProgress: (text: string) => void
  ) => Promise<void>
  onSaved: (room: RoomDraft) => void
  onCancel?: () => void
  // Extra choices above the save button.
  children?: (saving: boolean) => ReactNode
}

// Early rooms were saved as "living room", and the list has "Living Room".
function listedCategory(category: string): string {
  return (
    ROOM_CATEGORIES.find(
      (listed) => listed.toLowerCase() === category.toLowerCase()
    ) ?? category
  )
}

function releasePhoto({ source }: Draft) {
  if ('url' in source) URL.revokeObjectURL(source.url)
}

// A room's title, category, photos and furniture tags, for creating a room and
// for editing one. Everything stays in this form until it is saved together.
export default function RoomForm({
  start,
  intro,
  saveLabel,
  failure,
  onSave,
  onSaved,
  onCancel,
  children,
}: RoomFormProps) {
  const [title, setTitle] = useState(start.title)
  const [category, setCategory] = useState(listedCategory(start.category))
  const [drafts, setDrafts] = useState(start.photos)
  const [changed, setChanged] = useState(false)
  const [message, setMessage] = useState('')
  const [photoMessage, setPhotoMessage] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [saving, setSaving] = useState(false)

  const fileInput = useRef<HTMLInputElement>(null)

  const busy = saving || preparing
  const spaces = MAX_ROOM_PHOTOS - drafts.length
  const hasPhotos = drafts.length > 0
  const formId = useId()

  const categories = ROOM_CATEGORIES.includes(category)
    ? ROOM_CATEGORIES
    : [category, ...ROOM_CATEGORIES]

  // Ask before closing or reloading the tab would lose unsaved changes.
  useEffect(() => {
    if (!changed) return

    const warn = (event: BeforeUnloadEvent) => event.preventDefault()

    window.addEventListener('beforeunload', warn)

    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  function change() {
    setChanged(true)
    setMessage('')
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])]

    // Lets a removed photo be chosen again.
    event.target.value = ''

    if (files.length === 0) return

    change()
    setPhotoMessage('')
    setPreparing(true)

    const problems: string[] = []

    for (const file of files.slice(0, spaces)) {
      try {
        const photo = await prepareRoomPhoto(file)

        const draft: Draft = {
          key: crypto.randomUUID(),
          source: { photo, url: URL.createObjectURL(photo) },
          tags: [],
          open: null,
          message: '',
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
    change()
    setDrafts((current) =>
      current.map((draft) =>
        draft.key === key ? { ...draft, ...changes } : draft
      )
    )
  }

  // The tags stay, because a new photo is often the same room seen better.
  async function replacePhoto(draft: Draft, file: File) {
    setPreparing(true)

    try {
      const photo = await prepareRoomPhoto(file)

      releasePhoto(draft)
      changeDraft(draft.key, {
        source: { photo, url: URL.createObjectURL(photo) },
        message:
          draft.tags.length > 0
            ? 'Check that each marker is still in the right place. To move one, click it and then click the photo.'
            : '',
      })
    } catch (error) {
      changeDraft(draft.key, {
        message: explain('This photo could not be read.', error),
      })
    } finally {
      setPreparing(false)
    }
  }

  function removeDraft(removed: Draft) {
    releasePhoto(removed)
    change()
    setPhotoMessage('')
    setDrafts((current) =>
      current.filter((draft) => draft.key !== removed.key)
    )
  }

  // Swaps a photo with the one before it (-1) or after it (1).
  function moveDraft(index: number, by: -1 | 1) {
    change()
    setDrafts((current) => {
      const next = [...current]
      const [moved] = next.splice(index, 1)
      next.splice(index + by, 0, moved)
      return next
    })
  }

  function cancel() {
    if (
      changed &&
      !window.confirm('Leave without saving? Your changes will be lost.')
    ) {
      return
    }

    drafts.forEach(releasePhoto)
    onCancel?.()
  }

  async function saveRoom(event: FormEvent<HTMLFormElement>) {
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

    const room = { title: cleanTitle, category, photos: drafts }

    setSaving(true)
    setMessage('Saving your room...')

    try {
      await onSave(room, setMessage)

      setChanged(false)
      drafts.forEach(releasePhoto)
      onSaved(room)
    } catch (error) {
      // Everything chosen and typed stays on the page for another try.
      setMessage(explain(failure, error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rf-edit-room rf-create-room">
      <p>{intro}</p>

      {/* The tag forms can't sit inside another form, so the button at the end
          of the page belongs to this one by name. */}
      <form id={formId} onSubmit={(event) => void saveRoom(event)}>
        <label htmlFor={`${formId}-title`}>Room title</label>

        <input
          id={`${formId}-title`}
          type="text"
          value={title}
          onChange={(event) => {
            change()
            setTitle(event.target.value)
          }}
          placeholder="My Cozy Living Room"
          minLength={3}
          maxLength={100}
          required
          disabled={saving}
        />

        <label htmlFor={`${formId}-category`}>Category</label>

        <select
          id={`${formId}-category`}
          value={category}
          onChange={(event) => {
            change()
            setCategory(event.target.value)
          }}
          disabled={saving}
        >
          {categories.map((roomCategory) => (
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
          total={drafts.length}
          disabled={busy}
          onChange={(changes) => changeDraft(draft.key, changes)}
          onReplace={(file) => void replacePhoto(draft, file)}
          onRemove={() => removeDraft(draft)}
          onMove={(by) => moveDraft(index, by)}
        />
      ))}

      <input
        ref={fileInput}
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

      {children?.(saving)}

      <div className="rf-dialog-buttons">
        <button
          type="submit"
          form={formId}
          className="rf-primary-button"
          disabled={busy}
        >
          {saving ? 'Saving...' : saveLabel}
        </button>

        {onCancel && (
          <button
            type="button"
            className="rf-secondary-button"
            onClick={cancel}
            disabled={busy}
          >
            Cancel
          </button>
        )}
      </div>

      <p role="status">{message}</p>
    </div>
  )
}

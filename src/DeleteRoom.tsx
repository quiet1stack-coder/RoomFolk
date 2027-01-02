import { useRef, useState } from 'react'
import { explain, PlainError } from './lib/errors'
import { removeOldPhotos } from './lib/roomPhotos'
import { supabase } from './lib/supabase'
import type { Room } from './MyRooms'
import './safety/safety.css'

type DeleteRoomProps = {
  room: Room
  disabled: boolean
  onDeleted: () => void
}

// The database removes the room's tags, comments and saves with it. Any report
// about the room is kept for the admins.
async function deleteRoom(roomId: string) {
  const { data: deleted, error } = await supabase
    .from('rooms')
    .delete()
    .eq('id', roomId)
    .select('id')

  if (deleted?.length) return

  // No reply, or nothing deleted: the room may already be gone, so look.
  const { data: remaining, error: checkError } = await supabase
    .from('rooms')
    .select('id')
    .eq('id', roomId)

  if (checkError) throw error ?? checkError

  if (remaining.length > 0) {
    throw (
      error ??
      new PlainError(
        'The room was not deleted. Sign out, sign in again and retry.'
      )
    )
  }
}

export default function DeleteRoom({
  room,
  disabled,
  onDeleted,
}: DeleteRoomProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')

  const dialog = useRef<HTMLDialogElement>(null)

  async function confirmDelete() {
    setDeleting(true)
    setError('')

    try {
      await deleteRoom(room.id)

      // The room is gone, so its photos can go too. This can finish later.
      void removeOldPhotos()

      onDeleted()
    } catch (err) {
      setError(explain('This room could not be deleted.', err))
      setDeleting(false)
    }
  }

  return (
    <>
      <button
        type="button"
        className="rf-danger-button"
        aria-label={`Delete ${room.title}`}
        onClick={() => {
          setError('')
          dialog.current?.showModal()
        }}
        disabled={disabled}
      >
        Delete Room
      </button>

      <dialog
        ref={dialog}
        className="rf-dialog"
        aria-label={`Delete ${room.title}`}
        onCancel={(event) => {
          if (deleting) event.preventDefault()
        }}
      >
        <h2 style={{ overflowWrap: 'anywhere' }}>
          Delete “{room.title}”?
        </h2>

        <p>
          This permanently deletes the room with its photographs, furniture
          tags and comments. It can’t be undone.
        </p>

        {room.is_public && (
          <p style={{ marginTop: '12px' }}>
            To hide it from other people and keep it, choose Unpublish Room
            instead.
          </p>
        )}

        {error && (
          <p role="alert" className="rf-error">
            {error}
          </p>
        )}

        <div className="rf-dialog-buttons">
          <button
            type="button"
            className="rf-secondary-button"
            onClick={() => dialog.current?.close()}
            disabled={deleting}
          >
            Keep this room
          </button>

          <button
            type="button"
            className="rf-danger-button"
            onClick={() => void confirmDelete()}
            disabled={deleting}
          >
            {deleting ? 'Deleting...' : 'Delete permanently'}
          </button>
        </div>
      </dialog>
    </>
  )
}

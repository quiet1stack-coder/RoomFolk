import { useEffect, useState } from 'react'
import { explain } from './lib/errors'
import { loadRoomDraft, updateRoom } from './lib/saveRoom'
import LoadError from './LoadError'
import RoomForm from './RoomForm'

type EditRoomPageProps = {
  roomId: string
  // text says what was saved. It is empty when editing was cancelled.
  onDone: (text: string) => void
}

// Everything about one of your rooms, laid out like Create Room.
export default function EditRoomPage({ roomId, onDone }: EditRoomPageProps) {
  // Undefined until loaded, and null when it isn't one of your rooms.
  const [room, setRoom] =
    useState<Awaited<ReturnType<typeof loadRoomDraft>>>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true

    loadRoomDraft(roomId)
      .then((found) => {
        if (!active) return

        setError('')
        setRoom(found)
      })
      .catch((err: unknown) => {
        if (active) setError(explain('This room could not be loaded.', err))
      })

    return () => {
      active = false
    }
  }, [roomId, attempt])

  if (error) {
    return (
      <LoadError
        text={error}
        onRetry={() => setAttempt((current) => current + 1)}
      />
    )
  }

  if (room === undefined) return <p role="status">Loading room...</p>

  if (room === null) {
    return <p role="status">This isn’t one of your rooms, or it was deleted.</p>
  }

  return (
    <RoomForm
      start={room.draft}
      intro="Change anything you like. Nothing changes for other people until you save."
      saveLabel="Save Changes"
      failure="Your changes could not be saved."
      onSave={(draft, onProgress) =>
        updateRoom(roomId, room.paths, draft, onProgress)
      }
      onSaved={({ title }) => onDone(`Your changes to “${title}” were saved.`)}
      onCancel={() => onDone('')}
    />
  )
}

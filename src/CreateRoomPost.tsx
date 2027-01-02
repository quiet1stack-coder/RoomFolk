import { useState } from 'react'
import { createRoom } from './lib/saveRoom'
import type { RoomDraft } from './lib/saveRoom'
import RoomForm from './RoomForm'

type CreateRoomPostProps = {
  onRoomCreated: (text: string) => void
}

const emptyRoom: RoomDraft = { title: '', category: 'Living Room', photos: [] }

export default function CreateRoomPost({
  onRoomCreated,
}: CreateRoomPostProps) {
  const [publish, setPublish] = useState(false)

  return (
    <RoomForm
      start={emptyRoom}
      intro="Add your photos, tag the furniture in them, then create the room. Nothing is saved until you do."
      saveLabel={publish ? 'Create and Publish Room' : 'Create Room Post'}
      failure="Your room could not be created."
      onSave={(room, onProgress) => createRoom(room, publish, onProgress)}
      onSaved={({ title }) =>
        onRoomCreated(
          publish
            ? `“${title}” was created and published.`
            : `“${title}” was created. Only you can see it until you choose Publish Room.`
        )
      }
    >
      {(saving) => (
        <label className="rf-checkbox">
          <input
            type="checkbox"
            checked={publish}
            onChange={(event) => setPublish(event.target.checked)}
            disabled={saving}
          />
          Publish it now, so RoomFolk members can see it
        </label>
      )}
    </RoomForm>
  )
}

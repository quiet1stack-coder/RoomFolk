import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import {
  addExtraPhotos,
  MAX_ROOM_PHOTOS,
  PHOTO_TYPES,
  photoProblem,
  removeUnusedPhotos,
  uploadRoomPhotos,
} from './lib/roomPhotos'
import { ROOM_CATEGORIES } from './lib/roomCategories'

type CreateRoomPostProps = {
  // warning: what could not be saved, or empty.
  onRoomCreated?: (warning: string) => void
}

export default function CreateRoomPost({
  onRoomCreated,
}: CreateRoomPostProps) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Living Room')
  const [files, setFiles] = useState<File[]>([])
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function selectFiles(event: ChangeEvent<HTMLInputElement>) {
    setFiles([...(event.target.files ?? [])])
    setMessage('')
  }

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanTitle = title.trim()

    if (cleanTitle.length < 3 || cleanTitle.length > 100) {
      setMessage('Room title must contain 3 to 100 characters.')
      return
    }

    if (!ROOM_CATEGORIES.includes(category)) {
      setMessage('Please select a valid room category.')
      return
    }

    if (files.length === 0) {
      setMessage('Please select a photograph.')
      return
    }

    if (files.length > MAX_ROOM_PHOTOS) {
      setMessage(`Please select at most ${MAX_ROOM_PHOTOS} photographs.`)
      return
    }

    const problem = files.map(photoProblem).find(Boolean)

    if (problem) {
      setMessage(problem)
      return
    }

    setSaving(true)
    setMessage('Creating your room post...')

    try {
      const userId = await signedInUserId()

      // Step 1: Upload the photographs.
      const paths = await uploadRoomPhotos(userId, files, setMessage)

      // Step 2: Save the room with its first photograph.
      const roomId = await saveRoom(userId, cleanTitle, paths)

      // Step 3: Add the other photographs. The room is complete without them.
      let warning = ''

      try {
        await addExtraPhotos(roomId, paths.slice(1))
      } catch (error) {
        warning = explain(
          'Your room was created with its first photograph only. Add the others with Photos in My Rooms.',
          error
        )
      }

      setTitle('')
      setCategory('Living Room')
      setFiles([])
      setMessage(warning || `Success! Your room "${cleanTitle}" was created.`)

      onRoomCreated?.(warning)
    } catch (error) {
      setMessage(explain('Your room could not be created.', error))
    } finally {
      setSaving(false)
    }
  }

  // Returns the new room's id. If the room isn't saved, its photos are removed.
  async function saveRoom(
    userId: string,
    cleanTitle: string,
    paths: string[]
  ): Promise<string> {
    const { data: room, error } = await supabase
      .from('rooms')
      .insert({
        owner_id: userId,
        title: cleanTitle,
        category,
        photo_path: paths[0],
      })
      .select('id')
      .single()

    if (room) return room.id

    // A dropped connection can lose the reply after the room was saved, so
    // check before removing its photographs.
    const { data: savedRoom, error: checkError } = await supabase
      .from('rooms')
      .select('id')
      .eq('photo_path', paths[0])
      .limit(1)
      .maybeSingle()

    if (savedRoom) return savedRoom.id

    if (checkError) {
      console.error('Unable to create or check the room:', error, checkError)
      throw new PlainError(
        'RoomFolk could not confirm that your room was created. Look in My Rooms before you try again.'
      )
    }

    await removeUnusedPhotos(paths)
    throw error
  }

  return (
    <section
      style={{
        marginTop: '30px',
        padding: '20px',
        border: '1px solid #ddd',
        borderRadius: '10px',
      }}
    >
      <h2>Create a Room Post</h2>

      <p>
        Share a room photograph with the RoomFolk community.
      </p>

      <form onSubmit={createRoom}>
        <label htmlFor="room-title">
          Room Title
        </label>

        <input
          id="room-title"
          type="text"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="My Cozy Living Room"
          minLength={3}
          maxLength={100}
          required
          style={{
            display: 'block',
            width: '100%',
            padding: '10px',
            marginTop: '8px',
            marginBottom: '16px',
            boxSizing: 'border-box',
          }}
        />

        <label htmlFor="room-category">
          Room Category
        </label>

        <select
          id="room-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          style={{
            display: 'block',
            width: '100%',
            padding: '10px',
            marginTop: '8px',
            marginBottom: '16px',
          }}
        >
          {ROOM_CATEGORIES.map((roomCategory) => (
            <option
              key={roomCategory}
              value={roomCategory}
            >
              {roomCategory}
            </option>
          ))}
        </select>

        <label htmlFor="room-post-photo">
          Room Photographs (up to {MAX_ROOM_PHOTOS})
        </label>

        <input
          id="room-post-photo"
          type="file"
          accept={PHOTO_TYPES.join(',')}
          onChange={selectFiles}
          multiple
          required
          style={{
            display: 'block',
            marginTop: '8px',
            marginBottom: '16px',
          }}
        />

        {files.length > 1 && (
          <p style={{ marginBottom: '16px' }}>
            {files.length} photographs selected. The first is{' '}
            {files[0].name}, and it is the one people see first.
          </p>
        )}

        <button
          type="submit"
          disabled={saving}
          style={{
            padding: '12px 20px',
            cursor: saving ? 'wait' : 'pointer',
          }}
        >
          {saving ? 'Creating Room...' : 'Create Room Post'}
        </button>
      </form>

      <p role="status">{message}</p>
    </section>
  )
}
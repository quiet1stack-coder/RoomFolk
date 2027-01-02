import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { supabase } from './lib/supabase'
import { preparePhoto } from './lib/preparePhoto'

type CreateRoomPostProps = {
  onRoomCreated?: () => void
}

const MAX_FILE_SIZE = 5 * 1024 * 1024

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

const ROOM_CATEGORIES = [
  'Living Room',
  'Bedroom',
  'Kitchen',
  'Bathroom',
  'Dining Room',
  'Home Office',
  'Outdoor Space',
  'Other',
]

export default function CreateRoomPost({
  onRoomCreated,
}: CreateRoomPostProps) {
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('Living Room')
  const [file, setFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null

    setFile(selected)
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

    if (!file) {
      setMessage('Please select a photograph.')
      return
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setMessage('Only JPEG, PNG, and WebP images are allowed.')
      return
    }

    if (file.size > MAX_FILE_SIZE) {
      setMessage('The photograph must be 5 MB or smaller.')
      return
    }

    setSaving(true)
    setMessage('Creating your room post...')

    let uploadedPath: string | null = null

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in before creating a room.')
      }

      const userId = authData.user.id

      // Remove hidden details, such as GPS position, before uploading.
      const photo = await preparePhoto(file)

      if (photo.size > MAX_FILE_SIZE) {
        throw new Error('The photograph must be 5 MB or smaller.')
      }

      const fileName = `${crypto.randomUUID()}.jpg`
      const filePath = `${userId}/${fileName}`

      // Step 1: Upload the photograph.
      const { error: uploadError } = await supabase.storage
        .from('room-photos')
        .upload(filePath, photo, {
          contentType: photo.type,
          upsert: false,
        })

      if (uploadError) {
        throw new Error(
          `Photograph upload failed: ${uploadError.message}`
        )
      }

      uploadedPath = filePath

      // Step 2: Save the room database record.
      const { data: room, error: databaseError } = await supabase
        .from('rooms')
        .insert({
          owner_id: userId,
          title: cleanTitle,
          category,
          photo_path: filePath,
        })
        .select('id, title')
        .single()

      if (databaseError) {
        throw new Error(
          `Database save failed: ${databaseError.message}`
        )
      }

      setMessage(
        `Success! Your room "${room.title}" was created.`
      )

      setTitle('')
      setCategory('Living Room')
      setFile(null)

      onRoomCreated?.()
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error'

      // Remove the uploaded file if saving the room failed.
      if (uploadedPath) {
        const { error: cleanupError } = await supabase.storage
          .from('room-photos')
          .remove([uploadedPath])

        if (cleanupError) {
          setMessage(
            `${errorMessage}. Cleanup also failed: ${cleanupError.message}`
          )
        } else {
          setMessage(errorMessage)
        }
      } else {
        setMessage(errorMessage)
      }
    } finally {
      setSaving(false)
    }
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
          Room Photograph
        </label>

        <input
          id="room-post-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={selectFile}
          required
          style={{
            display: 'block',
            marginTop: '8px',
            marginBottom: '16px',
          }}
        />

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
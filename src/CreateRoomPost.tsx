import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import { preparePhoto } from './lib/preparePhoto'
import { ROOM_CATEGORIES } from './lib/roomCategories'

type CreateRoomPostProps = {
  onRoomCreated?: () => void
}

// Phone photos are often over 5 MB. They are made much smaller before upload.
const MAX_ORIGINAL_SIZE = 25 * 1024 * 1024

// Supabase refuses anything larger than this.
const MAX_UPLOAD_SIZE = 5 * 1024 * 1024

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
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

  function finish(savedTitle: string) {
    setMessage(`Success! Your room "${savedTitle}" was created.`)

    setTitle('')
    setCategory('Living Room')
    setFile(null)

    onRoomCreated?.()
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

    if (file.size > MAX_ORIGINAL_SIZE) {
      setMessage('The photograph must be 25 MB or smaller.')
      return
    }

    setSaving(true)
    setMessage('Creating your room post...')

    let uploadedPath: string | null = null

    try {
      const userId = await signedInUserId()

      // Remove hidden details, such as GPS position, before uploading.
      const photo = await preparePhoto(file)

      if (photo.size > MAX_UPLOAD_SIZE) {
        throw new PlainError(
          'This photograph is too detailed to upload. Please try another one.'
        )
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
        throw uploadError
      }

      uploadedPath = filePath

      // Step 2: Save the room database record.
      const { error: databaseError } = await supabase
        .from('rooms')
        .insert({
          owner_id: userId,
          title: cleanTitle,
          category,
          photo_path: filePath,
        })

      if (databaseError) throw databaseError

      finish(cleanTitle)
    } catch (error) {
      const text = explain('Your room could not be created.', error)

      if (!uploadedPath) {
        setMessage(text)
        return
      }

      // A dropped connection can lose the reply after the room was saved, so
      // check before removing its photograph.
      const { data: savedRoom, error: checkError } = await supabase
        .from('rooms')
        .select('id')
        .eq('photo_path', uploadedPath)
        .limit(1)
        .maybeSingle()

      if (savedRoom) {
        finish(cleanTitle)
        return
      }

      if (checkError) {
        console.error('Unable to check the room:', checkError)
        setMessage(
          `${text} Look in My Rooms first, in case it was saved after all.`
        )
        return
      }

      const { error: cleanupError } = await supabase.storage
        .from('room-photos')
        .remove([uploadedPath])

      if (cleanupError) {
        console.error('Unable to remove the photograph:', cleanupError)
      }

      setMessage(text)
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
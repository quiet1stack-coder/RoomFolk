import { useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { supabase } from './lib/supabase'

export default function RoomPhotoUpload() {
  const [file, setFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [uploading, setUploading] = useState(false)

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    setFile(selected)
    setMessage('')
  }

  async function uploadPhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!file) {
      setMessage('Please select a photograph.')
      return
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
    ]

    if (!allowedTypes.includes(file.type)) {
      setMessage('Only JPEG, PNG, and WebP images are allowed.')
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      setMessage('The photograph must be smaller than 5 MB.')
      return
    }

    setUploading(true)
    setMessage('Uploading photograph...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in before uploading.')
      }

      const userId = authData.user.id

      const extension =
        file.type === 'image/png'
          ? 'png'
          : file.type === 'image/webp'
            ? 'webp'
            : 'jpg'

      const fileName = `${crypto.randomUUID()}.${extension}`
      const filePath = `${userId}/${fileName}`
      console.log('RoomFolk upload diagnostics:', {
  userId,
  filePath,
  bucket: 'room-photos',
})

      const { error } = await supabase.storage
        .from('room-photos')
        .upload(filePath, file, {
          contentType: file.type,
          upsert: false,
        })

      if (error) {
        throw error
      }

      setMessage(`Upload successful! Saved as: ${filePath}`)
      setFile(null)
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error'

      setMessage(`Upload failed: ${errorMessage}`)
    } finally {
      setUploading(false)
    }
  }

  return (
    <section style={{ marginTop: '30px' }}>
      <h2>Upload a Room Photograph</h2>

      <p>Select a JPEG, PNG, or WebP image under 5 MB.</p>

      <form onSubmit={uploadPhoto}>
        <label htmlFor="room-photo">Choose photograph</label>

        <input
          id="room-photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={selectFile}
          style={{
            display: 'block',
            marginTop: '10px',
            marginBottom: '15px',
          }}
        />

        <button
          type="submit"
          disabled={uploading || !file}
        >
          {uploading ? 'Uploading...' : 'Upload Photograph'}
        </button>
      </form>

      <p role="status">{message}</p>
    </section>
  )
}
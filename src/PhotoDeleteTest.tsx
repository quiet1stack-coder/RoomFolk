import { useState } from 'react'
import { supabase } from './lib/supabase'

export default function PhotoDeleteTest() {
  const [path, setPath] = useState('')
  const [result, setResult] = useState('')
  const [deleting, setDeleting] = useState(false)

  async function deletePhoto() {
    const filePath = path.trim()

    if (!filePath) {
      setResult('Enter a photograph storage path.')
      return
    }

    const confirmed = window.confirm(
      `Delete this test photograph?\n\n${filePath}`
    )

    if (!confirmed) return

    setDeleting(true)
    setResult('Attempting deletion...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        setResult('Please sign in first.')
        return
      }

      const { data, error } = await supabase.storage
        .from('room-photos')
        .remove([filePath])

      if (error) {
        setResult(`Deletion failed: ${error.message}`)
        return
      }

      setResult(
        `Deletion request completed. ${data?.length ?? 0} object(s) returned. Verify in Supabase Storage.`
      )
    } catch (error) {
      setResult(
        error instanceof Error
          ? error.message
          : 'Unexpected error'
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <section style={{ marginTop: '30px' }}>
      <h2>RoomFolk Photo Deletion Test</h2>

      <label htmlFor="delete-photo-path">
        Photograph Storage Path
      </label>

      <input
        id="delete-photo-path"
        type="text"
        value={path}
        onChange={(e) => setPath(e.target.value)}
        placeholder="user-id/photo.jpg"
        style={{
          display: 'block',
          width: '100%',
          marginTop: '10px',
          marginBottom: '15px',
        }}
      />

      <button
        type="button"
        onClick={deletePhoto}
        disabled={deleting}
      >
        {deleting ? 'Deleting...' : 'Test Photo Deletion'}
      </button>

      <p role="status">{result}</p>
    </section>
  )
}
import { useState } from 'react'
import { supabase } from './lib/supabase'

export default function PhotoSecurityTest() {
  const [path, setPath] = useState('')
  const [result, setResult] = useState('')
  const [testing, setTesting] = useState(false)

  async function testPhotoAccess() {
    const filePath = path.trim()

    if (!filePath) {
      setResult('Enter the photograph storage path.')
      return
    }

    setTesting(true)
    setResult('Testing access...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        setResult('Please sign in first.')
        return
      }

      const { data, error } = await supabase.storage
        .from('room-photos')
        .download(filePath)

      if (error) {
        setResult(`Access denied or download failed: ${error.message}`)
        return
      }

      setResult(
        `Download successful. Received ${data.size} bytes.`
      )
    } catch (error) {
      setResult(
        error instanceof Error
          ? error.message
          : 'Unexpected error'
      )
    } finally {
      setTesting(false)
    }
  }

  return (
    <section style={{ marginTop: '30px' }}>
      <h2>RoomFolk Photo Security Test</h2>

      <label htmlFor="photo-path">
        Photograph Storage Path
      </label>

      <input
        id="photo-path"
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
        onClick={testPhotoAccess}
        disabled={testing}
      >
        {testing ? 'Testing...' : 'Test Photo Access'}
      </button>

      <p role="status">{result}</p>
    </section>
  )
}
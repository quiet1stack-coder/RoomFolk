import { useState } from 'react'
import { supabase } from './lib/supabase'

export default function RoomSecurityTest() {
  const [roomId, setRoomId] = useState('')
  const [result, setResult] = useState('')

  async function createRoom() {
    const { data: authData, error: authError } =
      await supabase.auth.getUser()

    if (authError || !authData.user) {
      setResult('Please sign in first.')
      return
    }

    const { data, error } = await supabase
      .from('rooms')
      .insert({
        owner_id: authData.user.id,
        title: 'RoomFolk Security Test',
        category: 'Living Room',
      })
      .select('id')
      .single()

    if (error) {
      setResult(`Error: ${error.message}`)
      return
    }

    setRoomId(data.id)
    setResult(`Test room created. Room ID: ${data.id}`)
  }

  async function attemptUpdate() {
    if (!roomId.trim()) {
      setResult('Enter a Room ID first.')
      return
    }

    const { data, error } = await supabase
      .from('rooms')
      .update({ title: 'Security Test Updated' })
      .eq('id', roomId.trim())
      .select('id, title')

    if (error) {
      setResult(`Database response: ${error.message}`)
      return
    }

    if (!data || data.length === 0) {
      setResult('No room was updated.')
      return
    }

    setResult(`Updated ${data.length} room(s).`)
  }

  return (
    <section style={{ marginTop: '30px' }}>
      <h2>RoomFolk Database Security Test</h2>

      <button type="button" onClick={createRoom}>
        Create Test Room
      </button>

      <div style={{ marginTop: '15px' }}>
        <label htmlFor="roomId">Room ID</label>

        <input
          id="roomId"
          value={roomId}
          onChange={(e) => setRoomId(e.target.value)}
          style={{
            display: 'block',
            width: '100%',
            marginBottom: '10px',
          }}
        />

        <button type="button" onClick={attemptUpdate}>
          Attempt Room Update
        </button>
      </div>

      <p role="status">{result}</p>
    </section>
  )
}
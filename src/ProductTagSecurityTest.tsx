import { useState } from 'react'
import { supabase } from './lib/supabase'

export default function ProductTagSecurityTest() {
  const [tagId, setTagId] = useState('')
  const [roomId, setRoomId] = useState('')
  const [message, setMessage] = useState('')
  const [testing, setTesting] = useState(false)

  async function testUnauthorizedUpdate() {
    if (!tagId.trim()) {
      setMessage('Please enter Account A tag ID.')
      return
    }

    setTesting(true)
    setMessage('Testing unauthorized UPDATE...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const currentUserId = authData.user.id

      const { data: targetTag, error: readError } =
        await supabase
          .from('product_tags')
          .select('id, owner_id, name')
          .eq('id', tagId.trim())
          .maybeSingle()

      if (readError) {
        throw new Error(readError.message)
      }

      if (!targetTag) {
        throw new Error('Tag not found or not readable.')
      }

      if (targetTag.owner_id === currentUserId) {
        throw new Error(
          'You own this tag. Sign in as Account B.'
        )
      }

      const { data, error } = await supabase
        .from('product_tags')
        .update({
          name: 'UNAUTHORIZED SECURITY TEST',
        })
        .eq('id', tagId.trim())
        .select('id')

      if (error) {
        setMessage(
          `PASS: Unauthorized UPDATE rejected. ${error.message}`
        )
        return
      }

      if (!data || data.length === 0) {
        setMessage(
          'PASS: No rows updated. Account B could not modify the tag.'
        )
        return
      }

      setMessage(
        'SECURITY FAILURE: Account B modified Account A tag!'
      )
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Unknown error.'
      )
    } finally {
      setTesting(false)
    }
  }

  async function testUnauthorizedInsert() {
    if (!roomId.trim()) {
      setMessage("Please enter Account A's room ID.")
      return
    }

    setTesting(true)
    setMessage('Testing unauthorized INSERT...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const currentUserId = authData.user.id

      const { data: targetRoom, error: roomError } =
        await supabase
          .from('rooms')
          .select('id, owner_id')
          .eq('id', roomId.trim())
          .maybeSingle()

      if (roomError) {
        throw new Error(roomError.message)
      }

      if (!targetRoom) {
        throw new Error(
          'Room not found or not readable. Cannot complete test.'
        )
      }

      if (targetRoom.owner_id === currentUserId) {
        throw new Error(
          'You own this room. Sign in as Account B.'
        )
      }

      const { data, error } = await supabase
        .from('product_tags')
        .insert({
          room_id: roomId.trim(),
          owner_id: currentUserId,
          x_pct: 50,
          y_pct: 50,
          name: 'UNAUTHORIZED INSERT SECURITY TEST',
          retailer: 'Security Test',
          product_url: null,
        })
        .select('id')

      if (error) {
        setMessage(
          `PASS: Unauthorized INSERT rejected. ${error.message}`
        )
        return
      }

      if (data && data.length > 0) {
        setMessage(
          `SECURITY FAILURE: Unauthorized tag created! ID: ${data[0].id}`
        )
        return
      }

      setMessage(
        'No tag returned. Verify the database before declaring PASS.'
      )
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'Unknown error.'
      )
    } finally {
      setTesting(false)
    }
  }
async function testUnauthorizedDelete() {
  if (!tagId.trim()) {
    setMessage('Please enter Account A tag ID.')
    return
  }

  setTesting(true)
  setMessage('Testing unauthorized DELETE...')

  try {
    const { data: authData, error: authError } =
      await supabase.auth.getUser()

    if (authError || !authData.user) {
      throw new Error('Please sign in first.')
    }

    const currentUserId = authData.user.id

    const { data: targetTag, error: readError } =
      await supabase
        .from('product_tags')
        .select('id, owner_id, name')
        .eq('id', tagId.trim())
        .maybeSingle()

    if (readError) {
      throw new Error(readError.message)
    }

    if (!targetTag) {
      throw new Error('Tag not found or not readable.')
    }

    if (targetTag.owner_id === currentUserId) {
      throw new Error(
        'You own this tag. Sign in as Account B.'
      )
    }

    if (targetTag.name !== 'SECURITY TEST TAG') {
      throw new Error(
        'Safety check failed. Use only the disposable SECURITY TEST TAG.'
      )
    }

    const { data, error } = await supabase
      .from('product_tags')
      .delete()
      .eq('id', tagId.trim())
      .eq('name', 'SECURITY TEST TAG')
      .select('id')

    if (error) {
      setMessage(
        `DELETE was rejected: ${error.message}. Verify the record in Supabase.`
      )
      return
    }

    if (!data || data.length === 0) {
      setMessage(
        'PASS: Zero rows deleted. Verify the original tag still exists.'
      )
      return
    }

    setMessage(
      'SECURITY FAILURE: Account B deleted Account A tag!'
    )
  } catch (error) {
    setMessage(
      error instanceof Error ? error.message : 'Unknown error.'
    )
  } finally {
    setTesting(false)
  }
}
  return (
    <section
      style={{
        marginTop: '30px',
        padding: '20px',
        border: '2px solid orange',
        borderRadius: '10px',
      }}
    >
      <h2>Product Tag Security Test</h2>

      <h3>Unauthorized UPDATE Test</h3>

      <p>
        Sign in as Account B and enter Account A's disposable tag ID.
      </p>

      <input
        type="text"
        value={tagId}
        onChange={(event) => setTagId(event.target.value)}
        placeholder="Account A Tag UUID"
        style={{
          width: '100%',
          padding: '10px',
          boxSizing: 'border-box',
        }}
      />

      <button
        type="button"
        onClick={() => void testUnauthorizedUpdate()}
        disabled={testing}
        style={{
          marginTop: '10px',
          padding: '10px',
        }}
      >
        {testing ? 'Testing...' : 'Test Unauthorized Update'}
      </button>

      <hr style={{ marginTop: '25px' }} />

      <h3>Unauthorized INSERT Test</h3>

      <p>
        Enter Account A's room ID while signed in as Account B.
      </p>

      <input
        type="text"
        value={roomId}
        onChange={(event) => setRoomId(event.target.value)}
        placeholder="Account A Room UUID"
        style={{
          width: '100%',
          padding: '10px',
          boxSizing: 'border-box',
        }}
      />

      <button
        type="button"
        onClick={() => void testUnauthorizedInsert()}
        disabled={testing}
        style={{
          marginTop: '10px',
          padding: '10px',
        }}
      >
        {testing ? 'Testing...' : 'Test Unauthorized Insert'}
      </button>
<hr style={{ marginTop: '25px' }} />

<h3>Unauthorized DELETE Test</h3>

<p>
  Sign in as Account B and enter Account A's disposable
  SECURITY TEST TAG ID in the Tag UUID field above.
</p>

<button
  type="button"
  onClick={() => void testUnauthorizedDelete()}
  disabled={testing}
  style={{
    marginTop: '10px',
    padding: '10px',
  }}
>
  {testing ? 'Testing...' : 'Test Unauthorized Delete'}
</button>
      <p role="status">{message}</p>
    </section>
  )
}
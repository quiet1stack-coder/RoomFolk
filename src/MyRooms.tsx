import { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import ProductTagEditor from './ProductTagEditor'

type Room = {
  id: string
  owner_id: string
  title: string
  category: string
  photo_path: string | null
  created_at: string
}

type RoomWithImage = Room & {
  imageUrl: string | null
}

type MyRoomsProps = {
  refreshKey: number
}

export default function MyRooms({ refreshKey }: MyRoomsProps) {
  const [rooms, setRooms] = useState<RoomWithImage[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)

  const loadRooms = useCallback(async () => {
    setLoading(true)
    setMessage('')

    const { data: authData, error: authError } =
      await supabase.auth.getUser()

    if (authError || !authData.user) {
      setMessage('Please sign in to view your rooms.')
      setRooms([])
      setLoading(false)
      return
    }

    const { data, error } = await supabase
      .from('rooms')
      .select(
        'id, owner_id, title, category, photo_path, created_at'
      )
      .eq('owner_id', authData.user.id)
      .order('created_at', { ascending: false })

    if (error) {
      setMessage(`Unable to load rooms: ${error.message}`)
      setRooms([])
      setLoading(false)
      return
    }

    const loadedRooms: RoomWithImage[] = await Promise.all(
      (data ?? []).map(async (room: Room) => {
        if (!room.photo_path) {
          return { ...room, imageUrl: null }
        }

        const { data: imageData, error: imageError } =
          await supabase.storage
            .from('room-photos')
            .download(room.photo_path)

        if (imageError || !imageData) {
          return { ...room, imageUrl: null }
        }

        const imageUrl = URL.createObjectURL(imageData)

        return { ...room, imageUrl }
      })
    )

    setRooms(loadedRooms)
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadRooms()
  }, [loadRooms, refreshKey])

  useEffect(() => {
    return () => {
      rooms.forEach((room) => {
        if (room.imageUrl) {
          URL.revokeObjectURL(room.imageUrl)
        }
      })
    }
  }, [rooms])

  return (
    <section style={{ marginTop: '30px' }}>
      <h2>My Rooms</h2>

      <button
        type="button"
        onClick={() => void loadRooms()}
        disabled={loading}
      >
        Refresh Rooms
      </button>

      {loading && <p>Loading your rooms...</p>}

      <p role="status">{message}</p>

      {!loading && rooms.length === 0 && (
        <p>You haven't created any rooms yet.</p>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 250px), 1fr))',
          gap: '20px',
          marginTop: '20px',
        }}
      >
        {rooms.map((room) => (
          <article
            key={room.id}
            style={{
              border: '1px solid #ddd',
              borderRadius: '10px',
              overflow: 'hidden',
              paddingBottom: '15px',
            }}
          >
            {room.imageUrl ? (
              <img
                src={room.imageUrl}
                alt={room.title}
                style={{
                  width: '100%',
                  height: '220px',
                  objectFit: 'cover',
                }}
              />
            ) : (
              <p style={{ padding: '15px' }}>
                Photograph unavailable
              </p>
            )}

            <div style={{ padding: '15px' }}>
              <h3>{room.title}</h3>

              <p>Category: {room.category}</p>

              <p>
                Created:{' '}
                {new Date(room.created_at).toLocaleDateString()}
              </p>

              {room.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingRoomId(
                      editingRoomId === room.id ? null : room.id
                    )
                  }
                  style={{
                    padding: '10px',
                    marginTop: '10px',
                    cursor: 'pointer',
                  }}
                >
                  {editingRoomId === room.id
                    ? 'Close Furniture Editor'
                    : 'Edit Furniture Tags'}
                </button>
              )}

              {editingRoomId === room.id && room.imageUrl && (
                <ProductTagEditor
                  roomId={room.id}
                  imageUrl={room.imageUrl}
                />
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
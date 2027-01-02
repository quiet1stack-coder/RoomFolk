import { useCallback, useEffect, useState } from 'react'
import { supabase } from './lib/supabase'
import ProductTagEditor from './ProductTagEditor'

type Room = {
  id: string
  owner_id: string
  title: string
  category: string
  photo_path: string | null
  is_public: boolean
  created_at: string
}

type RoomWithImage = Room & {
  imageUrl: string | null
}

type MyRoomsProps = {
  refreshKey: number
}

export default function MyRooms({
  refreshKey,
}: MyRoomsProps) {
  const [rooms, setRooms] = useState<RoomWithImage[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')

  const [editingRoomId, setEditingRoomId] =
    useState<string | null>(null)

  // Kept apart from rooms: changing rooms releases every
  // loaded photograph, which the furniture editor still needs.
  const [publishedRooms, setPublishedRooms] =
    useState<Record<string, boolean>>({})

  const [savingRoomId, setSavingRoomId] =
    useState<string | null>(null)

  const [publishError, setPublishError] =
    useState<{ roomId: string; text: string } | null>(null)

  const loadRooms = useCallback(async () => {
    setLoading(true)
    setMessage('')
    setPublishError(null)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in to view your rooms.')
      }

      const { data, error } = await supabase
        .from('rooms')
        .select(
          'id, owner_id, title, category, photo_path, is_public, created_at'
        )
        .eq('owner_id', authData.user.id)
        .order('created_at', { ascending: false })

      if (error) {
        throw new Error(error.message)
      }

      const loadedRooms: RoomWithImage[] =
        await Promise.all(
          (data ?? []).map(async (room: Room) => {
            if (!room.photo_path) {
              return {
                ...room,
                imageUrl: null,
              }
            }

            const {
              data: imageData,
              error: imageError,
            } = await supabase.storage
              .from('room-photos')
              .download(room.photo_path)

            if (imageError || !imageData) {
              return {
                ...room,
                imageUrl: null,
              }
            }

            return {
              ...room,
              imageUrl: URL.createObjectURL(imageData),
            }
          })
        )

      setRooms(loadedRooms)

      setPublishedRooms(
        Object.fromEntries(
          loadedRooms.map((room) => [room.id, room.is_public])
        )
      )
    } catch (error) {
      setRooms([])

      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load your rooms.'
      )
    } finally {
      setLoading(false)
    }
  }, [])

  async function changePublished(
    roomId: string,
    isPublic: boolean
  ) {
    setSavingRoomId(roomId)
    setPublishError(null)

    try {
      // A blocked update returns no row instead of an error,
      // so read the saved value back before showing it.
      const { data, error } = await supabase
        .from('rooms')
        .update({ is_public: isPublic })
        .eq('id', roomId)
        .select('is_public')
        .maybeSingle()

      if (error) {
        throw new Error(error.message)
      }

      if (!data || data.is_public !== isPublic) {
        throw new Error('The change was not saved.')
      }

      setPublishedRooms((current) => ({
        ...current,
        [roomId]: isPublic,
      }))
    } catch (error) {
      const reason =
        error instanceof Error
          ? error.message
          : 'Please try again.'

      setPublishError({
        roomId,
        text: `Unable to ${
          isPublic ? 'publish' : 'unpublish'
        } this room. ${reason}`,
      })
    } finally {
      setSavingRoomId(null)
    }
  }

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
    <section
      style={{
        marginTop: '40px',
        padding: '24px',
        backgroundColor: '#f8fafc',
        borderRadius: '16px',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '15px',
          marginBottom: '25px',
        }}
      >
        <div>
          <h2
            style={{
              margin: 0,
              fontSize: '28px',
              color: '#0f172a',
            }}
          >
            My Rooms
          </h2>

          <p
            style={{
              color: '#64748b',
              marginTop: '8px',
            }}
          >
            Your personal interior design collection
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadRooms()}
          disabled={loading || savingRoomId !== null}
          style={{
            padding: '12px 18px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            backgroundColor: '#ffffff',
            color: '#334155',
            fontWeight: 600,
            cursor: loading ? 'wait' : 'pointer',
          }}
        >
          {loading ? 'Loading...' : 'Refresh Rooms'}
        </button>
      </div>

      {loading && (
        <p
          style={{
            padding: '20px',
            color: '#64748b',
          }}
        >
          Loading your room collection...
        </p>
      )}

      <p role="status">{message}</p>

      {!loading && rooms.length === 0 && !message && (
        <div
          style={{
            padding: '40px 20px',
            textAlign: 'center',
            backgroundColor: '#ffffff',
            borderRadius: '12px',
            border: '1px dashed #cbd5e1',
          }}
        >
          <h3>No Rooms Yet</h3>

          <p style={{ color: '#64748b' }}>
            Create your first room post to start building
            your interior design collection.
          </p>
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit, minmax(min(100%, 280px), 1fr))',
          gap: '24px',
        }}
      >
        {rooms.map((room) => {
          const isPublished = publishedRooms[room.id] ?? false
          const isSaving = savingRoomId === room.id

          return (
          <article
            key={room.id}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              overflow: 'hidden',
              border: '1px solid #e2e8f0',
              boxShadow: '0 6px 20px rgba(0,0,0,0.06)',
            }}
          >
            <div
              style={{
                position: 'relative',
                backgroundColor: '#e2e8f0',
              }}
            >
              {room.imageUrl ? (
                <img
                  src={room.imageUrl}
                  alt={room.title}
                  style={{
                    width: '100%',
                    height: '260px',
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              ) : (
                <div
                  style={{
                    height: '260px',
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'center',
                    color: '#64748b',
                  }}
                >
                  Photograph unavailable
                </div>
              )}

              <span
                style={{
                  position: 'absolute',
                  top: '14px',
                  left: '14px',
                  padding: '7px 12px',
                  backgroundColor: 'rgba(255,255,255,0.95)',
                  color: '#334155',
                  borderRadius: '20px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {room.category}
              </span>

              <span
                style={{
                  position: 'absolute',
                  top: '14px',
                  right: '14px',
                  padding: '7px 12px',
                  backgroundColor: isPublished
                    ? '#166534'
                    : '#334155',
                  color: '#ffffff',
                  borderRadius: '20px',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                {isPublished ? 'Published' : 'Private'}
              </span>
            </div>

            <div
              style={{
                padding: '20px',
              }}
            >
              <h3
                style={{
                  marginTop: 0,
                  marginBottom: '12px',
                  fontSize: '20px',
                  color: '#0f172a',
                }}
              >
                {room.title}
              </h3>

              <p
                style={{
                  color: '#64748b',
                  fontSize: '14px',
                  marginBottom: '20px',
                }}
              >
                Created{' '}
                {new Date(
                  room.created_at
                ).toLocaleDateString()}
              </p>

              <p
                role="status"
                style={{
                  color: '#475569',
                  fontSize: '14px',
                  marginBottom: '12px',
                }}
              >
                {isPublished
                  ? 'Signed-in RoomFolk members can see this room and its furniture tags.'
                  : 'Only you can see this room.'}
              </p>

              <button
                type="button"
                aria-label={`${
                  isPublished ? 'Unpublish' : 'Publish'
                } ${room.title}`}
                onClick={() =>
                  void changePublished(room.id, !isPublished)
                }
                disabled={loading || savingRoomId !== null}
                style={{
                  width: '100%',
                  padding: '13px 16px',
                  marginBottom: '12px',
                  backgroundColor: isPublished
                    ? '#ffffff'
                    : '#166534',
                  color: isPublished ? '#334155' : '#ffffff',
                  border: isPublished
                    ? '1px solid #cbd5e1'
                    : '1px solid #166534',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: 700,
                  cursor: isSaving ? 'wait' : 'pointer',
                  opacity:
                    loading || savingRoomId !== null ? 0.6 : 1,
                }}
              >
                {isSaving
                  ? 'Saving...'
                  : isPublished
                    ? 'Unpublish Room'
                    : 'Publish Room'}
              </button>

              {publishError?.roomId === room.id && (
                <p
                  role="alert"
                  style={{
                    color: '#b91c1c',
                    fontSize: '14px',
                    marginBottom: '12px',
                  }}
                >
                  {publishError.text}
                </p>
              )}

              {room.imageUrl && (
                <button
                  type="button"
                  onClick={() =>
                    setEditingRoomId(
                      editingRoomId === room.id
                        ? null
                        : room.id
                    )
                  }
                  style={{
                    width: '100%',
                    padding: '13px 16px',
                    backgroundColor:
                      editingRoomId === room.id
                        ? '#475569'
                        : '#2563eb',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {editingRoomId === room.id
                    ? 'Close Furniture Editor'
                    : 'Edit Furniture Tags'}
                </button>
              )}

              {editingRoomId === room.id &&
                room.imageUrl && (
                  <div
                    style={{
                      marginTop: '20px',
                    }}
                  >
                    <ProductTagEditor
                      roomId={room.id}
                      imageUrl={room.imageUrl}
                    />
                  </div>
                )}
            </div>
          </article>
          )
        })}
      </div>
    </section>
  )
}
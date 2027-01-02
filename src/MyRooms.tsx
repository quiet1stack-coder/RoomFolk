import { useCallback, useEffect, useState } from 'react'
import { explain, PlainError } from './lib/errors'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import LoadError from './LoadError'
import ProductTagEditor from './ProductTagEditor'
import RoomPhoto from './RoomPhoto'

type Room = {
  id: string
  owner_id: string
  title: string
  category: string
  photo_path: string | null
  is_public: boolean
  created_at: string
}

type MyRoomsProps = {
  refreshKey: number
}

export default function MyRooms({
  refreshKey,
}: MyRoomsProps) {
  const [rooms, setRooms] = useState<Room[]>([])
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')

  const [editingRoomId, setEditingRoomId] =
    useState<string | null>(null)

  const [savingRoomId, setSavingRoomId] =
    useState<string | null>(null)

  const [publishError, setPublishError] =
    useState<{ roomId: string; text: string } | null>(null)

  const loadRooms = useCallback(async () => {
    setLoading(true)
    setMessage('')
    setPublishError(null)

    try {
      const userId = await signedInUserId()

      const { data, error } = await supabase
        .from('rooms')
        .select(
          'id, owner_id, title, category, photo_path, is_public, created_at'
        )
        .eq('owner_id', userId)
        .order('created_at', { ascending: false })

      if (error) throw error

      setRooms(data ?? [])
    } catch (error) {
      // Rooms that were already showing stay on the page.
      setMessage(explain('Your rooms could not be loaded.', error))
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

      if (error) throw error

      if (!data || data.is_public !== isPublic) {
        throw new PlainError(
          'The change was not saved. Choose Refresh Rooms and try again.'
        )
      }

      setRooms((current) =>
        current.map((room) =>
          room.id === roomId ? { ...room, is_public: isPublic } : room
        )
      )
    } catch (error) {
      setPublishError({
        roomId,
        text: explain(
          `This room could not be ${
            isPublic ? 'published' : 'unpublished'
          }.`,
          error
        ),
      })
    } finally {
      setSavingRoomId(null)
    }
  }

  useEffect(() => {
    void loadRooms()
  }, [loadRooms, refreshKey])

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

      {message && (
        <LoadError text={message} onRetry={() => void loadRooms()} />
      )}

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
          const isPublished = room.is_public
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
              <RoomPhoto
                path={room.photo_path}
                title={room.title}
                cropped
              />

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

              {room.photo_path && (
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
                room.photo_path && (
                  <div
                    style={{
                      marginTop: '20px',
                    }}
                  >
                    <ProductTagEditor
                      roomId={room.id}
                      photoPath={room.photo_path}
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
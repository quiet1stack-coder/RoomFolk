import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import { validProductUrl } from './lib/rooms'
import { signedInUserId } from './lib/signedInUserId'
import { supabase } from './lib/supabase'
import { useRoomPhoto } from './lib/useRoomPhoto'
import LoadError from './LoadError'

type ProductTag = {
  id: string
  room_id: string
  owner_id: string
  x_pct: number
  y_pct: number
  name: string
  retailer: string | null
  product_url: string | null
}

type Position = {
  x: number
  y: number
}

type ProductTagEditorProps = {
  roomId: string
  photoPath: string
  // Empty for the room's first photo.
  photoId: string | null
}

const TAG_COLUMNS =
  'id, room_id, owner_id, x_pct, y_pct, name, retailer, product_url'

function validateProduct(
  name: string,
  retailer: string,
  productUrl: string
): string | null {
  if (name.length < 2 || name.length > 100) {
    return 'Product name must contain 2 to 100 characters.'
  }

  if (retailer.length > 100) {
    return 'Retailer name must be 100 characters or fewer.'
  }

  if (productUrl) {
    if (/^http:/i.test(productUrl)) {
      return 'Shopping links must start with https:// so they are safe to open.'
    }

    // A real shop address always has a dot in it, as in shop.com.
    const link = validProductUrl(productUrl)

    if (!link || !new URL(link).hostname.includes('.')) {
      return 'That shopping link does not look right. Copy the whole address from the shop’s page and paste it here.'
    }

    if (productUrl.length > 2048) {
      return 'That shopping link is too long. Try the shop’s Share button for a shorter one.'
    }
  }

  return null
}

// People often paste "shop.com/sofa", so add the missing beginning.
function completeUrl(text: string): string {
  const url = text.trim()

  return !url || /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`
}

export default function ProductTagEditor({
  roomId,
  photoPath,
  photoId,
}: ProductTagEditorProps) {
  const photo = useRoomPhoto(photoPath)

  const [tags, setTags] = useState<ProductTag[]>([])

  const [position, setPosition] = useState<Position | null>(null)

  const [name, setName] = useState('')
  const [retailer, setRetailer] = useState('')
  const [productUrl, setProductUrl] = useState('')

  const [selectedTag, setSelectedTag] =
    useState<ProductTag | null>(null)

  const [editingTag, setEditingTag] =
    useState<ProductTag | null>(null)

  const [editName, setEditName] = useState('')
  const [editRetailer, setEditRetailer] = useState('')
  const [editProductUrl, setEditProductUrl] = useState('')

  const [movingTag, setMovingTag] =
    useState<ProductTag | null>(null)

  const [movePosition, setMovePosition] =
    useState<Position | null>(null)

  const [currentUserId, setCurrentUserId] =
    useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [loadError, setLoadError] = useState('')

  const loadTags = useCallback(async () => {
    setLoading(true)

    try {
      setCurrentUserId(await signedInUserId())

      const query = supabase
        .from('product_tags')
        .select(TAG_COLUMNS)
        .eq('room_id', roomId)

      // Only the markers on this photograph.
      const { data, error } = await (
        photoId ? query.eq('photo_id', photoId) : query.is('photo_id', null)
      ).order('id', { ascending: true })

      if (error) throw error

      setTags((data ?? []) as ProductTag[])
      setLoadError('')
    } catch (error) {
      setLoadError(
        explain('Your furniture tags could not be loaded.', error)
      )
    } finally {
      setLoading(false)
    }
  }, [roomId, photoId])

  useEffect(() => {
    void loadTags()
  }, [loadTags])

  function handleImageClick(
    event: MouseEvent<HTMLImageElement>
  ) {
    if (saving) {
      return
    }

    const rect = event.currentTarget.getBoundingClientRect()

    if (rect.width === 0 || rect.height === 0) {
      return
    }

    const x =
      ((event.clientX - rect.left) / rect.width) * 100

    const y =
      ((event.clientY - rect.top) / rect.height) * 100

    const newPosition: Position = {
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    }

    if (movingTag) {
      setMovePosition(newPosition)
      setMessage('New position selected. Click Save Position.')
      return
    }

    setPosition(newPosition)
    setSelectedTag(null)
    setEditingTag(null)
    setMessage('')
  }

  async function saveTag(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (!position) {
      setMessage('Click the photograph first.')
      return
    }

    const cleanName = name.trim()
    const cleanRetailer = retailer.trim()
    const cleanUrl = completeUrl(productUrl)

    const validationError = validateProduct(
      cleanName,
      cleanRetailer,
      cleanUrl
    )

    if (validationError) {
      setMessage(validationError)
      return
    }

    setSaving(true)
    setMessage('Saving product tag...')

    try {
      const userId = await signedInUserId()

      const { error } = await supabase
        .from('product_tags')
        .insert({
          room_id: roomId,
          photo_id: photoId,
          owner_id: userId,
          x_pct: position.x,
          y_pct: position.y,
          name: cleanName,
          retailer: cleanRetailer || null,
          product_url: cleanUrl || null,
        })

      if (error) throw error

      setPosition(null)
      setName('')
      setRetailer('')
      setProductUrl('')

      await loadTags()

      setMessage('Product tag saved successfully!')
    } catch (error) {
      setMessage(explain('Your furniture tag could not be saved.', error))
    } finally {
      setSaving(false)
    }
  }

  function startEditingTag(tag: ProductTag) {
    if (tag.owner_id !== currentUserId) {
      setMessage('You cannot edit another user’s tag.')
      return
    }

    setEditingTag(tag)
    setEditName(tag.name)
    setEditRetailer(tag.retailer ?? '')
    setEditProductUrl(tag.product_url ?? '')

    setMovingTag(null)
    setMovePosition(null)
    setPosition(null)
    setMessage('')
  }

  async function updateProductTag(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault()

    if (!editingTag) {
      return
    }

    const cleanName = editName.trim()
    const cleanRetailer = editRetailer.trim()
    const cleanUrl = completeUrl(editProductUrl)

    const validationError = validateProduct(
      cleanName,
      cleanRetailer,
      cleanUrl
    )

    if (validationError) {
      setMessage(validationError)
      return
    }

    setSaving(true)
    setMessage('Updating product tag...')

    try {
      const userId = await signedInUserId()

      if (editingTag.owner_id !== userId) {
        throw new PlainError('You do not own this tag.')
      }

      const { data, error } = await supabase
        .from('product_tags')
        .update({
          name: cleanName,
          retailer: cleanRetailer || null,
          product_url: cleanUrl || null,
        })
        .eq('id', editingTag.id)
        .eq('room_id', roomId)
        .eq('owner_id', userId)
        .select('id')

      if (error) throw error

      if (!data || data.length !== 1) {
        throw new PlainError(
          'This tag is no longer there. Close the editor and open it again.'
        )
      }

      setEditingTag(null)
      setSelectedTag(null)

      await loadTags()

      setMessage('Product tag updated successfully!')
    } catch (error) {
      setMessage(explain('Your furniture tag could not be updated.', error))
    } finally {
      setSaving(false)
    }
  }

  function startMovingTag(tag: ProductTag) {
    if (tag.owner_id !== currentUserId) {
      setMessage('You cannot move another user’s tag.')
      return
    }

    setMovingTag(tag)

    setMovePosition({
      x: tag.x_pct,
      y: tag.y_pct,
    })

    setPosition(null)
    setEditingTag(null)
    setSelectedTag(null)

    setMessage(
      'Click the photograph to select a new marker position.'
    )
  }

  function cancelMovingTag() {
    setMovingTag(null)
    setMovePosition(null)
    setMessage('Marker movement cancelled.')
  }

  async function saveMarkerPosition() {
    if (!movingTag || !movePosition) {
      setMessage('Select a marker position first.')
      return
    }

    setSaving(true)
    setMessage('Saving marker position...')

    try {
      const userId = await signedInUserId()

      if (movingTag.owner_id !== userId) {
        throw new PlainError('You do not own this marker.')
      }

      const { data, error } = await supabase
        .from('product_tags')
        .update({
          x_pct: movePosition.x,
          y_pct: movePosition.y,
        })
        .eq('id', movingTag.id)
        .eq('room_id', roomId)
        .eq('owner_id', userId)
        .select('id')

      if (error) throw error

      if (!data || data.length !== 1) {
        throw new PlainError(
          'This tag is no longer there. Close the editor and open it again.'
        )
      }

      setMovingTag(null)
      setMovePosition(null)

      await loadTags()

      setMessage('Marker position updated successfully!')
    } catch (error) {
      setMessage(explain('The marker could not be moved.', error))
    } finally {
      setSaving(false)
    }
  }

  async function deleteProductTag(tag: ProductTag) {
    if (tag.owner_id !== currentUserId) {
      setMessage('You cannot delete another user’s tag.')
      return
    }

    const confirmed = window.confirm(
      `Are you sure you want to delete "${tag.name}"?\n\nThis action cannot be undone.`
    )

    if (!confirmed) {
      return
    }

    setSaving(true)
    setMessage('Deleting product tag...')

    try {
      const userId = await signedInUserId()

      if (tag.owner_id !== userId) {
        throw new PlainError('You do not own this tag.')
      }

      const { data, error } = await supabase
        .from('product_tags')
        .delete()
        .eq('id', tag.id)
        .eq('room_id', roomId)
        .eq('owner_id', userId)
        .select('id')

      if (error) throw error

      if (!data || data.length !== 1) {
        throw new PlainError(
          'This tag is no longer there. Close the editor and open it again.'
        )
      }

      setSelectedTag(null)
      setEditingTag(null)
      setMovingTag(null)
      setMovePosition(null)
      setPosition(null)

      await loadTags()

      setMessage('Product tag deleted successfully!')
    } catch (error) {
      setMessage(explain('Your furniture tag could not be deleted.', error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      style={{
        marginTop: '20px',
        padding: '20px',
        border: '1px solid #ddd',
        borderRadius: '10px',
      }}
    >
      <h3>Interactive Furniture Tags</h3>

      <p>
        <div
  style={{
    padding: '20px',
    marginBottom: '20px',
    backgroundColor: '#eff6ff',
    border: '1px solid #bfdbfe',
    borderRadius: '12px',
  }}
>
  <h3
    style={{
      marginTop: 0,
      marginBottom: '10px',
      color: '#1e40af',
      fontSize: '20px',
    }}
  >
    Interactive Furniture Tags
  </h3>

  <p
    style={{
      color: '#334155',
      marginBottom: '15px',
      lineHeight: 1.6,
    }}
  >
    Turn your room photograph into an interactive
    shopping experience.
  </p>

  <ol
    style={{
      paddingLeft: '20px',
      color: '#475569',
      lineHeight: 1.8,
      marginBottom: 0,
    }}
  >
    <li>
      Click a piece of furniture in your photograph.
    </li>

    <li>
      Enter its name, retailer, and shopping link.
    </li>

    <li>
      Save the product to create an interactive marker.
    </li>

    <li>
      Select a numbered marker to view, edit, move,
      or delete the product.
    </li>
  </ol>
</div>
      </p>

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '700px',
        }}
      >
        {photo.failed && (
          <LoadError
            text="Your photograph could not be loaded."
            onRetry={photo.retry}
          />
        )}

        {!photo.url && !photo.failed && <p>Loading photograph...</p>}

        {photo.url && (
        <img
          src={photo.url}
          alt="Room photograph for furniture tagging"
          onClick={handleImageClick}
          style={{
            display: 'block',
            width: '100%',
            height: 'auto',
            cursor: 'crosshair',
            borderRadius: '8px',
          }}
        />
        )}

        {photo.url && tags.map((tag, index) => (
          <button
            key={tag.id}
            type="button"
            onClick={() => {
              if (saving || movingTag) {
                return
              }

              setSelectedTag(tag)
              setEditingTag(null)
              setPosition(null)
              setMessage('')
            }}
            title={tag.name}
            aria-label={`View product: ${tag.name}`}
            style={{
  position: 'absolute',
  left: `${tag.x_pct}%`,
  top: `${tag.y_pct}%`,
  transform: 'translate(-50%, -50%)',
  width: '42px',
  height: '42px',
  borderRadius: '50%',
  border: '3px solid #ffffff',
  backgroundColor:
    selectedTag?.id === tag.id ? '#f59e0b' : '#2563eb',
  color: '#ffffff',
  cursor: 'pointer',
  fontWeight: 800,
  fontSize: '15px',
  boxShadow: '0 4px 12px rgba(0,0,0,0.35)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  transition: 'background-color 0.2s ease',
  zIndex: selectedTag?.id === tag.id ? 10 : 2,
}}
          >
            {index + 1}
          </button>
        ))}

        {position && (
          <div
            aria-label="New product marker"
            style={{
              position: 'absolute',
              left: `${position.x}%`,
              top: `${position.y}%`,
              transform: 'translate(-50%, -50%)',
              width: '24px',
              height: '24px',
              borderRadius: '50%',
              backgroundColor: '#16a34a',
              border: '2px solid white',
              pointerEvents: 'none',
            }}
          />
        )}

        {movingTag && movePosition && (
          <div
            aria-label="Marker movement preview"
            style={{
              position: 'absolute',
              left: `${movePosition.x}%`,
              top: `${movePosition.y}%`,
              transform: 'translate(-50%, -50%)',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              backgroundColor: '#f59e0b',
              border: '3px solid white',
              boxShadow: '0 0 8px rgba(0,0,0,0.4)',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>

            {selectedTag && (
        <div
          style={{
            marginTop: '20px',
            padding: '24px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            borderRadius: '16px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.08)',
            maxWidth: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div
            style={{
              marginBottom: '20px',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                padding: '6px 12px',
                backgroundColor: '#eff6ff',
                color: '#2563eb',
                borderRadius: '20px',
                fontSize: '12px',
                fontWeight: 700,
                marginBottom: '12px',
              }}
            >
              Tagged Product
            </span>

            <h4
              style={{
                fontSize: '22px',
                fontWeight: 700,
                color: '#0f172a',
                margin: '0 0 12px 0',
                overflowWrap: 'anywhere',
              }}
            >
              {selectedTag.name}
            </h4>

            <p
              style={{
                fontSize: '14px',
                color: '#64748b',
                margin: 0,
                overflowWrap: 'anywhere',
              }}
            >
              Retailer
            </p>

            <p
              style={{
                fontSize: '16px',
                fontWeight: 600,
                color: '#334155',
                marginTop: '5px',
                overflowWrap: 'anywhere',
              }}
            >
              {selectedTag.retailer || 'Not specified'}
            </p>
          </div>

          {selectedTag.product_url &&
            !validProductUrl(selectedTag.product_url) && (
            <p role="status" style={{ marginBottom: '12px' }}>
              Visitors can’t open this shopping link, because it
              doesn’t start with https://. Choose Edit Product to fix it.
            </p>
          )}

          {selectedTag.product_url && (
            <a
              href={selectedTag.product_url}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'block',
                padding: '14px 18px',
                backgroundColor: '#16a34a',
                color: '#ffffff',
                textDecoration: 'none',
                borderRadius: '10px',
                fontSize: '15px',
                fontWeight: 700,
                textAlign: 'center',
                marginBottom: '20px',
              }}
            >
              View Product ↗
            </a>
          )}

          {selectedTag.owner_id === currentUserId && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns:
                  'repeat(auto-fit, minmax(min(100%, 140px), 1fr))',
                gap: '10px',
                marginBottom: '15px',
              }}
            >
              <button
                type="button"
                onClick={() => startEditingTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '12px',
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Edit Product
              </button>

              <button
                type="button"
                onClick={() => startMovingTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '12px',
                  backgroundColor: '#fff7ed',
                  color: '#c2410c',
                  border: '1px solid #fed7aa',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Move Marker
              </button>

              <button
                type="button"
                onClick={() => void deleteProductTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '12px',
                  backgroundColor: '#fef2f2',
                  color: '#b91c1c',
                  border: '1px solid #fecaca',
                  borderRadius: '8px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Delete Product Tag
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSelectedTag(null)}
            disabled={saving}
            style={{
              width: '100%',
              padding: '12px',
              backgroundColor: '#f1f5f9',
              color: '#475569',
              border: 'none',
              borderRadius: '8px',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            Close Details
          </button>
        </div>
      )}
      {editingTag && (
        <form
          onSubmit={updateProductTag}
          style={{
            marginTop: '20px',
            display: 'grid',
            gap: '10px',
            maxWidth: '450px',
            padding: '15px',
            border: '1px solid #ddd',
            borderRadius: '8px',
          }}
        >
          <h4>Edit Product Information</h4>

          <label htmlFor="edit-product-name">
            Product Name
          </label>

          <input
            id="edit-product-name"
            type="text"
            value={editName}
            onChange={(event) => setEditName(event.target.value)}
            minLength={2}
            maxLength={100}
            required
          />

          <label htmlFor="edit-retailer">
            Retailer
          </label>

          <input
            id="edit-retailer"
            type="text"
            value={editRetailer}
            onChange={(event) => setEditRetailer(event.target.value)}
            maxLength={100}
          />

          <label htmlFor="edit-product-url">
            Shopping URL
          </label>

          <input
            id="edit-product-url"
            type="text"
            inputMode="url"
            value={editProductUrl}
            onChange={(event) => setEditProductUrl(event.target.value)}
          />

          <button type="submit" disabled={saving}>
            {saving ? 'Updating...' : 'Save Changes'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => setEditingTag(null)}
          >
            Cancel Editing
          </button>
        </form>
      )}

      {movingTag && (
        <div
          style={{
            marginTop: '15px',
            padding: '15px',
            border: '2px solid #f59e0b',
            borderRadius: '8px',
          }}
        >
          <h4>Move Furniture Marker</h4>

          <p>Moving: {movingTag.name}</p>

          <p>
            Click the photograph to select the new position.
          </p>

          <button
            type="button"
            onClick={() => void saveMarkerPosition()}
            disabled={saving || !movePosition}
            style={{
              padding: '10px',
              marginRight: '10px',
            }}
          >
            {saving ? 'Saving...' : 'Save Position'}
          </button>

          <button
            type="button"
            onClick={cancelMovingTag}
            disabled={saving}
            style={{ padding: '10px' }}
          >
            Cancel Move
          </button>
        </div>
      )}

      {position && (
        <form
          onSubmit={saveTag}
          style={{
            marginTop: '20px',
            display: 'grid',
            gap: '10px',
            maxWidth: '450px',
          }}
        >
          <h4>Add Product Information</h4>

          <label htmlFor="tag-name">
            Product Name
          </label>

          <input
            id="tag-name"
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Modern Gray Sofa"
            minLength={2}
            maxLength={100}
            required
          />

          <label htmlFor="tag-retailer">
            Retailer
          </label>

          <input
            id="tag-retailer"
            type="text"
            value={retailer}
            onChange={(event) => setRetailer(event.target.value)}
            placeholder="Furniture Store"
            maxLength={100}
          />

          <label htmlFor="tag-url">
            Shopping URL
          </label>

          <input
            id="tag-url"
            type="text"
            inputMode="url"
            value={productUrl}
            onChange={(event) => setProductUrl(event.target.value)}
            placeholder="https://example.com/product"
          />

          <button type="submit" disabled={saving}>
            {saving ? 'Saving...' : 'Save Product Tag'}
          </button>

          <button
            type="button"
            disabled={saving}
            onClick={() => {
              setPosition(null)
              setMessage('')
            }}
          >
            Cancel
          </button>
        </form>
      )}

      {loading && <p>Loading product tags...</p>}

      {loadError && (
        <LoadError text={loadError} onRetry={() => void loadTags()} />
      )}

      <p role="status">{message}</p>
    </section>
  )
}
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import { supabase } from './lib/supabase'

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
  imageUrl: string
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
    try {
      const url = new URL(productUrl)

      if (!['https:', 'http:'].includes(url.protocol)) {
        return 'Shopping URL must use HTTP or HTTPS.'
      }
    } catch {
      return 'Enter a valid shopping URL.'
    }
  }

  return null
}

export default function ProductTagEditor({
  roomId,
  imageUrl,
}: ProductTagEditorProps) {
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

  const loadTags = useCallback(async () => {
    setLoading(true)

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        setCurrentUserId(null)
        setTags([])
        throw new Error('Please sign in to view your tags.')
      }

      setCurrentUserId(authData.user.id)

      const { data, error } = await supabase
        .from('product_tags')
        .select(TAG_COLUMNS)
        .eq('room_id', roomId)
        .order('id', { ascending: true })

      if (error) {
        throw new Error(error.message)
      }

      setTags((data ?? []) as ProductTag[])
    } catch (error) {
      setTags([])

      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to load product tags.'
      )
    } finally {
      setLoading(false)
    }
  }, [roomId])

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
    const cleanUrl = productUrl.trim()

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
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const { error } = await supabase
        .from('product_tags')
        .insert({
          room_id: roomId,
          owner_id: authData.user.id,
          x_pct: position.x,
          y_pct: position.y,
          name: cleanName,
          retailer: cleanRetailer || null,
          product_url: cleanUrl || null,
        })

      if (error) {
        throw new Error(error.message)
      }

      setPosition(null)
      setName('')
      setRetailer('')
      setProductUrl('')

      await loadTags()

      setMessage('Product tag saved successfully!')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to save product tag.'
      )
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
    const cleanUrl = editProductUrl.trim()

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
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const userId = authData.user.id

      if (editingTag.owner_id !== userId) {
        throw new Error('You do not own this tag.')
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

      if (error) {
        throw new Error(error.message)
      }

      if (!data || data.length !== 1) {
        throw new Error('No product tag was updated.')
      }

      setEditingTag(null)
      setSelectedTag(null)

      await loadTags()

      setMessage('Product tag updated successfully!')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to update product tag.'
      )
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
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const userId = authData.user.id

      if (movingTag.owner_id !== userId) {
        throw new Error('You do not own this marker.')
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

      if (error) {
        throw new Error(error.message)
      }

      if (!data || data.length !== 1) {
        throw new Error('No marker position was updated.')
      }

      setMovingTag(null)
      setMovePosition(null)

      await loadTags()

      setMessage('Marker position updated successfully!')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to move marker.'
      )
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
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in first.')
      }

      const userId = authData.user.id

      if (tag.owner_id !== userId) {
        throw new Error('You do not own this tag.')
      }

      const { data, error } = await supabase
        .from('product_tags')
        .delete()
        .eq('id', tag.id)
        .eq('room_id', roomId)
        .eq('owner_id', userId)
        .select('id')

      if (error) {
        throw new Error(error.message)
      }

      if (!data || data.length !== 1) {
        throw new Error('No product tag was deleted.')
      }

      setSelectedTag(null)
      setEditingTag(null)
      setMovingTag(null)
      setMovePosition(null)
      setPosition(null)

      await loadTags()

      setMessage('Product tag deleted successfully!')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Unable to delete product tag.'
      )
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
        Click furniture in your photograph to add a product tag.
      </p>

      <div
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '700px',
        }}
      >
        <img
          src={imageUrl}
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

        {tags.map((tag, index) => (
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
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              border: '2px solid white',
              backgroundColor: '#2563eb',
              color: 'white',
              cursor: 'pointer',
              fontWeight: 'bold',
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
            marginTop: '15px',
            padding: '15px',
            border: '1px solid #ddd',
            borderRadius: '8px',
          }}
        >
          <h4>{selectedTag.name}</h4>

          <p>
            Retailer: {selectedTag.retailer || 'Not specified'}
          </p>

          {selectedTag.product_url && (
            <p>
              <a
                href={selectedTag.product_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                View Product
              </a>
            </p>
          )}

          {selectedTag.owner_id === currentUserId && (
            <>
              <button
                type="button"
                onClick={() => startEditingTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '10px',
                  marginRight: '10px',
                }}
              >
                Edit Product
              </button>

              <button
                type="button"
                onClick={() => startMovingTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '10px',
                  marginRight: '10px',
                }}
              >
                Move Marker
              </button>

              <button
                type="button"
                onClick={() => void deleteProductTag(selectedTag)}
                disabled={saving}
                style={{
                  padding: '10px',
                  marginRight: '10px',
                  backgroundColor: '#dc2626',
                  color: 'white',
                  border: 'none',
                  borderRadius: '5px',
                }}
              >
                Delete Product Tag
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setSelectedTag(null)}
            disabled={saving}
            style={{ padding: '10px' }}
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
            type="url"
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
            type="url"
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

      <p role="status">{message}</p>
    </section>
  )
}
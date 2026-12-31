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

export default function ProductTagEditor({
  roomId,
  imageUrl,
}: ProductTagEditorProps) {
  const [tags, setTags] = useState<ProductTag[]>([])
  const [position, setPosition] = useState<Position | null>(null)

  const [name, setName] = useState('')
  const [retailer, setRetailer] = useState('')
  const [productUrl, setProductUrl] = useState('')

  const [selectedTag, setSelectedTag] = useState<ProductTag | null>(null)
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')

  const loadTags = useCallback(async () => {
    setLoading(true)

    const { data, error } = await supabase
      .from('product_tags')
      .select(
        'id, room_id, owner_id, x_pct, y_pct, name, retailer, product_url'
      )
      .eq('room_id', roomId)

    if (error) {
      setMessage(`Unable to load tags: ${error.message}`)
      setTags([])
    } else {
      setTags((data ?? []) as ProductTag[])
      setMessage('')
    }

    setLoading(false)
  }, [roomId])

  useEffect(() => {
    void loadTags()
  }, [loadTags])

  function handleImageClick(event: MouseEvent<HTMLImageElement>) {
    const rect = event.currentTarget.getBoundingClientRect()

    if (rect.width === 0 || rect.height === 0) {
      return
    }

    const x = ((event.clientX - rect.left) / rect.width) * 100
    const y = ((event.clientY - rect.top) / rect.height) * 100

    setPosition({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    })

    setSelectedTag(null)
    setMessage('')
  }

  async function saveTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!position) {
      setMessage('Click the photograph to choose a position.')
      return
    }

    const cleanName = name.trim()
    const cleanRetailer = retailer.trim()
    const cleanUrl = productUrl.trim()

    if (cleanName.length < 2 || cleanName.length > 100) {
      setMessage('Product name must contain 2 to 100 characters.')
      return
    }

    if (cleanRetailer.length > 100) {
      setMessage('Retailer name must be 100 characters or fewer.')
      return
    }

    if (cleanUrl) {
      try {
        const parsedUrl = new URL(cleanUrl)

        if (!['https:', 'http:'].includes(parsedUrl.protocol)) {
          throw new Error('Invalid URL protocol')
        }
      } catch {
        setMessage('Enter a valid HTTP or HTTPS shopping URL.')
        return
      }
    }

    setSaving(true)
    setMessage('Saving product tag...')

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser()

      if (authError || !authData.user) {
        throw new Error('Please sign in to create a product tag.')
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
        error instanceof Error ? error.message : 'Unable to save tag.'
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

      <p>Click an item in your room photograph to place a marker.</p>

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
              setSelectedTag(tag)
              setPosition(null)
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
      </div>

      {selectedTag && (
        <div style={{ marginTop: '15px' }}>
          <h4>{selectedTag.name}</h4>

          <p>
            Retailer: {selectedTag.retailer || 'Not specified'}
          </p>

          {selectedTag.product_url && (
            <a
              href={selectedTag.product_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              View Product
            </a>
          )}

          <br />

          <button
            type="button"
            onClick={() => setSelectedTag(null)}
          >
            Close Details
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

          <label htmlFor="tag-name">Product Name</label>

          <input
            id="tag-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Modern Gray Sofa"
            maxLength={100}
            required
          />

          <label htmlFor="tag-retailer">Retailer</label>

          <input
            id="tag-retailer"
            value={retailer}
            onChange={(event) => setRetailer(event.target.value)}
            placeholder="Furniture Store"
            maxLength={100}
          />

          <label htmlFor="tag-url">Shopping URL</label>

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
            onClick={() => setPosition(null)}
            disabled={saving}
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
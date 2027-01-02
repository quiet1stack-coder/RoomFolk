import type { FormEvent, MouseEvent } from 'react'
import { completeUrl, validateProduct } from './lib/productTags'

export type DraftTag = {
  key: string
  x: number
  y: number
  name: string
  retailer: string
  productUrl: string
}

// A photo that has been chosen but not uploaded. Nothing here is saved yet.
export type Draft = {
  key: string
  photo: Blob
  url: string
  tags: DraftTag[]
  // The furniture tag whose form is open, if any.
  open: DraftTag | null
  error: string
}

type DraftPhotoProps = {
  draft: Draft
  number: number
  disabled: boolean
  onChange: (changes: Partial<Draft>) => void
  onRemove: () => void
}

// One chosen photo on the Create Room page, with its furniture tags.
export default function DraftPhoto({
  draft,
  number,
  disabled,
  onChange,
  onRemove,
}: DraftPhotoProps) {
  const { tags, open } = draft
  const isNew = open !== null && !tags.some((tag) => tag.key === open.key)

  // Starts a new tag, or moves the marker of the one being edited.
  function placeMarker(event: MouseEvent<HTMLImageElement>) {
    if (disabled) return

    const box = event.currentTarget.getBoundingClientRect()

    if (box.width === 0 || box.height === 0) return

    const percent = (value: number) => Math.max(0, Math.min(100, value * 100))

    const place = {
      x: percent((event.clientX - box.left) / box.width),
      y: percent((event.clientY - box.top) / box.height),
    }

    onChange({
      error: '',
      open: open
        ? { ...open, ...place }
        : {
            key: crypto.randomUUID(),
            ...place,
            name: '',
            retailer: '',
            productUrl: '',
          },
    })
  }

  function keepTag(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!open) return

    const tag = {
      ...open,
      name: open.name.trim(),
      retailer: open.retailer.trim(),
      productUrl: completeUrl(open.productUrl),
    }

    const problem = validateProduct(tag.name, tag.retailer, tag.productUrl)

    if (problem) {
      onChange({ error: problem })
      return
    }

    onChange({
      tags: isNew
        ? [...tags, tag]
        : tags.map((current) => (current.key === tag.key ? tag : current)),
      open: null,
      error: '',
    })
  }

  function edit(changes: Partial<DraftTag>) {
    if (open) onChange({ open: { ...open, ...changes }, error: '' })
  }

  function removePhoto() {
    const work = tags.length + (open ? 1 : 0)

    if (
      work === 0 ||
      window.confirm(`Remove photo ${number} and its furniture tags?`)
    ) {
      onRemove()
    }
  }

  const id = (field: string) => `draft-${field}-${draft.key}`

  return (
    <section className="rf-edit-photo" aria-label={`Photo ${number}`}>
      <p>
        <strong>Photo {number}</strong>
        {number === 1 && ' (people see this one first)'}
      </p>

      <div className="rf-draft-photo">
        <img
          src={draft.url}
          alt={`Photo ${number}. Click furniture to tag it.`}
          onClick={placeMarker}
        />

        {tags.map(
          (tag, index) =>
            tag.key !== open?.key && (
              <button
                key={tag.key}
                type="button"
                className="rf-marker"
                title={tag.name}
                aria-label={`Edit ${tag.name}`}
                onClick={() => onChange({ open: tag, error: '' })}
                // One form at a time, so nothing typed is lost.
                disabled={disabled || open !== null}
                style={{ left: `${tag.x}%`, top: `${tag.y}%` }}
              >
                {index + 1}
              </button>
            )
        )}

        {open && (
          <span
            className="rf-marker rf-marker-open"
            aria-hidden="true"
            style={{ left: `${open.x}%`, top: `${open.y}%` }}
          />
        )}
      </div>

      {open ? (
        <form onSubmit={keepTag}>
          <p>
            <strong>{isNew ? 'New furniture tag' : 'Edit furniture tag'}</strong>
            . Click the photo again to move its marker.
          </p>

          <label htmlFor={id('name')}>Product name</label>
          <input
            id={id('name')}
            type="text"
            value={open.name}
            onChange={(event) => edit({ name: event.target.value })}
            placeholder="Modern Gray Sofa"
            minLength={2}
            maxLength={100}
            required
            disabled={disabled}
          />

          <label htmlFor={id('retailer')}>Retailer (optional)</label>
          <input
            id={id('retailer')}
            type="text"
            value={open.retailer}
            onChange={(event) => edit({ retailer: event.target.value })}
            placeholder="Furniture Store"
            maxLength={100}
            disabled={disabled}
          />

          <label htmlFor={id('link')}>Shopping link (optional)</label>
          <input
            id={id('link')}
            type="text"
            inputMode="url"
            value={open.productUrl}
            onChange={(event) => edit({ productUrl: event.target.value })}
            placeholder="https://example.com/product"
            disabled={disabled}
          />

          {draft.error && (
            <p role="alert" className="rf-error">
              {draft.error}
            </p>
          )}

          <div className="rf-dialog-buttons">
            <button
              type="submit"
              className="rf-primary-button"
              disabled={disabled}
            >
              {isNew ? 'Add Tag' : 'Update Tag'}
            </button>

            {!isNew && (
              <button
                type="button"
                className="rf-secondary-button"
                onClick={() =>
                  onChange({
                    tags: tags.filter((tag) => tag.key !== open.key),
                    open: null,
                    error: '',
                  })
                }
                disabled={disabled}
              >
                Remove Tag
              </button>
            )}

            <button
              type="button"
              className="rf-secondary-button"
              onClick={() => onChange({ open: null, error: '' })}
              disabled={disabled}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : tags.length === 0 ? (
        <p>Click a piece of furniture in the photo to tag it.</p>
      ) : (
        <ol className="rf-draft-tags">
          {tags.map((tag) => (
            <li key={tag.key}>
              <button
                type="button"
                className="rf-link-button"
                onClick={() => onChange({ open: tag, error: '' })}
                disabled={disabled}
              >
                {tag.name}
              </button>
              {tag.retailer && ` from ${tag.retailer}`}
            </li>
          ))}
        </ol>
      )}

      <div className="rf-dialog-buttons">
        <button
          type="button"
          className="rf-secondary-button"
          aria-label={`Remove photo ${number}`}
          onClick={removePhoto}
          disabled={disabled}
        >
          Remove Photo
        </button>
      </div>
    </section>
  )
}

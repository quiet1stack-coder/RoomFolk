import { useRef } from 'react'
import type { ChangeEvent, FormEvent, MouseEvent } from 'react'
import { completeUrl, validateProduct } from './lib/productTags'
import { PHOTO_TYPES } from './lib/roomPhotos'
import type { Draft, DraftTag } from './lib/saveRoom'
import { useNearScreen } from './lib/useNearScreen'
import { useRoomPhoto } from './lib/useRoomPhoto'
import LoadError from './LoadError'

type DraftPhotoProps = {
  draft: Draft
  number: number
  total: number
  disabled: boolean
  onChange: (changes: Partial<Draft>) => void
  onReplace: (file: File) => void
  onRemove: () => void
  // -1 moves the photo earlier, and 1 moves it later.
  onMove: (by: -1 | 1) => void
}

// One photo in the room form, with its furniture tags.
export default function DraftPhoto({
  draft,
  number,
  total,
  disabled,
  onChange,
  onReplace,
  onRemove,
  onMove,
}: DraftPhotoProps) {
  const { source, tags, open } = draft

  const fileInput = useRef<HTMLInputElement>(null)

  // Photos the room already has are downloaded when they come near the screen.
  const [box, near] = useNearScreen<HTMLDivElement>()
  const saved = useRoomPhoto('path' in source ? source.path : null, near)
  const url = 'url' in source ? source.url : saved.url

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
      message: '',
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
      onChange({ message: problem })
      return
    }

    onChange({
      tags: isNew
        ? [...tags, tag]
        : tags.map((current) => (current.key === tag.key ? tag : current)),
      open: null,
      message: '',
    })
  }

  function edit(changes: Partial<DraftTag>) {
    if (open) onChange({ open: { ...open, ...changes }, message: '' })
  }

  function chooseReplacement(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]

    // Lets the same file be chosen again.
    event.target.value = ''

    if (file) onReplace(file)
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

      <div ref={box} className="rf-draft-photo">
        {url ? (
          <img
            src={url}
            alt={`Photo ${number}. Click furniture to tag it.`}
            onClick={placeMarker}
          />
        ) : (
          <div className="rf-photo-empty">
            {saved.failed ? (
              <LoadError text="Photo unavailable" onRetry={saved.retry} />
            ) : (
              'Loading photo...'
            )}
          </div>
        )}

        {tags.map(
          (tag, index) =>
            url &&
            tag.key !== open?.key && (
              <button
                key={tag.key}
                type="button"
                className="rf-marker"
                title={tag.name}
                aria-label={`Edit ${tag.name}`}
                onClick={() => onChange({ open: tag, message: '' })}
                // One form at a time, so nothing typed is lost.
                disabled={disabled || open !== null}
                style={{ left: `${tag.x}%`, top: `${tag.y}%` }}
              >
                {index + 1}
              </button>
            )
        )}

        {url && open && (
          <span
            className="rf-marker rf-marker-open"
            aria-hidden="true"
            style={{ left: `${open.x}%`, top: `${open.y}%` }}
          />
        )}
      </div>

      {draft.message && (
        <p role="alert" className="rf-error">
          {draft.message}
        </p>
      )}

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
                    message: '',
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
              onClick={() => onChange({ open: null, message: '' })}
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
                onClick={() => onChange({ open: tag, message: '' })}
                disabled={disabled}
              >
                {tag.name}
              </button>
              {tag.retailer && ` from ${tag.retailer}`}
            </li>
          ))}
        </ol>
      )}

      <input
        ref={fileInput}
        type="file"
        hidden
        aria-label={`New file for photo ${number}`}
        accept={PHOTO_TYPES.join(',')}
        onChange={chooseReplacement}
      />

      <div className="rf-dialog-buttons">
        {total > 1 && (
          <>
            <button
              type="button"
              className="rf-secondary-button"
              aria-label={`Move photo ${number} up`}
              onClick={() => onMove(-1)}
              disabled={disabled || number === 1}
            >
              ↑ Up
            </button>

            <button
              type="button"
              className="rf-secondary-button"
              aria-label={`Move photo ${number} down`}
              onClick={() => onMove(1)}
              disabled={disabled || number === total}
            >
              ↓ Down
            </button>
          </>
        )}

        <button
          type="button"
          className="rf-secondary-button"
          aria-label={`Replace photo ${number}`}
          onClick={() => fileInput.current?.click()}
          disabled={disabled}
        >
          Replace
        </button>

        <button
          type="button"
          className="rf-secondary-button"
          aria-label={`Remove photo ${number}`}
          onClick={removePhoto}
          disabled={disabled}
        >
          Remove
        </button>
      </div>
    </section>
  )
}

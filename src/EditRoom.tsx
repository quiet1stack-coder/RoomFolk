import { useState } from 'react'
import type { FormEvent } from 'react'
import { explain, PlainError } from './lib/errors'
import { ROOM_CATEGORIES } from './lib/roomCategories'
import { supabase } from './lib/supabase'
import type { Room } from './MyRooms'

type EditRoomProps = {
  room: Room
  disabled: boolean
  onSaving: (saving: boolean) => void
  onSaved: (details: Pick<Room, 'title' | 'category'>) => void
  onCancel: () => void
}

// Early rooms were saved as "living room", and the list has "Living Room".
function listedCategory(category: string): string {
  return (
    ROOM_CATEGORIES.find(
      (listed) => listed.toLowerCase() === category.toLowerCase()
    ) ?? category
  )
}

// A room's title and category. Its photos are in EditPhotos.
export default function EditRoom({
  room,
  disabled,
  onSaving,
  onSaved,
  onCancel,
}: EditRoomProps) {
  const [title, setTitle] = useState(room.title)
  const [category, setCategory] = useState(listedCategory(room.category))
  const [error, setError] = useState('')

  const categories = ROOM_CATEGORIES.includes(category)
    ? ROOM_CATEGORIES
    : [category, ...ROOM_CATEGORIES]

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const cleanTitle = title.trim()

    if (cleanTitle.length < 3 || cleanTitle.length > 100) {
      setError('Room title must contain 3 to 100 characters.')
      return
    }

    onSaving(true)
    setError('')

    try {
      const { data, error: saveError } = await supabase
        .from('rooms')
        .update({ title: cleanTitle, category })
        .eq('id', room.id)
        .select('title, category')
        .maybeSingle()

      if (saveError) throw saveError

      if (!data) {
        throw new PlainError(
          'This room is no longer there. Choose Refresh Rooms.'
        )
      }

      onSaved(data)
    } catch (err) {
      setError(explain('Your changes could not be saved.', err))
    } finally {
      onSaving(false)
    }
  }

  const id = (field: string) => `edit-room-${field}-${room.id}`

  return (
    <form className="rf-edit-room" onSubmit={(event) => void save(event)}>
      <label htmlFor={id('title')}>Room title</label>

      <input
        id={id('title')}
        type="text"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        minLength={3}
        maxLength={100}
        required
        disabled={disabled}
      />

      <label htmlFor={id('category')}>Category</label>

      <select
        id={id('category')}
        value={category}
        onChange={(event) => setCategory(event.target.value)}
        disabled={disabled}
      >
        {categories.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>

      {error && (
        <p role="alert" className="rf-error">
          {error}
        </p>
      )}

      <div className="rf-dialog-buttons">
        <button
          type="submit"
          className="rf-primary-button"
          disabled={disabled}
        >
          {disabled ? 'Saving...' : 'Save Changes'}
        </button>

        <button
          type="button"
          className="rf-secondary-button"
          onClick={onCancel}
          disabled={disabled}
        >
          Cancel
        </button>
      </div>
    </form>
  )
}

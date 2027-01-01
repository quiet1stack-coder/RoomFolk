import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import RoomSecurityTest from './RoomSecurityTest'
import RoomPhotoUpload from './RoomPhotoUpload'
import PhotoSecurityTest from './PhotoSecurityTest'
import PhotoDeleteTest from './PhotoDeleteTest'
import CreateRoomPost from './CreateRoomPost'
import MyRooms from './MyRooms'
import ProductTagSecurityTest from './ProductTagSecurityTest'
import DiscoverRooms from './DiscoverRooms'
import EditCreatorProfile from "./EditCreatorProfile";

export default function App() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [user, setUser] = useState<User | null>(null)
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [roomsRefreshKey, setRoomsRefreshKey] = useState(0)

  useEffect(() => {
    supabase.auth.getUser().then(({ data, error }) => {
      if (!error) {
        setUser(data.user)
      }
    })

    const { data: listener } =
      supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user ?? null)
      })

    return () => {
      listener.subscription.unsubscribe()
    }
  }, [])

  async function signUp(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setLoading(true)
    setMessage('')

    const { error } = await supabase.auth.signUp({
      email,
      password,
    })

    if (error) {
      setMessage(error.message)
    } else {
      setMessage(
        'Registration submitted. Check your email for confirmation.'
      )
    }

    setLoading(false)
  }

  async function signIn() {
    setLoading(true)
    setMessage('')

    const { error } =
      await supabase.auth.signInWithPassword({
        email,
        password,
      })

    if (error) {
      setMessage(error.message)
    } else {
      setMessage('Successfully signed in!')
    }

    setLoading(false)
  }

  async function signOut() {
    setLoading(true)

    const { error } = await supabase.auth.signOut()

    if (error) {
      setMessage(error.message)
    } else {
      setUser(null)
      setMessage('Successfully signed out.')
    }

    setLoading(false)
  }

  return (
    <main
      style={{
        maxWidth: '450px',
        margin: '60px auto',
        padding: '24px',
        fontFamily: 'Arial, sans-serif',
      }}
    >
      <h1>RoomFolk</h1>

      <p>Share your space. Discover your style.</p>

      {user ? (
        <section>
          <h2>Welcome to RoomFolk!</h2>

          <p>Signed in as: {user.email}</p>

          <button
            type="button"
            onClick={signOut}
            disabled={loading}
          >
            Sign Out
          </button>

          <RoomSecurityTest />
          <RoomPhotoUpload />
          <PhotoSecurityTest />
          <PhotoDeleteTest />
          <CreateRoomPost
            onRoomCreated={() => {
              setRoomsRefreshKey((current) => current + 1)
            }}
          />
          <MyRooms refreshKey={roomsRefreshKey} />
          <ProductTagSecurityTest />
          <DiscoverRooms />
          <EditCreatorProfile userId={user.id} />
        </section>
      ) : (
        <form onSubmit={signUp}>
          <h2>Create an Account</h2>

          <label htmlFor="email">Email Address</label>

          <input
            id="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            style={{
              display: 'block',
              width: '100%',
              marginBottom: '16px',
              padding: '10px',
              boxSizing: 'border-box',
            }}
          />

          <label htmlFor="password">Password</label>

          <input
            id="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            style={{
              display: 'block',
              width: '100%',
              marginBottom: '16px',
              padding: '10px',
              boxSizing: 'border-box',
            }}
          />

          <button type="submit" disabled={loading}>
            Create Account
          </button>

          <button
            type="button"
            onClick={signIn}
            disabled={loading || !email || !password}
            style={{ marginLeft: '10px' }}
          >
            Sign In
          </button>
        </form>
      )}

      <p role="status">{message}</p>
    </main>
  )
}
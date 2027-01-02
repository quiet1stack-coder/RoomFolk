// Permanently deletes the signed-in person's RoomFolk account.
// Runs on Supabase, not in the browser. Supabase supplies the keys as environment
// variables, so no secret belongs in this file or in the repository.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

const BUCKET = 'room-photos'
const PAGE_SIZE = 100

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: corsHeaders })
}

// Newer projects provide a JSON list of named keys; older ones a single key.
function readKey(listName: string, legacyName: string): string {
  const list = Deno.env.get(listName)
  const key = list ? JSON.parse(list).default : undefined
  const value = key ?? Deno.env.get(legacyName)
  if (!value) throw new Error(`Missing ${listName}`)
  return value
}

async function deletePhotos(admin: SupabaseClient, folder: string) {
  // Each pass deletes what it lists, so always read the first page again.
  for (;;) {
    const { data, error } = await admin.storage.from(BUCKET).list(folder, { limit: PAGE_SIZE })
    if (error) throw error
    if (!data.length) return

    const files = data.filter((item) => item.id !== null).map((item) => `${folder}/${item.name}`)
    for (const item of data) {
      if (item.id === null) await deletePhotos(admin, `${folder}/${item.name}`)
    }
    if (files.length) {
      const { data: removed, error: removeError } = await admin.storage.from(BUCKET).remove(files)
      if (removeError) throw removeError
      if (!removed.length) throw new Error('Photos could not be removed')
    }
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' })

  try {
    const url = Deno.env.get('SUPABASE_URL')!
    const noSession = { auth: { persistSession: false, autoRefreshToken: false } }
    const admin = createClient(url, readKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), noSession)

    // Who is asking? Supabase checks the token. The account to delete never comes from the request body.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: auth, error: authError } = await admin.auth.getUser(token)
    if (authError || !auth.user?.email) return reply(401, { error: 'Please sign in again.' })
    const user = auth.user

    // Ask for the password again, so an unattended signed-in browser isn't enough.
    const body = await req.json().catch(() => null)
    const password = body?.password
    if (typeof password !== 'string' || !password) {
      return reply(400, { error: 'Enter your password to delete your account.' })
    }
    const checker = createClient(url, readKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), noSession)
    const { data: check, error: passwordError } = await checker.auth.signInWithPassword({
      email: user.email!,
      password,
    })
    if (passwordError?.status === 429) {
      return reply(429, { error: 'Too many attempts. Please wait a few minutes and try again.' })
    }
    if (passwordError || check.user?.id !== user.id) {
      return reply(403, { error: 'That password is not correct.' })
    }

    // Photos first: Supabase won't delete a user who still owns stored files.
    await deletePhotos(admin, user.id)

    // The database then removes the profile, rooms, tags and blocks with the account.
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
    if (deleteError) throw deleteError

    return reply(200, { deleted: true })
  } catch (error) {
    console.error('delete-account failed:', error)
    return reply(500, {
      error: 'Your account could not be fully deleted. Some photos may already be gone. Please try again.',
    })
  }
})

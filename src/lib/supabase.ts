import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Missing Supabase environment values')

// Make the browser re-check access with Supabase before reusing a saved copy,
// so a photo stops loading once its room is unpublished.
const fetchWithAccessCheck: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: 'no-cache' })

export const supabase = createClient(url, key, {
  global: { fetch: fetchWithAccessCheck },
})

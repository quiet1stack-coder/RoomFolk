import { createClient } from '@supabase/supabase-js'
// Must load before the client below is created.
import './emailLink'
const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) throw new Error('Missing Supabase environment values')

// Give up on a stalled connection, so people see a message instead of waiting
// forever. Photographs and account deletion can rightly take longer.
const QUICK_LIMIT_MS = 30_000
const SLOW_LIMIT_MS = 120_000

const roomfolkFetch: typeof fetch = (input, init) => {
  const address = input instanceof Request ? input.url : String(input)
  const isQuick = /\/(rest|auth)\/v1\//.test(address)

  const controller = new AbortController()
  const stop = () => controller.abort()

  setTimeout(stop, isQuick ? QUICK_LIMIT_MS : SLOW_LIMIT_MS)

  if (init?.signal?.aborted) stop()
  init?.signal?.addEventListener('abort', stop)

  return fetch(input, {
    ...init,
    signal: controller.signal,
    // Make the browser re-check access with Supabase before reusing a saved
    // copy, so a photo stops loading once its room is unpublished.
    cache: 'no-cache',
  })
}

export const supabase = createClient(url, key, {
  global: { fetch: roomfolkFetch },
})

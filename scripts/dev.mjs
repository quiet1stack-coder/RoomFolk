// Runs for `npm run dev`. If RoomFolk is already running from this folder, it
// says so and stops, instead of letting Vite fail with its command-lock error.
// Otherwise it starts Vite as usual. It never stops any other program.
import { readdir, readFile, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const projectFolder = fileURLToPath(new URL('..', import.meta.url))
const lockFolder = new URL('../node_modules/.vite/lock/', import.meta.url)

function comparablePath(path) {
  const clean = path.replaceAll('\\', '/').replace(/\/+$/, '')
  return process.platform === 'win32' ? clean.toLowerCase() : clean
}

function isProcessRunning(pid) {
  try {
    process.kill(pid, 0) // Signal 0 only checks; it does not stop the process.
    return true
  } catch (error) {
    return error.code === 'EPERM'
  }
}

async function isViteAnswering(url) {
  try {
    const response = await fetch(new URL('@vite/client', url), {
      signal: AbortSignal.timeout(3000),
    })
    await response.body?.cancel()
    return response.ok
  } catch {
    return false
  }
}

// Vite writes one small JSON file per running server. Anything unreadable or
// unfamiliar is ignored, so Vite's own check still has the final say.
async function findRunningServer() {
  const files = await readdir(lockFolder).catch(() => [])
  const root = comparablePath(await realpath(projectFolder))

  for (const file of files) {
    if (!file.endsWith('.json')) continue
    try {
      const lock = JSON.parse(await readFile(new URL(file, lockFolder), 'utf8'))
      const url = lock.urls?.local?.[0]
      if (
        lock.command === 'dev' &&
        comparablePath(lock.root) === root &&
        url &&
        isProcessRunning(lock.pid) &&
        (await isViteAnswering(url))
      ) {
        return url
      }
    } catch {
      continue
    }
  }
}

// Extra options (such as --port) mean a specific request, so pass it to Vite.
const hasOptions = process.argv.length > 2
const runningUrl = hasOptions ? undefined : await findRunningServer()

if (runningUrl) {
  console.log(`
  RoomFolk is already running. Open it here: ${runningUrl}

  You don't need to start it again. To stop it, press Ctrl+C in the
  terminal window where it was started.
`)
} else {
  await import('../node_modules/vite/bin/vite.js')
}

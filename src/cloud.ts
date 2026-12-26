import type { SupabaseClient } from '@supabase/supabase-js'
import { SUPABASE_KEY, SUPABASE_URL } from './config'
import { absorb, commit, isState, onChange, state } from './store'

export const cloudReady = !!(SUPABASE_URL && SUPABASE_KEY)
type Status = { user: string | null; state: 'off' | 'idle' | 'syncing' | 'error'; msg?: string }
export let status: Status = { user: null, state: 'off' }

let client: Promise<SupabaseClient> | null = null
const db = () => (client ??= import('@supabase/supabase-js').then(m => m.createClient(SUPABASE_URL, SUPABASE_KEY)))
let timer: ReturnType<typeof setTimeout> | undefined
let busy = false, quiet = false, dirty = false

const set = (s: Status) => { status = s; quiet = true; commit(); quiet = false }

export async function sync() {
  if (!cloudReady || !status.user) return
  if (busy) { dirty = true; return }
  busy = true
  set({ user: status.user, state: 'syncing' })
  try {
    const c = await db()
    const { data, error } = await c.from('progress').select('state').maybeSingle()
    if (error) throw error
    if (data && isState(data.state)) { quiet = true; absorb(data.state); quiet = false }
    const up = await c.from('progress').upsert({ state, updated_at: new Date().toISOString() })
    if (up.error) throw up.error
    set({ user: status.user, state: 'idle' })
  } catch (e) {
    set({ user: status.user, state: 'error', msg: navigator.onLine ? (e as Error).message : 'Offline. Will sync later.' })
  } finally {
    quiet = false
    busy = false
    if (dirty) { dirty = false; schedule() }
  }
}
const schedule = (ms = 8000) => { clearTimeout(timer); timer = setTimeout(sync, ms) }

export async function signIn(email: string, password: string, create: boolean) {
  const c = await db()
  const { data, error } = create
    ? await c.auth.signUp({ email, password })
    : await c.auth.signInWithPassword({ email, password })
  if (error) return error.message
  if (!data.session) return 'Check your email to confirm the account, then sign in.'
  set({ user: data.user?.email ?? 'you', state: 'idle' })
  await sync()
  return null
}
export async function signOut() { await (await db()).auth.signOut(); set({ user: null, state: 'off' }) }

export async function startCloud() {
  if (!cloudReady) return
  const { data } = await (await db()).auth.getSession()
  onChange(() => { if (!quiet && status.user) schedule() })
  document.addEventListener('visibilitychange', () => { void sync() })
  addEventListener('online', () => { void sync() })
  if (data.session) { set({ user: data.session.user.email ?? 'you', state: 'idle' }); await sync() }
}

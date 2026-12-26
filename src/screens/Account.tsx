import { useState } from 'react'
import { signIn, signOut, skipAccount, status, sync } from '../cloud'
import { state } from '../store'

export function Account() {
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  if (status.user) return (
    <><p>{status.user}</p><p className="note" role="status">{{ off: '', idle: 'Up to date', syncing: 'Syncing…', error: `Not synced: ${status.msg}` }[status.state]}</p>
      <div className="row"><button className="btn" onClick={() => void sync()}>Sync now</button><button className="btn" onClick={() => void signOut()}>Sign out</button></div></>
  )
  const go = async (create: boolean) => {
    setBusy(true); setErr('')
    try { setErr((await signIn(email, pw, create)) ?? '') } catch { setErr('Could not reach the sync server.') }
    setBusy(false)
  }
  return (
    <form className="fields" onSubmit={e => { e.preventDefault(); void go(false) }}>
      <label>Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
      <label>Password<input type="password" autoComplete="current-password" minLength={8} required value={pw} onChange={e => setPw(e.target.value)} /></label>
      <div className="row"><button className="btn primary" disabled={busy}>{busy ? 'One moment…' : 'Sign in'}</button><button type="button" className="btn" disabled={busy || !email || pw.length < 8} onClick={() => void go(true)}>Create account</button></div>
      {err && <p className="warn" role="alert">{err}</p>}
    </form>
  )
}

export function Welcome() {
  const n = Object.keys(state.cards).length
  return (
    <main className="setup">
      <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" width="88" height="88" />
      <h1>{n ? 'Keep your progress everywhere' : 'Your climb, on every device'}</h1>
      <p className="lede">{n ? `This browser has progress on ${n} words. Sign in or create a profile and it is saved to your account.` : 'Sign in to pick up where you left off, or create a profile to start.'}</p>
      {status.user ? <p role="status">Getting your progress…</p> : <Account />}
      {!status.user && <button className="btn quiet" onClick={skipAccount}>Continue without an account</button>}
    </main>
  )
}

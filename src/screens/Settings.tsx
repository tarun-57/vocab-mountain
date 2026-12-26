import { useState } from 'react'
import { absorb, isState, resetAll, setConfig, state, useStore } from '../store'
import { cloudReady, signIn, signOut, status, sync } from '../cloud'
import { dayKey } from '../engine/time'
import { DateFields } from './Setup'

export function Settings() {
  const st = useStore()
  const cfg = st.cfg!
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
    a.download = `vocab-mountain-${dayKey(Date.now())}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const open = async (f?: File) => {
    if (!f) return
    try {
      const s = JSON.parse(await f.text())
      if (!isState(s)) throw 0
      // A backup restored after a reset should still count.
      absorb({ ...s, epoch: state.epoch })
      setMsg('Backup merged into this device.')
    } catch { setMsg('That file is not a Vocab Mountain backup.') }
  }
  return (
    <div className="settings">
      <h1>Settings</h1>
      <section><h2>Dates</h2>
        <DateFields target={cfg.target} exam={cfg.exam} onTarget={target => setConfig({ target, exam: cfg.exam < target ? target : cfg.exam })} onExam={exam => setConfig({ exam })} />
      </section>
      <section><h2>Sound</h2>
        <label className="check"><input type="checkbox" checked={cfg.sound} onChange={e => setConfig({ sound: e.target.checked })} />Sounds, pronunciation and vibration</label>
      </section>
      <section><h2>Sync</h2>{cloudReady ? <Account /> : <p className="note">Sync is not connected yet, so progress stays on this device. Use a backup file to move it.</p>}</section>
      <section><h2>Backup</h2>
        <div className="row"><button className="btn" onClick={save}>Save backup</button><label className="btn file">Load backup<input type="file" accept="application/json,.json" onChange={e => { void open(e.target.files?.[0]); e.target.value = '' }} /></label></div>
        {msg && <p className="note" role="status">{msg}</p>}
      </section>
      <section><h2>Start over</h2>
        {sure ? <><p>This erases all progress{status.user ? ' on every synced device' : ''}. Your notes are kept. Save a backup first if you might want it back.</p><div className="row"><button className="btn danger" onClick={resetAll}>Erase progress</button><button className="btn" onClick={() => setSure(false)}>Keep it</button></div></>
          : <button className="btn" onClick={() => setSure(true)}>Erase progress…</button>}
      </section>
    </div>
  )
}

function Account() {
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
      <div className="row"><button className="btn primary" disabled={busy}>Sign in</button><button type="button" className="btn" disabled={busy || !email || pw.length < 8} onClick={() => void go(true)}>Create account</button></div>
      {err && <p className="warn" role="alert">{err}</p>}
    </form>
  )
}

import { useState } from 'react'
import { WORDS, noteOf, useStore } from '../store'
import { NoteBox, Say } from '../ui'

export function Notes() {
  const st = useStore()
  const [q, setQ] = useState('')
  // Order is fixed on opening, so a card does not jump while it is being edited.
  const [order] = useState(() => new Map(Object.entries(st.notes).map(([id, n]) => [id, n.u])))
  const [open] = useState(() => new Set(WORDS.filter(w => noteOf(w.id).trim()).map(w => w.id)))
  const all = WORDS.filter(w => open.has(w.id) || noteOf(w.id).trim()).sort((a, b) => (order.get(b.id) ?? 0) - (order.get(a.id) ?? 0))
  const t = q.trim().toLowerCase()
  const noted = all.filter(w => !t || w.w.includes(t) || noteOf(w.id).toLowerCase().includes(t))
  const others = t ? WORDS.filter(w => w.w.includes(t) && !all.includes(w)).slice(0, 8) : []
  return (
    <div className="notes">
      <h1>Notes</h1>
      <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search notes, or find a word to add one" aria-label="Search notes, or find a word to add one" />
      {!all.length && !t && <p className="lede">Notes you write on any word appear here. Search for a word above, or tap “Add note” while you study.</p>}
      {t && !noted.length && !others.length && <p className="note">No notes or words match “{q.trim()}”.</p>}
      {[...noted, ...others].map(w => (
        <article key={w.id} className="notecard">
          <div className="notehead"><h2>{w.w}</h2><Say w={w.w} /></div>
          <p className="note">{w.m}</p>
          <NoteBox w={w} />
        </article>
      ))}
    </div>
  )
}

import { useState } from 'react'
import { splitSentence } from './engine/quiz'
import { say } from './fx'
import { noteOf, setNote, useStore } from './store'
import type { Word } from './engine/types'

/** True while a note is being written, when shortcuts must stay out of the way. */
export const writing = (e: Event) => e.target instanceof HTMLTextAreaElement

const PATHS: Record<string, string> = {
  climb: 'M3 20 10 6l4 7 2-3 5 10z',
  words: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6',
  progress: 'M5 20v-7M12 20V5M19 20v-10',
  notes: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
  flame: 'M12 3c1 4 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 1.5 1 2 2 2 .5-3-.5-5.5 1-8.5z',
  close: 'M6 6l12 12M18 6 6 18',
  sound: 'M4 10v4h4l5 4V6l-5 4zM16.5 9a4 4 0 0 1 0 6',
  snow: 'M12 3v18M4.5 7.5l15 9M19.5 7.5l-15 9',
  check: 'M5 12.5 10 17l9-10',
}
export const Icon = ({ name }: { name: string }) => (
  <svg className="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name]} /></svg>
)

export const Say = ({ w }: { w: string }) => (
  <button className="iconbtn" aria-label={`Hear ${w}`} onClick={e => { e.stopPropagation(); say(w) }}><Icon name="sound" /></button>
)

export const Bar = ({ v, label }: { v: number; label: string }) => (
  <div className="bar" role="progressbar" aria-label={label} aria-valuenow={Math.round(v * 100)} aria-valuemin={0} aria-valuemax={100}>
    <i style={{ transform: `scaleX(${Math.max(0, Math.min(1, v))})` }} />
  </div>
)

export const Sentence = ({ ex, blank }: { ex: string; blank?: boolean }) => {
  const [a, w, b] = splitSentence(ex)
  return <>{a}{blank ? <span className="blank" aria-label="blank" /> : <b className="hit">{w}</b>}{b}</>
}

/** Saves as you type, so moving to the next card never loses a note. */
export function NoteBox({ w }: { w: Word }) {
  useStore()
  const [edit, setEdit] = useState(false)
  const text = noteOf(w.id)
  // Inside a swipeable flip card, touches here belong to the note.
  const own = { onClick: (e: React.MouseEvent) => e.stopPropagation(), onPointerDown: (e: React.PointerEvent) => e.stopPropagation() }
  if (edit) return (
    <div className="notebox" {...own}>
      <textarea autoFocus onFocus={e => e.target.setSelectionRange(text.length, text.length)} rows={3} maxLength={2000} value={text} aria-label={`Your note for ${w.w}`} placeholder="Your own trick, translation or example"
        onChange={e => setNote(w.id, e.target.value)} onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) setEdit(false) }} />
      <button type="button" className="btn" onClick={() => setEdit(false)}>Done</button>
    </div>
  )
  return (
    <div {...own}>
      {text.trim() ? <button type="button" className="mynote" aria-label={`Edit your note for ${w.w}: ${text}`} onClick={() => setEdit(true)}><span>My note</span>{text}</button>
        : <button type="button" className="addnote" onClick={() => setEdit(true)}><Icon name="notes" />Add note</button>}
    </div>
  )
}

export const Details = ({ w }: { w: Word }) => (
  <div className="details">
    <p className="meaning">{w.m}</p>
    <p className="ex"><Sentence ex={w.ex} /></p>
    <p className="hook"><span>Hook</span>{w.hook}</p>
    <p className="syn">{w.syn.join(', ')}</p>
    <NoteBox w={w} />
  </div>
)

import { useState } from 'react'
import { setConfig } from '../store'
import { addDays, dayKey, daysBetween } from '../engine/time'

const today = () => dayKey(Date.now())

export function DateFields({ target, exam, onTarget, onExam }: {
  target: string; exam: string; onTarget: (v: string) => void; onExam: (v: string) => void
}) {
  return (
    <div className="fields">
      <label>Learn every word by<input type="date" value={target} min={addDays(today(), 2)} onChange={e => e.target.value && onTarget(e.target.value)} /></label>
      <label>GRE exam date<input type="date" value={exam} min={target} onChange={e => e.target.value && onExam(e.target.value)} /></label>
    </div>
  )
}

export function Setup() {
  const [target, setTarget] = useState(addDays(today(), 14))
  const [exam, setExam] = useState(addDays(today(), 24))
  const days = daysBetween(today(), target)
  const ok = days >= 2 && daysBetween(target, exam) >= 0
  const pick = (n: number) => { setTarget(addDays(today(), n)); if (daysBetween(addDays(today(), n), exam) < 7) setExam(addDays(today(), n + 10)) }
  return (
    <main className="setup">
      <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" width="88" height="88" />
      <h1>1,110 words to the summit</h1>
      <p className="lede">37 camps of 30 words. Learn one camp at a time while older words keep coming back, right before you would forget them.</p>
      <div className="seg" role="group" aria-label="Pace">
        {[10, 14, 20].map(n => <button key={n} aria-pressed={days === n} onClick={() => pick(n)}>{n} days</button>)}
      </div>
      <DateFields target={target} exam={exam} onTarget={setTarget} onExam={setExam} />
      <p className="note">{ok ? `About ${Math.ceil(37 / Math.max(1, days - 1))} camps a day, then ${daysBetween(target, exam)} days of exam practice.` : 'The exam date needs to be on or after the learning date.'}</p>
      <button className="btn primary big" disabled={!ok} onClick={() => setConfig({ start: today(), target, exam, sound: true })}>Start climbing</button>
    </main>
  )
}

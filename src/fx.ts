import { state } from './store'

let ctx: AudioContext | null = null
const tone = (freq: number, at = 0, len = 0.16, type: OscillatorType = 'triangle', vol = 0.12) => {
  if (!state.cfg?.sound) return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain()
    o.type = type
    o.frequency.value = freq
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.012)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g).connect(ctx.destination)
    o.start(t)
    o.stop(t + len + 0.02)
  } catch { /* sound is optional */ }
}
const SCALE = [0, 2, 4, 7, 9]
const note = (i: number) => 392 * 2 ** ((SCALE[i % 5] + 12 * Math.floor(i / 5)) / 12)
const buzz = (p: number | number[]) => { if (state.cfg?.sound) navigator.vibrate?.(p) }

/** Pitch climbs with the combo. */
export const good = (combo: number) => { const i = Math.min(combo, 14); tone(note(i)); tone(note(i + 2), 0.07); buzz(12) }
export const bad = () => { tone(196, 0, 0.22, 'sine', 0.1); tone(174, 0.08, 0.26, 'sine', 0.1); buzz([20, 50, 20]) }
export const fanfare = () => { [0, 2, 3, 5, 7].forEach((n, i) => tone(note(n), i * 0.11, 0.4)); buzz([30, 60, 30, 60, 90]) }

export const say = (w: string) => {
  if (!('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(w)
  u.lang = 'en-US'
  u.rate = 0.9
  speechSynthesis.speak(u)
}

export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const c = document.createElement('canvas')
  c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:99'
  c.width = innerWidth
  c.height = innerHeight
  document.body.append(c)
  const g = c.getContext('2d')!
  const cols = ['#ffb03b', '#ff6f61', '#a688ff', '#fff3e2', '#5ed6a8']
  const ps = Array.from({ length: 130 }, (_, i) => ({
    x: innerWidth / 2, y: innerHeight * 0.45, vx: (Math.random() - 0.5) * 17, vy: -Math.random() * 16 - 4,
    r: Math.random() * 6, s: 5 + Math.random() * 6, c: cols[i % 5],
  }))
  const t0 = performance.now()
  const step = (t: number) => {
    g.clearRect(0, 0, c.width, c.height)
    g.globalAlpha = Math.max(0, Math.min(1, (2600 - (t - t0)) / 700))
    for (const p of ps) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.42; p.vx *= 0.985; p.r += 0.12
      g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillStyle = p.c
      g.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.6); g.restore()
    }
    if (t - t0 < 2600) requestAnimationFrame(step)
    else c.remove()
  }
  requestAnimationFrame(step)
}

export const DAY = 86_400_000
const ROLLOVER = 4 * 3_600_000 // a late-night session still counts as "today"

const pad = (n: number) => String(n).padStart(2, '0')
export const dayKey = (ts: number) => {
  const d = new Date(ts - ROLLOVER)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** Timezone-free day number, for date arithmetic. */
export const dayNum = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return Math.round(Date.UTC(y, m - 1, d) / DAY)
}
export const addDays = (key: string, n: number) =>
  new Date((dayNum(key) + n) * DAY).toISOString().slice(0, 10)
export const daysBetween = (a: string, b: string) => dayNum(b) - dayNum(a)
/** The moment the study day containing `ts` ends. */
export const endOfDay = (ts: number) => {
  const d = new Date(ts - ROLLOVER)
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 4).getTime()
}

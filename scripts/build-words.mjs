// Validates curated word lines (id|meaning|synonyms|sentence|hook) and writes src/data/words.json.
// Usage: node scripts/build-words.mjs <ids file: "id word" per line> <line files...>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
const [idsFile, ...files] = process.argv.slice(2)
const names = new Map(readFileSync(idsFile, 'utf8').trim().split('\n').map(l => { const i = l.indexOf(' '); return [l.slice(0, i), l.slice(i + 1)] }))
const errs = [], out = []
for (const line of files.flatMap(f => readFileSync(f, 'utf8').trim().split('\n'))) {
  const p = line.split('|').map(s => s.trim())
  const [id, m, syn, ex, hook] = p, w = names.get(id)
  if (!w) { errs.push(`${id}: unknown id`); continue }
  names.delete(id)
  if (p.length !== 5 || p.some(s => !s)) errs.push(`${id} ${w}: bad fields`)
  const hit = ex?.split('*')
  if (hit?.length !== 3) errs.push(`${id} ${w}: sentence marks`)
  else if (hit[1].toLowerCase().slice(0, 3) !== w.slice(0, 3)) errs.push(`${id} ${w}: marked "${hit[1]}"`)
  if (m.toLowerCase().includes(w.slice(0, Math.max(4, w.length - 2)))) errs.push(`${id} ${w}: meaning gives it away: ${m}`)
  const s = syn.toLowerCase().split(',').map(x => x.trim()).filter(x => x && x !== w)
  out.push({ id, g: Number(id.split('.')[0]), w, m, syn: s, ex, hook })
}
for (const [id, w] of names) errs.push(`${id} ${w}: missing`)
mkdirSync('src/data', { recursive: true })
writeFileSync('src/data/words.json', '[\n' + out.map(o => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(`${out.length} words, ${errs.length} problems`); errs.forEach(e => console.log(e))

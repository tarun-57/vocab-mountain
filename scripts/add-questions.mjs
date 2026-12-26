// Validates near-miss options and Sentence Equivalence questions, and stores them in src/data/words.json.
// Line format: id|near (6 list words)|sentence with ___|a1|a2|w1|w2|w3|w4|why
// Usage: node scripts/add-questions.mjs <line files...>
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'src/data/words.json', words = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(words.map(w => [w.id, w])), byWord = new Map(words.map(w => [w.w, w]))
const close = (a, b) => a.w === b.w || a.syn.includes(b.w) || b.syn.includes(a.w) || a.syn.some(s => b.syn.includes(s))
const errs = [], done = new Set()
for (const line of process.argv.slice(2).flatMap(f => readFileSync(f, 'utf8').trim().split('\n'))) {
  const p = line.split('|').map(s => s.trim()), [id, near, s, a1, a2, ...rest] = p, why = rest.pop(), w = byId.get(id)
  if (!w || p.length !== 10 || p.some(x => !x)) { errs.push(`${id}: bad line`); continue }
  const at = `${id} ${w.w}`, opts = [a1, a2, ...rest].map(o => o.toLowerCase())
  if (s.split('___').length !== 2) errs.push(`${at}: blank marks`)
  if (new Set(opts).size !== 6) errs.push(`${at}: repeated option`)
  if (a1.toLowerCase().slice(0, 3) !== w.w.slice(0, 3)) errs.push(`${at}: first answer is "${a1}"`)
  if (rest.some(o => w.syn.includes(o.toLowerCase()))) errs.push(`${at}: a wrong option is a listed synonym: ${rest}`)
  if (s.toLowerCase().includes(w.w.slice(0, Math.max(5, w.w.length - 2)))) errs.push(`${at}: sentence contains the word`)
  // Options sharing a synonym with the word could be argued to be right, so they are dropped here.
  const ids = [...new Set(near.split(',').map(x => x.trim().toLowerCase()))].map(x => byWord.get(x)).filter(o => o && !close(o, w)).map(o => o.id)
  if (ids.length < 3) errs.push(`${at}: only ${ids.length} usable near words of: ${near}`)
  w.near = ids
  w.eq = { s, a: [a1, a2], x: rest, why }
  done.add(id)
}
for (const w of words) if (!done.has(w.id)) errs.push(`${w.id} ${w.w}: missing`)
writeFileSync(path, '[\n' + words.map(o => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(`${done.size} words done, average ${(words.reduce((n, w) => n + (w.near?.length ?? 0), 0) / words.length).toFixed(1)} near options, ${errs.length} problems`); errs.forEach(e => console.log(e))

// Validates extra quiz sentences (id|s1|s2|s3|s4) and stores them as `more` in src/data/words.json.
// Usage: node scripts/add-sentences.mjs <line files...>
import { readFileSync, writeFileSync } from 'node:fs'
const path = 'src/data/words.json', words = JSON.parse(readFileSync(path, 'utf8')), byId = new Map(words.map(w => [w.id, w]))
const errs = [], seen = new Set(words.map(w => w.ex))
for (const line of process.argv.slice(2).flatMap(f => readFileSync(f, 'utf8').trim().split('\n'))) {
  const [id, ...more] = line.split('|').map(s => s.trim()), w = byId.get(id)
  if (!w) { errs.push(`${id}: unknown id`); continue }
  if (more.length !== 4) errs.push(`${id} ${w.w}: ${more.length} sentences`)
  for (const s of more) {
    const hit = s.split('*'), n = s.split(/\s+/).length
    if (hit.length !== 3) { errs.push(`${id} ${w.w}: marks: ${s}`); continue }
    if (hit[1].toLowerCase().slice(0, 3) !== w.w.slice(0, 3)) errs.push(`${id} ${w.w}: marked "${hit[1]}"`)
    if ((hit[0] + hit[2]).toLowerCase().includes(w.w.slice(0, Math.max(5, w.w.length - 2)))) errs.push(`${id} ${w.w}: gives the word away: ${s}`)
    if (n < 6 || n > 28) errs.push(`${id} ${w.w}: ${n} words`)
    if (seen.has(s)) errs.push(`${id} ${w.w}: repeated: ${s}`)
    seen.add(s)
  }
  w.more = more
}
for (const w of words) if (!w.more) errs.push(`${w.id} ${w.w}: missing`)
writeFileSync(path, '[\n' + words.map(o => JSON.stringify(o)).join(',\n') + '\n]\n')
console.log(`${words.filter(w => w.more).length} words have extra sentences, ${errs.length} problems`); errs.forEach(e => console.log(e))

// Plays the built app in Chrome at phone and desktop size.
// Usage: npm run build && npx vite preview --port 4179 & node scripts/e2e.mjs <screenshot dir>
import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const words = JSON.parse(readFileSync('src/data/words.json', 'utf8'))
const URL_ = process.env.APP_URL ?? 'http://localhost:4179/vocab-mountain/', dir = process.argv[2]
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const norm = s => s.replace(/\s+/g, ' ').trim()
let failed = 0
const check = (ok, msg) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', msg) }

async function run(name, viewport) {
  const ctx = await b.createBrowserContext(), p = await ctx.newPage(), errs = []
  await p.setViewport(viewport)
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()))
  const shot = n => p.screenshot({ path: `${dir}/${name}-${n}.png` })
  const click = async t => { const h = await p.evaluateHandle(t => [...document.querySelectorAll('button,a')].find(b => b.textContent.includes(t) && !b.disabled), t); if (!h.asElement()) throw Error(`${name}: no button "${t}" on: ${await p.evaluate(() => document.body.innerText.slice(0, 300))}`); await h.asElement().evaluate(e => e.click()); await new Promise(r => setTimeout(r, 60)) }
  const wide = async n => check(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: ${n} has no sideways scroll`)
  const seen = new Set(), sents = []
  /** Answers cards until the session ends; `wrong(i)` picks the misses. */
  const play = async (wrong, max = 400) => {
    let i = 0
    for (; i < max; i++) {
      const q = await p.evaluate(() => {
        const t = s => document.querySelector(s)?.textContent ?? ''
        return { play: !!document.querySelector('.play'), word: t('.word'), def: t('.prompt.def'), sent: t('.prompt.sentence'), opts: [...document.querySelectorAll('.opt')].map(o => o.lastChild.textContent), flip: !!document.querySelector('.flip'), typed: !!document.querySelector('.typed'), pair: !!document.querySelector('.pairs') }
      })
      if (!q.play) break
      const mode = q.pair ? 'pair' : q.typed ? 'type' : q.flip ? 'flip' : q.def ? 'word' : q.sent ? 'cloze' : q.opts.length ? 'meaning' : 'intro'
      if (!seen.has(mode)) { seen.add(mode); await new Promise(r => setTimeout(r, 260)); await shot('q-' + mode); await wide(mode) }
      if (mode === 'intro') { await p.click('.pager .primary'); await new Promise(r => setTimeout(r, 40)); continue }
      if (mode === 'flip') { await click('Show meaning'); await click(wrong(i) ? 'Forgot' : 'Good'); continue }
      if (mode === 'pair') {
        const w = words.find(w => norm(w.eq.s.replace('___', '')) === norm(q.sent)), ok = q.opts.map((o, i) => [w.eq.a.includes(o), i + 1])
        const picks = wrong(i) ? ok.filter(x => !x[0]).slice(0, 2) : ok.filter(x => x[0])
        for (const [, k] of picks) await p.keyboard.press(String(k))
        await new Promise(r => setTimeout(r, 40)); await p.keyboard.press('Enter'); await new Promise(r => setTimeout(r, 60))
        const fb = await p.evaluate(() => document.querySelector('.feedback')?.className ?? '')
        if (fb.includes('yes') === !!wrong(i)) check(false, `${name}: pair graded wrongly for ${w.w}`)
        if (!seen.has('pairfb')) { seen.add('pairfb'); await new Promise(r => setTimeout(r, 250)); await shot('pair-answer') }
        await click('Continue'); continue
      }
      if (q.sent) sents.push(q.sent)
      const w = words.filter(w => q.word ? w.w === q.word : q.def ? w.m === q.def : w.more.some(s => norm(s.replace(/\*.*\*/, '')) === norm(q.sent)))
      if (mode === 'type') { if (wrong(i)) await click('I don’t know'); else { await p.type('.typed input', w[0].w); await click('Check') } }
      else {
        const right = q.opts.findIndex(o => w.some(x => o === x.m || o === x.w))
        if (right < 0) throw Error('no right answer for ' + JSON.stringify(q))
        await p.keyboard.press(String((wrong(i) ? (right + 1) % 4 : right) + 1))
      }
      await new Promise(r => setTimeout(r, 30))
      if (wrong(i) && !seen.has('miss')) { seen.add('miss'); await new Promise(r => setTimeout(r, 300)); await shot('miss'); await wide('feedback') }
      await click('Continue')
    }
    return i
  }
  await p.goto(URL_, { waitUntil: 'networkidle0' })
  await shot('welcome'); await wide('welcome'); await click('Continue without'); await shot('setup'); await wide('setup')
  await click('Start climbing'); await shot('home-new'); await wide('home')
  check(await p.evaluate(() => { const r = document.querySelector('.next .primary').getBoundingClientRect(); return r.bottom <= innerHeight }), `${name}: main button visible without scrolling`)
  await click('Learn camp 1')
  await click('Add note'); await p.type('.notebox textarea', '1 trick: a bound book, Enter'); await p.keyboard.press('Enter'); await p.keyboard.type('line 2')
  check(await p.evaluate(() => document.querySelector('.word')?.textContent === 'abound' && !!document.querySelector('.play')), `${name}: typing a note does not trigger shortcuts`)
  const word = () => p.evaluate(() => document.querySelector('.word')?.textContent)
  await click('Done'); await click('Next'); const w2 = await word(); await click('Next'); const w3 = await word()
  await click('Previous'); check(await word() === w2 && w2 !== 'abound', `${name}: Previous goes back a word`)
  await p.keyboard.press('ArrowLeft'); await new Promise(r => setTimeout(r, 60)); check(await word() === 'abound', `${name}: left arrow goes back to the first word`)
  await shot('pager')
  await p.keyboard.press('ArrowRight'); await new Promise(r => setTimeout(r, 60)); await click('Next'); check(await word() === w3, `${name}: Next returns to the newest word`)
  check(await play(i => i % 9 === 4) > 90, `${name}: learned camp 1`)
  check((await p.evaluate(() => document.body.innerText)).includes('Camp 1 learned'), `${name}: offered the test`)
  await click('Take the test'); await play(i => i < 6)
  check((await p.evaluate(() => document.body.innerText)).includes('Not quite yet'), `${name}: 24/30 fails`)
  await shot('fail')
  await click('Retake'); await play(i => i < 2); await new Promise(r => setTimeout(r, 350)); await shot('win')
  check((await p.evaluate(() => document.body.innerText)).includes('Camp 1 is lit'), `${name}: 28/30 clears the camp`)
  // Jump ahead: 14 camps cleared, reviews aged 9 days.
  await p.evaluate(ws => {
    const s = JSON.parse(localStorage['vocab-mountain']), D = 864e5, now = Date.now()
    const key = n => { const d = new Date(now - n * D - 144e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, 0)}-${String(d.getDate()).padStart(2, 0)}` }
    ws.filter(w => w.g <= 14).forEach((w, i) => { const t = now - (1 + i % 9) * D; s.cards[w.id] = { s: 2 + (i * 7) % 24, d: 3 + i % 6, t, due: t + (3 + i % 14) * D, n: 3, l: i % 11 ? 0 : 2, st: 3, u: now } })
    for (let g = 1; g <= 14; g++) s.cleared[g] = now - (15 - g) * D * 0.4
    for (let i = 1; i < 7; i++) s.days[key(i)] = { x: { xp: 1400, n: 420, ok: 370, fresh: 60, old: 20, combo: 22, ms: 42e5 } }
    s.cfg.start = key(6); s.mix['1.8|1.9'] = 3
    localStorage['vocab-mountain'] = JSON.stringify(s)
  }, words)
  await p.reload({ waitUntil: 'networkidle0' }); await shot('home-mid'); await wide('home mid')
  await click('Review'); await play(i => i % 6 === 1, 60)
  await p.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 100)); await shot('session-end')
  check(/Review \d+ words/.test(await p.evaluate(() => document.querySelector('.summary .primary').textContent)), `${name}: leaving early offers the rest of the review`)
  await click('Back to the mountain'); await click('Notes')
  check((await p.evaluate(() => document.querySelector('.notecard')?.innerText ?? '')).includes('line 2'), `${name}: note is on the Notes page after a reload`)
  await click('Climb'); await click('Endless')
  check(await play(i => i % 8 === 1, 45) === 45, `${name}: endless keeps going`)
  await p.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 100)); await click('Back to the mountain')
  await click('Climb'); await click('GRE questions'); check(await play(i => i % 5 === 2, 20) === 20, `${name}: GRE questions keep going`)
  await p.keyboard.press('Escape'); await new Promise(r => setTimeout(r, 100)); await click('Back to the mountain')
  for (const t of ['Words', 'Notes', 'Progress', 'Settings']) { await click(t); await new Promise(r => setTimeout(r, 150)); await shot(t.toLowerCase()); await wide(t) }
  await click('Progress'); await click('Drill mix-ups'); check(await play(() => false) >= 2, `${name}: mix-ups drill`)
  check(['intro', 'meaning', 'word', 'cloze', 'type', 'flip', 'pair'].every(m => seen.has(m)), `${name}: every question type appeared`)
  check(sents.length > 20 && new Set(sents).size === sents.length, `${name}: ${sents.length} sentence questions, none repeated`)
  const before = await p.evaluate(() => Object.keys(JSON.parse(localStorage['vocab-mountain']).cards).length)
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.reload({ waitUntil: 'networkidle0' })
  await p.setOfflineMode(true); await p.reload()
  check(await p.evaluate(() => !!document.querySelector('.next, .progress')), `${name}: opens offline`)
  check(before === await p.evaluate(() => Object.keys(JSON.parse(localStorage['vocab-mountain']).cards).length), `${name}: progress survives reload`)
  check(!errs.length, `${name}: no console errors ${errs.slice(0, 3).join(' | ')}`)
  await ctx.close()
}
const res = await Promise.allSettled([
  run('phone', { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }),
  run('desktop', { width: 1440, height: 900 }),
])
res.forEach(r => { if (r.status === 'rejected') { failed++; console.log('FAIL', r.reason.message) } })
await b.close()
process.exit(failed ? 1 : 0)

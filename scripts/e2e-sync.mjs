// Checks sync between two separate browsers, and that accounts cannot see each other.
// Needs sign-ups enabled. Creates vm-test-*@example.com accounts; delete them afterwards.
// Usage: npm run build && npx vite preview --port 4179 & node scripts/e2e-sync.mjs
import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const cfg = readFileSync('src/config.ts', 'utf8'), pick = n => cfg.match(new RegExp(`${n} = '(.+)'`))[1]
const url = pick('SUPABASE_URL'), key = pick('SUPABASE_KEY')
const tag = Date.now(), email = `vm-test-${tag}@example.com`, pw = crypto.randomUUID()
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const nap = ms => new Promise(r => setTimeout(r, ms))
let failed = 0
const check = (ok, m) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', m) }
const device = async () => {
  const p = await (await b.createBrowserContext()).newPage()
  p.on('pageerror', e => check(false, 'page error ' + e.message))
  await p.goto(process.env.APP_URL ?? 'http://localhost:4179/vocab-mountain/', { waitUntil: 'networkidle0' })
  const click = async t => { const h = (await p.evaluateHandle(t => [...document.querySelectorAll('button,a')].find(b => b.textContent.includes(t) && !b.disabled), t)).asElement(); if (!h) throw Error(`no "${t}": ` + await p.evaluate(() => document.body.innerText.slice(0, 400))); await h.evaluate(e => e.click()); await nap(80) }
  const synced = () => p.waitForFunction(() => document.body.innerText.includes('Up to date'), { timeout: 15000 })
  const st = () => p.evaluate(() => JSON.parse(localStorage['vocab-mountain']))
  const login = async t => { await p.type('input[type=email]', email); await p.type('input[type=password]', pw); await click(t); await p.waitForFunction(() => !document.querySelector('input[type=password], .setup'), { timeout: 15000 }).catch(async () => { throw Error(await p.evaluate(() => document.querySelector('.warn')?.textContent ?? document.body.innerText)) }) }
  return { p, click, synced, st, login }
}
try {
  const [a, c, d] = await Promise.all([device(), device(), device()])
  await a.click('Continue without')
  await a.click('10 days'); await a.click('Start climbing'); await a.click('Learn camp 1'); await a.click('Add note')
  await a.p.type('.notebox textarea', 'from the phone'); await a.click('Done'); await a.click('Next'); await a.click('Next')
  await a.p.keyboard.press('Escape'); await a.click('Back to'); await a.click('Sign in to sync'); await a.login('Create account'); await a.synced()
  await c.p.type('input[type=email]', email); await c.p.type('input[type=password]', 'wrong-password'); await c.click('Sign in')
  await c.p.waitForFunction(() => document.body.innerText.includes('not recognised'), { timeout: 15000 }); check(true, 'a wrong password is explained')
  await c.p.reload({ waitUntil: 'networkidle0' }); await c.login('Sign in')
  check(await c.p.evaluate(() => !!document.querySelector('.home')), 'signing in on a new browser goes straight to the mountain')
  // A third browser that already has progress of its own, like Brave next to Chrome.
  await d.click('Continue without'); await d.click('20 days'); await d.click('Start climbing'); await d.click('Learn camp 1')
  for (let i = 0; i < 4; i++) await d.click('Next')
  await d.p.keyboard.press('Escape'); await d.click('Back to'); await d.click('Sign in to sync'); await d.login('Sign in'); await d.synced()
  const ds = await d.st()
  check(ds.notes['1.1']?.x === 'from the phone' && !!ds.cards['1.4'], 'a browser with its own progress merges instead of replacing')
  check(ds.cfg.target === (await a.st()).cfg.target, 'the dates in the account win')
  await d.click('Climb'); await d.p.reload({ waitUntil: 'networkidle0' }); check(await d.p.evaluate(() => !!document.querySelector('.home') && !document.querySelector('.local')), 'still signed in after a reload')
  let s = await c.st()
  check(s.notes['1.1']?.x === 'from the phone', 'second device receives the note')
  check(s.cards['1.1']?.st === 1 && s.cards['1.2']?.st === 1, 'second device receives progress')
  await c.click('Climb'); await c.click('Continue camp 1'); await c.click('Next')
  await c.p.keyboard.press('Escape'); await c.click('Back to'); await c.click('Notes'); await c.click('from the phone')
  await c.p.type('.notebox textarea', ' and laptop'); await c.click('Done')
  await nap(100); const n = Object.keys((await c.st()).cards)
  await c.click('Settings'); await nap(9500); await c.synced() // the automatic upload
  await a.click('Sync now'); await nap(200); await a.synced()
  s = await a.st()
  check(s.notes['1.1'].x === 'from the phone and laptop', 'edited note comes back to the first device: ' + s.notes['1.1'].x)
  check(n.length === 3 && [...n, '1.4'].every(id => s.cards[id]), 'automatic sync brings new progress back')
  check(Object.keys(Object.values(s.days)[0]).length === 3, 'all devices count towards the day')
  const api = async (path, token, body) => {
    const r = await fetch(url + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers: { apikey: key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates', ...(token && { Authorization: `Bearer ${token}` }) } })
    return { ok: r.ok, data: await r.json().catch(() => null) }
  }
  const mine = (await api('/auth/v1/token?grant_type=password', null, { email, password: pw })).data
  const other = (await api('/auth/v1/signup', null, { email: `vm-test-${tag}b@example.com`, password: pw })).data
  const rows = async t => (await api('/rest/v1/progress?select=*', t)).data
  check((await rows(mine.access_token)).length === 1, 'the owner sees their own row')
  check(!(await rows(null))?.length, 'signed-out visitors see nothing')
  check(!!other.access_token && (await rows(other.access_token)).length === 0, 'another account sees nothing')
  check(!(await api('/rest/v1/progress', other.access_token, { user_id: mine.user.id, state: {} })).ok, 'another account cannot overwrite')
} catch (e) { check(false, e.message) }
await b.close()
process.exit(failed ? 1 : 0)

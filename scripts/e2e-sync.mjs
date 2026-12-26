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
  const login = async t => { await click('Settings'); await p.type('input[type=email]', email); await p.type('input[type=password]', pw); await click(t); await synced().catch(async () => { throw Error(await p.evaluate(() => document.querySelector('.warn')?.textContent ?? document.body.innerText)) }) }
  return { p, click, synced, st, login }
}
try {
  const a = await device(), c = await device()
  await a.click('10 days'); await a.click('Start climbing'); await a.click('Learn camp 1'); await a.click('Add note')
  await a.p.type('.notebox textarea', 'from the phone'); await a.click('Done'); await a.click('Got it'); await a.click('Got it')
  await a.p.keyboard.press('Escape'); await a.click('Back to'); await a.login('Create account')
  await c.click('Start climbing'); await c.login('Sign in')
  let s = await c.st()
  check(s.notes['1.1']?.x === 'from the phone', 'second device receives the note')
  check(s.cards['1.1']?.st === 1 && s.cards['1.2']?.st === 1, 'second device receives progress')
  await c.click('Climb'); await c.click('Continue camp 1'); await c.p.keyboard.press('0'); await nap(100); await c.click('Continue')
  await c.p.keyboard.press('Escape'); await c.click('Back to'); await c.click('Notes'); await c.click('from the phone')
  await c.p.type('.notebox textarea', ' and laptop'); await c.click('Done')
  const n = Object.keys((await c.st()).cards).length
  await c.click('Settings'); await nap(9500); await c.synced() // the automatic upload
  await a.click('Sync now'); await nap(200); await a.synced()
  s = await a.st()
  check(s.notes['1.1'].x === 'from the phone and laptop', 'edited note comes back to the first device: ' + s.notes['1.1'].x)
  check(Object.keys(s.cards).length === n, 'automatic sync brings new progress back')
  check(Object.keys(Object.values(s.days)[0]).length === 2, 'both devices count towards the day')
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

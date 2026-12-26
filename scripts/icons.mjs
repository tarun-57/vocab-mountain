// Renders public/icon.svg to the PNG sizes phones need. Usage: node scripts/icons.mjs
import puppeteer from 'puppeteer-core'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/icon.svg', 'utf8')
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' })
const p = await b.newPage()
for (const [name, s] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) {
  await p.setViewport({ width: s, height: s })
  await p.setContent(`<style>body{margin:0}svg{display:block;width:${s}px;height:${s}px}</style>${svg}`)
  await p.screenshot({ path: `public/${name}.png` })
}
await b.close()

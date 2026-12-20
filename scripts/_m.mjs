import { chromium } from 'playwright-core'
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
for (const [w,h] of [[1280,920],[1440,900],[390,844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.goto('http://127.0.0.1:4173/radar'); await p.evaluate(() => document.fonts.ready)
  const r = await p.evaluate(() => {
    const kids = [...document.querySelectorAll('.rj-toolbar > *')].map(e => { const b = e.getBoundingClientRect(); return [e.className.split(' ')[0], Math.round(b.top), Math.round(b.width)] })
    const svg = document.querySelector('.rj-radar-svg'), sb = svg.getBoundingClientRect()
    const labels = [...document.querySelectorAll('.rj-svg-domain-label, .rj-svg-ring-label text')].map(t => { const b = t.getBoundingClientRect(); return [t.textContent.trim().slice(0,14), +b.height.toFixed(1), Math.round(b.left), Math.round(b.right), +parseFloat(getComputedStyle(t).fontSize) * sb.width / 540] })
    return { kids, svgW: sb.width, svgBottom: sb.bottom, overflow: document.documentElement.scrollWidth - innerWidth, labels }
  })
  console.log(w, JSON.stringify(r))
  if (w === 390) { await p.selectOption('#radar-domain-select', 'infrastructure-auth'); await p.selectOption('#radar-sort-select', 'accuracy'); await p.screenshot({ path: '/tmp/shots/m-sel.png' }); await p.locator('.rj-radar-map').screenshot({ path: '/tmp/shots/m-chart.png' }) }
  await p.close()
}
await b.close()

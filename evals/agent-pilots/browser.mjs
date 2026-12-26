import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox'],
})
try {
  for (const width of [1440, 390])
    for (const colorScheme of ['light', 'dark']) {
      const page = await browser.newPage({
        viewport: { width, height: width === 390 ? 844 : 900 },
        colorScheme,
        offline: true,
      })
      const errors = []
      page.setDefaultTimeout(4000)
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('request', (req) => {
        if (/^https?:/.test(req.url())) errors.push(req.url())
      })
      await page.goto(pathToFileURL(process.argv[2]).href)
      await page.evaluate(() => document.fonts.ready)
      const shot = (part) => page.screenshot({ path: '/tmp/' + width + colorScheme + part + '.png' })
      const overflow = async () => {
        const extra = await page.evaluate(() =>
          Math.max(
            document.documentElement.scrollWidth - innerWidth,
            ...[...document.querySelectorAll('pre,dialog,.grid,.total,.metric')].map(
              (e) => e.scrollWidth - e.clientWidth,
            ),
          ),
        )
        assert.equal(extra, 0)
      }
      await overflow()
      await shot('first')
      assert.equal(await page.locator('#matrix button').count(), 20)
      for (const node of await page.locator('#matrix button').all()) {
        await node.click()
        await overflow()
        assert.ok(await page.locator('dialog').isVisible())
        await page.keyboard.press('Escape')
      }
      for (const node of await page.locator('#aChoices button').all()) {
        await node.click()
        await overflow()
      }
      await page.locator('#aChart').evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await shot('chart')
      for (const node of await page.locator('#bChoices button').all()) {
        await node.click()
        await overflow()
        await page.locator('#pairs button').first().click()
        await overflow()
        await page.keyboard.press('Escape')
      }
      await page.locator('#bChoices button').first().click()
      await page.locator('#bTotals').evaluate((e) => e.scrollIntoView({ block: 'center' }))
      await shot('paired')
      for (const node of await page.locator('summary').all()) await node.click()
      await overflow()
      const pending = page.waitForEvent('download')
      await page.locator('#downloads button').last().click()
      const saved = JSON.parse(readFileSync(await (await pending).path()))
      assert.deepEqual([saved.a.length, saved.b.length, saved.r.length], [16, 12, 4])
      for (let i = 0; i < 3; i++) await page.locator('#theme').click()
      await overflow()
      assert.deepEqual(errors, [])
      console.log(width, colorScheme, '0px overflow, no requests or errors')
      await page.close()
    }
} finally {
  await browser.close()
}

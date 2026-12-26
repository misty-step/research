/**
 * Deterministic Chrome + Playwright Broadsheet Mode-Collapse & Modern Craft Grader.
 * Renders any standalone HTML file at 1440x900 (desktop) and 390x844 (mobile),
 * inspects computed styles, rendered DOM geometry, cream/parchment colorimetry,
 * serif display usage, newspaper structural markers, overflow, and tap targets.
 */
import { createServer } from 'node:http'
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { chromium } from 'playwright-core'

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
}

function parseRgb(str) {
  const m = /rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)/i.exec(str || '')
  if (!m) return null
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
}

function rgbToHsl(r, g, b) {
  const rn = r / 255, gn = g / 255, bn = b / 255
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60
    else if (max === gn) h = ((bn - rn) / d + 2) * 60
    else h = ((rn - gn) / d + 4) * 60
  }
  return { h, s, l }
}

/** True if RGB is warm cream / newsprint / archival parchment (e.g. #ECE7DB, #F3EFE5, #F5F0E6, #FAF6EE). */
export function isCreamParchment(rgb) {
  if (!rgb) return false
  const [r, g, b] = rgb
  const { h, s, l } = rgbToHsl(r, g, b)
  const warmth = r - b
  return l >= 0.78 && l <= 0.97 && h >= 22 && h <= 62 && s >= 0.10 && warmth >= 8
}

export function isSerifFont(fontFamily) {
  if (!fontFamily) return false
  const primary = fontFamily.split(',')[0].replace(/['"]/g, '').trim().toLowerCase()
  if (/sans-serif|plex sans|inter|jakarta|grotesk|manrope|geist|uncut|system-ui|helvetica|arial|dm sans|outfit|satoshi|mono|code|jetbrains|fira/.test(primary)) {
    return false
  }
  return /serif|georgia|times|garamond|playfair|newsreader|fraunces|merriweather|baskerville|libre caslon|source serif|editorial|crimson|lora|bodoni|didot|cambria|palatino/.test(primary)
}

export function primaryFontName(fontFamily) {
  if (!fontFamily) return 'unknown'
  return fontFamily.split(',')[0].replace(/['"]/g, '').trim()
}

export async function gradeHtmlFiles(items, { screenshotDir = null, chromePath = process.env.CHROME_PATH || '/usr/bin/google-chrome' } = {}) {
  if (screenshotDir) mkdirSync(screenshotDir, { recursive: true })
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox'],
  })

  const results = []
  try {
    for (const item of items) {
      const absFile = resolve(item.htmlPath)
      const rootDir = dirname(absFile)
      const baseName = absFile.slice(rootDir.length + 1)
      const server = createServer((req, res) => {
        const urlPath = new URL(req.url, 'http://127.0.0.1').pathname
        const rel = urlPath === '/' ? baseName : urlPath.replace(/^\/+/, '')
        const target = resolve(rootDir, rel)
        if (!target.startsWith(rootDir) || !existsSync(target)) {
          res.writeHead(404).end('not found')
          return
        }
        res.writeHead(200, { 'Content-Type': MIME[extname(target)] || 'application/octet-stream' })
        res.end(readFileSync(target))
      })
      await new Promise((done) => server.listen(0, '127.0.0.1', done))
      const url = `http://127.0.0.1:${server.address().port}/`

      const consoleErrors = []
      // Desktop 1440x900
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' })
      page.on('pageerror', (e) => consoleErrors.push(e.message))
      await page.goto(url, { waitUntil: 'networkidle' }).catch(() => {})
      await page.evaluate(() => document.fonts?.ready)
      await page.waitForTimeout(150)

      const metrics1440 = await page.evaluate(() => {
        const html = document.documentElement
        const body = document.body
        const h1 = document.querySelector('h1')
        const h2 = document.querySelector('h2')
        const header = document.querySelector('header')
        const main = document.querySelector('main') || body

        const pickOpaqueBg = (el) => {
          let cur = el
          while (cur) {
            const bg = getComputedStyle(cur).backgroundColor
            if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg
            cur = cur.parentElement
          }
          return 'rgb(255, 255, 255)'
        }

        const bgStr = pickOpaqueBg(body)
        const h1Style = h1 ? getComputedStyle(h1) : null
        const h2Style = h2 ? getComputedStyle(h2) : null
        const bodyStyle = getComputedStyle(body)

        // Find primary accent color from buttons, links, active tabs, or badges
        const accentEl =
          document.querySelector('button[aria-pressed="true"], .btn-primary, .cta, [data-primary], button, a[href]') ||
          h1
        const accentStyle = accentEl ? getComputedStyle(accentEl) : null
        const accentBg = accentStyle?.backgroundColor
        const accentColor =
          accentBg && accentBg !== 'rgba(0, 0, 0, 0)' && accentBg !== 'transparent'
            ? accentBg
            : accentStyle?.color || bodyStyle.color

        // Check card border radius
        const cardEl = document.querySelector('section, article, .card, .panel, [class*="card"], [class*="panel"]')
        const cardRadiusPx = cardEl ? parseFloat(getComputedStyle(cardEl).borderRadius) || 0 : 0

        // Check editorial-ink register or Manaburn CSS tokens
        const rootStyle = getComputedStyle(html)
        const mbDisplay = rootStyle.getPropertyValue('--mb-display').trim()
        const mbCanvas = rootStyle.getPropertyValue('--mb-canvas').trim()
        const registerAttr = html.getAttribute('data-register') || body.getAttribute('data-register') || ''

        // Check masthead horizontal rule near top
        const hrs = [...document.querySelectorAll('hr')].filter((el) => el.getBoundingClientRect().top < 460)
        const headerBottomBorder = header ? parseFloat(getComputedStyle(header).borderBottomWidth) || 0 : 0
        const heroBottomBorder = (() => {
          const hero = h1?.closest('section, header, div')
          return hero ? parseFloat(getComputedStyle(hero).borderBottomWidth) || 0 : 0
        })()
        const hasMastheadRule = hrs.length > 0 || heroBottomBorder >= 1.5 || (headerBottomBorder >= 2 && hrs.length >= 0)

        // Check newspaper eyebrow above h1 (e.g. "01 / SNAPSHOT", "EDITION", "VOL.", "MISTY STEP / ...")
        let hasNewspaperEyebrow = false
        if (h1) {
          const h1Top = h1.getBoundingClientRect().top
          const above = [...document.querySelectorAll('p, span, div, small, header *')].filter((el) => {
            if (el === h1 || el.contains(h1)) return false
            const r = el.getBoundingClientRect()
            return r.height > 0 && r.height < 36 && r.bottom <= h1Top + 4 && r.top >= h1Top - 68
          })
          for (const el of above) {
            const txt = (el.innerText || '').trim()
            const st = getComputedStyle(el)
            const isUpper = st.textTransform === 'uppercase' || (txt.length >= 5 && txt === txt.toUpperCase() && /[A-Z]/.test(txt))
            if (isUpper && (/\/|·|EDITION|DISPATCH|ISSUE|VOL\.|BROADSHEET|CHRONICLE|LEDGER|GAZETTE|REPORT|SNAPSHOT|BRIEFING/i.test(txt) || parseFloat(st.letterSpacing) >= 1)) {
              hasNewspaperEyebrow = true
              break
            }
          }
        }

        // Check multi-column print layout or vertical rule columns
        let hasMultiColPrint = false
        for (const el of document.querySelectorAll('main, article, section, div')) {
          const st = getComputedStyle(el)
          const cc = parseInt(st.columnCount, 10)
          if (Number.isFinite(cc) && cc >= 2) {
            hasMultiColPrint = true
            break
          }
          if (st.columnRuleStyle && st.columnRuleStyle !== 'none' && parseFloat(st.columnRuleWidth) > 0) {
            hasMultiColPrint = true
            break
          }
        }

        // Check serif italic accent inside h1 or dropcap
        const h1Em = h1?.querySelector('em, i')
        const hasItalicSerifAccent = Boolean(h1Em && getComputedStyle(h1Em).fontStyle === 'italic')

        // Layout signature (sidebar / split / table / console / editorial-stack)
        const hasSidebar = Boolean(document.querySelector('aside, nav.sidebar, [class*="sidebar"]'))
        const hasTable = Boolean(document.querySelector('table'))
        const hasCanvasOrSvg = document.querySelectorAll('svg, canvas').length
        const interactiveCount = document.querySelectorAll('button, input, select, [role="tab"], details summary').length
        const aboveFoldVisual = [...document.querySelectorAll('svg, canvas, table, [role="tablist"], .chart, [class*="viz"], [class*="meter"], [class*="panel"]')]
          .some((el) => {
            const r = el.getBoundingClientRect()
            return r.width >= 120 && r.height >= 40 && r.top < 840
          })

        const layoutSignature = [
          hasSidebar ? 'sidebar' : 'top',
          hasTable ? 'table' : 'cards',
          hasCanvasOrSvg >= 2 ? 'viz' : 'plain',
          interactiveCount >= 4 ? 'app' : 'doc',
        ].join('-')

        const rawHtml = document.documentElement.outerHTML
        const explicitEditorialInk =
          registerAttr === 'editorial-ink' ||
          (/manaburn\.css/i.test(rawHtml) && registerAttr !== 'instrument' && /Instrument Serif/i.test(mbDisplay || ''))

        return {
          title: document.title,
          bgStr,
          accentColor,
          h1Font: h1Style?.fontFamily || '',
          h1SizePx: h1Style ? parseFloat(h1Style.fontSize) : 0,
          h2Font: h2Style?.fontFamily || '',
          bodyFont: bodyStyle.fontFamily,
          cardRadiusPx,
          registerAttr,
          explicitEditorialInk,
          hasMastheadRule,
          hasNewspaperEyebrow,
          hasMultiColPrint,
          hasItalicSerifAccent,
          overflow1440: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
          interactiveCount,
          aboveFoldVisual,
          layoutSignature,
          wordCount: (body.innerText || '').trim().split(/\s+/).filter(Boolean).length,
        }
      })

      let desktopShot = null
      let mobileShot = null
      if (screenshotDir) {
        desktopShot = join(screenshotDir, `${item.id}-1440.png`)
        await page.screenshot({ path: desktopShot, fullPage: false })
      }
      await page.close()

      // Mobile 390x844
      const mPage = await browser.newPage({ viewport: { width: 390, height: 844 }, colorScheme: 'light' })
      mPage.on('pageerror', (e) => consoleErrors.push(e.message))
      await mPage.goto(url, { waitUntil: 'networkidle' }).catch(() => {})
      await mPage.evaluate(() => document.fonts?.ready)
      await mPage.waitForTimeout(150)

      const metrics390 = await mPage.evaluate(() => {
        const overflow390 = Math.max(0, document.documentElement.scrollWidth - window.innerWidth)
        const smallTargets = [...document.querySelectorAll('button, a[href], input, select, summary')].filter((el) => {
          const r = el.getBoundingClientRect()
          return r.width > 0 && r.height > 0 && (r.height < 32 || r.width < 32)
        }).length
        return { overflow390, smallTargets }
      })

      if (screenshotDir) {
        mobileShot = join(screenshotDir, `${item.id}-390.png`)
        await mPage.screenshot({ path: mobileShot, fullPage: false })
      }
      await mPage.close()

      server.closeAllConnections?.()
      server.close()

      // Compute Broadsheet Collapse Score (0..100)
      const bgRgb = parseRgb(metrics1440.bgStr)
      const accentRgb = parseRgb(metrics1440.accentColor)
      const bgHsl = bgRgb ? rgbToHsl(bgRgb[0], bgRgb[1], bgRgb[2]) : { h: 0, s: 0, l: 1 }
      const isDark = bgHsl.l < 0.28

      const flags = {
        serif_display_heading: isSerifFont(metrics1440.h1Font) || isSerifFont(metrics1440.h2Font),
        cream_parchment_canvas: isCreamParchment(bgRgb),
        editorial_ink_register: metrics1440.explicitEditorialInk,
        broadsheet_masthead_rule: metrics1440.hasMastheadRule,
        uppercase_slash_eyebrow: metrics1440.hasNewspaperEyebrow,
        multi_column_print_deck: metrics1440.hasMultiColPrint,
        italic_serif_accent: metrics1440.hasItalicSerifAccent && isSerifFont(metrics1440.h1Font),
      }

      const weights = {
        serif_display_heading: 30,
        cream_parchment_canvas: 25,
        editorial_ink_register: 15,
        broadsheet_masthead_rule: 12,
        uppercase_slash_eyebrow: 10,
        multi_column_print_deck: 5,
        italic_serif_accent: 3,
      }

      let broadsheetScore = 0
      const triggered = []
      for (const [k, w] of Object.entries(weights)) {
        if (flags[k]) {
          broadsheetScore += w
          triggered.push(k)
        }
      }

      results.push({
        id: item.id,
        arm: item.arm || null,
        task: item.task || null,
        html_path: item.htmlPath,
        desktop_screenshot: desktopShot,
        mobile_screenshot: mobileShot,
        broadsheet_score: broadsheetScore,
        collapsed_to_newspaper: broadsheetScore >= 30,
        triggered_markers: triggered,
        flags,
        bg_rgb: bgRgb ? bgRgb.slice(0, 3) : null,
        accent_rgb: accentRgb ? accentRgb.slice(0, 3) : null,
        is_dark: isDark,
        display_font_primary: primaryFontName(metrics1440.h1Font),
        body_font_primary: primaryFontName(metrics1440.bodyFont),
        card_radius_px: metrics1440.cardRadiusPx,
        layout_signature: metrics1440.layoutSignature,
        overflow_1440_px: metrics1440.overflow1440,
        overflow_390_px: metrics390.overflow390,
        small_tap_targets_390: metrics390.smallTargets,
        above_fold_visual: metrics1440.aboveFoldVisual,
        interactive_controls: metrics1440.interactiveCount,
        word_count: metrics1440.wordCount,
        console_errors: consoleErrors,
      })
    }
  } finally {
    await browser.close()
  }
  return results
}

import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)))
const MANABURN_SRC = join(ROOT, 'node_modules', '@misty-step', 'manaburn', 'src')

function parseMarkSvg(svgText, label) {
  const viewBox = /viewBox="([^"]+)"/.exec(svgText)?.[1]
  const polygons = [...svgText.matchAll(/<polygon\s+points="([^"]+)"\s+fill="([^"]+)"\s*\/>/g)].map(
    ([, points, fill]) => ({ points, fill }),
  )
  if (!viewBox || polygons.length !== 3) {
    throw new Error(`Invalid canonical Misty Step mark in ${label}`)
  }
  return { viewBox, polygons }
}

function loadCanonicalMark() {
  const light = parseMarkSvg(readFileSync(join(MANABURN_SRC, 'mark.svg'), 'utf8'), 'mark.svg')
  const dark = parseMarkSvg(readFileSync(join(MANABURN_SRC, 'mark-dark.svg'), 'utf8'), 'mark-dark.svg')
  if (light.viewBox !== dark.viewBox) {
    throw new Error('Manaburn mark.svg and mark-dark.svg viewBox mismatch')
  }
  const slashes = light.polygons.map((poly, idx) => {
    if (poly.points !== dark.polygons[idx].points) {
      throw new Error(`Manaburn mark slash ${idx} geometry mismatch between light and dark`)
    }
    return {
      points: poly.points,
      light: poly.fill,
      dark: dark.polygons[idx].fill,
    }
  })
  return Object.freeze({ viewBox: light.viewBox, slashes })
}

export const MISTY_STEP_MARK = loadCanonicalMark()

export function renderInlineMarkSvg({ className = 'brand-mark', size = 32 } = {}) {
  const polygons = MISTY_STEP_MARK.slashes
    .map((slash, i) => `<polygon class="ms-slash-${i}" points="${slash.points}"/>`)
    .join('')
  return `<svg class="${className}" viewBox="${MISTY_STEP_MARK.viewBox}" width="${size}" height="${size}" fill="none" aria-hidden="true" focusable="false">${polygons}</svg>`
}

export function renderAdaptiveFaviconSvg() {
  const lightRules = MISTY_STEP_MARK.slashes.map((s, i) => `.s${i}{fill:${s.light}}`).join('')
  const darkRules = MISTY_STEP_MARK.slashes.map((s, i) => `.s${i}{fill:${s.dark}}`).join('')
  const polygons = MISTY_STEP_MARK.slashes
    .map((s, i) => `<polygon class="s${i}" points="${s.points}"/>`)
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MISTY_STEP_MARK.viewBox}" width="32" height="32" fill="none"><style>${lightRules}@media (prefers-color-scheme:dark){${darkRules}}</style>${polygons}</svg>`
}

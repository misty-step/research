import { createTheme, THEME_MODES } from '/assets/manaburn/theme.mjs'

const THEME_ICONS = {
  system:
    '<circle cx="10" cy="10" r="6.5" stroke="currentColor" stroke-width="1.5"/><path d="M10 3.5A6.5 6.5 0 0 1 10 16.5Z" fill="currentColor"/>',
  light:
    '<circle cx="10" cy="10" r="3.8" stroke="currentColor" stroke-width="1.5"/><path d="M10 2.2v2.1M10 15.7v2.1M2.2 10h2.1M15.7 10h2.1M4.5 4.5l1.5 1.5M14 14l1.5 1.5M15.5 4.5L14 6M6 14l-1.5 1.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>',
  dark: '<path d="M15.2 12.6A5.9 5.9 0 0 1 7.4 4.8a6.2 6.2 0 1 0 7.8 7.8Z" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>',
}

const NEXT_LABEL = {
  system: 'Theme: System. Switch to Light.',
  light: 'Theme: Light. Switch to Dark.',
  dark: 'Theme: Dark. Switch to System.',
}

function initThemeToggle() {
  const btn = document.getElementById('rj-theme-toggle')
  if (!btn) return
  const theme = createTheme(window)
  const svg = btn.querySelector('[data-theme-icon]')

  const syncUi = (pref) => {
    if (svg) svg.innerHTML = THEME_ICONS[pref] || THEME_ICONS.system
    btn.setAttribute('aria-label', NEXT_LABEL[pref] || NEXT_LABEL.system)
    btn.title = btn.getAttribute('aria-label')
    btn.dataset.themeMode = pref
  }

  syncUi(theme.preference)
  theme.subscribe(({ preference }) => syncUi(preference))

  btn.addEventListener('click', () => {
    const idx = THEME_MODES.indexOf(theme.preference)
    const next = THEME_MODES[(idx + 1) % THEME_MODES.length]
    theme.set(next)
  })
}

function initCopyButtons() {
  document.addEventListener('click', async (event) => {
    const btn = event.target.closest('[data-copy], [data-copy-target]')
    if (!btn) return
    const targetSel = btn.getAttribute('data-copy-target')
    const sourceEl = targetSel
      ? document.querySelector(targetSel)
      : document.getElementById('raw-ledger-json') || btn.closest('details, section')?.querySelector('pre') || document.querySelector('pre')
    const text = sourceEl?.textContent || ''
    if (!text) return
    const original = btn.dataset.originalLabel || btn.textContent
    btn.dataset.originalLabel = original
    try {
      await navigator.clipboard.writeText(text)
      btn.textContent = 'Copied'
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      ta.setAttribute('readonly', '')
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.append(ta)
      ta.select()
      const copied = document.execCommand('copy')
      ta.remove()
      if (!copied) {
        btn.textContent = 'Select text below'
        return
      }
      btn.textContent = 'Copied'
    }
    clearTimeout(btn._copyTimer)
    btn._copyTimer = setTimeout(() => {
      btn.textContent = original
    }, 1800)
  })
}

function initEvidenceControls() {
  const controls = [...document.querySelectorAll('.switch button')]
  // A page can hold several charts; each switch changes only its own.
  const activateMetric = (id) => {
    const group = controls.find((c) => c.getAttribute('aria-controls') === id)?.closest('.switch')
    for (const other of group?.querySelectorAll('button') || []) {
      const match = other.getAttribute('aria-controls') === id
      other.setAttribute('aria-pressed', String(match))
      const fig = document.getElementById(other.getAttribute('aria-controls'))
      if (fig) fig.hidden = !match
    }
  }

  for (const control of controls) {
    control.addEventListener('click', () => activateMetric(control.getAttribute('aria-controls')))
  }

  for (const jump of document.querySelectorAll('[data-switch-metric]')) {
    jump.addEventListener('click', () => {
      const id = jump.getAttribute('data-switch-metric')
      activateMetric(id)
      const evidence = document.querySelector('.evidence')
      if (evidence) {
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        evidence.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' })
      }
    })
  }

  for (const figure of document.querySelectorAll('.evidence figure, figure[data-inspect]')) {
    const readout = figure.querySelector('[data-chart-readout]')
    const rows = [...figure.querySelectorAll('[data-inspect-row]')]
    if (readout && rows.length) {
      const selectRow = (row) => {
        for (const r of rows) {
          // A point and its legend row share a key and light up together.
          const on = r === row || (row.dataset.inspectKey != null && r.dataset.inspectKey === row.dataset.inspectKey)
          r.classList.toggle('is-active', on)
          r.setAttribute('aria-pressed', String(on))
        }
        const text = row.getAttribute('data-inspect-text')
        if (text) readout.textContent = text
      }
      for (const row of rows) {
        row.addEventListener('click', () => selectRow(row))
        row.addEventListener('mouseenter', () => selectRow(row))
        row.addEventListener('focus', () => selectRow(row))
      }
    }

    const taxRoot = figure.querySelector('[data-tax-root]')
    if (taxRoot) {
      const chips = [...taxRoot.querySelectorAll('[data-tax-arm]')]
      const applyArm = (arm) => {
        for (const chip of chips) chip.setAttribute('aria-pressed', String(chip.getAttribute('data-tax-arm') === arm))
        for (const cell of taxRoot.querySelectorAll('[data-tax-col]')) {
          cell.classList.toggle('is-dimmed', arm !== 'all' && cell.getAttribute('data-tax-col') !== arm)
        }
      }
      for (const chip of chips) {
        chip.addEventListener('click', () => applyArm(chip.getAttribute('data-tax-arm')))
      }
    }
  }

  for (const blindRoot of document.querySelectorAll('[data-blind-root]')) {
    const toggle = blindRoot.querySelector('[data-blind-toggle]')
    const key = blindRoot.querySelector('[data-blind-key]')
    const codes = [...blindRoot.querySelectorAll('[data-blind-code]')]
    if (!toggle) continue
    toggle.addEventListener('click', () => {
      const revealed = toggle.getAttribute('aria-pressed') !== 'true'
      toggle.setAttribute('aria-pressed', String(revealed))
      toggle.textContent = revealed ? 'Hide models' : 'Reveal models'
      if (key) key.hidden = !revealed
      for (const el of codes) {
        el.textContent = revealed ? el.getAttribute('data-blind-reveal') : el.getAttribute('data-blind-code')
      }
    })
  }
}

// First-party, cookie-free telemetry: closed event names, the page's canonical path and a
// random per-tab visit ID go to this site's own /api/t. Errors send only their type and
// file/line/column, never their text. Nothing else leaves.
function initTelemetry() {
  const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  let visit
  try {
    visit = sessionStorage.getItem('research.visit')
    if (!visit) sessionStorage.setItem('research.visit', (visit = newId()))
  } catch {
    visit = newId()
  }
  // Report the page's own canonical path (unknown URLs are /404), never what was typed in the address bar.
  let path = '/'
  try {
    path = new URL(document.querySelector('link[rel="canonical"]').href).pathname
  } catch {}
  // fetch (not sendBeacon) so the browser sends no Referer: query strings such as Radar search never leave the page.
  const send = (event, extra = {}) =>
    fetch('/api/t', {
      method: 'POST',
      body: JSON.stringify({ event, path, visit, ...extra }),
      keepalive: true,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    }).catch(() => {})

  let errorsLeft = 3
  const sendError = (kind, err, filename, line, column) => {
    if (errorsLeft-- <= 0) return
    let source = null
    try {
      const u = new URL(filename || '', location.href)
      if (filename && u.origin === location.origin) source = u.pathname
    } catch {}
    send('browser_error', {
      error: {
        kind,
        type: /^[A-Za-z]{1,30}(Error|Exception)$/.test(err?.name) ? err.name : 'Error',
        source,
        line: Number.isInteger(line) ? line : null,
        column: Number.isInteger(column) ? column : null,
      },
    })
  }
  window.addEventListener('error', (e) => {
    if (e.error || e.message) sendError('error', e.error, e.filename, e.lineno, e.colno)
  })
  window.addEventListener('unhandledrejection', (e) => sendError('unhandledrejection', e.reason))

  send('$pageview')
  if (/^\/experiments\/[a-z0-9-]+$/.test(path)) send('experiment_viewed')
  if (path === '/radar') send('radar_viewed')
}

try {
  initTelemetry()
} catch {}
initThemeToggle()
initCopyButtons()
initEvidenceControls()

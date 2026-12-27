function initRadar() {
  const swimlanesRoot = document.getElementById('radar-swimlanes')
  const sortedSection = document.getElementById('radar-sorted-section')
  const sortedGrid = document.getElementById('radar-sorted-grid')
  const sortedHeading = document.getElementById('radar-sorted-heading')
  const sortedDesc = document.getElementById('radar-sorted-desc')
  const sortedCount = document.getElementById('radar-sorted-count')
  const searchInput = document.getElementById('radar-search')
  const searchClear = document.getElementById('radar-search-clear')
  const sortSelect = document.getElementById('radar-sort-select')
  const ringGroup = document.getElementById('radar-ring-group')
  const domainSelect = document.getElementById('radar-domain-select')
  const modelsToggle = document.getElementById('radar-models-toggle')
  const statusText = document.getElementById('radar-status-text')
  const inlineReset = document.getElementById('radar-inline-reset')
  const emptyState = document.getElementById('radar-empty-state')
  const emptyDetail = document.getElementById('radar-empty-detail')
  const resetBtn = document.getElementById('radar-reset-btn')
  const readout = document.getElementById('radar-readout')
  if (!swimlanesRoot || !sortedGrid) return

  const entries = [...swimlanesRoot.querySelectorAll('[data-radar-entry]')]
  const homeGridByEntry = new Map(entries.map((el) => [el, el.parentElement]))
  const swimlanes = [...swimlanesRoot.querySelectorAll('[data-swimlane]')]
  const blips = [...document.querySelectorAll('[data-blip-id]')]
  const svgRings = [...document.querySelectorAll('[data-svg-ring]')]
  const svgDomains = [...document.querySelectorAll('[data-svg-domain]')]
  const svgDomainHighlights = [...document.querySelectorAll('[data-svg-domain-highlight]')]
  const totalCount = entries.length

  const validRings = new Set(['all', 'adopt', 'value', 'trial', 'retire'])
  const validDomains = new Set(['all', ...swimlanes.map((s) => s.dataset.swimlane)])
  const validSorts = new Set(['default', 'cost', 'latency', 'accuracy'])

  const state = {
    ring: 'all',
    domain: 'all',
    sort: 'default',
    modelsOnly: false,
    query: '',
  }

  function parseMetric(val) {
    if (val === undefined || val === null || val === '') return null
    const n = Number(val)
    return Number.isFinite(n) ? n : null
  }

  function syncControls() {
    document.querySelectorAll('[data-ring-filter]').forEach((el) => {
      const target = el.getAttribute('data-ring-filter')
      el.setAttribute('aria-pressed', String(state.ring === target))
    })
    if (domainSelect) domainSelect.value = state.domain
    if (sortSelect) sortSelect.value = state.sort
    modelsToggle?.setAttribute('aria-pressed', String(state.modelsOnly))
    if (searchInput && searchInput.value !== state.query) {
      searchInput.value = state.query
    }
    if (searchClear) {
      searchClear.hidden = state.query.length === 0
    }
    svgRings.forEach((el) => {
      const id = el.getAttribute('data-svg-ring')
      const active = state.ring === id
      const dimmed = state.ring !== 'all' && !active
      el.setAttribute('aria-pressed', String(active))
      el.classList.toggle('is-active', active)
      el.classList.toggle('is-dimmed', dimmed)
    })
    svgDomains.forEach((el) => {
      const id = el.getAttribute('data-svg-domain')
      const active = state.domain === id
      const dimmed = state.domain !== 'all' && !active
      if (el.hasAttribute('aria-pressed')) el.setAttribute('aria-pressed', String(active))
      el.classList.toggle('is-active', active)
      el.classList.toggle('is-dimmed', dimmed)
    })
    svgDomainHighlights.forEach((el) => {
      const id = el.getAttribute('data-svg-domain-highlight')
      el.classList.toggle('is-active', state.domain === id)
    })
  }

  function hydrateFromUrl() {
    const params = new URLSearchParams(window.location.search)
    const ring = params.get('ring')
    const domain = params.get('domain')
    const sort = params.get('sort')
    const q = params.get('q') || ''
    const tier = params.get('tier')
    state.ring = ring && validRings.has(ring) ? ring : 'all'
    state.domain = domain && validDomains.has(domain) ? domain : 'all'
    state.sort = sort && validSorts.has(sort) ? sort : 'default'
    state.modelsOnly = tier === 'eval'
    state.query = q.trim()
    syncControls()
  }

  function syncUrl() {
    const params = new URLSearchParams()
    if (state.ring !== 'all') params.set('ring', state.ring)
    if (state.domain !== 'all') params.set('domain', state.domain)
    if (state.sort !== 'default') params.set('sort', state.sort)
    if (state.modelsOnly) params.set('tier', 'eval')
    if (state.query) params.set('q', state.query)
    const qs = params.toString()
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }

  function matches(el) {
    if (state.ring !== 'all' && el.dataset.ring !== state.ring) return false
    if (state.domain !== 'all' && el.dataset.domain !== state.domain) return false
    if (state.modelsOnly && el.dataset.tier !== 'eval') return false
    if (state.query) {
      const terms = state.query.toLowerCase().split(/\s+/).filter(Boolean)
      const hay = el.dataset.search || ''
      for (const term of terms) {
        if (!hay.includes(term)) return false
      }
    }
    return true
  }

  function sortEntries(list) {
    const key = state.sort
    const desc = key === 'accuracy'
    return [...list].sort((a, b) => {
      const av = parseMetric(a.dataset[key])
      const bv = parseMetric(b.dataset[key])
      if (av === null && bv === null) return 0
      if (av === null) return 1
      if (bv === null) return -1
      return desc ? bv - av : av - bv
    })
  }

  function isFiltered() {
    return (
      state.ring !== 'all' ||
      state.domain !== 'all' ||
      state.modelsOnly ||
      state.sort !== 'default' ||
      state.query.length > 0
    )
  }

  let hoveredBlip = null

  function renderReadout(visible) {
    if (!statusText) return
    if (hoveredBlip) {
      const pick = hoveredBlip.getAttribute('data-pick')
      const ringLabel = hoveredBlip.getAttribute('data-ring-label')
      const signal = hoveredBlip.getAttribute('data-signal')
      statusText.textContent = `${pick} · ${ringLabel} · ${signal}`
      if (inlineReset) inlineReset.hidden = true
      return
    }
    const parts = [`Showing ${visible} of ${totalCount} entries`]
    if (state.query) parts.push(`matching “${state.query}”`)
    statusText.textContent = parts.join(' ')
    if (inlineReset) inlineReset.hidden = !isFiltered()
  }

  function apply({ updateUrl = true } = {}) {
    if (updateUrl) syncUrl()
    syncControls()

    const visibleIds = new Set()
    for (const el of entries) {
      const show = matches(el)
      el.hidden = !show
      if (show) visibleIds.add(el.dataset.id)
    }

    const visibleCount = visibleIds.size

    if (state.sort === 'default') {
      sortedSection.hidden = true
      swimlanesRoot.hidden = visibleCount === 0
      for (const el of entries) {
        const home = homeGridByEntry.get(el)
        if (home && el.parentElement !== home) home.append(el)
      }
      for (const lane of swimlanes) {
        const laneId = lane.dataset.swimlane
        const count = lane.querySelectorAll('[data-radar-entry]:not([hidden])').length
        lane.hidden = count === 0
        const badge = lane.querySelector(`[data-swimlane-count="${laneId}"]`)
        if (badge) badge.textContent = `${count} ${count === 1 ? 'entry' : 'entries'}`
      }
    } else {
      swimlanesRoot.hidden = true
      sortedSection.hidden = visibleCount === 0
      const ordered = sortEntries(entries.filter((el) => !el.hidden))
      sortedGrid.replaceChildren(...ordered)
      if (sortedHeading) {
        sortedHeading.textContent =
          state.sort === 'cost'
            ? 'Sorted by lowest measured cost'
            : state.sort === 'latency'
              ? 'Sorted by lowest median latency'
              : 'Sorted by highest measured score'
      }
      if (sortedDesc) {
        sortedDesc.textContent =
          state.sort === 'cost'
            ? 'Measured per-1k/task billed costs first; flat-rate and unmeasured picks follow.'
            : state.sort === 'latency'
              ? 'Fastest measured median latency first; batch and unmeasured picks follow.'
              : 'Highest benchmark score first; qualitative studio standards follow.'
      }
      if (sortedCount) {
        sortedCount.textContent = `${visibleCount} ${visibleCount === 1 ? 'entry' : 'entries'}`
      }
    }

    for (const blip of blips) {
      const id = blip.getAttribute('data-blip-id')
      blip.classList.toggle('is-dimmed', !visibleIds.has(id))
    }

    if (emptyState) emptyState.hidden = visibleCount > 0
    if (emptyDetail && visibleCount === 0) {
      emptyDetail.textContent = state.query
        ? `No entries match “${state.query}” with the active filters. Clear search or reset to inspect all ${totalCount} entries.`
        : `No entries exist in this ring and domain combination. Reset filters to inspect all ${totalCount} entries.`
    }

    renderReadout(visibleCount)
  }

  function resetAll() {
    state.ring = 'all'
    state.domain = 'all'
    state.sort = 'default'
    state.modelsOnly = false
    state.query = ''
    hoveredBlip = null
    apply()
  }

  function toggleRing(next) {
    state.ring = next !== 'all' && state.ring === next ? 'all' : next
    apply()
  }

  function toggleDomain(next) {
    state.domain = next !== 'all' && state.domain === next ? 'all' : next
    apply()
  }

  // Click delegation for ring, domain, sort, copy-ID, and SVG interactive targets
  document.addEventListener('click', async (event) => {
    const copyBtn = event.target.closest('[data-copy-id]')
    if (copyBtn) {
      const value = copyBtn.getAttribute('data-copy-id') || ''
      if (!value) return
      let copied = false
      try {
        await navigator.clipboard.writeText(value)
        copied = true
      } catch {
        const ta = document.createElement('textarea')
        ta.value = value
        ta.setAttribute('readonly', '')
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.append(ta)
        ta.select()
        copied = document.execCommand('copy')
        ta.remove()
      }
      if (copied) {
        const label = copyBtn.querySelector('.rj-copy-label')
        copyBtn.classList.add('is-copied')
        if (label) label.textContent = 'Copied'
        clearTimeout(copyBtn._copyTimer)
        copyBtn._copyTimer = setTimeout(() => {
          copyBtn.classList.remove('is-copied')
          if (label) label.textContent = 'Copy'
        }, 1800)
      }
      return
    }

    const blip = event.target.closest('[data-blip-id]')
    if (blip) {
      const id = blip.getAttribute('data-blip-id')
      // Sorting detaches filtered cards from the DOM until resetAll restores them.
      const card = entries.find((entry) => entry.dataset.id === id)
      if (card) {
        if (card.hidden) resetAll()
        card.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' })
        card.classList.remove('is-flash')
        void card.offsetWidth
        card.classList.add('is-flash')
        setTimeout(() => card.classList.remove('is-flash'), 1600)
      }
      return
    }

    const ringBtn = event.target.closest('[data-ring-filter]')
    if (ringBtn) {
      const val = ringBtn.getAttribute('data-ring-filter')
      if (ringGroup && ringGroup.contains(ringBtn)) {
        state.ring = val
        apply()
      } else {
        toggleRing(val)
      }
      return
    }

    const svgRing = event.target.closest('[data-svg-ring]')
    if (svgRing) {
      toggleRing(svgRing.getAttribute('data-svg-ring'))
      return
    }

    const svgDomain = event.target.closest('[data-svg-domain]')
    if (svgDomain) {
      toggleDomain(svgDomain.getAttribute('data-svg-domain'))
      return
    }

  })

  domainSelect?.addEventListener('change', () => {
    state.domain = domainSelect.value
    apply()
  })

  modelsToggle?.addEventListener('click', () => {
    state.modelsOnly = !state.modelsOnly
    apply()
  })

  sortSelect?.addEventListener('change', () => {
    state.sort = sortSelect.value
    apply()
  })

  // Card hover lights its blip on the chart, mirroring blip -> card
  for (const card of entries) {
    const blip = blips.find((b) => b.getAttribute('data-blip-id') === card.dataset.id)
    if (!blip) continue
    card.addEventListener('mouseenter', () => blip.classList.add('is-linked'))
    card.addEventListener('mouseleave', () => blip.classList.remove('is-linked'))
  }

  // Keyboard support for interactive SVG elements
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    const target = event.target.closest('[data-svg-ring], [data-svg-domain], [data-blip-id]')
    if (!target) return
    event.preventDefault()
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  })

  // Blip hover / focus inspector
  for (const blip of blips) {
    const enter = () => {
      hoveredBlip = blip
      blip.classList.add('is-hovered')
      renderReadout(entries.filter((e) => !e.hidden).length)
    }
    const leave = () => {
      if (hoveredBlip === blip) hoveredBlip = null
      blip.classList.remove('is-hovered')
      renderReadout(entries.filter((e) => !e.hidden).length)
    }
    blip.addEventListener('mouseenter', enter)
    blip.addEventListener('mouseleave', leave)
    blip.addEventListener('focus', enter)
    blip.addEventListener('blur', leave)
  }

  searchInput?.addEventListener('input', () => {
    state.query = searchInput.value.trim()
    apply()
  })

  searchClear?.addEventListener('click', () => {
    state.query = ''
    if (searchInput) {
      searchInput.value = ''
      searchInput.focus()
    }
    apply()
  })

  resetBtn?.addEventListener('click', resetAll)
  inlineReset?.addEventListener('click', resetAll)

  window.addEventListener('popstate', () => {
    hydrateFromUrl()
    apply({ updateUrl: false })
  })

  hydrateFromUrl()
  apply({ updateUrl: false })
}

initRadar()

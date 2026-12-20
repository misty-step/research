function initRadar() {
  const tierGroup = document.getElementById('radar-tier-group')
  const sortGroup = document.getElementById('radar-sort-group')
  const catGroup = document.getElementById('radar-category-group')
  const tableWrap = document.getElementById('radar-table-wrap')
  const tbody = document.getElementById('radar-tbody')
  const cardsWrap = document.getElementById('radar-cards')
  const statusBar = document.getElementById('radar-status-bar')
  const emptyState = document.getElementById('radar-empty-state')
  const emptyDetail = document.getElementById('radar-empty-detail')
  const resetBtn = document.getElementById('radar-reset-btn')
  if (!tierGroup || !tbody || !cardsWrap) return

  const initialRows = [...tbody.querySelectorAll('[data-radar-row]')]
  const initialCards = [...cardsWrap.querySelectorAll('[data-radar-card]')]
  const totalCount = initialRows.length

  const validTiers = new Set([...tierGroup.querySelectorAll('[data-tier-filter]')].map((b) => b.getAttribute('data-tier-filter')))
  const validSorts = new Set([...(sortGroup?.querySelectorAll('[data-sort]') || [])].map((b) => b.getAttribute('data-sort')))
  const validCats = new Set([...(catGroup?.querySelectorAll('[data-cat-filter]') || [])].map((b) => b.getAttribute('data-cat-filter')))

  const state = {
    tier: 'all',
    category: 'All',
    sort: 'default',
  }

  function setPressed(group, attr, val) {
    if (!group) return
    group.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val))
    })
  }

  function syncButtons() {
    setPressed(tierGroup, 'data-tier-filter', state.tier)
    setPressed(sortGroup, 'data-sort', state.sort)
    setPressed(catGroup, 'data-cat-filter', state.category)
  }

  function hydrateFromUrl() {
    const params = new URLSearchParams(window.location.search)
    const tier = params.get('tier')
    const category = params.get('category')
    const sort = params.get('sort')
    state.tier = tier && validTiers.has(tier) ? tier : 'all'
    state.category = category && validCats.has(category) ? category : 'All'
    state.sort = sort && validSorts.has(sort) ? sort : 'default'
    syncButtons()
  }

  function syncUrl() {
    const params = new URLSearchParams()
    if (state.tier !== 'all') params.set('tier', state.tier)
    if (state.category !== 'All') params.set('category', state.category)
    if (state.sort !== 'default') params.set('sort', state.sort)
    const qs = params.toString()
    const nextUrl = qs ? `${window.location.pathname}?${qs}` : window.location.pathname
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.replaceState(null, '', nextUrl)
    }
  }

  function parseMetric(val) {
    if (val === undefined || val === null || val === '') return null
    const n = Number(val)
    return Number.isFinite(n) ? n : null
  }

  function sortItems(items) {
    const arr = [...items]
    if (state.sort === 'default') return arr
    const key = state.sort
    const desc = key === 'accuracy'
    return arr.sort((a, b) => {
      const av = parseMetric(a.dataset[key])
      const bv = parseMetric(b.dataset[key])
      if (av === null && bv === null) return 0
      if (av === null) return 1
      if (bv === null) return -1
      return desc ? bv - av : av - bv
    })
  }

  function apply({ updateUrl = true } = {}) {
    if (updateUrl) syncUrl()

    const matches = (el) => {
      const tierOk = state.tier === 'all' || el.dataset.tier === state.tier
      const catOk = state.category === 'All' || el.dataset.category === state.category
      return tierOk && catOk
    }

    const sortedRows = sortItems(initialRows)
    let visible = 0
    for (const row of sortedRows) {
      const show = matches(row)
      row.hidden = !show
      if (show) visible++
      tbody.append(row)
    }

    const sortedCards = sortItems(initialCards)
    for (const card of sortedCards) {
      card.hidden = !matches(card)
      cardsWrap.append(card)
    }

    const isEmpty = visible === 0
    if (tableWrap) tableWrap.hidden = isEmpty
    cardsWrap.hidden = isEmpty
    if (emptyState) emptyState.hidden = !isEmpty

    const tierLabel =
      state.tier === 'all'
        ? 'all tiers'
        : state.tier === 'eval'
          ? 'Tier 2 · Experimental / Eval-Backed'
          : 'Tier 1 · House / Ergonomic'
    const catLabel = state.category === 'All' ? 'all categories' : state.category
    const sortLabel =
      state.sort === 'default'
        ? 'editorial order'
        : state.sort === 'cost'
          ? 'lowest measured cost first'
          : state.sort === 'latency'
            ? 'lowest median latency first'
            : 'highest measured score first'

    if (emptyDetail && isEmpty) {
      emptyDetail.textContent = `No entries exist in ${tierLabel} under ${catLabel}. Reset filters to inspect all ${totalCount} RADAR picks.`
    }

    if (statusBar) {
      const title = document.createElement('span')
      title.className = 'rj-inspector-title'
      title.textContent = `Showing ${visible} of ${totalCount} RADAR entries`
      const detail = document.createElement('span')
      detail.className = 'rj-inspector-detail'
      detail.textContent = `Filtered to ${tierLabel} · ${catLabel} · sorted by ${sortLabel}.`
      statusBar.replaceChildren(title, detail)
    }
  }

  tierGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tier-filter]')
    if (!btn) return
    state.tier = btn.getAttribute('data-tier-filter')
    syncButtons()
    apply()
  })

  sortGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sort]')
    if (!btn) return
    state.sort = btn.getAttribute('data-sort')
    syncButtons()
    apply()
  })

  catGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat-filter]')
    if (!btn) return
    state.category = btn.getAttribute('data-cat-filter')
    syncButtons()
    apply()
  })

  resetBtn?.addEventListener('click', () => {
    state.tier = 'all'
    state.category = 'All'
    state.sort = 'default'
    syncButtons()
    apply()
  })

  window.addEventListener('popstate', () => {
    hydrateFromUrl()
    apply({ updateUrl: false })
  })

  hydrateFromUrl()
  apply({ updateUrl: false })
}

initRadar()

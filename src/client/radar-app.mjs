function initRadar() {
  const tierGroup = document.getElementById('radar-tier-group')
  const sortGroup = document.getElementById('radar-sort-group')
  const catGroup = document.getElementById('radar-category-group')
  const tbody = document.getElementById('radar-tbody')
  const cardsWrap = document.getElementById('radar-cards')
  const statusBar = document.getElementById('radar-status-bar')
  if (!tierGroup || !tbody || !cardsWrap) return

  const initialRows = [...tbody.querySelectorAll('[data-radar-row]')]
  const initialCards = [...cardsWrap.querySelectorAll('[data-radar-card]')]
  const totalCount = initialRows.length

  const state = {
    tier: 'all',
    category: 'All',
    sort: 'default',
  }

  function setPressed(group, attr, val) {
    group.querySelectorAll('button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute(attr) === val))
    })
  }

  function sortItems(items) {
    const arr = [...items]
    if (state.sort === 'default') return arr
    if (state.sort === 'cost') {
      return arr.sort((a, b) => Number(a.dataset.cost) - Number(b.dataset.cost))
    }
    if (state.sort === 'latency') {
      return arr.sort((a, b) => Number(a.dataset.latency) - Number(b.dataset.latency))
    }
    if (state.sort === 'accuracy') {
      return arr.sort((a, b) => Number(b.dataset.accuracy) - Number(a.dataset.accuracy))
    }
    return arr
  }

  function apply() {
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

    if (statusBar) {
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
      statusBar.innerHTML = `<span class="rj-inspector-title">Showing ${visible} of ${totalCount} RADAR entries</span><span class="rj-inspector-detail">Filtered to ${tierLabel} · ${catLabel} · sorted by ${sortLabel}.</span>`
    }
  }

  tierGroup.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tier-filter]')
    if (!btn) return
    state.tier = btn.getAttribute('data-tier-filter')
    setPressed(tierGroup, 'data-tier-filter', state.tier)
    apply()
  })

  sortGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-sort]')
    if (!btn) return
    state.sort = btn.getAttribute('data-sort')
    setPressed(sortGroup, 'data-sort', state.sort)
    apply()
  })

  catGroup?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat-filter]')
    if (!btn) return
    state.category = btn.getAttribute('data-cat-filter')
    setPressed(catGroup, 'data-cat-filter', state.category)
    apply()
  })
}

initRadar()

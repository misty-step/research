// Interactive filters for the Spellbook Compositional Eval & 18-Skill Registry report.
document.addEventListener('DOMContentLoaded', () => {
  // 1. Task switcher for real Chrome screenshot proof gallery
  const taskBtns = [...document.querySelectorAll('[data-se-task-btn]')]
  const shotCards = [...document.querySelectorAll('[data-se-shot-task]')]
  if (taskBtns.length && shotCards.length) {
    const applyTask = (taskId) => {
      for (const b of taskBtns) b.setAttribute('aria-pressed', String(b.dataset.seTaskBtn === taskId))
      for (const c of shotCards) c.hidden = taskId !== 'all' && c.dataset.seShotTask !== taskId
    }
    for (const b of taskBtns) b.addEventListener('click', () => applyTask(b.dataset.seTaskBtn))
  }

  // 2. Tier filter & live search for the 18-Skill Hypothesis Registry
  const tierBtns = [...document.querySelectorAll('[data-se-tier-btn]')]
  const skillItems = [...document.querySelectorAll('[data-se-skill-tier]')]
  const searchInput = document.getElementById('se-skill-search')
  const countEl = document.getElementById('se-skill-count')
  let activeTier = 'all'

  const applyRegistryFilter = () => {
    const q = (searchInput?.value || '').trim().toLowerCase()
    let shown = 0
    for (const el of skillItems) {
      const tierOk = activeTier === 'all' || el.dataset.seSkillTier === activeTier
      const textOk = !q || el.dataset.seSkillSearch.includes(q)
      const visible = tierOk && textOk
      el.hidden = !visible
      if (visible) shown++
    }
    if (countEl) countEl.textContent = `${shown} of ${skillItems.length} skills shown`
  }

  for (const b of tierBtns) {
    b.addEventListener('click', () => {
      activeTier = b.dataset.seTierBtn
      for (const x of tierBtns) x.setAttribute('aria-pressed', String(x === b))
      applyRegistryFilter()
    })
  }
  if (searchInput) searchInput.addEventListener('input', applyRegistryFilter)
})

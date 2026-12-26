const el = (id) => document.getElementById(id)
const data = JSON.parse(el('records').textContent)
const { a, b, r, tasks } = data
const names = {
  pi: 'Pi',
  prime: 'Prime Agent',
  overmind: 'Overmind',
  goose: 'Goose',
  recovery: 'Goose fix',
  Bare: 'Bare',
  Cue: 'Short cue',
  Memo: 'Memo',
}
const cases = { Fix: 'Fix', WAV: 'WAV', Audit: 'Audit', Review: 'Review', Skill: 'Parser', API: 'API' }
const loops = ['overmind', 'pi', 'prime', 'goose', 'recovery'],
  prompts = ['Bare', 'Cue', 'Memo']
const all = [...a, ...r, ...b]
const group = (key) => all.filter((t) => t.arm === key)
const total = (key, get) => group(key).reduce((sum, t) => sum + get(t), 0)
const passes = (k) => total(k, (t) => +t.passed)
const secs = (k) => total(k, (t) => t.seconds)
const fmt = (n) => n.toLocaleString('en-US')
function add(parent, tag, text, cls) {
  const node = document.createElement(tag)
  if (text != null) node.textContent = text
  if (cls) node.className = cls
  parent.append(node)
  return node
}
let theme = 0
el('theme').onclick = () => {
  theme = (theme + 1) % 3
  const name = ['System', 'Light', 'Dark'][theme]
  document.documentElement.style.colorScheme = ['light dark', 'light', 'dark'][theme]
  el('theme').title = name + ' theme'
  el('theme').setAttribute('aria-label', 'Theme, ' + name)
  el('theme').querySelector('path').style.opacity = [1, 0, 1][theme]
  el('theme')
    .querySelector('circle')
    .setAttribute('fill', theme === 2 ? 'currentColor' : 'none')
}
function inspect(t) {
  el('runTitle').textContent = names[t.arm] + ' · ' + cases[t.task] + (t.rep ? ' ' + t.rep : '')
  const p = el('runBody')
  p.replaceChildren()
  add(p, 'b', t.passed ? 'Verified' : t.error ? 'Failed to start' : 'Failed verification')
  add(
    p,
    'p',
    [
      t.seconds.toFixed(2) + ' seconds',
      t.tools + ' tool actions',
      fmt(t.tokens.input_tokens) + ' input tokens',
      fmt(t.tokens.output_tokens) + ' output tokens',
    ].join(' · '),
    'num',
  )
  add(p, 'p', t.error || t.grade.reason || 'All hidden behavior checks passed.')
  if (t.failures.length && !t.error) add(p, 'p', 'Failed checks · ' + t.failures.join(', '))
  if (t.extra_failures?.length) add(p, 'p', 'Additional dotted URL check failed on both servers.')
  if (t.rep) add(p, 'p', 'Simplicity ' + t.grade.simplicity + '/2 · Elegance ' + t.grade.elegance + '/2')
  if (t.steps?.length) add(p, 'p', t.steps.map((s) => s.tool || 'Answer').join(' / '), 'num')
  add(p, 'p', tasks.goals[t.task])
  if (t.artifact) add(p, 'pre', t.artifact)
  add(p, 'p', 'Anonymous ID ' + t.id, 'note')
  el('drawer').showModal()
  el('drawer').scrollTop = 0
}
function runButton(p, t, text, cls) {
  const node = add(p, 'button', text, cls)
  node.setAttribute(
    'aria-label',
    names[t.arm] +
      ' ' +
      cases[t.task] +
      ' ' +
      (t.rep || '') +
      ' ' +
      (text || (t.passed ? 'passed' : 'failed to start')),
  )
  node.onclick = () => inspect(t)
  return node
}
const columns = ['Fix', 'WAV', 'Audit', 'Review']
const head = add(el('matrix'), 'div', null, 'grid head')
for (const x of ['Task', ...columns, 'Pass']) add(head, 'span', x)
for (const key of loops) {
  const row = add(el('matrix'), 'div', null, key === 'recovery' ? 'grid follow' : 'grid')
  add(row, 'span', names[key])
  for (const c of columns) {
    const t = group(key).find((t) => t.task === c)
    add(runButton(row, t, '', t.passed ? '' : 'failed'), 'i')
  }
  add(row, 'span', passes(key) + '/4')
}
function choices(id, labels, render) {
  const controls = el(id)
  labels.forEach((v, i) => {
    const button = add(controls, 'button', v)
    button.onclick = () => {
      for (const node of controls.children) node.setAttribute('aria-pressed', String(node === button))
      render(i)
    }
  })
  controls.firstChild.click()
}
function bars(id, keys, get, max, unit = '') {
  const parent = el(id)
  parent.replaceChildren()
  for (const k of keys) {
    const value = get(k)
    const row = add(parent, 'div', null, 'metric')
    add(row, 'div', names[k])
    const track = add(row, 'div', null, 'track')
    add(track, 'i').style.width = ((value || 0) / max) * 100 + '%'
    add(row, 'span', value === null ? 'No pass' : (unit ? value.toFixed(2) : fmt(value)) + unit)
  }
}
const aMetrics = [
  [
    'Seconds per verified outcome',
    (k) => (passes(k) ? secs(k) / passes(k) : null),
    32,
    ' s',
    'Time includes startup and the decision adapter. The last bar shows the later Goose repair.',
  ],
  [
    'Tool calls across four attempts',
    (k) => total(k, (t) => t.tools),
    16,
    '',
    'The failed Goose starts never requested a tool. Prime exposed one persistent Python tool.',
  ],
  [
    'Input and output tokens',
    (k) => total(k, (t) => t.tokens.input_tokens + t.tokens.output_tokens),
    400000,
    '',
    'Reported usage includes cached input. The adapter repeats the transcript at every decision.',
  ],
]
choices('aChoices', ['Time', 'Tools', 'Tokens'], (i) => {
  const [caption, get, max, unit, note] = aMetrics[i]
  el('aCaption').textContent = caption
  bars('aChart', loops, get, max, unit)
  el('aNote').textContent = note
})
function table(id, header, rows) {
  const p = el(id)
  for (const line of [header, ...rows]) {
    const row = add(p, 'div', null, 'total')
    row.style.setProperty('--cols', line.length - 1)
    line.forEach((value, i) => add(row, i ? 'span' : 'b', value))
  }
}
table(
  'aTotals',
  ['Loop', 'Starts', 'Cut off', 'Denied', '$/pass'],
  loops.map((k) => [
    names[k],
    group(k).filter((t) => t.started).length + '/4',
    passes(k) ? group(k).filter((t) => t.truncated).length : '—',
    passes(k) ? total(k, (t) => t.denied) : '—',
    passes(k) ? '$0' : '—',
  ]),
)
table(
  'aTotals',
  ['Tokens', 'Input', 'Cached', 'Output'],
  loops.map((k) => [
    names[k],
    ...['input_tokens', 'cached_input_tokens', 'output_tokens'].map((f) => fmt(total(k, (t) => t.tokens[f]))),
  ]),
)
bars('bChart', prompts, secs, 330, ' s')
table(
  'bTotals',
  ['Prompt', 'Bugs', 'Simple', 'Elegant', 'Actions'],
  prompts.map((k) => [
    names[k],
    4 - passes(k) + '/4',
    ...['simplicity', 'elegance'].map((f) => (total(k, (t) => t.grade[f]) / 4).toFixed(2)),
    total(k, (t) => t.tools),
  ]),
)
add(
  el('bTotals'),
  'p',
  'Mean style ratings out of 2. Each arm used four user turns. Actions count completed commands and file edits.',
  'note',
)
choices('bChoices', ['Original', 'Dotted URL', 'Omit API 2'], (mode) => {
  const p = el('pairs')
  p.replaceChildren()
  const cell = add(p, 'div', null, 'total')
  for (const text of ['Case', 'Bare', 'Cue', 'Memo']) add(cell, 'b', text)
  const counts = [
    [0, 0, 0],
    [0, 0, 0],
  ]
  for (const task of ['Skill', 'API'])
    for (const rep of [1, 2]) {
      if (mode === 2 && task === 'API' && rep === 2) continue
      const row = add(p, 'div', null, 'total')
      add(row, 'b', cases[task] + ' ' + rep)
      let base
      prompts.forEach((k, i) => {
        const t = group(k).find((t) => t.task === task && t.rep === rep)
        const score =
          t.passed && !(mode === 1 && t.extra_failures?.length) ? t.grade.simplicity + t.grade.elegance : -1
        if (!i) base = score
        const sign = Math.sign(score - base)
        if (i) counts[i - 1][1 - sign]++
        const label =
          score < 0 ? 'Bug' : !i ? score + '/4' : (sign === 1 ? 'Win' : sign === -1 ? 'Loss' : 'Tie') + ' ' + score
        runButton(row, t, label, score < 0 || sign < 0 ? 'loss' : sign > 0 ? 'win' : '')
      })
    }
  el('pairNote').textContent =
    'Wins / ties / losses against bare. Cue ' +
    counts[0].join('/') +
    ' · Memo ' +
    counts[1].join('/') +
    '. Numbers in cells sum both style scores. Select one to inspect the patch and original grade.'
})
add(el('tasks'), 'b', 'Common instruction')
add(el('tasks'), 'p', tasks.common)
for (const [k, v] of Object.entries({ ...tasks.prompts, ...tasks.goals })) {
  add(el('tasks'), 'b', names[k] || cases[k])
  add(el('tasks'), 'p', v || 'Task only.')
}
el('plan').textContent = data.plan
for (const [label, key] of [
  ['Harnesses', 'a'],
  ['Prompts', 'b'],
  ['Goose fix', 'r'],
  ['All evidence', 'all'],
]) {
  add(el('downloads'), 'button', label + ' JSON').onclick = () => {
    const link = document.createElement('a')
    link.download = 'agent-pilots-' + key + '.json'
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(key === 'all' ? data : data[key], null, 2)], { type: 'application/json' }),
    )
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 2000)
  }
}

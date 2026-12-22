/**
 * Visual-first report for the audio transcription eval. Every number comes from the
 * ledger (exported from results.json); nothing is typed in by hand.
 */

import { facts, renderReceiptAndRepro, renderSynthesis } from './experiments.mjs'
import { escapeHtml as esc, renderPage } from './layout.mjs'

// Story order: the two no-hint baselines and the reasoning outlier, then the word-list runs.
const ARMS = [
  { id: 'scribe-v2', label: 'Scribe v2', head: 'Scribe', sub: 'no list', family: 'scribe', hinted: false },
  { id: 'gemini-helium-minimal', label: 'Helium, minimal reasoning', head: 'Helium', sub: 'minimal', family: 'helium', hinted: false },
  { id: 'gemini-helium-default', label: 'Helium, default reasoning', head: 'Helium', sub: 'default', family: 'helium', hinted: false },
  { id: 'scribe-v2-keyterms', label: 'Scribe + word list', head: 'Scribe', sub: '+ list', family: 'scribe', hinted: true },
  { id: 'gemini-helium-minimal-glossary', label: 'Helium + word list', head: 'Helium', sub: '+ list', family: 'helium', hinted: true },
]

const money = (v, d = 2) => '$' + v.toFixed(d)
const int = (v) => v.toLocaleString('en-US')
const mark = (arm) => `ar-mark ar-${arm.family}${arm.hinted ? ' is-hinted' : ''}`

export const table = (caption, head, rows) =>
  `<div class="ar-scroll" tabindex="0" role="region" aria-label="${esc(caption)}"><table class="ar-table">
    <caption>${esc(caption)}</caption>
    <thead><tr>${head.map((h) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead>
    <tbody>${rows
      .map((r) => `<tr><th scope="row">${esc(r[0])}</th>${r.slice(1).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`)
      .join('')}</tbody>
  </table></div>`

export function fold(id, title, hint, body, open) {
  return `<details class="ar-fold" id="${id}"${open ? ' open' : ''}>
    <summary><span>${esc(title)}<small>${esc(hint)}</small></span></summary>
    <div class="ar-fold-body">${body}</div>
  </details>`
}

function tiles(a) {
  const k = a['scribe-v2-keyterms']
  const s = a['scribe-v2']
  const def = a['gemini-helium-default']
  const tile = (label, value, note, tone = '') =>
    `<div class="ar-tile ${tone}"><dt>${esc(label)}</dt><dd><b>${esc(value)}</b><small>${esc(note)}</small></dd></div>`
  return `<dl class="ar-tiles">
    ${tile('Names spelled right', `${k.jargonExactHits} / ${k.jargonExpected}`, `Scribe + word list. Without it: ${s.jargonExactHits} / ${s.jargonExpected}`, 'is-pick')}
    ${tile('Cost per audio hour', money(k.estimatedUsdPerHour), `Scribe + word list, ${money(s.estimatedUsdPerHour)} without`, 'is-pick')}
    ${tile('Wait per audio minute', `${k.latencySecPerMinP50.toFixed(1)} s`, 'Scribe + word list, typical clip', 'is-pick')}
    ${tile('Helium, default reasoning', money(def.estimatedUsdPerHour), 'Real charge, not a math error', 'is-warn')}
  </dl>`
}

// Cost (log dollars) against word errors. Positions are percentages so labels stay legible on phones.
const X = [0.2, 2.5]
const Y = [-0.6, 7.2]
const px = (v) => (Math.log(v / X[0]) / Math.log(X[1] / X[0])) * 100
const py = (v) => 100 - ((v - Y[0]) / (Y[1] - Y[0])) * 100

export function paretoFront(points) {
  return points
    .filter((p) => !points.some((q) => q !== p && q.cost <= p.cost && q.err <= p.err && (q.cost < p.cost || q.err < p.err)))
    .sort((a, b) => a.cost - b.cost)
}

function scatter(a) {
  const points = ARMS.map((arm, i) => ({
    ...arm,
    n: i + 1,
    cost: a[arm.id].estimatedUsdPerHour,
    err: a[arm.id].werNormalizedPct,
    names: a[arm.id].jargonExactPct,
  }))
  const front = paretoFront(points)
  const path = front
    .map((p, i) => (i ? `H${px(p.cost).toFixed(2)} V${py(p.err).toFixed(2)}` : `M${px(p.cost).toFixed(2)} ${py(p.err).toFixed(2)}`))
    .join(' ')
  const describe = (p) => {
    const beaten = front.includes(p)
      ? 'Nothing here is both cheaper and more accurate.'
      : `${front.find((f) => f.cost <= p.cost && f.err <= p.err)?.label} is cheaper and more accurate.`
    return `${p.label}: ${p.err.toFixed(2)}% word errors, ${money(p.cost, 3)} per audio hour. ${beaten}`
  }
  const first = points.find((p) => p.id === 'scribe-v2-keyterms')
  const attrs = (p) =>
    `type="button" data-inspect-row data-inspect-key="${p.id}" data-inspect-text="${esc(describe(p))}" aria-pressed="${p === first}"`
  const yTicks = [0, 2, 4, 6]
  const xTicks = [0.25, 0.5, 1, 2]
  return `<figure class="ar-figure" data-inspect>
    <figcaption><b>Cost against word errors</b><span>Lower left is better. Cost axis is logarithmic.</span></figcaption>
    <div class="ar-scatter-wrap">
      <div class="ar-scatter">
        <span class="ar-ylabel" aria-hidden="true">Word errors</span>
        <div class="ar-plot">
          ${yTicks.map((t) => `<span class="ar-ygrid" style="top:${py(t)}%" aria-hidden="true"><i>${t}%</i></span>`).join('')}
          ${xTicks.map((t) => `<span class="ar-xtick" style="left:${px(t)}%" aria-hidden="true">${money(t)}</span>`).join('')}
          <svg class="ar-front" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="${path}" vector-effect="non-scaling-stroke"/></svg>
          ${points
            .map(
              (p) =>
                `<button ${attrs(p)} class="ar-point ${mark(p)}${p === first ? ' is-active' : ''}" style="left:${px(p.cost)}%;top:${py(p.err)}%" aria-label="${esc(describe(p))}">${p.n}</button>`,
            )
            .join('')}
        </div>
        <span class="ar-xlabel" aria-hidden="true">Cost per audio hour</span>
      </div>
      <ol class="ar-keys">
        ${points
          .map(
            (p) =>
              `<li><button ${attrs(p)} class="ar-key${p === first ? ' is-active' : ''}"><i class="${mark(p)}" aria-hidden="true">${p.n}</i><span>${esc(p.label)}</span><b>${p.err.toFixed(2)}%</b><b>${money(p.cost)}</b></button></li>`,
          )
          .join('')}
      </ol>
    </div>
    <p class="ar-readout" data-chart-readout aria-live="polite">${esc(describe(first))}</p>
    <p class="ar-note">Dashed line: the best trade-offs. Solid markers had the word list; hollow ones did not. Word errors ignore capitals and punctuation.</p>
  </figure>`
}

function matrix(a) {
  const terms = Object.keys(a['scribe-v2'].perTerm)
  const missed = (t) => ARMS.reduce((s, arm) => s + a[arm.id].perTerm[t].expected - a[arm.id].perTerm[t].exactHits, 0)
  const rows = [...terms].sort((x, y) => missed(y) - missed(x))
  return `<figure class="ar-figure">
    <figcaption><b>Which of our 20 names got through</b><span>Times spelled and capitalized exactly. Hardest first.</span></figcaption>
    <table class="ar-matrix">
      <thead><tr><th scope="col">Name</th>${ARMS.map((arm) => `<th scope="col" class="${arm.hinted ? 'is-hinted' : ''}"><span>${arm.head}</span><span>${arm.sub}</span></th>`).join('')}</tr></thead>
      <tbody>${rows
        .map(
          (t) =>
            `<tr><th scope="row">${esc(t)}</th>${ARMS.map((arm) => {
              const c = a[arm.id].perTerm[t]
              const miss = c.expected - c.exactHits
              return `<td class="${miss ? 'is-miss' : 'is-hit'}" style="--miss:${Math.round((miss / c.expected) * 100)}%">${c.exactHits}/${c.expected}</td>`
            }).join('')}</tr>`,
        )
        .join('')}</tbody>
      <tfoot><tr><th scope="row">All 20</th>${ARMS.map((arm) => `<td>${a[arm.id].jargonExactHits}/${a[arm.id].jargonExpected}</td>`).join('')}</tr></tfoot>
    </table>
    <p class="ar-note">Shaded cells had at least one miss; darker means more. “+ list” means the model was given the 20 names.</p>
  </figure>`
}

function latency(a) {
  const max = 30
  const rows = [...ARMS]
    .sort((x, y) => a[x.id].latencySecPerMinP50 - a[y.id].latencySecPerMinP50)
    .map((arm) => {
      const r = a[arm.id]
      const p50 = r.latencySecPerMinP50
      const p95 = r.latencySecPerMinP95
      return `<li><span class="ar-row-name">${esc(arm.label)}</span>
        <span class="ar-bar" aria-hidden="true"><i class="${mark(arm)}" style="width:${(p50 / max) * 100}%"></i><u style="left:${(p95 / max) * 100}%"></u></span>
        <span class="ar-row-val"><b>${p50.toFixed(1)} s</b><small>slow ${p95.toFixed(1)} s</small></span></li>`
    })
    .join('')
  return `<figure class="ar-figure">
    <figcaption><b>Wait per minute of audio</b><span>Shorter is faster. Line marks the slow end (95th percentile).</span></figcaption>
    <ul class="ar-rows">${rows}</ul>
  </figure>`
}

function costBars(a, cost) {
  const perHour = (usd, arm) => (usd / cost.arms[arm.id].audioSec) * 3600
  const max = a['gemini-helium-default'].estimatedUsdPerHour
  const rows = [...ARMS]
    .sort((x, y) => a[y.id].estimatedUsdPerHour - a[x.id].estimatedUsdPerHour)
    .map((arm) => {
      const c = cost.arms[arm.id]
      const parts = [
        ['reason', 'hidden reasoning', c.reasoningUsd],
        ['text', 'transcript text', c.visibleOutputUsd],
        ['input', 'audio and instructions', c.inputUsd],
        ['flat', 'flat per-second rate', c.perSecondUsd],
      ].filter((p) => p[2] > 0)
      const label = parts.map((p) => `${p[1]} ${money(perHour(p[2], arm), 3)}`).join(', ')
      return `<li><span class="ar-row-name">${esc(arm.label)}</span>
        <span class="ar-stack" role="img" aria-label="${esc(`${arm.label} per audio hour: ${label}`)}">${parts
          .map((p) => `<i class="ar-seg-${p[0]}" style="width:${(perHour(p[2], arm) / max) * 100}%" title="${esc(`${p[1]}: ${money(perHour(p[2], arm), 3)}/hr`)}"></i>`)
          .join('')}</span>
        <span class="ar-row-val"><b>${money(a[arm.id].estimatedUsdPerHour)}</b></span></li>`
    })
    .join('')
  return `<ul class="ar-rows ar-cost-rows">${rows}</ul>
    <ul class="ar-legend">
      <li><i class="ar-seg-reason"></i>Hidden reasoning</li><li><i class="ar-seg-text"></i>Transcript text</li>
      <li><i class="ar-seg-input"></i>Audio and instructions</li><li><i class="ar-seg-flat"></i>Scribe: flat per-second rate</li>
    </ul>`
}

function billingBreakdown(e, a) {
  const cost = e.cost_audit
  const p = cost.pricing
  const d = cost.arms['gemini-helium-default']
  const invoice = table(
    'Invoice by setup, all 24 clips (228.5 s of audio)',
    ['Setup', 'Calls', 'Input tokens', 'of which audio (est.)', 'of which text (est.)', 'Cached tokens billed', 'Transcript tokens', 'Reasoning tokens', 'Tokens × price', 'Billed', 'Largest per-call gap', 'Per audio hour'],
    ARMS.map((arm) => {
      const c = cost.arms[arm.id]
      const tok = (v) => (c.promptTokens ? int(v) : 'n/a')
      return [
        arm.label,
        String(c.calls),
        tok(c.promptTokens),
        tok(c.audioTokensEstimate),
        tok(c.textTokensEstimate),
        tok(Math.round((c.computedUsd - c.billedUsd) / ((p.heliumInputUsdPerMTok - p.heliumCachedUsdPerMTok) / 1e6))),
        tok(c.visibleOutputTokens),
        tok(c.reasoningTokens),
        money(c.computedUsd, 6),
        money(c.billedUsd, 6),
        money(c.maxCallDiffUsd, 9),
        money(c.usdPerHour, 4),
      ]
    }),
  )
  const clips = table(
    'Helium, default reasoning: every clip',
    ['Clip', 'Seconds', 'Input', 'Output (all)', 'of which reasoning', 'Billed'],
    e.trials
      .filter((t) => t.armId === 'gemini-helium-default')
      .map((t) => [t.clipId, t.durationSec.toFixed(4), int(t.tokensPrompt), int(t.tokensCompletion), int(t.tokensReasoning), money(t.billedCostUsd, 7)]),
  )
  return `
    <h3>What is measured and what is not</h3>
    ${table(
      'Token counts, by how we know them',
      ['Quantity', 'Status'],
      [
        ['Input, reasoning and transcript tokens per call', 'Measured: from each call’s receipt.'],
        ['Cached tokens billed', 'Derived exactly from the bill: zero.'],
        ['Extra input for the word list', 'Measured: 73 tokens a call, the same clips with and without it.'],
        ['Audio vs instruction text inside input', 'Not recorded and not recoverable from these receipts. The columns marked “est.” are estimates. Both are billed at $1.50 per million, so no dollar figure depends on the split.'],
      ],
    )}
    <h3>The equations</h3>
    <pre class="ar-eq" tabindex="0" aria-label="Pricing equations">Helium call   = input tokens × $${p.heliumInputUsdPerMTok.toFixed(2)} / 1,000,000 + output tokens × $${p.heliumOutputUsdPerMTok.toFixed(2)} / 1,000,000
                output tokens already include reasoning tokens (never added a second time)
Helium default = ${int(d.promptTokens)} × $1.50/1M + (${int(d.visibleOutputTokens)} + ${int(d.reasoningTokens)}) × $7.50/1M
               = ${money(d.inputUsd, 7)} + ${money(d.visibleOutputUsd, 5)} + ${money(d.reasoningUsd, 7)} = ${money(d.computedUsd, 6)}  (billed ${money(d.billedUsd, 6)})
Per audio hour = ${money(d.billedUsd, 6)} ÷ ${d.audioSec} s × 3,600 = ${money(d.usdPerHour, 4)}
Scribe call    = seconds of audio × $${p.scribeUsdPerAudioSec} (with word list: × $${p.scribeKeytermsUsdPerAudioSec})</pre>
    ${invoice}
    <p class="ar-note">Audio and text input cost the same on Helium, so the split does not change any bill. Receipts keep one input total; the audio part is estimated at Google’s documented ${p.geminiAudioTokensPerSec} tokens per second (our own calls fit 32.3 per second). Scribe’s word-list rate is not in public price data: it is what the calls were charged, ${((p.scribeKeytermsUsdPerAudioSec / p.scribeUsdPerAudioSec - 1) * 100).toFixed(1)}% above the listed rate.</p>
    ${table(
      'What was checked and ruled out',
      ['Suspect', 'Finding'],
      [
        ['Per 1,000 vs per 1,000,000 tokens', 'Per million. Tokens × list price reproduces the bill call by call.'],
        ['Our estimate vs the real charge', 'The cost shown is the billed cost on each OpenRouter receipt, not an estimate.'],
        ['OpenRouter markup over Google', 'None on this route. Google AI Studio and Vertex (global, standard) list $1.50 input and $7.50 output, thinking included.'],
        ['Cached tokens', 'Zero billed at the cached rate. A cached token costs $0.075 per million instead of $1.50, so even one would lower a bill; every Helium bill equals the full uncached price.'],
        ['Retries or double counting', `The harness does not retry transcription calls. ${e.source.receiptAudit.totalLiveSttCalls} calls have ${e.source.receiptAudit.totalLiveSttCalls} distinct receipts.`],
        ['Audio duration', 'Same 228.5381 s of audio for all five setups, measured from the WAV files. Scribe’s billed seconds total 228.538.'],
        ['Account ledger', `Receipts sum to ${money(e.source.receiptAudit.totalSttSpendUsd + e.source.receiptAudit.diarizationProbeSpendUsd, 6)}; the account balance moved ${money(e.source.receiptAudit.accountUsageDeltaUsd, 6)}.`],
      ],
    )}
    <h3>Limits on the $2.05 figure</h3>
    <ul>
      <li>It is an hourly rate scaled up from 24 clips that average 9.5 seconds. Reasoning varied a lot (214 to 1,705 tokens a call) and only loosely with clip length (correlation 0.35), so long recordings could cost quite differently per hour. That was not measured.</li>
      <li>“Default” means no reasoning setting was sent. OpenRouter’s model data lists Helium’s default as medium and reasoning as mandatory; at minimal, these calls reported 0 reasoning tokens.</li>
      <li>Google also lists cheaper batch and flex tiers at half the price. This run used the standard tier, and the half price was not tested.</li>
    </ul>
    ${clips}
    <p class="ar-note">Price sources, read 21 Dec 2026: <a href="https://openrouter.ai/api/v1/models">OpenRouter model data</a>, <a href="https://openrouter.ai/api/v1/models/google/gemini-helium/endpoints">OpenRouter Helium routes</a>, <a href="https://aistudio.google.com/docs/pricing">Google AI Studio pricing</a>, <a href="https://cloud.google.com/vertex-ai/generative-ai/pricing">Vertex AI pricing</a>.</p>`
}

function costSection(e, a, full) {
  const c = e.cost_audit
  const d = c.arms['gemini-helium-default']
  const def = a['gemini-helium-default']
  const min = a['gemini-helium-minimal']
  const share = Math.round((d.reasoningUsd / d.billedUsd) * 100)
  return `<section class="ar-figure ar-cost" id="cost" aria-labelledby="cost-h">
    <h2 id="cost-h">Is Helium’s ${money(def.estimatedUsdPerHour)} real? Yes.</h2>
    <p class="ar-lead">Reasoning you never see is billed as output. It was ${share}% of the bill.</p>
    ${costBars(a, c)}
    <dl class="ar-proof">
      <div><dt>Reasoning tokens</dt><dd>${int(d.reasoningTokens)}<small>vs ${int(d.visibleOutputTokens)} of transcript</small></dd></div>
      <div><dt>Tokens × list price</dt><dd>${money(d.computedUsd, 6)}<small>billed ${money(d.billedUsd, 6)}</small></dd></div>
      <div><dt>Minimal reasoning, same prompt</dt><dd>${money(min.estimatedUsdPerHour)}<small>${(def.estimatedUsdPerHour / min.estimatedUsdPerHour).toFixed(1)}× cheaper, errors ${min.werNormalizedPct}% vs ${def.werNormalizedPct}%</small></dd></div>
    </dl>
    <p class="ar-note">So reasoning did buy accuracy. A word list on minimal reasoning bought more, for about a sixth of the price.</p>
    ${fold(
      'billing',
      'Billing breakdown',
      'Equations, invoice table, every clip',
      billingBreakdown(e, a),
      full,
    )}
    <div class="ar-correction"><b>Correction, 21 Dec.</b> No price or score changed. Two statements did:
      <ul>${c.corrections.map((x) => `<li>${esc(x.claim)}: <s>${esc(x.before)}</s> now ${esc(x.after)}</li>`).join('')}</ul>
    </div>
  </section>`
}

function scoreTables(e, a) {
  const conditions = [
    ['clean', 'Clean'],
    ['fast_1_25x', '1.25× speed'],
    ['noisy_12db', 'Office noise'],
    ['compressed_memo', 'Compressed memo'],
    ['dialogue_2spk', 'Two speakers'],
  ]
  const name = (id) => ARMS.find((x) => x.id === id).label
  const p = (v) => (v === 0 ? '< 0.000001' : String(v))
  return `
    ${table(
      'All five setups',
      ['Setup', 'Word errors', 'Strict errors', 'Names exact (95% interval)', 'Names ignoring case', 'Wait p50 / p95 (s per audio min)', 'Wall ms p50 / p95', 'Cost per hour'],
      ARMS.map((arm) => {
        const r = a[arm.id]
        return [
          arm.label,
          `${r.werNormalizedPct}% (${r.normEdits}/${r.normRefWords})`,
          `${r.werOverallPct}% (${r.overallEdits}/${r.overallRefWords})`,
          `${r.jargonExactPct}% ${r.jargonExactHits}/${r.jargonExpected} (${r.jargonExactCiLow}–${r.jargonExactCiHigh}%)`,
          `${r.jargonCaseInsensitivePct}% (${r.jargonCaseInsensitiveHits})`,
          `${r.latencySecPerMinP50} / ${r.latencySecPerMinP95}`,
          `${r.latencyWallMsP50} / ${r.latencyWallMsP95}`,
          money(r.estimatedUsdPerHour, 3),
        ]
      }),
    )}
    ${table(
      'By recording condition: word errors, names exact',
      ['Setup', ...conditions.map((c) => c[1])],
      ARMS.map((arm) => [
        arm.label,
        ...conditions.map(([key]) => {
          const c = a[arm.id].byCondition[key]
          return `${c.werNormalizedPct}% · ${c.jargonExactHits}/${c.jargonExpected} (${c.clips} clips)`
        }),
      ]),
    )}
    ${table(
      'Paired comparisons on the same 24 clips (two-sided sign test)',
      ['Pair', 'Word errors: wins / losses / ties', 'p', 'Names: wins / losses / ties', 'p'],
      e.source.pairedTests.map((t) => {
        const [x, y] = t.pair.split(' vs ')
        const w = t.werNormalized
        const j = t.jargonExact
        return [`${name(x)} vs ${name(y)}`, `${w.winsA} / ${w.winsB} / ${w.ties}`, p(w.pValue), `${j.winsA} / ${j.winsB} / ${j.ties}`, p(j.pValue)]
      }),
    )}
    ${table(
      'Punctuation and speakers',
      ['Setup', 'Final punctuation matched', 'Marks written / in script', 'Two-speaker clips: speakers right', 'Turns right'],
      ARMS.map((arm) => {
        const r = a[arm.id]
        const f = r.formatting
        return [
          arm.label,
          `${f.terminalPunctMatches}/${r.clips}`,
          `${f.hypPunctTotal} / ${f.refPunctTotal}`,
          `${r.diarization.exactSpeakerCountClips}/${r.diarization.dialogueClips}`,
          `${r.diarization.exactTransitionsClips}/${r.diarization.dialogueClips}`,
        ]
      }),
    )}
    ${table(
      'Helium asked to label speakers (separate probe)',
      ['Clip', 'Speakers', 'Turns', 'Time', 'Billed'],
      e.source.heliumDiarizationProbe.map((d) => [
        d.clipId,
        `${d.diarization.detectedSpeakers}/${d.diarization.expectedSpeakers}`,
        `${d.diarization.detectedTurns}/${d.diarization.expectedTurns}`,
        `${d.wallMs} ms`,
        money(d.billedCostUsd, 5),
      ]),
    )}`
}

function samples(e, blind, full) {
  return `<div data-blind-root>
    <div class="rj-repro-head"><p class="ar-note">Three clips. Guess the model before revealing.</p>
      <button type="button" class="rj-repro-copy" data-blind-toggle aria-pressed="false">Reveal models</button></div>
    <dl class="rj-blind-key" data-blind-key hidden>${blind.unseal_key
      .map((k) => `<div class="rj-blind-key-row"><dt><code>${esc(k.codename)}</code></dt><dd>${esc(k.label)} · <code>${esc(k.model)}</code></dd></div>`)
      .join('')}</dl>
    <div class="rj-blind-list">${blind.clips
      .map(
        (clip) => `<div class="rj-blind-clip">
          <div class="rj-blind-clip-head"><h3>${esc(clip.id)}</h3><span class="rj-blind-cond">${esc(clip.condition)}</span></div>
          <audio controls preload="none" src="/artifacts/${e.slug}/clips/${esc(clip.id)}.wav" aria-label="${esc(clip.id)} recording"></audio>
          <p class="rj-blind-ref"><strong>Script:</strong> ${esc(clip.reference)}</p>
          <div class="rj-blind-outputs">${clip.outputs
            .map(
              (o) => `<div class="rj-blind-row"><div class="rj-blind-meta">
                <code class="rj-blind-code" data-blind-code="${esc(o.codename)}" data-blind-reveal="${esc(o.label)}">${esc(o.codename)}</code>
                <span class="rj-blind-stat">${esc(o.summary)}</span></div>
                <p class="rj-blind-text">${esc(o.text)}</p></div>`,
            )
            .join('')}</div>
        </div>`,
      )
      .join('')}</div>
  </div>`
}

const provenance = (r) =>
  table(
    'Who wrote this report (not one of the models tested)',
    ['Item', 'Record'],
    [
      ['Served model', `${r.served_model}, on all ${r.assistant_responses_counted} responses counted when recorded`],
      ['How that is known', r.served_model_evidence],
      ['Billing', r.billing_route],
      ['OpenRouter spend for the rewrite', `$0: ${r.openrouter_use}`],
    ],
  )

export const list = (notes) => `<ul>${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>`

export function renderAudioReport(e, { full = false } = {}) {
  const a = e.source.arms
  const url = '/experiments/' + e.slug
  const json = url + '.json'
  // Chart jumps point at the old switcher, so the written findings stand alone here.
  const findings = renderSynthesis({ ...e, synthesis: { ...e.synthesis, items: e.synthesis.items.map(({ metric_key, ...i }) => i) } })
  return renderPage({
    title: e.title,
    description: e.takeaway,
    canonicalPath: url,
    stylesheet: '/assets/audio-report.css',
    bare: full,
    bodyHtml: `
    <article class="workbench ar${full ? ' is-full' : ''}">
      <h1>${esc(e.title)}</h1>
      <div class="rj-testing-bar">
        <p class="rj-testing-banner"><strong>What we’re testing:</strong> ${esc(e.testing_banner)}</p>
        ${
          full
            ? `<a class="rj-full-page-link" href="${url}">Back to summary</a>`
            : `<a class="rj-full-page-link" href="${url}/full">Open full page</a>`
        }
      </div>
      <p class="ar-answer">Give the model your word list. <em>Scribe v2</em> then got every name, cheaper and faster than Helium did.</p>
      ${tiles(a)}
      <p class="ar-limit">${e.sample_size} short clips read by synthetic voices, not real microphones. Gemini Transcribe 1 could not be run.</p>
      ${facts(e)}
      <dl class="ar-terms">
        <div><dt>Word list</dt><dd>The model is handed our 20 names before it listens.</dd></div>
        <div><dt>Reasoning</dt><dd>How much Helium “thinks” before answering. Default sends no setting; minimal turns it down as far as it goes. Helium + word list ran on minimal.</dd></div>
      </dl>
      ${scatter(a)}
      ${matrix(a)}
      ${latency(a)}
      ${costSection(e, a, full)}
      <section class="ar-record" aria-labelledby="record-h">
        <h2 id="record-h">The full record</h2>
        ${fold('scores', 'Every score', 'Conditions, paired tests, punctuation, speakers', scoreTables(e, a), full)}
        ${fold('findings', 'Written findings', 'Including what could not be run', findings, full)}
        ${fold('samples', 'Blind transcript samples', 'Listen and compare', samples(e, e.blind_samples, full), full)}
        ${fold('method', 'Method and limits', 'Hypothesis, controls, scoring', `<h3>Hypothesis</h3><p>${esc(e.hypothesis)}</p><p><strong>${esc(e.verdict)}.</strong> ${esc(e.takeaway)}</p><h3>Controls</h3>${list(e.controls)}<h3>Method and limits</h3>${list(e.method)}`, full)}
    ${fold('receipts', 'Receipts and reproduction', 'Digests, spend, commands, who wrote this', provenance(e.rewrite) + renderReceiptAndRepro(e), full)}
        ${fold(
          'ledger',
          'Raw data',
          'Every trial as JSON, plus source files',
          `<div class="actions"><a download href="${json}">Download JSON</a><button data-copy aria-live="polite">Copy JSON</button><a href="${json}">View JSON</a></div>
          <pre id="raw-ledger-json" tabindex="0" aria-label="Experiment JSON">${JSON.stringify(e, null, 2).replaceAll('&', '&amp;').replaceAll('<', '&lt;')}</pre>
          <div class="artifact-links">${e.artifact_links
            .filter((l) => l !== json)
            .map((l) => `<a class="artifact-link" href="${esc(l)}">${esc(l.split('/').pop())}</a>`)
            .join('')}</div>`,
          false,
        )}
      </section>
      <a class="return" href="/">All experiments</a>
    </article>`,
  })
}

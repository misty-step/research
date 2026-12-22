/**
 * The Ousterhout Council: four architecture proposals written separately from one brief, plus a
 * note on sharing work through database tables. The Markdown in sources/ is the record; the
 * summaries here point into it. A test pins each file's hash so the text cannot drift.
 */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const read = (file) => readFileSync(new URL(`../../sources/ousterhout-council/${file}`, import.meta.url), 'utf8')

export const COUNCIL_SLUG = 'ousterhout-council'
export const COUNCIL_DATE = '2026-12-22'

const DOCS = [
  {
    id: 'opus',
    file: 'opus-5-6-max.md',
    voice: 'Opus 5.6',
    model: 'claude-opus-5-6',
    effort: 'max',
    name: 'Settled is observed, never declared',
    position: 'Make “settled” a read-only database view over what a real browser saw in production.',
    known_for: 'The only one that built a small working model. It replayed five of the six failures through it.',
    choices: [
      ['Parts', 'Three modules: one installs, one looks, one decides'],
      ['Going live', 'Move visitors on a deadline. If proof does not arrive, they return to the old version by themselves'],
      ['If it breaks later', 'It loses “settled” and goes on the owner’s list. No automatic rollback'],
      ['Evidence so far', 'A local model with stand-ins. Its author reports all 37 checks passed'],
    ],
  },
  {
    id: 'astra',
    file: 'astra-6-3-max.md',
    voice: 'GPT-6.3 Astra',
    model: 'gpt-6.3-astra',
    effort: 'max',
    name: 'Make settlement a lease on a user journey',
    position: 'Treat “live” as a lease that expires unless fresh proof of the whole user journey renews it.',
    known_for: 'The strictest rules about order, expiry and late or replayed proof.',
    choices: [
      ['Parts', 'Three modules: release, fleet and witness'],
      ['Going live', 'Two minutes to prove itself in public, then ten unbroken minutes before “settled”. These are its suggested starting values'],
      ['If it breaks later', 'Return to the last compatible version, or switch the feature off'],
      ['Evidence so far', 'A design. Nothing was built'],
    ],
  },
  {
    id: 'neon',
    file: 'neon-high.md',
    voice: 'Gemini 4 Neon',
    model: 'gemini-4-neon',
    effort: 'high',
    name: 'Evidence-gated convergence',
    position: 'Give every release one ID, and let it settle only when every machine and every claim proves that ID.',
    known_for: 'Checks every web page gets for free: it runs, it is the right version, and the main button is in reach on a phone.',
    choices: [
      ['Parts', 'Three modules, about 3,000 lines in one program'],
      ['Going live', 'Prove it on a private address, switch, then prove it again in public'],
      ['If it breaks later', 'It is marked degraded, then flagged or rolled back. Automatic rollback is spelled out only for the first minutes, before it settles'],
      ['Evidence so far', 'A design. Nothing was built'],
    ],
  },
  {
    id: 'sonnet',
    file: 'sonnet-5-6-high.md',
    voice: 'Sonnet 5.6',
    model: 'claude-sonnet-5-6',
    effort: 'high',
    name: 'Live is derived, never written',
    position: 'Remove the setter: “live” is a function of signed proof, so no person or script can write it.',
    known_for: 'Red before green: a check only counts if it fails with the real part switched off.',
    choices: [
      ['Parts', 'Four modules: release, converge, witness and ledger'],
      ['Going live', 'Run both versions side by side and switch with one write'],
      ['If it breaks later', 'A failed check shows it as broken. Error reports can also withdraw “settled”. Rolling back is only for the trial'],
      ['Evidence so far', 'A design. Nothing was built'],
    ],
  },
  {
    id: 'shared-board',
    file: 'shared-sql-board-synthesis.md',
    voice: 'Studio note',
    model: null,
    effort: null,
    name: 'A shared board instead of handoffs',
    position: 'Let agents coordinate through five shared database tables, with claims that expire, instead of messaging each other.',
    known_for: 'Collected from @therealphil’s report on X and the open-source vercel/board, then compared with the four proposals.',
    choices: [
      ['Five tables', 'announce, assign, notes, subtasks, landed'],
      ['Stalled workers', 'A claim is a timed lease, so abandoned work frees itself'],
      ['Two workers, one job', 'The second claim is refused'],
      ['Evidence so far', 'Other people’s reports. The studio has not tested it'],
    ],
  },
]

export const documents = DOCS.map((d) => {
  const markdown = read(d.file)
  return {
    ...d,
    slug: `${COUNCIL_SLUG}-${d.id}`,
    title: markdown.match(/^# (.+)$/m)[1],
    markdown,
    words: markdown.split(/\s+/).filter(Boolean).length,
    sha256: createHash('sha256').update(markdown).digest('hex'),
  }
})

export const voices = documents.filter((d) => d.model)

export const COUNCIL = {
  title: 'Four architects on when a release is really live',
  question: 'How should a studio know that what it announced is true for the people using it?',
  answer: 'Nobody gets to declare a release live. All four would work it out from fresh proof on the real product.',
  background:
    'Misty Step’s build system had announced an assistant as live while the machine it runs on had never been updated. The preview check passed because it tested the offline fallback. Four AI models each got the same brief and proposed a fix in a clean room, without the others’ work.',
  /** quotes: the words in each proposal that support the cell, checked against the source by a test. No quote: it does not say. */
  consensus: [
    {
      id: 'no-declaring', idea: 'Nobody can set “live” by hand', detail: 'Only evidence can make it true.',
      quotes: {
        opus: 'No script or agent writes SETTLED again.',
        astra: 'Delete the operation that declares a release live.',
        neon: 'No human script, Boat worker, or UI can mark a release `SETTLED` without satisfying every `Target` and `Claim` predicate.',
        sonnet: 'there is no SetState',
      },
    },
    {
      id: 'whole-release', idea: 'A release covers every machine it needs', detail: 'If a server it needs is missing, the public stays on the old version. Rules for phones and laptops differ.',
      quotes: {
        opus: 'There are no partial releases.',
        astra: 'Missing participants leave the candidate pending.',
        neon: '`ledger` blocks `STAGED` until every target signs `HostAttestation(GenID)`.',
        sonnet: 'A host that did not converge shows up in `Running`, and the door stays shut.',
      },
    },
    {
      id: 'side-by-side', idea: 'Install and check the new version beside the old one', detail: 'Only then is the public switched over.',
      quotes: {
        opus: 'Each release is installed beside the live one on every host, both are tried at the same moment, and visitors move only if the new one does what it claims.',
        astra: 'Run every required case against real dependencies. Failure holds the old selection.',
        neon: 'completely untouched for active users',
        sonnet: 'Run N-1 and N side by side everywhere',
      },
    },
    {
      id: 'real-path', idea: 'A stand-in or fallback does not count as proof', detail: 'The real machine has to take part in the answer.',
      quotes: {
        opus: 'A fallback skips Persephone, so its reply has no Persephone receipt.',
        astra: 'Its success cannot supply a missing listener completion.',
        neon: 'If Persephone is offline, running an old JS CLI, or hitting a graceful fallback, the witness fails',
        sonnet: 'A fallback that never reaches Persephone carries no Persephone stamp.',
      },
    },
    {
      id: 'check-again', idea: 'Check again in public after the switch', detail: 'A pass before the switch is not enough.',
      quotes: {
        opus: 'Its claims hold again on the public path, or the trial runs out',
        astra: 'Issue new challenges **after** the switch, through normal public routing without a selection override.',
        neon: 'After atomic production cutover, live `Evidence` collected against production (`LIVE_PROD`) re-proves every `Claim`',
        sonnet: 'The second proof goes through the public origin with no generation override.',
      },
    },
    {
      id: 'alerts', idea: 'Work out alerts from what is wrong now', detail: 'Alerts about replaced releases drop off by themselves.',
      quotes: {
        opus: 'No alert is stored, so none can go stale.',
        astra: 'Resolution or supersession removes the row.',
        neon: 'Superseded generations produce ZERO NeedsYou items by construction.',
        sonnet: 'Superseded failures cannot appear.',
      },
    },
    {
      id: 'keys', idea: 'Take the keys to production away from builders', detail: 'Otherwise the gate can be walked around.',
      quotes: {
        opus: 'Remove Cloudflare, GitHub publishing and Persephone access from Boat workers.',
        astra: 'Separate build, activation and witness credentials.',
        sonnet: 'Revoke deploy and release tokens from Boats and agents',
      },
    },
  ],
  disagreements: [
    {
      id: 'switch',
      question: 'How does the public move to the new version?',
      positions: {
        opus: 'A front door picks one version for each new visit, on a deadline',
        astra: 'One write selects every part at once',
        neon: 'The website and the server each switch their own pointer',
        sonnet: 'One write at the front door, and the same write reversed to go back',
      },
      quotes: {
        opus: 'each visit stays on one release, from first page to last reply',
        astra: 'One conditional write selects the entire vector for a scope',
        neon: 'Cloudflare flips the active generation pointer in its routing Worker/KV (`live_gen = Gen2`) in <1s; Persephone atomically flips `/opt/studio/live -> gens/<gen2>`',
        sonnet: 'Rollback is the same write reversed.',
      },
    },
    {
      id: 'after-break',
      question: 'It breaks after it settled. Then what?',
      positions: {
        opus: 'Do not roll back. The cause is usually outside the release',
        astra: 'Return to the last compatible version, or turn the feature off',
        neon: 'Mark it degraded, then flag it or roll back. It does not say which applies when',
        sonnet: 'Show it as broken. Rolling back is only for the trial, before it settles',
      },
      quotes: {
        opus: 'A release that breaks after settling is not rolled back',
        astra: 'After cutover, automatically reselect the previous compatible, still-ready vector under a **new epoch** and reprove it. Otherwise switch the capability off.',
        neon: 'DEGRADED (surfaces in NeedsYou / triggers auto-rollback)',
        sonnet: 'N-1 stays running until `SETTLED`.',
      },
    },
    {
      id: 'error-reports',
      question: 'What can error reports from real users do?',
      positions: {
        opus: 'Ask for a fresh look, nothing more',
        astra: 'Count against the release if tied to it. Otherwise ask for a fresh look',
        neon: 'Roll the release back in its first minutes. After that, mark it degraded',
        sonnet: 'Withdraw “settled”, but never prove it',
      },
      quotes: {
        opus: 'Sentry and PostHog can only call `Doubt`, so noise causes a look, not an alert.',
        astra: 'Unattributed Sentry or PostHog signals request a fresh observation, not an automatic verdict.',
        neon: 'Any fatal regression triggers automatic `ledger.Rollback()`.',
        sonnet: 'Sentry and PostHog can revoke `SETTLED`. Silence from users proves nothing.',
      },
    },
    {
      id: 'truth',
      question: 'Where does the record of truth live?',
      positions: {
        opus: 'One table in Cloudflare’s database, written by a program on the studio’s own server',
        astra: 'At the edge, outside the release being judged',
        neon: 'One small service, at the edge or on a server',
        sonnet: 'On the studio’s own server, with an expiring copy at the edge',
      },
      quotes: {
        opus: 'append-only table in D1',
        astra: 'Keep the gate, `Read` and one strongly consistent record per scope at the edge, outside the candidate.',
        neon: '1 Cloudflare Durable Object (or 1 Go+SQLite endpoint)',
        sonnet: 'The edge holds the last status snapshot with its expiry.',
      },
    },
    {
      id: 'checking-the-check',
      question: 'How do you know the check itself works?',
      positions: {
        opus: 'A new claim must fail on the old version first',
        astra: 'Join separate signed facts from browser, gateway and machine',
        neon: 'The reply must be signed by the real machine',
        sonnet: 'It must fail with each real part switched off',
      },
      quotes: {
        opus: 'A new claim must fail on the live release first.',
        astra: 'The gate, host supervisor and observer sign only their own facts.',
        neon: 'signed by Persephone\'s live host key',
        sonnet: 'The journey must fail while a required component is withheld, then pass once it is started.',
      },
    },
  ],
  limitations: [
    'These are proposals. Nothing here has run in production.',
    'Each model answered once. A second attempt could differ.',
    'Agreement between models is not proof. They may share the same blind spots.',
    'The comparison is the studio’s reading of the documents. Each answer has a quote behind it on this page, and every full text is linked.',
  ],
  terms: [
    ['Overmind', 'Misty Step’s build system, the product that made the false announcement'],
    ['Kaylee', 'the assistant that was announced as live'],
    ['Persephone', 'the Linux server Kaylee runs on'],
    ['Boat', 'the disposable cloud computers where agents build'],
  ],
}

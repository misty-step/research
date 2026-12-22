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
    known_for: 'The only one that built a small working model and replayed the failures through it.',
    choices: [
      ['Parts', 'Three modules: one installs, one looks, one decides'],
      ['Going live', 'Switch visitors on a deadline. If proof does not arrive, they return to the old version by themselves'],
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
      ['Going live', 'Two minutes to prove itself in public, then ten unbroken minutes before “settled”'],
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
      ['If it breaks later', 'Roll back automatically, including on a spike in errors'],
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
      ['If it breaks later', 'A failed check shows it as broken. Error reports can also withdraw “settled”'],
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
  /** yes: stated in the proposal. no: it does not say. */
  consensus: [
    { id: 'no-declaring', idea: 'Nobody can set “live” by hand', detail: 'It is calculated from evidence each time someone asks.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'whole-release', idea: 'A release covers every machine it needs', detail: 'If one machine is missing, nothing switches.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'side-by-side', idea: 'Run old and new side by side, then switch once', detail: 'Installing is slow and partial. Switching is a single write.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'real-path', idea: 'A stand-in or fallback never counts as proof', detail: 'The real machine has to take part in the answer.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'check-again', idea: 'Check again in public after the switch', detail: 'A pass on a private address is not enough.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'alerts', idea: 'Work out alerts from what is wrong now', detail: 'Old failures disappear when they stop being true.', opus: true, astra: true, neon: true, sonnet: true },
    { id: 'keys', idea: 'Take the keys to production away from builders', detail: 'Otherwise the gate can be walked around.', opus: true, astra: true, neon: false, sonnet: true },
  ],
  disagreements: [
    {
      id: 'after-break',
      question: 'It breaks after it settled. Then what?',
      opus: 'Do not roll back. The cause is usually outside the release',
      astra: 'Return to the last compatible version, or turn the feature off',
      neon: 'Roll back automatically, or flag it',
      sonnet: 'Show it as broken. Roll back only during the trial, if the old version passes',
    },
    {
      id: 'error-reports',
      question: 'What can error reports from real users do?',
      opus: 'Ask for a fresh look, nothing more',
      astra: 'Ask for a fresh look, unless tied to this release',
      neon: 'Trigger a rollback',
      sonnet: 'Withdraw “settled”, but never prove it',
    },
    {
      id: 'truth',
      question: 'Where does the record of truth live?',
      opus: 'One table in Cloudflare’s database, written by a program on the studio’s own server',
      astra: 'At the edge, outside the release being judged',
      neon: 'One small service, at the edge or on a server',
      sonnet: 'On the studio’s own server, with an expiring copy at the edge',
    },
    {
      id: 'checking-the-check',
      question: 'How do you know the check itself works?',
      opus: 'A new claim must fail on the old version first',
      astra: 'Join separate signed facts from browser, gateway and machine',
      neon: 'The reply must be signed by the real machine',
      sonnet: 'It must fail with each real part switched off',
    },
  ],
  limitations: [
    'These are proposals. Nothing here has run in production.',
    'Each model answered once. A second attempt could differ.',
    'Agreement between models is not proof. They may share the same blind spots.',
    'The comparison is the studio’s reading of the documents. Open any full text to check it.',
  ],
  terms: [
    ['Overmind', 'Misty Step’s build system, the product that made the false announcement'],
    ['Kaylee', 'the assistant that was announced as live'],
    ['Persephone', 'the Linux server Kaylee runs on'],
    ['Boat', 'the disposable cloud computers where agents build'],
  ],
}

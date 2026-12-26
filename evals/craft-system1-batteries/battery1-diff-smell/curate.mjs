import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = '/home/user/read/misty-step/overmind';

// 60 real commits from misty-step/overmind, hand-audited from actual diffs.
// Stratified across train (20), val (20), test (20) — 10 smell + 10 clean each.
// Intentionally includes both high-churn clean commits and low-churn smell commits
// so naive churn/LoC heuristics cannot cheat.
const CURATED = [
  // === TRAIN SMELL (10) ===
  { hash: 'a99183b2', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Writes custom agent .md profile + regex workaround because default runner advertises refused tools.' },
  { hash: '45930a46', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Piles legacy /p/ and /proof branches onto a complex regex in heavily churned views.js instead of unifying route handling.' },
  { hash: '537d838b', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'CSS scroll-margin-bottom and details-content transition patch around layout reveal jump.' },
  { hash: '402f1d1d', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Bumps brittle wall-clock timeout from 330s to 510s and adds timing wait workaround in test harness.' },
  { hash: '8aab27ab', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Expands hardcoded English-phrase regex word list in notes.go to guess conversational intent.' },
  { hash: 'bd0454c9', label: 'smell', subtype: 'ceremony_bloat', split: 'train', rationale: 'Adds 169-line custom merge-tree touching-edits workaround (adjacent.go) plus 150+ lines of plumbing.' },
  { hash: '56105121', label: 'smell', subtype: 'ceremony_bloat', split: 'train', rationale: 'Bolts persistent retry-backoff state machine onto vault/box.go around 1Password inventory calls.' },
  { hash: 'b1b14e55', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Overrides heading typography properties inline per-selector in search.css to fight global styles.' },
  { hash: 'a92a25b8', label: 'smell', subtype: 'symptom_bandaid', split: 'train', rationale: 'Wraps decorative particle startup in setTimeout + slow-frame fallback workaround.' },
  { hash: '6258915c', label: 'smell', subtype: 'ceremony_bloat', split: 'train', rationale: 'Duplicates form submission logic in a 156-line inline IIFE fallback script (start.js).' },

  // === TRAIN CLEAN (10) ===
  { hash: '13614b9d', label: 'clean', subtype: 'clean_refactor', split: 'train', rationale: 'Pure 229-line deletion removing unnecessary slow mock controls.' },
  { hash: '28458000', label: 'clean', subtype: 'clean_refactor', split: 'train', rationale: 'Clean -64 net LoC structural simplification routing offers through Kaylee.' },
  { hash: '00630efd', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Crisp 6-line root-cause fix in keyed DOM child reconciliation (despite high file churn).' },
  { hash: '0f016b1f', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Direct 2-line authorization predicate update at the owning verb boundary.' },
  { hash: '5624d42d', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Surgical 6-line error-message improvement pointing read-only key users to overmind address.' },
  { hash: 'f855719e', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Clean token-level Manaburn slate palette swap across layout without CSS overrides.' },
  { hash: '8f060b5a', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Clean SQLite search query optimization removing redundant match filtering.' },
  { hash: '5824394c', label: 'clean', subtype: 'clean_refactor', split: 'train', rationale: 'Surgical net-negative fix removing engine-specific news interruption.' },
  { hash: 'cc5cc080', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Clean lifecycle invariant closing orphaned questions when requester departs.' },
  { hash: '2f8286b7', label: 'clean', subtype: 'clean_fix', split: 'train', rationale: 'Clean root-cause rename of colliding .bars CSS class instead of specificity hack.' },

  // === VAL SMELL (10) ===
  { hash: '5bf894a7', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'Patches brittle awk regex in tools/try to catch Go test failure lines missing a leading newline.' },
  { hash: 'f3ca48a6', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'Hardcodes a switch statement mapping 7 named studio tool keys to hostnames in gate/given.go.' },
  { hash: '844694b0', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'Adds regex rate-limit text scraping and multiple engine-specific runner workarounds in attend.go.' },
  { hash: 'bc7a7c95', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'Adds !important transition suppression and JS luminance patching to fix white-page contrast.' },
  { hash: '72550a4d', label: 'smell', subtype: 'ceremony_bloat', split: 'val', rationale: 'Adds 120 lines of runtime DOM color-scrubbing (legible.js + data-on CSS) to patch arbitrary HTML.' },
  { hash: '6ffccbe8', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'Adds 10-minute idle-kill timer heuristic to terminate agents that leave background servers open.' },
  { hash: '97c03ac3', label: 'smell', subtype: 'symptom_bandaid', split: 'val', rationale: 'CSS animation delay workaround to hide transient red disconnect warning flash on page load.' },
  { hash: '26cf8f7d', label: 'smell', subtype: 'ceremony_bloat', split: 'val', rationale: 'Adds 40 lines of manual scroll-position capture/restore heuristics in talk.js on resize.' },
  { hash: 'df87af28', label: 'smell', subtype: 'ceremony_bloat', split: 'val', rationale: 'Adds 146 lines of additive rollback/probe machinery across door.go with regex checks.' },
  { hash: '81c14f8a', label: 'smell', subtype: 'ceremony_bloat', split: 'val', rationale: 'Adds special-case `only[0] == "show"` CLI branch plus 125 lines of additive iframe CSS scaffolding.' },

  // === VAL CLEAN (10) ===
  { hash: '0bbaae01', label: 'clean', subtype: 'clean_refactor', split: 'val', rationale: 'Major -124 net LoC cleanup removing dead dependencies and simplifying prompt handoff.' },
  { hash: '8b51860d', label: 'clean', subtype: 'clean_refactor', split: 'val', rationale: 'Net -68 LoC simplification replacing fragile theme rewriting with clean color detection.' },
  { hash: '9afcbf9c', label: 'clean', subtype: 'clean_refactor', split: 'val', rationale: 'Clean net-negative guard stopping superseded rebase jobs from queuing.' },
  { hash: 'e7fc8a2f', label: 'clean', subtype: 'clean_refactor', split: 'val', rationale: 'Net-negative structural consolidation moving pending asks out of chat into one dedicated card.' },
  { hash: '855b6ef5', label: 'clean', subtype: 'clean_fix', split: 'val', rationale: 'Clean upfront refusal with actionable reason when lending a key to an incompatible machine.' },
  { hash: 'dc0d84cf', label: 'clean', subtype: 'clean_fix', split: 'val', rationale: 'Surgical 9-line fix keeping agent workspace repo synced to newest state.' },
  { hash: '7cdb5959', label: 'clean', subtype: 'clean_fix', split: 'val', rationale: 'Clean 9-line idempotency check preventing duplicate landing of already-merged commits.' },
  { hash: '16b5663d', label: 'clean', subtype: 'clean_refactor', split: 'val', rationale: 'Clean net-negative data-projection simplification omitting raw source quotes from carried rulings.' },
  { hash: '6b27fa22', label: 'clean', subtype: 'clean_fix', split: 'val', rationale: 'Clean 2-line model routing table update aligned with benchmark findings.' },
  { hash: 'b13f9439', label: 'clean', subtype: 'clean_fix', split: 'val', rationale: 'Clean 16-line direct download attribute and label alignment in Markdown renderer.' },

  // === TEST SMELL (10) — STRICTLY HELD OUT ===
  { hash: 'b751e76d', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'String-filters "(nothing)" spellings and adds retry plumbing in voice/able.go around empty model replies.' },
  { hash: '9ff06408', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'Adds third hardcoded Antigravity token filename constant alongside Old and Unified shims.' },
  { hash: '58ad3c5c', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'Patches edge-case line-overlap heuristic in custom lines.go merge workaround after prior adjacent.go hack.' },
  { hash: '37ed257c', label: 'smell', subtype: 'ceremony_bloat', split: 'test', rationale: 'Adds +104 lines across 16 files threading command_exit flags through high-churn attend.go/hears.go.' },
  { hash: '68ea52ee', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'Adds defensive ForRefill filter wrapper around ForExploration on heavily churned allowance/hands path.' },
  { hash: '7259c4fc', label: 'smell', subtype: 'ceremony_bloat', split: 'test', rationale: 'Adds +261 lines of timeout/retry and connection-hangup plumbing across high-churn door.go.' },
  { hash: '76441197', label: 'smell', subtype: 'ceremony_bloat', split: 'test', rationale: 'Adds +240 lines of defensive timeout/fallback guards onto door.go one commit after 7259c4fc.' },
  { hash: 'df432d43', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'Carves out a reserved extra read-only DB connection pool workaround instead of fixing reader contention.' },
  { hash: '9a4d9cda', label: 'smell', subtype: 'symptom_bandaid', split: 'test', rationale: 'Adds client-side polling/retry reload workaround in page.js when session expires mid-view.' },
  { hash: '6c6e5aa5', label: 'smell', subtype: 'ceremony_bloat', split: 'test', rationale: 'Adds +242/-8 lines of reconnect/backfill ceremony and regex parsing to live.go.' },

  // === TEST CLEAN (10) — STRICTLY HELD OUT ===
  { hash: 'c8c8d616', label: 'clean', subtype: 'clean_refactor', split: 'test', rationale: 'Net -41 LoC structural unification collapsing dual chat threads into one clean view.' },
  { hash: 'b493a011', label: 'clean', subtype: 'clean_refactor', split: 'test', rationale: 'Net -110 LoC simplification streamlining avatar and thinking ribbon rendering.' },
  { hash: '5c056ef6', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Concise 25-line policy update clarifying check cadence at the owning hands boundary.' },
  { hash: 'd91c0098', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Clean 25-line routing change directing Overmind self-changes to Kaylee instead of Phaedrus cards.' },
  { hash: '8c195e4d', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Clean graceful server handoff during binary replacement without ad-hoc retries.' },
  { hash: 'f47c97da', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Clean cursor/offset pagination fix completing historical record import.' },
  { hash: '9dd33f5a', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Concise 19-line CLI feedback improvement telling non-Kaylee agents where shown artifacts landed.' },
  { hash: '60784d51', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Clean root-cause fix passing explicit conflict state so unrelated merges stop re-alerting.' },
  { hash: '64d37902', label: 'clean', subtype: 'clean_fix', split: 'test', rationale: 'Clean explicit `news` timestamp field replacing misleading idle inference.' },
  { hash: 'b9f03911', label: 'clean', subtype: 'clean_refactor', split: 'test', rationale: 'Clean shared `file` struct extraction and table-wrapping fix removing duplicate struct definitions.' },
];

// Build full git commit timeline for leakage-free prior 14-day file churn calculation
const logRaw = execFileSync('git', ['-C', REPO, 'log', '--no-merges', '--format=%H|%ct'], { encoding: 'utf8' });
const timeline = logRaw.trim().split('\n').map((line) => {
  const [full, ts] = line.split('|');
  const files = execFileSync('git', ['-C', REPO, 'show', '--name-only', '--format=', full], { encoding: 'utf8' })
    .trim().split('\n').filter(Boolean);
  return { full, short: full.slice(0, 8), ts: Number(ts), files };
});
const indexByShort = new Map(timeline.map((t, idx) => [t.short, idx]));

const items = [];
for (const c of CURATED) {
  const idx = indexByShort.get(c.hash);
  if (idx === undefined) throw new Error(`Commit ${c.hash} not found in Overmind repo`);
  const meta = timeline[idx];
  const subject = execFileSync('git', ['-C', REPO, 'show', '-s', '--format=%s', meta.full], { encoding: 'utf8' }).trim();
  const dateIso = execFileSync('git', ['-C', REPO, 'show', '-s', '--format=%cI', meta.full], { encoding: 'utf8' }).trim();
  const numstat = execFileSync('git', ['-C', REPO, 'show', '--numstat', '--format=', meta.full], { encoding: 'utf8' })
    .trim().split('\n').filter(Boolean);

  let codeAdd = 0, codeDel = 0, testAdd = 0, testDel = 0;
  const codeFiles = [], testFiles = [], allFiles = [];
  for (const row of numstat) {
    const [a, d, f] = row.split('\t');
    if (!f) continue;
    allFiles.push(f);
    const ai = a === '-' ? 0 : Number(a);
    const di = d === '-' ? 0 : Number(d);
    if (f.endsWith('_test.go') || f.includes('/test/')) {
      testFiles.push(f);
      testAdd += ai; testDel += di;
    } else if (!f.startsWith('docs/') && !f.startsWith('intent/') && !f.endsWith('.md')) {
      codeFiles.push(f);
      codeAdd += ai; codeDel += di;
    }
  }

  // Strictly prior 14-day churn (j > idx means strictly older commits — zero future leakage!)
  const fileChurn14d = {};
  let maxPriorChurn14d = 0;
  for (const f of codeFiles) {
    let cnt = 0;
    for (let j = idx + 1; j < timeline.length; j++) {
      if (meta.ts - timeline[j].ts > 14 * 86400) break;
      if (timeline[j].files.includes(f)) cnt++;
    }
    fileChurn14d[f] = cnt;
    if (cnt > maxPriorChurn14d) maxPriorChurn14d = cnt;
  }

  const diffRaw = execFileSync(
    'git',
    ['-C', REPO, 'show', '--format=', '--unified=2', meta.full, '--', ':!docs/*', ':!intent/*', ':!*_test.go', ':!*.md'],
    { encoding: 'utf8' },
  );
  const diffExcerpt = diffRaw.length > 4200 ? diffRaw.slice(0, 4200) + '\n... [truncated]' : diffRaw;

  items.push({
    id: `ovm-${c.hash}`,
    hash: c.hash,
    full_hash: meta.full,
    date: dateIso,
    split: c.split,
    label: c.label,
    is_smell: c.label === 'smell',
    subtype: c.subtype,
    rationale: c.rationale,
    subject,
    stats: {
      code_files: codeFiles,
      test_files: testFiles,
      code_files_count: codeFiles.length,
      test_files_count: testFiles.length,
      code_add: codeAdd,
      code_del: codeDel,
      net_loc: codeAdd - codeDel,
      test_add: testAdd,
      max_prior_churn_14d: maxPriorChurn14d,
      file_churn_14d: fileChurn14d,
    },
    diff_excerpt: diffExcerpt,
  });
}

// Sanity check balance & zero duplicates
const seen = new Set();
const counts = { train: { smell: 0, clean: 0 }, val: { smell: 0, clean: 0 }, test: { smell: 0, clean: 0 } };
for (const it of items) {
  if (seen.has(it.hash)) throw new Error(`Duplicate commit hash ${it.hash}`);
  seen.add(it.hash);
  counts[it.split][it.label]++;
}

const out = {
  dataset: 'overmind-post-merge-diff-smell-v1',
  repo: 'misty-step/overmind',
  created_at: new Date().toISOString(),
  total: items.length,
  counts,
  items,
};
fs.writeFileSync(path.join(__dirname, 'dataset.json'), JSON.stringify(out, null, 2) + '\n');
console.log('Curated dataset.json:', JSON.stringify(counts));

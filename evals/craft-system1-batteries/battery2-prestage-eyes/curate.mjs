import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'raw-manifest.json'), 'utf8'));

// Page-grouped ground-truth labels derived by direct visual inspection of all 48 Chrome captures
// (contact sheets sheet-mobile-1/2, sheet-desktop-1/2, sheet-extra5).
// Strictly grouped by thing_id across train (8 pages), val (8 pages), test (8 pages) -> zero page leakage!
const PAGE_LABELS = {
  // === TRAIN (8 pages = 16 screenshots: 4 newspaper/slop, 4 modern craft) ===
  'thing-06ha11ibtu0186fo': {
    split: 'train',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: true },
    note: 'Cream paper + serif display headline; mobile diagram labels shrink to unreadable micro-text.',
  },
  'thing-06ha1sr9i26tg8ns': {
    split: 'test',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: false },
    note: 'Cream broadsheet background + cramped microscopic embedded screenshots on both viewports.',
  },
  'thing-06ha1s1fivm060s2': {
    split: 'train',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: false },
    note: 'Textbook cream broadsheet with serif masthead and dense miniature A/B/C columns.',
  },
  'thing-06havunsg0etnufp': {
    split: 'train',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: false },
    note: 'Raw unstyled white HTML prose memo with zero visual hierarchy or evidence framing.',
  },
  'thing-06havqidel6vri8q': {
    split: 'train',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Clean cool white sans-serif Spellbook brief with clear 12-task pass/fail matrix above the fold.',
  },
  'thing-06hb0qi511mo3so4': {
    split: 'train',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Crisp Manaburn Light Research Instrument brief with bold sans takeaway and numbered decisions.',
  },
  'thing-06hb2joo8o1bqi6l': {
    split: 'train',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Gold-standard dark mobile-first Overmind audit: headline, 86% bar, 3 actions fit cleanly before scroll.',
  },
  'thing-06hb0lc6hteai8mm': {
    split: 'test',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: false, desktop: true },
    note: 'Modern dark UI; desktop shows KPI row above fold, but 390px phone fills first screen with dense prose + quote block.',
  },

  // === VAL (8 pages = 16 screenshots: 4 newspaper/slop, 4 modern craft) ===
  'thing-06ha1u96378f9b2s': {
    split: 'val',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: true },
    note: 'Editorial serif display poster; 390px mobile turns into an unbroken wall of prose.',
  },
  'thing-06ha1vs8hdam7juq': {
    split: 'val',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: true },
    note: 'Cream paper + serif broadsheet headline + editorial ruled rows; tiny scatter labels on mobile.',
  },
  'thing-06havpfocrqe5u3h': {
    split: 'val',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: true, desktop: true },
    note: 'Cream paper + large serif editorial masthead ("Studio research briefs") + ruled newspaper index.',
  },
  'thing-06hb04q98mulqcfm': {
    split: 'val',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: true, desktop: true },
    note: 'Cream broadsheet canvas + condensed serif headline + editorial horizontal rules.',
  },
  'thing-06havrp20ari83ga': {
    split: 'val',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: false, desktop: true },
    note: 'Crisp modern white sans-serif; desktop comparison is sharp, but 390px squeezes two micro-cards side by side.',
  },
  'thing-06hb0sq2mllp7k6r': {
    split: 'val',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: false, desktop: true },
    note: 'Linear Hairline Dark studio: crisp on 1440px, while 390px stacks 5 chrome/filter bars taking half the fold.',
  },
  'thing-06hb1hrgo77h4kth': {
    split: 'val',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Crisp dark Manaburn Chairman Digest: immediate release chart and tomorrow decision fit cleanly on phone & desktop.',
  },
  'thing-06havl6qe19ol044': {
    split: 'val',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Clean cool white sans-serif brief with 4 tabular metrics and comparison strip above the fold.',
  },

  // === TEST (8 pages = 16 screenshots: 4 newspaper/slop, 4 modern craft) — STRICTLY HELD OUT ===
  'thing-06ha21u9qom484b0': {
    split: 'train',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: true, desktop: true },
    note: 'Cream paper + serif display headline ("One morning on the board, seen three ways").',
  },
  'thing-06hb02bl2n09tr52': {
    split: 'test',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: true, desktop: true },
    note: 'Editorial serif display headline ("Three skills account for 70% of use.") with ruled newspaper footer columns.',
  },
  'thing-06havlupq6kjigs8': {
    split: 'test',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: false, desktop: true },
    note: 'Cream parchment background + serif headings; 390px phone pushes the actual architecture diagram to the bottom edge.',
  },
  'thing-06havmnqape3al10': {
    split: 'test',
    newspaper_or_slop_tell: true,
    matches_project_aesthetic: false,
    readable: { mobile: true, desktop: true },
    note: 'Warm cream paper + serif broadsheet display headline ("What runs where?") and editorial print borders.',
  },
  'thing-06hb0bld9dec4ctg': {
    split: 'test',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Sleek dark Cantrip particle studio showing live color ribbons cleanly above the fold on phone & desktop.',
  },
  'thing-06hb2k17tuqape2a': {
    split: 'test',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Crisp dark Technical Instrument report ("150k -> 21.5k lines") with immediate breakdown bar and 4 phases.',
  },
  'thing-06havmnqvums8sjt': {
    split: 'train',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Crisp optical-white Stripe Precision ad audit ("Hold the next ad buy") with 4 KPIs and trace grid above the fold.',
  },
  'thing-06havmnqfbogmvrq': {
    split: 'test',
    newspaper_or_slop_tell: false,
    matches_project_aesthetic: true,
    readable: { mobile: true, desktop: true },
    note: 'Bold sans-serif interactive handoff brief ("One home for each fact") with tabbed Kaylee/Boat/Checker view above fold.',
  },
};

const items = [];
for (const m of raw) {
  const lbl = PAGE_LABELS[m.thing_id];
  if (!lbl) throw new Error(`Missing label for ${m.thing_id}`);
  const readable = lbl.readable[m.viewport];
  const labels = {
    readable_above_fold_mobile: readable,
    newspaper_or_slop_tell: lbl.newspaper_or_slop_tell,
    matches_project_aesthetic: lbl.matches_project_aesthetic,
  };
  const stagePass = readable && !lbl.newspaper_or_slop_tell && lbl.matches_project_aesthetic;
  items.push({
    ...m,
    split: lbl.split,
    labels,
    stage_pass: stagePass,
    rationale: lbl.note,
  });
}

const counts = {};
for (const sp of ['train', 'val', 'test']) {
  const sub = items.filter((i) => i.split === sp);
  counts[sp] = {
    total: sub.length,
    stage_pass: sub.filter((i) => i.stage_pass).length,
    stage_bounce: sub.filter((i) => !i.stage_pass).length,
    readable_true: sub.filter((i) => i.labels.readable_above_fold_mobile).length,
    newspaper_slop_true: sub.filter((i) => i.labels.newspaper_or_slop_tell).length,
    matches_aesthetic_true: sub.filter((i) => i.labels.matches_project_aesthetic).length,
  };
}

const out = {
  dataset: 'overmind-wave1-14-prestage-eyes-v1',
  created_at: new Date().toISOString(),
  total: items.length,
  pages: Object.keys(PAGE_LABELS).length,
  counts,
  items,
};
fs.writeFileSync(path.join(__dirname, 'dataset.json'), JSON.stringify(out, null, 2) + '\n');
console.log('Curated Battery 2 dataset.json:', JSON.stringify(counts, null, 2));

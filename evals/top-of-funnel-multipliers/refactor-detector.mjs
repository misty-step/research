#!/usr/bin/env node
// Weekly Repeated-Patch Architectural Refactor Detector (@kunchenguid, X:2134778383515160677)
// Zero-dependency Node CLI: mines git churn + fix-commit density + deletion ratio + co-change cliques
// Usage: node refactor-detector.mjs --repo ../read/misty-step/overmind --days 30 --top 5 --out data/lead3-detector.json
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { repo: '.', days: 30, top: 5, out: '' };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--repo') args.repo = argv[++i];
    else if (argv[i] === '--days') args.days = Number(argv[++i]);
    else if (argv[i] === '--top') args.top = Number(argv[++i]);
    else if (argv[i] === '--out') args.out = argv[++i];
  }
  return args;
}

const FIX_SUBJ_RE = /\b(fix|fixes|fixed|bug|mend|mends|mended|repair|harden|stop|prevent|avoid|flaky|broken|crash|deadlock|leak|race|stall|loop|retry|timeout|disconnect|spurious|wrong|missing|revert|recover|guard|cap|drain|cancel|superseded|truncat|blank|corrupt|escape|stale|orphan|eliminat|never|don't|no more|again|restor|unblock|silent|fail|error|loss|drop|drift|re-?run|overwrit|bloat|cleanup|clean up|strip|polish|tighten|stabiliz|reconcil|dedup|protect)\b/i;
const FIX_BODY_RE = /\b(root cause|bug|regression|fixed|broken|failed|crash|race|deadlock|flaky|leak|stalled|missing|corrupt|spurious)\b/i;
const FEAT_ONLY_RE = /^(feat|add|introduce|new|initial|create)\b/i;

function isSourceFile(p) {
  if (p.endsWith('_test.go') || p.includes('.test.') || p.includes('.spec.')) return false;
  if (p.endsWith('.md') || p.endsWith('go.sum') || p.endsWith('package-lock.json') || p.endsWith('.json')) return false;
  return /\.(go|js|mjs|cjs|ts|tsx|jsx|html|css|py|rs|bl)$/.test(p);
}

function subsystemOf(p) {
  const parts = p.split('/');
  if (parts[0] === 'internal' && parts.length >= 3) {
    if (parts[1] === 'parts' && parts.length >= 4) return `internal/parts/${parts[2]}`;
    if (parts[1] === 'door' && parts[2] === 'page') return 'internal/door/page';
    return `internal/${parts[1]}`;
  }
  if (parts[0] === 'cmd' && parts.length >= 2) return `cmd/${parts[1]}`;
  return parts[0];
}

export function analyzeRepo(repoPath, days = 30, topN = 5) {
  const raw = execFileSync(
    'git',
    ['-C', repoPath, 'log', `--since=${days} days ago`, '--no-merges', '--format=@@@C@@@%H\x1f%aI\x1f%s\x1f%b\x1e', '--numstat'],
    { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 }
  );

  const commits = [];
  for (const chunk of raw.split('@@@C@@@').slice(1)) {
    const idx = chunk.indexOf('\x1e');
    if (idx < 0) continue;
    const [hash, date, subject, body] = chunk.slice(0, idx).split('\x1f');
    const rest = chunk.slice(idx + 1);
    const files = [];
    for (const line of rest.split('\n')) {
      const p = line.trim().split('\t');
      if (p.length === 3) {
        files.push({ path: p[2], add: /^\d+$/.test(p[0]) ? Number(p[0]) : 0, del: /^\d+$/.test(p[1]) ? Number(p[1]) : 0 });
      }
    }
    const isFix = FIX_SUBJ_RE.test(subject) || (FIX_BODY_RE.test((body || '').slice(0, 600)) && !FEAT_ONLY_RE.test(subject));
    commits.push({ hash, date, subject: subject.trim(), isFix, files });
  }

  const fileMap = new Map();
  const subMap = new Map();
  const coChange = new Map();

  for (const c of commits) {
    const srcInC = c.files.filter((f) => isSourceFile(f.path));
    const subsInC = new Set();
    for (const f of srcInC) {
      if (!fileMap.has(f.path)) {
        fileMap.set(f.path, { path: f.path, subsystem: subsystemOf(f.path), commits: 0, fixCommits: 0, add: 0, del: 0, fixes: [] });
      }
      const fsRec = fileMap.get(f.path);
      fsRec.commits++;
      fsRec.add += f.add;
      fsRec.del += f.del;
      if (c.isFix) {
        fsRec.fixCommits++;
        fsRec.fixes.push({ hash: c.hash.slice(0, 7), date: c.date.slice(0, 10), add: f.add, del: f.del, subject: c.subject.slice(0, 100) });
      }
      const sub = subsystemOf(f.path);
      subsInC.add(sub);
      if (!subMap.has(sub)) subMap.set(sub, { subsystem: sub, commits: 0, fixCommits: 0, add: 0, del: 0, files: new Set() });
      const sRec = subMap.get(sub);
      sRec.add += f.add;
      sRec.del += f.del;
      sRec.files.add(f.path);
    }
    for (const sub of subsInC) {
      const sRec = subMap.get(sub);
      sRec.commits++;
      if (c.isFix) sRec.fixCommits++;
    }
    if (srcInC.length >= 2 && srcInC.length <= 15) {
      const uniq = [...new Set(srcInC.map((f) => f.path))].sort();
      for (let i = 0; i < uniq.length; i++) {
        for (let j = i + 1; j < uniq.length; j++) {
          const k = `${uniq[i]}||${uniq[j]}`;
          coChange.set(k, (coChange.get(k) || 0) + 1);
        }
      }
    }
  }

  const rankedFiles = [...fileMap.values()].map((f) => {
    const churn = f.add + f.del;
    const delRatio = f.del / Math.max(1, churn);
    const fixDensity = f.fixCommits / Math.max(1, f.commits);
    const score = f.fixCommits * Math.log1p(churn) * (1 + delRatio);
    let loc = 0;
    try { loc = fs.readFileSync(path.join(repoPath, f.path), 'utf8').split('\n').length; } catch {}
    return { ...f, loc, churn, delRatio: +delRatio.toFixed(3), fixDensity: +fixDensity.toFixed(3), score: +score.toFixed(2) };
  }).sort((a, b) => b.score - a.score);

  const rankedSubs = [...subMap.values()].map((s) => {
    const churn = s.add + s.del;
    const score = s.fixCommits * Math.log1p(churn);
    return { subsystem: s.subsystem, commits: s.commits, fixCommits: s.fixCommits, add: s.add, del: s.del, churn, fileCount: s.files.size, score: +score.toFixed(2) };
  }).sort((a, b) => b.score - a.score);

  const topPairs = [...coChange.entries()]
    .map(([k, count]) => { const [a, b] = k.split('||'); return { a, b, count }; })
    .sort((x, y) => y.count - x.count)
    .slice(0, 12);

  return {
    repo: path.basename(path.resolve(repoPath)),
    window_days: days,
    total_commits: commits.length,
    fix_commits: commits.filter((c) => c.isFix).length,
    date_min: commits.length ? commits[commits.length - 1].date : null,
    date_max: commits.length ? commits[0].date : null,
    top_files: rankedFiles.slice(0, Math.max(topN, 15)),
    top_subsystems: rankedSubs.slice(0, 10),
    top_cochange_pairs: topPairs,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = parseArgs(process.argv);
  const res = analyzeRepo(args.repo, args.days, args.top);
  if (args.out) {
    fs.writeFileSync(args.out, JSON.stringify(res, null, 2));
    console.log(`Wrote ${args.out}: ${res.total_commits} commits (${res.fix_commits} fixes), top file=${res.top_files[0]?.path} (score=${res.top_files[0]?.score})`);
  } else {
    console.log(JSON.stringify(res, null, 2));
  }
}

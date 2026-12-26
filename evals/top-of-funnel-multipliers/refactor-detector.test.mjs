import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeRepo } from './refactor-detector.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test('analyzeRepo returns structured repeated-patch hotspots on research repo', () => {
  const repoRoot = path.resolve(__dirname, '..', '..');
  const res = analyzeRepo(repoRoot, 365, 5);
  assert.ok(res.total_commits > 0, 'should detect git commits');
  assert.ok(res.top_files.length > 0, 'should rank source files');
  assert.ok(res.top_subsystems.length > 0, 'should rank subsystems');
  assert.ok(res.top_files[0].score >= res.top_files[res.top_files.length - 1].score, 'sorted descending by score');
});

test('all three frozen experiment JSON datasets exist and satisfy invariants', () => {
  const dataDir = path.join(__dirname, 'data');
  const l1 = JSON.parse(fs.readFileSync(path.join(dataDir, 'lead1-codegraph-bench.json'), 'utf8'));
  const l2 = JSON.parse(fs.readFileSync(path.join(dataDir, 'lead2-tavern-routing.json'), 'utf8'));
  const l3 = JSON.parse(fs.readFileSync(path.join(dataDir, 'lead3-overmind-detector.json'), 'utf8'));

  assert.ok(l1.graph_stats.file_count >= 600);
  assert.ok(l1.commit_eval_summary.ast_contracts_cochange.recall_at_20 > l1.commit_eval_summary.dir_only.recall_at_20);
  assert.equal(l2.live_telemetry.liquid_ok, 450);
  assert.ok(l2.live_telemetry.total_spend_usd <= l2.live_telemetry.hard_cap_usd);
  assert.ok(l2.prompt_cache_model.weighted_cache_ratio > 0.85 && l2.prompt_cache_model.weighted_cache_ratio < 1.0);
  assert.ok(l3.total_commits >= 400);
  assert.ok(l3.top_files.length >= 5);
});

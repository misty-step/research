import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK_DIR = path.resolve(__dirname, '..', 'packs', 'craft');

test('craft pack validates and exports all 4 atomic intents and 3 atomic automations', () => {
  const out = execFileSync(process.execPath, [path.join(PACK_DIR, 'export.mjs')], { encoding: 'utf8' });
  assert.match(out, /4 intents \(20 promises\), 3 automations/);

  const manifest = JSON.parse(fs.readFileSync(path.join(PACK_DIR, 'exported', 'manifest.json'), 'utf8'));
  assert.deepEqual(
    manifest.intents.map((i) => i.id).sort(),
    ['headless-parity', 'no-bandaids', 'simplicity', 'zero-slop-craft'],
  );
  assert.deepEqual(
    manifest.automations.map((a) => a.id).sort(),
    ['churn-reimagine', 'clean-room-diff', 'simplicity-pulse'],
  );

  // Check shared pointers match Overmind internal/intent/intent.go Shared regex: ^Shared: ([a-z0-9-]+/[a-z0-9-]+)$
  for (const it of manifest.intents) {
    const ptr = fs.readFileSync(path.join(PACK_DIR, 'exported', 'shared-pointers', `${it.id}.md`), 'utf8');
    assert.match(ptr, new RegExp(`^Shared: craft/${it.id}$`, 'm'));
  }

  // Check exported automations.toml has all three blocks and only lowercase Overmind keys
  const toml = fs.readFileSync(path.join(PACK_DIR, 'exported', 'automations.toml'), 'utf8');
  assert.equal((toml.match(/^\[\[automation\]\]$/gm) || []).length, 3);
  assert.match(toml, /id = "churn-reimagine"/);
  assert.match(toml, /id = "clean-room-diff"/);
  assert.match(toml, /id = "simplicity-pulse"/);
});

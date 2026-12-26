#!/usr/bin/env node
/**
 * Validates and exports the portable `craft` Intents + Automations pack
 * against Overmind's exact `internal/intent/intent.go` and `internal/kernel/automation.go` schemas.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const INTENT_DIR = path.join(__dirname, 'intent');
const AUTO_DIR = path.join(__dirname, 'automations');
const DIST_DIR = path.join(__dirname, 'exported');

const IDENT_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const ALLOWED_AUTO_KEYS = new Set(['id', 'name', 'says', 'trigger', 'fence', 'keys', 'enabled']);
const EVENT_TRIGGERS = new Set(['release', 'broken', 'promise', 'error', 'surplus']);
const CRON_5_RE = /^(\S+\s+){4}\S+$/;

function parseIntentMd(filename, text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let i = 0;
  while (i < lines.length && lines[i].trim() === '') i++;
  if (!lines[i]?.startsWith('# ')) {
    throw new Error(`${filename}: must start with an H1 heading (# ...)`);
  }
  const heading = lines[i].slice(2).trim();
  const promises = [];
  for (let lineIdx = i + 1; lineIdx < lines.length; lineIdx++) {
    const m = lines[lineIdx].match(/^(\d{1,4})\.\s+(\S.*)$/);
    if (m) {
      const n = Number(m[1]);
      const body = m[2].trim();
      const bold = body.match(/^\*\*(.+?)\*\*/);
      promises.push({
        n,
        name: `${filename.replace(/\.md$/, '')}/${n}`,
        title: bold ? bold[1] : body.split(/[.?!]/)[0],
        text: body,
      });
    }
  }
  if (promises.length === 0) {
    throw new Error(`${filename}: expected numbered promises matching Overmind intent.Parse`);
  }
  return { file: filename.replace(/\.md$/, ''), heading, promises };
}

function parseAtomicAutomationToml(filename, text) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  let inTable = false;
  let tableCount = 0;
  const entry = {};
  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (trimmed === '[[automation]]') {
      tableCount++;
      if (tableCount > 1) throw new Error(`${filename}: atomic file must contain exactly one [[automation]] block`);
      inTable = true;
      continue;
    }
    if (!inTable) throw new Error(`${filename}: unexpected content before [[automation]] on line ${idx + 1}`);
    const kv = raw.match(/^([A-Za-z0-9_-]+)\s*=\s*(.*)$/);
    if (!kv) throw new Error(`${filename}: cannot parse TOML line ${idx + 1}: ${raw}`);
    const [, key, rhsRaw] = kv;
    if (key !== key.toLowerCase()) throw new Error(`${filename}: field ${key} must be lower case (Overmind kernel.Reconcile rule)`);
    if (!ALLOWED_AUTO_KEYS.has(key)) throw new Error(`${filename}: unknown field "${key}" rejected by Overmind kernel.Reconcile`);
    if (Object.hasOwn(entry, key)) throw new Error(`${filename}: duplicate field "${key}"`);
    const rhs = rhsRaw.trim();
    if (rhs === "'''" || rhs.startsWith("'''")) {
      const buf = [];
      if (rhs.length > 3) buf.push(rhs.slice(3));
      let closed = false;
      for (idx = idx + 1; idx < lines.length; idx++) {
        if (lines[idx].trim() === "'''") {
          closed = true;
          break;
        }
        buf.push(lines[idx]);
      }
      if (!closed) throw new Error(`${filename}: unterminated multiline literal string for "${key}"`);
      entry[key] = buf.join('\n').trim();
    } else if (rhs.startsWith('"') && rhs.endsWith('"')) {
      entry[key] = JSON.parse(rhs);
    } else if (rhs === 'true' || rhs === 'false') {
      entry[key] = rhs === 'true';
    } else if (rhs.startsWith('[') && rhs.endsWith(']')) {
      entry[key] = JSON.parse(rhs);
    } else {
      throw new Error(`${filename}: unsupported TOML value on line ${idx + 1}: ${rhs}`);
    }
  }
  if (tableCount !== 1) throw new Error(`${filename}: missing [[automation]] header`);
  const id = entry.id || entry.name || '';
  if (!IDENT_RE.test(id)) throw new Error(`${filename}: invalid id "${id}"`);
  if (!entry.says || !entry.says.trim()) throw new Error(`${filename}: says must be non-empty`);
  const trigger = String(entry.trigger || '').trim().replace(/\s+/g, ' ');
  if (!trigger || (!EVENT_TRIGGERS.has(trigger) && !CRON_5_RE.test(trigger))) {
    throw new Error(`${filename}: invalid trigger "${trigger}"`);
  }
  if (entry.keys) {
    if (!Array.isArray(entry.keys)) throw new Error(`${filename}: keys must be an array`);
    const seen = new Set();
    for (const k of entry.keys) {
      if (k === 'none' || !IDENT_RE.test(k) || seen.has(k)) {
        throw new Error(`${filename}: invalid or duplicate key "${k}"`);
      }
      seen.add(k);
    }
  }
  return { file: filename, id, trigger, ...entry, raw: text.trim() };
}

const intentFiles = fs.readdirSync(INTENT_DIR).filter((f) => f.endsWith('.md')).sort();
const autoFiles = fs.readdirSync(AUTO_DIR).filter((f) => f.endsWith('.toml')).sort();

const intents = intentFiles.map((f) => parseIntentMd(f, fs.readFileSync(path.join(INTENT_DIR, f), 'utf8')));
const automations = autoFiles.map((f) => parseAtomicAutomationToml(f, fs.readFileSync(path.join(AUTO_DIR, f), 'utf8')));

const seenIds = new Set();
const seenTasks = new Set();
for (const a of automations) {
  if (seenIds.has(a.id)) throw new Error(`Duplicate automation id "${a.id}"`);
  seenIds.add(a.id);
  const taskKey = `${a.trigger}\0${a.says}`;
  if (seenTasks.has(taskKey)) throw new Error(`Duplicate automation task for "${a.id}"`);
  seenTasks.add(taskKey);
}

fs.mkdirSync(DIST_DIR, { recursive: true });

const combinedToml = [
  '# Shared `craft` Pack — exported atomic automations for Overmind / Supercortex.',
  '# Generated by packs/craft/export.mjs. Every entry validates under Overmind internal/kernel/automation.go.',
  '',
  ...automations.map((a) => a.raw),
  '',
].join('\n');
fs.writeFileSync(path.join(DIST_DIR, 'automations.toml'), combinedToml);

const pointerDir = path.join(DIST_DIR, 'shared-pointers');
fs.mkdirSync(pointerDir, { recursive: true });
for (const it of intents) {
  fs.writeFileSync(
    path.join(pointerDir, `${it.file}.md`),
    `# ${it.heading}\n\nShared: craft/${it.file}\n`,
  );
}

let batteries = null;
const batteriesPath = path.join(__dirname, 'batteries.json');
if (fs.existsSync(batteriesPath)) {
  batteries = JSON.parse(fs.readFileSync(batteriesPath, 'utf8'));
}

const manifest = {
  pack: 'craft',
  version: '0.1.0',
  compatible_with: ['overmind/internal/intent', 'overmind/internal/kernel/automation', 'supercortex'],
  intents: intents.map((it) => ({
    id: it.file,
    path: `intent/${it.file}.md`,
    shared_ref: `craft/${it.file}`,
    heading: it.heading,
    promise_count: it.promises.length,
    promises: it.promises.map((p) => ({ name: p.name, title: p.title })),
  })),
  automations: automations.map((a) => ({
    id: a.id,
    name: a.name || a.id,
    path: `automations/${a.file}`,
    trigger: a.trigger,
    enabled: a.enabled !== false,
  })),
  system1_batteries: batteries,
};

fs.writeFileSync(path.join(DIST_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Validated & exported craft pack: ${intents.length} intents (${intents.reduce((s, i) => s + i.promises.length, 0)} promises), ${automations.length} automations.`);

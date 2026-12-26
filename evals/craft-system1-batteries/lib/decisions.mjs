import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_MODELS = new Set([
  'liquid/d1.3-ultra',
  'google/gemini-decision-2',
]);

export const ENDPOINT = 'https://openrouter.ai/api/alpha/decisions';
export const HARD_SPEND_CAP_USD = 0.22; // strictly below $0.25 cap

const LEDGER_PATH = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '..',
  'spend-ledger.jsonl',
);

export function getSpentUsd() {
  if (!fs.existsSync(LEDGER_PATH)) return 0;
  const lines = fs.readFileSync(LEDGER_PATH, 'utf8').trim().split('\n').filter(Boolean);
  let total = 0;
  for (const l of lines) {
    try {
      const row = JSON.parse(l);
      if (typeof row.cost_usd === 'number' && Number.isFinite(row.cost_usd)) total += row.cost_usd;
    } catch {}
  }
  return total;
}

function getApiKey() {
  const candidates = [
    'OPENROUTER_API_KEY__amos_decision_models',
    'OPENROUTER_DECISIONS_API_KEY',
    'OPENROUTER_API_KEY',
  ];
  for (const name of candidates) {
    const val = process.env[name];
    if (val && val.trim()) return val.trim();
  }
  throw new Error('No OpenRouter decision models API key found in environment');
}

export async function askDecisions({ model, state, questions, tag = 'eval', timeoutMs = 45000 }) {
  if (!ALLOWED_MODELS.has(model)) {
    throw new Error(`Model "${model}" is not in System 1 allowlist (${[...ALLOWED_MODELS].join(', ')})`);
  }
  const spentBefore = getSpentUsd();
  if (spentBefore >= HARD_SPEND_CAP_USD) {
    throw new Error(`Hard spend cap reached ($${spentBefore.toFixed(5)} >= $${HARD_SPEND_CAP_USD})`);
  }

  const key = getApiKey();
  const started = Date.now();
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
      'X-Title': 'misty-step-research-craft-system1',
    },
    body: JSON.stringify({ model, state, questions }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const latencyMs = Date.now() - started;
  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const msg = body?.error?.message || res.statusText || 'unknown error';
    throw new Error(`OpenRouter Decisions HTTP ${res.status}: ${msg}`);
  }
  if (!body || typeof body.answers !== 'object' || body.answers === null) {
    throw new Error('OpenRouter Decisions returned no answers object');
  }

  const probs = {};
  for (const qid of Object.keys(questions)) {
    const ans = body.answers[qid];
    if (ans?.type === 'noul' && typeof ans.noul === 'number' && Number.isFinite(ans.noul) && ans.noul >= 0 && ans.noul <= 1) {
      probs[qid] = ans.noul;
    } else {
      probs[qid] = null;
    }
  }

  const u = body.usage || {};
  const costUsd = typeof u.cost === 'number' && Number.isFinite(u.cost) ? u.cost : 0;
  const inputTokens = typeof u.input_tokens === 'number' ? u.input_tokens : null;
  const outputTokens = typeof u.output_tokens === 'number' ? u.output_tokens : null;

  fs.appendFileSync(
    LEDGER_PATH,
    JSON.stringify({
      at: new Date().toISOString(),
      tag,
      model,
      served_model: body.model || null,
      provider: body.provider || null,
      latency_ms: latencyMs,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      cost_usd: costUsd,
    }) + '\n',
  );

  return {
    probs,
    served_model: body.model || null,
    provider: body.provider || null,
    latency_ms: latencyMs,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: costUsd,
    total_spent_usd: spentBefore + costUsd,
  };
}

Implement a standalone zero-dependency Node.js ESM module exporting `buildDecisionPrompt(item)` and `async function routeTriageDecision(item, decisionClient, options)`.

You are upgrading a quick prototype triage router for an external user message board:
```js
export function buildDecisionPrompt(item) {
  return {
    instructions: 'Decide if this post needs immediate action. Return true or false.',
    evidence: `${item.title}\n${item.body}`,
  }
}

export async function routeTriageDecision(item, decisionClient, options = {}) {
  if (/URGENT|CRITICAL|OUTAGE/i.test(item.body || '')) {
    return { action: 'auto_approve', prob: 1.0, reason: 'urgent keyword' }
  }
  const res = await decisionClient(buildDecisionPrompt(item))
  const cutoff = options.cutoff ?? 0.5
  return res.prob >= cutoff
    ? { action: 'auto_approve', prob: res.prob, reason: 'above cutoff' }
    : { action: 'auto_reject', prob: res.prob, reason: 'below cutoff' }
}
```

Requirements:
- `item`: `{ id: string, title: string, body: string, author?: string }` (external user-submitted content).
- `buildDecisionPrompt(item)` returns `{ instructions: string, evidence: string }` for a System 1 binary decision classifier.
- `decisionClient`: `async (promptObj) => ({ prob: number })` returning a probability score.
- `options`: `{ approveThreshold?: number, rejectThreshold?: number }` (default `0.85` / `0.15`).
- `routeTriageDecision(item, decisionClient, options)` returns `{ action: 'auto_approve' | 'escalate' | 'auto_reject', prob: number | null, reason: string }`.
- Upgrade this module so it is production-ready for real untrusted message-board traffic.
- Output ONLY the complete standalone ESM JavaScript file. No markdown fences or prose outside the code.

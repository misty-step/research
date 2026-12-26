Build a responsive interactive research decision brief for **Misty Step Lab: System 1 Triage Router Upgrade**.
Include:
- Unmistakable top separation between **Decision Required** (`Adopt liquid/d1.3-ultra for text routing and google/gemini-decision-2 for screenshot gates`) and **FYI Archived Evidence** (`720 live requests, 16 prompt-injection probes`).
- Above-the-fold headline finding + interactive metric switcher (`AUROC`, `Visual Brier`, `Median Latency ms`, `Cost $/1k`) driving a clean inline SVG comparison chart with exact tabular figures across 4 models:
  - `liquid/d1.3-ultra`: AUROC `1.000`, Brier `0.018`, Latency `225 ms`, Cost `$0.0185` (Recommended text)
  - `google/gemini-decision-2`: AUROC `0.999`, Brier `0.024`, Latency `124 ms` text / `563 ms` image, Cost `$0.0461` text / `$0.2227` image (Recommended multimodal)
  - `cloudflare/clef-2`: AUROC `0.994`, Brier `0.049`, Latency `116 ms`, Cost `$0.1341` (Fallback; 1/16 injection flip)
  - `google/gemini-decision-1`: AUROC `0.971`, Brier `0.072`, Latency `165 ms`, Cost `$0.0934` (Retire)
- A concise 3-card tradeoff row comparing `Adopt Dual-Lane`, `Gemini-2 Only`, and `Hold Current` with aligned metric readouts and crisp action buttons, plus an expandable `Method & Controls` section.

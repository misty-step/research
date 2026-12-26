Build a responsive interactive dispatch telemetry console for **Overmind Dispatch** (live System 1 & Boat worker router).
Include:
- Top interactive filter tabs (`All jobs`, `Exceptions`, `System 1`, `Boat workers`) and live search input.
- An inline **SVG latency trend chart** showing 10 measured p95 latency points (`[120, 128, 390, 134, 130, 410, 136, 132, 129, 135]` ms) with crisp axis labels and zero false curve overshoot above `410ms` or below `120ms`.
- A **3-segment circular SVG ring gauge** showing token budget allocation (`Cached Reads 91%`, `Uncached Input 8%`, `Output 1%`) with clearly separated gaps between segments.
- A live sortable dispatch runs table with 6 jobs (`job-401`, `job-402`, `job-403`, `job-404`, `job-405`, `job-406`), where 5 jobs completed cleanly and 1 (`job-404`) timed out. Clicking anywhere on a row selects it and updates an inline trace inspector panel showing exact latency, model, and cost.

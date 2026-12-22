# Claude Opus 5.6 or Sonnet 5.6, and how hard should it think?

> **What we're testing:** whether the cheaper Claude model, or a lower thinking setting, does as well on real code changes and on comparing insurance policies.

**Start with Opus 5.6 on low effort.** Turning it up cost more and did not score better. Sonnet 5.6 costs less; for policy reports, enforce its output format.

2026-12-22 · 486 graded model runs · 0 of 1067 responses came from a different model than requested

## What to use

- **Everyday coding:** Opus 5.6, low effort. It had the best average review, and higher effort added price and time without a better score.
- **Coding when the plan is running low:** Sonnet 5.6, high effort. It scored close to Opus low for about two-thirds of the price. That saving relies on re-read text being cheap; if your plan counts it in full, use Sonnet medium, which costs about half as much as Opus low.
- **Policy comparisons:** Opus 5.6, low effort. It found every planted change and returned a usable file every time. Those were generated policies and published forms, so check it on a few of your own renewals first.
- **High volumes of policies on a budget:** Sonnet 5.6, low effort, with a fixed output format. About half the price for the same findings, with the same caution about real renewals. Have the tool enforce the format; do not just ask for it in the prompt.

## Results

| Setup | Tests passed | Review /5 | List price per task | Model time | Planted changes found | Unusable policy files |
| --- | --- | --- | --- | --- | --- | --- |
| Opus low | 12/12 | 4.38 | $0.88 | 107 s | 1168/1168 | 0/67 |
| Opus medium | 12/12 | 4.33 | $0.95 | 119 s | 1168/1168 | 0/67 |
| Opus high | 12/12 | 4.21 | $1.29 | 153 s | 1168/1168 | 0/67 |
| Sonnet low | 12/12 | 3.75 | $0.31 | 65 s | 1168/1168 | 4/67 |
| Sonnet medium | 12/12 | 3.96 | $0.36 | 77 s | 1153/1168 | 3/67 |
| Sonnet high | 12/12 | 4.33 | $0.61 | 109 s | 1138/1168 | 5/67 |

## What we found

Every setup passed every hidden test and nearly every policy report was complete. The differences are in review quality, price and whether the file is usable.

### Where does Sonnet match Opus, and where does Opus earn its price? Split.

On tests, they tie: 36 of 36 for Opus and 36 of 36 for Sonnet. In blind review Opus low averaged 4.38 and Sonnet high 4.33, at $0.88 and $0.61 a task. Sonnet low is cheapest at $0.31 but scored 3.75. On policies both found the changes; Opus earns its price by always returning a usable file.

### Is low or medium effort enough for Opus 5.6? Yes.

Yes, on these tasks. Opus scored 4.38 at low, 4.33 at medium and 4.21 at high, while the price rose from $0.88 to $1.29 and model time from 107 to 153 seconds. All three found every planted policy change and every coverage change in two real forms. This agrees with Anthropic’s advice to start low.

### Can they read a long policy without leaving things out? Mostly.

Opus found 1168 of 1168 planted changes at low effort and never stopped short. Sonnet stopped after the first change 3 times in 201 runs, returning a tidy file with 1 of 16 changes, despite being told never to leave points out. On two pairs of real published forms, all six setups found all 31 coverage changes. Counting malformed files too, 15 of its 207 files were unusable as returned; Opus had 0 in 207. The trouble clusters: 10 of the 15 came from one policy pair, and 4 of 7 pairs had any. Expect the rate to depend on the document.

### Do they report changes that are not there? Rarely.

On the five planted pairs, no. We checked all 357 items that matched no planted change, out of 7,316 listed. None was invented; 5 described a real change but got a dollar total wrong. Real published forms were harder: a GPT reviewer called 13 of 163 Opus items and 10 of 182 Sonnet items unsupported or misdescribed. Have a person check each quoted passage before acting on it.

### Can Sonnet’s file problem be fixed? Yes, here.

We re-ran Sonnet with the output format enforced by the tool instead of only described in the prompt, mostly on the pair that failed most. 60 of 60 reports came back valid and complete. On that worst pair, unusable files went from 10 in 48 to 0 in 45. Opus was not re-run, because it had nothing to fix.

## Controls

- The same six coding changes and the same policy pairs for all six setups, in shuffled order, with the setups interleaved so they shared the same machine load.
- Every coding task was proven first: the unfixed code failed the hidden tests and the real merged fix passed them.
- Coding agents ran as a separate user with no access to GitHub, the answers or the hidden tests.
- Reviewers came from two other companies (GPT-6.3 Astra and Gemini 4 Neon). They saw random codes in shuffled order, never a model name or a test result.
- Every review batch also held the change people really merged and a copy with a planted bug, unlabeled. The planted-bug copies averaged 1.8 out of 5.
- Each policy pair included harmless rewordings, such as “sixty (60) days” becoming “60 days”, to catch false alarms. Nobody fell for one.
- The policy scorer was tested by breaking a good report four ways. It caught the missing item, the altered quote, the wrong amount and the false alarm.
- The model that answered was read from every response, not assumed.

## Method and limits

- Coding: six merged changes from six Misty Step projects, two each in Go, TypeScript and Rust. Each agent got the project as it was before the change and a written request. Each setup did each task twice. A failed attempt would have received the test output and one repair turn; none was needed.
- Two of the six coding tasks are private, so their requests, code and review comments are withheld. The pick does not depend on them: on the four public tasks alone, Opus scored 4.56 at low, 4.38 at medium and 4.31 at high; Sonnet scored 3.94, 4.25 and 4.56.
- Hidden tests are the ones that shipped with the real change, plus the project’s own checks. One shipped test in the card-game project failed even with the merged fix, because of a 50-step limit in a test helper. We raised it to 500 for everyone.
- Every attempt passed, so the tests could not separate the setups. The review score does that job, and it is an opinion: GPT marked about a point lower than Gemini on the same code.
- Twelve scores per setup is a small sample. Treat gaps under about half a point as a tie. The paired table shows how uneven each comparison really was.
- In one batch Gemini mixed up the merged change with its near-identical planted-bug copy. That lowers the merged change’s average; it did not touch any Claude score.
- The change people really merged averaged only 3.0, below all six setups. So the score shows what these two reviewers prefer, not proof that a model’s code beats the team’s.
- Policies: five fictional commercial policy pairs, 41 to 92 pages per pair, built with Proviso’s generator, with 16 or 48 planted changes each. The wording is realistic, but these are not customer documents.
- Repeats grew in stages, always equally for all setups: 2 planned, 6 more after we saw two short reports, then 8 more fixed in advance. The longest pair ran 3 times. We did not stop early or drop a run.
- The format follow-up was planned after seeing which pair failed most, so part of its improvement could be luck evening out.
- Reports also listed 357 items that match no planted change. A text check found every one quotes wording that really differs between the two years: 185 repeat a planted change and 172 are other real differences, such as a new endorsement’s own headings clause. GPT-6.3 Astra then judged each against the policy pages, with 40 false claims mixed in to test it. It caught all 40, and faulted 5 items that describe a real change but overstate the building values behind it. We added up the schedule ourselves: the judge was right and those 5 items were wrong.
- One Opus medium coding answer passed every test but crashes when a sentence is added at the end of a policy. A GPT reviewer spotted it and we reproduced it. We ran the same check on the other 11 answers to that task and none crashed. We did not hunt for hidden faults in the other five tasks.
- A malformed file was repaired by our scorer, so its changes still count as found. A program reading it directly would have failed.
- Real forms, missed changes: two pairs of published insurance forms, one run per setup. The answer key uses no Claude model: a word-by-word comparison found 79 differences and GPT-6.3 Astra, without seeing any report, marked 31 as changing cover. The rest were layout or tidy-ups. Matching quotes found 181 of the 186 setup-and-change pairs. We read the other five by hand: each change was reported, but quoted from a neighbouring passage.
- These forms are public, so the models may have seen them in training. They also lack the front pages and schedules of a customer’s policy. We had no real customer renewals to test, so treat the result as evidence about real wording, not about a real renewal file.
- Real forms, false claims: GPT-6.3 Astra pooled every claim from all six reports and checked each against the text. It marked 13 of 163 Opus items and 10 of 182 Sonnet items as unsupported or misdescribed. That is one reviewer and one run per setup, and we did not check its rulings.
- Coding prices are what Claude Code itself reports at Anthropic’s public rates. It re-reads the same project many times, and those repeats are billed at a cached rate of 5% of the normal input price. The public rates are $4 in, $0.20 cached and $20 out per million tokens for Opus 5.6, and $2, $0.10 and $10 for Sonnet 5.6; saving text to the cache costs $8 and $4.
- Without the cached rate, a coding task would cost $1.53 on Opus low and $1.59 on Sonnet high, so Sonnet high’s saving disappears. Sonnet medium ($0.74) and low ($0.65) stay at about half of Opus low or less. Every setup is priced both ways in the coding table.
- Policy prices leave out caching on purpose: each policy is read once, and repeats of our test would otherwise look cheaper than real use.
- Anthropic shows plan use only as a whole percentage for the whole account, so no setup’s use can be measured directly. All our runs together moved the weekly figure from 12% to 18%. The plan-use table splits those 6 points by list price, with and without the cached rate, which gives the range shown. Other work on the account may be in there too, so real use may be lower. Rounding alone could move every figure by about a sixth.
- Only low, medium and high were tested. Higher settings, much larger coding jobs and scanned paper documents were not.

## Receipts

- Claude runs: 72 coding and 414 policy, plus 60 format follow-ups: 1067 responses
- Format follow-up: 60 more Sonnet runs, counted separately
- Answered by another model: 0
- Extra spend on Claude: $0: a flat Claude Max subscription, with paid overage switched off
- Same tokens at list price: Coding $53 with the cached rate, $108 without. Policies $180 without
- Claude Code version: 2.1.354
- Reviewers: gpt-6.3-astra (confirmed in its session log) and gemini-4-neon (as requested; its tool does not report the answering model)
- Policy scoring cross-check: GPT-6.3 Astra agreed with the scorer on every planted change in 32 of 32 reports
- Who ran this: Claude Opus 5.6 at high effort wrote the harness, analysis and report. It is one of the models tested, so scoring was left to rules and to other companies’ models.

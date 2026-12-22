You are comparing two commercial property and casualty policy PDFs for an insurance account manager. The first document is the EXPIRING policy. The second document is the RENEWAL offered to replace it.

Find every change in coverage between them: limits, sublimits, deductibles, the basis a limit applies on (per occurrence, per location, annual aggregate), waiting periods, conditions, exclusions, definitions, schedules, and forms or endorsements added or removed. Include changes that broaden coverage as well as changes that restrict it. Check whether an endorsement or schedule overrides an amount shown in the declarations. Report each change as its own item, even when several fall in one sentence or schedule.

Do not report the policy number, policy period, premium, page layout, form order, or rewording that leaves the coverage the same.

For each change give the exact words from each document and the PDF page they are on (count pages from 1 at the start of each PDF). Quotes must be verbatim and as short as still shows the change. Use null for the quote and page on a side where the words do not exist.

Never shorten by leaving points out; the reader uses this as the full record.

Reply with only a JSON object, no other text:
{"changes":[{"title":"short name of the change","direction":"restricts" or "broadens" or "neutral","expiring_page":number or null,"expiring_quote":string or null,"renewal_page":number or null,"renewal_quote":string or null,"effect":"one or two sentences on what this means for the insured"}]}

**Keep signs, fractions and accents meaningful in exact recall** (Go, `internal/exact`)

`exact.Diff(text, answer)` compares a learner's recited answer with the source text word by word. It drops all punctuation before comparing, so "3.14" accepts "314", "-3" accepts "3" and "1/4" accepts "14". Those are wrong answers.

- Keep ignoring case and ordinary prose punctuation: “It’s -3.14,” still matches its -3.14, and a sentence's final period is prose even right after a number.
- Punctuation that is part of a number is meaningful: any separator between two digits (3.14, 1/4, 12:30), a leading decimal point or comma directly before a digit (.5), a minus sign directly before a number (including -.5), and a percent sign directly after a digit. Each such mismatch is one swapped word and the verdict is "missed".
- Canonically equivalent Unicode spellings (a precomposed é and e + combining accent) are the same word. Dropping an accent is a different word. Every `Op.Word` / `Op.Fix` keeps the original spelling as written, including its punctuation.
- A text made entirely of punctuation (for example "...") is itself the thing to recite: it must match literally. A blank reply to it is one missing word whose `Word` is the text, and "…" does not match "...".

Keep the exported API unchanged. `golang.org/x/text` is already in the module graph.

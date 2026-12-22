# Overmind and intent ergonomics

Can an agent that has never seen Overmind handle an owner's everyday requests, and turn a rambling voice note into a clean product promise? Modelled on [Supabase Evals](https://github.com/supabase/evals): real tools, a hosted-like stand-in, deterministic scoring where possible.

- `scenarios.json`: ten requests, the starting state and what counts as right. `voice-notes.json`: six notes, their facts and a known-good intent.
- `prompts/`: the exact prompts. `skill/` is the guide under test, copied from Spellbook (`SKILL.md` SHA-256 `98d2614b…`).
- `fixture.py`: the API stand-in. Routes and errors follow the public `misty-step/overmind` source. `llms.txt` is the live guide as served on 2026-12-22. Automation descriptions are adapted from the live ones.
- `run.py`: runs trials. `score_operate.py`: scores them from recorded calls. `judge.py`: two blind judges with planted controls. `prompts/old-name.txt`: how leftover product names are counted, by text search in `export.py`.
- `results.json`: every session with its own score, calls, final messages, written intents and verdicts.

## Check the numbers

`python3 -m unittest` replays a correct run and a faulty run of every request. `python3 export.py` recomputes every published figure from `results.json`. Neither calls a model.

## Run it again

It needs a `bench` Linux user, the `claude` and `codex` commands signed in, Node and the installed `overmind` package under `/opt/bench`, and `command.py` installed as `/opt/bench/bin/overmind`. Then:

    python3 run.py OUT 10 2 2
    python3 judge.py OUT JUDGED
    python3 export.py OUT OUT JUDGED

`dispatch` and `verify <url>` never start a machine here: they run the command's own `--dry-run` checks and return a receipt. Commands that read the studio's private records report that they are not connected, which an operator with sign-ins would not see.

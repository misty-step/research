**Stop synthesizing release notes from the wrong changelog section** (Rust, `crates/landmark`)

`extract_release_section(text, version)` in `synthesis.rs` silently falls back to the first heading in CHANGELOG.md when no heading matches the release being synthesized. A project whose changelog stopped at 1.4.2 got fluent, confidently wrong notes for 1.6.0 and 1.7.0.

- Change the signature to `pub(crate) fn extract_release_section(text: &str, version: &str) -> Option<String>`. Return the matching section, or `None` when no heading matches or the text has no version headings at all.
- In `resolve_technical_changelog`, the "auto" source must then fall through to the release body and then the pull requests, exactly as it does today for a missing CHANGELOG.md. The explicit "changelog" source must fail with a message that names the version whose section is missing.
- The "Landmark classification notice" that `notes_with_classification_notice` adds to published notes currently reads as part of the release. Put it in a collapsed `<details>` block (with a `<summary>`) after the notes, and keep the words "Landmark classification notice" inside it.

All existing tests must pass, and so must the replay scenario that exercises synthesis: `cargo run -p landmark -- replay-action --scenario synthesis_cost_policy`.

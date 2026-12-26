# Task 3 · Cantrip Live Voice & Telemetry Console

Build a responsive interactive product UI for **Cantrip**, Misty Step's voice-to-intent desktop & mobile tool.
Requirements:
- Live mode switcher across 4 Cantrip operating modes (**Listen**, **Transcribe**, **Distill**, **Error/Pause**) using **particle-native visual state** (an animated HTML `<canvas>` or crisp SVG particle field driven by 2-3 color palettes, motion geometry, and physics — ZERO static icons embedded inside the particles!).
- Real-time transcript & glossary panel showing live Scribe v2 transcription with highlighted Misty Step domain terms (`Overmind`, `Manaburn`, `Marmalade`, `KataGo`, `Simulacra`) and a clickable glossary toggle showing `100% term accuracy ($0.27/hr, 4.6s/min)`.
- Audio & pipeline telemetry strip: latency (`218 ms`), VAD confidence (`98.4%`), active model (`elevenlabs/scribe-v2`), and Sentry error stream status (`0 silent failures · hooked`).
- Interactive controls to simulate mode switches, toggle glossary hints on/off, and inspect the distilled Overmind intent output.
- Must work cleanly at 1440px desktop and 390px mobile with 0px horizontal overflow.

# MedTerm Breaker (MV3)
A tiny Chrome extension that explains medical terms using a fast, offline, rule‑based morpheme parser. Optionally, toggle a local LLM (Ollama) fallback for uncommon/complex terms.

## Features
- Instant, offline breakdown of many Greco‑Latin medical terms.
- Shows each part (prefix/root/suffix), origin language, and literal gloss.
- Heuristic handling of combining vowels (e.g., osteo‑, cardio‑, neuro‑).
- Optional local LLM fallback via Ollama (`llama3.1:8b-instruct-q4_0`).

## Install (Developer Mode)
1. Download this folder.
2. In Chrome: `chrome://extensions` → enable **Developer mode**.
3. Click **Load unpacked** → select the folder.
4. Click the toolbar icon to open the popup.

## Optional: Local LLM (Ollama)
- Install Ollama and pull a compact model:
```bash
ollama pull llama3.1:8b-instruct-q4_0
ollama serve
```
- In the popup, enable **Use local LLM fallback**. The extension will POST to `http://localhost:11434/api/generate`.

## How it works
- `etymology.js` defines a seed list of common medical morphemes.
- `popup.js` builds a trie and does greedy longest‑match parsing per token (space/hyphen separated).
- A single combining vowel is ignored when it bridges two recognized morphemes.
- The UI renders a concise auto‑meaning (join of glosses) + a part‑by‑part breakdown.

## Extending coverage
- Add entries to `MORPHEMES` in `etymology.js`.
- Prefer base keys without trailing combining vowels (e.g., `oste`, not `osteo`).
- For ambiguous forms, add both (e.g., `encephal` and `encephalo`).

## Roadmap
- Add dictionary lookups for definitions (offline JSON).
- Multi‑language UI.
- Export to markdown.
- Edge/Firefox builds.

## Notes
- This tool is for educational use and etymology support. It is **not** a diagnostic device.
- The rule‑based approach is lightweight; the LLM fallback is optional and local.

const termInput = document.getElementById('term');
const form = document.getElementById('form');
const resultEl = document.getElementById('result');
const useLLM = document.getElementById('useLLM');

// Quick helpers
const normalize = (s) => s.toLowerCase().replace(/[^a-z\s-]/g, '').trim();

// Build a trie for greedy longest-prefix matching over MORPHEMES
function buildTrie(list) {
  const trie = {};
  for (const m of list) {
    const k = m.key.toLowerCase();
    let node = trie;
    for (const ch of k) {
      node[ch] = node[ch] || {};
      node = node[ch];
    }
    node.$ = m; // terminal
  }
  return trie;
}

const TRIE = buildTrie(MORPHEMES);

function longestMatch(trie, s, start) {
  let node = trie, last = null, lastIdx = start;
  for (let i = start; i < s.length; i++) {
    const ch = s[i];
    if (!node[ch]) break;
    node = node[ch];
    if (node.$) { last = node.$; lastIdx = i + 1; }
  }
  return last ? { morpheme: last, end: lastIdx } : null;
}

function splitOnSpacesAndHyphens(s) {
  return s.split(/[\s-]+/).filter(Boolean);
}

function isCombiningVowel(ch) {
  return COMBINING_VOWELS.includes(ch);
}

function parseSegment(segment) {
  const s = segment.toLowerCase();
  const parts = [];
  let i = 0;

  while (i < s.length) {
    // Try longest morpheme match from position i
    const m = longestMatch(TRIE, s, i);
    if (m) {
      // Swallow a single combining vowel if it bridges two roots
      let j = m.end;
      if (j < s.length && isCombiningVowel(s[j])) {
        // Peek if another morpheme follows after the vowel; if yes, treat vowel as linker
        const m2 = longestMatch(TRIE, s, j + 1);
        if (m2) {
          parts.push({ ...m.morpheme, text: s.slice(i, j) });
          i = j + 1; // skip vowel
          continue;
        }
      }
      parts.push({ ...m.morpheme, text: s.slice(i, m.end) });
      i = m.end;
      continue;
    }

    // No morpheme; accumulate as literal chunk until next match
    let j = i + 1;
    while (j <= s.length) {
      const m2 = longestMatch(TRIE, s, j);
      if (m2 || j === s.length) {
        const literal = s.slice(i, j);
        parts.push({ type: 'literal', origin: '—', gloss: literal, text: literal });
        i = j; break;
      }
      j++;
    }
  }

  return parts;
}

function analyzeTerm(raw) {
  const clean = normalize(raw);
  if (!clean) return null;

  const segments = splitOnSpacesAndHyphens(clean);
  const analyses = segments.map(seg => ({ seg, parts: parseSegment(seg) }));

  // Compose brief meaning from glosses (very heuristic)
  const glosses = [];
  for (const a of analyses) for (const p of a.parts) if (p.type !== 'literal') glosses.push(p.gloss);
  const brief = glosses.length ? glosses.join(' • ') : 'No etymology found (try LLM fallback).';

  return { clean, analyses, brief };
}

function renderAnalysis(node, data) {
  node.classList.remove('hidden');
  node.innerHTML = '';

  const title = document.createElement('div');
  title.innerHTML = `<div class="tag">Term</div> <strong>${data.clean}</strong>`;
  node.appendChild(title);

  const meaning = document.createElement('p');
  meaning.innerHTML = `<div class="tag">Brief meaning (auto)</div> <span class="kv">${data.brief}</span>`;
  node.appendChild(meaning);

  const h = document.createElement('div');
  h.className = 'breakdown';
  h.innerHTML = `<div class="tag">Breakdown</div>`;
  node.appendChild(h);

  for (const seg of data.analyses) {
    const segTitle = document.createElement('div');
    segTitle.style.margin = '6px 0 2px';
    segTitle.innerHTML = `<i>${seg.seg}</i>`;
    h.appendChild(segTitle);

    for (const p of seg.parts) {
      const d = document.createElement('div');
      d.className = 'part';
      if (p.type === 'literal') {
        d.innerHTML = `<b>${p.text}</b> <small>(literal)</small><br/><span class="kv">${p.gloss}</span>`;
      } else {
        d.innerHTML = `<b>${p.text}</b> <small>${p.type}; ${p.origin}</small><br/><span class="kv">${p.gloss}</span>`;
      }
      h.appendChild(d);
    }
  }
}

async function llmFallback(raw, parsed) {
  try {
    const prompt = `Break down the medical term, give a one‑sentence definition, and an etymology table for each morpheme (prefix/root/suffix, origin language, literal meaning). Term: "${raw}". Keep it concise.`;
    const resp = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({ model: 'llama3.1:8b-instruct-q4_0', prompt })
    });
    if (!resp.ok) throw new Error('LLM HTTP ' + resp.status);
    // Ollama streams newline‑delimited JSON; collect .response fields
    const reader = resp.body.getReader();
    let out = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = new TextDecoder().decode(value);
      for (const line of chunk.split('\n')) {
        if (!line.trim()) continue;
        try { const j = JSON.parse(line); if (j.response) out += j.response; } catch {}
      }
    }
    return out.trim();
  } catch (e) {
    return `LLM fallback failed: ${e.message}`;
  }
}

function show(text) {
  resultEl.classList.remove('hidden');
  resultEl.innerHTML = `<pre style="white-space:pre-wrap">${text}</pre>`;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const raw = termInput.value;
  if (!raw) return;

  const parsed = analyzeTerm(raw);
  if (parsed && parsed.brief && parsed.brief !== 'No etymology found (try LLM fallback).') {
    renderAnalysis(resultEl, parsed);
  } else if (useLLM.checked) {
    show('Querying local LLM…');
    const out = await llmFallback(raw, parsed);
    show(out);
  } else {
    show('No rule‑based breakdown found. Enable "Use local LLM fallback" and try again.');
  }
});

// Quick chips
for (const btn of document.querySelectorAll('.chip')) {
  btn.addEventListener('click', () => {
    termInput.value = btn.dataset.q;
    form.requestSubmit();
  });
}
// Artwork text-replace mock. Contract (same as the planned Illustrator plugin):
// { "job": "...", "lang": "PL", "text": { "<frame key>": "<text>" } }
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const frames = [...document.querySelectorAll('[data-key]')];
  const original = Object.fromEntries(frames.map((f) => [f.dataset.key, f.textContent]));
  const SVGNS = 'http://www.w3.org/2000/svg';

  // Same scalloped edge as the board's revision cloud.
  function scallop(x, y, w, h, r) {
    const edge = (x0, y0, x1, y1) => { const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / (2 * r))); let s = ''; for (let i = 1; i <= n; i++) { const px = x0 + (x1 - x0) * i / n, py = y0 + (y1 - y0) * i / n, rr = (L / n / 2).toFixed(1); s += `A${rr},${rr} 0 0 1 ${px.toFixed(1)},${py.toFixed(1)} `; } return s; };
    const a = x + r, b = y + r, c = x + w - r, d = y + h - r;
    return `M${a},${b} ` + edge(a, b, c, b) + edge(c, b, c, d) + edge(c, d, a, d) + edge(a, d, a, b) + 'Z';
  }

  function drawClouds(keys) {
    const g = $('#clouds');
    g.innerHTML = '';
    keys.forEach((k, i) => {
      const fo = document.querySelector(`[data-key="${k}"]`).parentNode;
      const x = +fo.getAttribute('x') - 8, y = +fo.getAttribute('y') - 6, w = +fo.getAttribute('width') + 16, h = +fo.getAttribute('height') + 12;
      const p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('class', 'cloud-edge'); p.setAttribute('d', scallop(x, y, w, h, 6));
      const n = document.createElementNS(SVGNS, 'text');
      n.setAttribute('class', 'cloud-n'); n.setAttribute('x', x + w - 4); n.setAttribute('y', y + 4); n.setAttribute('text-anchor', 'end');
      n.textContent = '△' + (i + 1);
      g.append(p, n);
    });
  }

  // Returns { data } or { error } — never throws on bad input.
  function parse(src) {
    let d;
    try { d = JSON.parse(src); } catch (e) { return { error: 'Not valid JSON: ' + e.message }; }
    if (!d || typeof d.text !== 'object' || Array.isArray(d.text) || d.text === null) return { error: 'JSON needs a "text" object: { "text": { "key": "..." } }.' };
    const bad = Object.keys(d.text).filter((k) => typeof d.text[k] !== 'string');
    if (bad.length) return { error: 'These values are not text: ' + bad.join(', ') };
    return { data: d };
  }

  function replace() {
    $('#err').textContent = '';
    const { data, error } = parse($('#json').value);
    if (error) { $('#err').textContent = error; return; }
    const changed = [], same = [], missing = [];
    for (const f of frames) {
      const k = f.dataset.key;
      if (!(k in data.text)) { missing.push(k); continue; }
      const next = data.text[k];
      if (next === f.textContent) { same.push(k); continue; }
      changed.push({ k, was: f.textContent, now: next });
      f.textContent = next;
    }
    const keys = new Set(frames.map((f) => f.dataset.key));
    const extra = Object.keys(data.text).filter((k) => !keys.has(k));
    drawClouds(changed.map((c) => c.k));
    const lang = data.lang ? ` (${esc(data.lang)})` : '';
    $('#report').innerHTML =
      `<p class="sum">${changed.length} changed · ${same.length} unchanged · ${missing.length} missing in JSON · ${extra.length} with no frame${lang}</p>` +
      (changed.length ? `<h4>Changed</h4><ul>${changed.map((c, i) => `<li><span class="chip acc">△${i + 1} Changed</span> <span class="k">${esc(c.k)}</span><br><span class="was">${esc(c.was)}</span><br>${esc(c.now)}</li>`).join('')}</ul>` : '<h4>Changed</h4><p class="sum">No frame text changed.</p>') +
      (missing.length ? `<h4>Missing in JSON: frame kept its old text</h4><ul>${missing.map((k) => `<li><span class="chip wait">⚠ Missing</span> <span class="k">${esc(k)}</span></li>`).join('')}</ul>` : '') +
      (extra.length ? `<h4>In JSON but no frame with this name</h4><ul>${extra.map((k) => `<li><span class="chip wait">⚠ No frame</span> <span class="k">${esc(k)}</span>: ${esc(data.text[k])}</li>`).join('')}</ul>` : '');
  }

  function reset() {
    frames.forEach((f) => { f.textContent = original[f.dataset.key]; });
    drawClouds([]);
    $('#err').textContent = '';
    $('#report').innerHTML = '<p class="sum">Artwork reset to the approved EN v1 text.</p>';
  }

  document.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', async () => {
    document.querySelectorAll('[data-src]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    try {
      const r = await fetch(b.dataset.src);
      if (!r.ok) throw new Error(r.status);
      $('#json').value = JSON.stringify(await r.json(), null, 2);
      $('#err').textContent = '';
    } catch (e) { $('#err').textContent = 'Could not load ' + b.dataset.src + '.'; }
  }));
  $('#replace').addEventListener('click', replace);
  $('#reset').addEventListener('click', reset);

  // Self-check of the parser (runs once, logs only on failure).
  console.assert(parse('{').error && parse('{"text":[]}').error && parse('{"text":{"a":1}}').error && parse('{"text":{"a":"b"}}').data, 'artwork parse() self-check failed');
})();

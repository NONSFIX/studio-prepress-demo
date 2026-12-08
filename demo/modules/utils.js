/* Studio PM shared utilities, icons, formatters, CSV and file helpers (Slice 30).
   Zero-build module loaded before app.js; attaches window.SPMUtils. */
(function (root) {
  'use strict';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const bkk = (iso) => new Date(new Date(iso).getTime() + 7 * 3600e3);
  const hhmm = (iso) => {
    const d = bkk(iso);
    return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
  };
  const dayOf = (iso) => bkk(iso).toISOString().slice(0, 10);
  const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const WAITON = { PM: 'Waiting on PM', CLIENT_VIA_PM: 'Waiting on client (via PM)', HOLD: 'On hold' };
  const LEADW = ['Same day', 'Next day', '2+ days'];
  const CATS = ['Client based reloop', 'Artwork + repro', 'Repro standard', 'Artwork standard', 'Internal correction', 'Retouching', 'Packshot', 'Clipping path', '3D', 'Other'];
  const PRINTS = ['Offset', 'Flexo', 'Gravure', 'Digital', 'Corrugated'];
  const PROGS = ['Illustrator', 'ArtPro+', 'Photoshop', 'InDesign', 'After Effects'];

  const dur = (m) => {
    const a = Math.abs(m), h = Math.floor(a / 60);
    return h ? h + 'h ' + String(a % 60).padStart(2, '0') + 'm' : (a % 60) + 'm';
  };
  const fmtDay = (d) => +d.slice(8, 10) + ' ' + MONTHS[+d.slice(5, 7) - 1];
  const cap = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
  const n0 = (n) => n.toLocaleString('en-GB');
  const pct = (a, b) => (b ? (a / b * 100).toFixed(1) + '%' : '–');
  const thb = (v) => '฿' + n0(Math.round(v));
  const med = (a) => {
    if (!a.length) return 0;
    const x = a.slice().sort((p, q) => p - q), m = x.length >> 1;
    return x.length % 2 ? x[m] : (x[m - 1] + x[m]) / 2;
  };
  const hrs = (m) => (m >= 600 ? n0(Math.round(m / 60)) + ' h' : (m / 60).toFixed(1) + ' h');
  const fmtBytes = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : (n || 0) + ' B');
  const tag = (b) => `<span class="tag" style="background:var(--t${b.tag})">${esc(b.name)}</span>`;

  const I = {
    board: '<rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="16.5" y="4" width="4" height="13" rx="1.5"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    warn: '<path d="M12 4 2.5 20h19Z"/><path d="M12 10v4M12 17v.01"/>',
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    fix: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
    send: '<path d="M4 12 20 4l-6 16-3-7Z"/>',
    check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
    up: '<path d="m6 15 6-6 6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    overview: '<rect x="3.5" y="4" width="17" height="6" rx="1.5"/><rect x="3.5" y="13" width="7.5" height="7" rx="1.5"/><rect x="13" y="13" width="7.5" height="7" rx="1.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15Z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4Z"/>',
    sheet: '<rect x="5" y="3" width="14" height="18" rx="1.5"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
    insights: '<path d="M4 19h16M7 16v-5M12 16V7M17 16v-8"/>',
  };
  const ico = (k, s = 18) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k]}</svg>`;

  const bkkIso = (dateStr, timeStr, fallbackDay) => {
    const d = (dateStr || fallbackDay).split('-').map(Number);
    const t = (timeStr || '17:00').split(':').map(Number);
    return new Date(Date.UTC(d[0], (d[1] || 1) - 1, d[2] || 1, (t[0] || 0) - 7, t[1] || 0)).toISOString();
  };

  // Pure-JS SHA-256 (FIPS 180-4) fallback for plain LAN HTTP where window.crypto.subtle is unavailable.
  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);

  function sha256Hex(bytes) {
    const len = bytes.length;
    const bitLenHi = Math.floor((len * 8) / 0x100000000);
    const bitLenLo = (len * 8) >>> 0;
    const paddedLen = (((len + 9 + 63) >> 6) << 6);
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[len] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, bitLenHi, false);
    view.setUint32(paddedLen - 4, bitLenLo, false);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    for (let off = 0; off < paddedLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + SHA_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  async function hashBrowserFile(file) {
    const buf = new Uint8Array(await file.arrayBuffer());
    let sha256;
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
      const dig = await crypto.subtle.digest('SHA-256', buf);
      sha256 = [...new Uint8Array(dig)].map((b) => b.toString(16).padStart(2, '0')).join('');
    } else {
      sha256 = sha256Hex(buf);
    }
    return { name: file.name, size: file.size, modifiedAt: new Date(file.lastModified || Date.now()).toISOString(), sha256 };
  }

  function scallop(w, h, r) {
    const edge = (x0, y0, x1, y1) => {
      const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.round(L / (2 * r)));
      let s = '';
      for (let i = 1; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n, rr = (L / n / 2).toFixed(1);
        s += `A${rr},${rr} 0 0 1 ${x.toFixed(1)},${y.toFixed(1)} `;
      }
      return s;
    };
    return `M${r},${r} ` + edge(r, r, w - r, r) + edge(w - r, r, w - r, h - r) + edge(w - r, h - r, r, h - r) + edge(r, h - r, r, r) + 'Z';
  }

  function drawClouds() {
    document.querySelectorAll('.jc.changed, .cloud').forEach((c) => {
      const w = c.clientWidth, h = c.clientHeight, svg = c.querySelector('svg.edge'), p = svg && svg.querySelector('path');
      if (!p || !w) return;
      svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
      p.setAttribute('d', scallop(w, h, c.classList.contains('jc') ? 8 : 10));
    });
  }

  const download = (name, text, type) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  const csvCell = (v) => {
    const t = String(v ?? '');
    return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
  };

  function parseCSV(text) {
    const out = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); out.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell || row.length) { row.push(cell); out.push(row); }
    return out.filter((r) => r.some((x) => x.trim()));
  }

  const monday = (d) => {
    const x = new Date(d + 'T00:00:00Z');
    x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7));
    return x.toISOString().slice(0, 10);
  };

  const addDays = (d, n) => new Date(new Date(d + 'T00:00:00Z').getTime() + n * 864e5).toISOString().slice(0, 10);

  /** The job's Wave ID from its job sheet ('' when it has none). */
  function waveOf(j) {
    if (!j) return '';
    if (j.waveId) return String(j.waveId);
    const ss = j.jobSheet && j.jobSheet.sections;
    if (!ss) return '';
    for (const s of ss) for (const r of s.rows || []) if (/^wave\s*id$/i.test(String(r[0]).trim())) { const v = String(r[1] || '').trim(); if (/^[\w-]{1,20}$/.test(v)) return v; }
    return '';
  }
  /** How a job is named on screen: job number and Wave ID (NRD000000_40000000), or the job number alone. */
  const jobCode = (j) => { const w = waveOf(j); return j.jobNumber + (w ? '_' + w : ''); };

  root.SPMUtils = {
    waveOf, jobCode,
    esc, clone, bkk, hhmm, dayOf, WD, MONTHS, WAITON, LEADW, CATS, PRINTS, PROGS,
    dur, fmtDay, cap, n0, pct, thb, med, hrs, fmtBytes, tag, I, ico, bkkIso,
    sha256Hex, hashBrowserFile, scallop, drawClouds, download, csvCell, parseCSV, monday, addDays,
  };
}(typeof globalThis !== 'undefined' ? globalThis : this));

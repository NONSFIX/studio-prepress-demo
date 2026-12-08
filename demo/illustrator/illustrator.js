/* Web mock of the Studio PM Illustrator panel (ai-plugin/panel) on the demo's showcase jobs.
   Reads each job's old artwork frames, approved text pack and the real .ai spec check (MOCK_REVIEW[job], made by
   pm/scripts/demo-review.mts, and MOCK.jobs) and walks the panel's steps: Replace text → Check specs → Finish →
   Send to Check. Pick a job with ?job=<id> or the picker. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const R = window.MOCK_REVIEW || {}, M = window.MOCK || { jobs: [] };
  const JOBS = M.jobs.filter((j) => R[j.id] && R[j.id].artwork);
  const STATUS = { POOL: ['To do', ''], IN_PROGRESS: ['In progress', ''], QC_PENDING: ['Waiting for QC', 'wait'], CORRECTION: ['Fix', 'acc'], WAITING: ['Waiting', 'wait'], QC_APPROVED: ['Ready to send', 'ok'], ON_HOLD: ['Waiting', 'wait'] };
  const CLOSE = '', OPEN0 = 0xE100; // each replaced piece sits between OPEN0+i … CLOSE until Finish
  const SKIP = '[\\uE001\\uE100-\\uE1FF]*';
  const reEsc = (c) => c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  let job, data, pack, spec, frames, todo, tc, marks, done;

  /** Where a change sits in a frame: its context around [[was]]; earlier replaces may have left marks between letters. */
  function locate(c) {
    const m = /^…?(.*)\[\[(.*)\]\](.*?)…?$/.exec(c.context || '');
    if (!m) return null;
    const pat = (s) => [...s].map(reEsc).join(SKIP);
    const after = m[3].slice(0, 10);
    const re = new RegExp('(' + pat(m[1].slice(-10)) + SKIP + ')(' + pat(c.was) + ')(' + (after ? SKIP + pat(after) : '$') + ')');
    const frame = Object.keys(frames).find((k) => re.test(frames[k]));
    return frame ? { frame, re } : null;
  }
  function applyOne(c, i) {
    const at = locate(c);
    if (!at) return false;
    frames[at.frame] = frames[at.frame].replace(at.re, (all, head, was, rest) => head + String.fromCharCode(OPEN0 + i) + c.now + CLOSE + rest);
    return true;
  }

  // ---- the artboard, drawn from the job's frames (artboard points, y down)
  function drawArt() {
    const a = data.artwork, W = a.W, H = a.H, c = a.colors || { paper: '#F4EFE6', band: '#555', ink: '#222' };
    const bars = [2, 1, 3, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2, 1, 3];
    let x = 0;
    const code = bars.map((w, i) => { const r = i % 2 ? '' : `<rect x="${x}" width="${w}" height="26"/>`; x += w + 2; return r; }).join('');
    $('art').setAttribute('viewBox', `-12 -12 ${W + 24} ${H + 24}`);
    $('art').innerHTML = `<rect width="${W}" height="${H}" fill="${c.paper}"/><rect width="${W}" height="12" fill="${c.band}"/><rect y="${H - 12}" width="${W}" height="12" fill="${c.band}"/>` +
      `<circle cx="${W * 0.8}" cy="${H * 0.45}" r="${Math.min(W, H) * 0.12}" fill="${c.band}" opacity=".55"/><circle cx="${W * 0.8 - 18}" cy="${H * 0.45 - 12}" r="${Math.min(W, H) * 0.04}" fill="#fff" opacity=".35"/>` +
      `<g transform="translate(${W - 130} ${H - 52})" fill="${c.ink}">${code}</g>` +
      a.frames.map((f) => `<foreignObject x="${f.x}" y="${f.top}" width="${f.w}" height="${Math.ceil(f.lines * f.size * 1.25 + 4)}"><div xmlns="http://www.w3.org/1999/xhtml" class="f" data-frame="${esc(f.key)}" style="font-size:${f.size}px;color:${c.ink}${f.bold ? ';font-weight:700' : ''}${f.font === 'serif' ? ';font-family:Georgia,serif' : ''}${f.squeeze ? `;transform:scaleX(${f.squeeze});transform-origin:0 0;white-space:nowrap` : ''}"></div></foreignObject>`).join('') +
      '<g id="markLayer" class="mk"></g>';
  }
  function renderFrames() {
    for (const [k, t] of Object.entries(frames)) {
      let h = '';
      for (const ch of t) {
        const code = ch.charCodeAt(0);
        if (code >= OPEN0 && code < OPEN0 + 0x100) h += tc ? '<mark class="tc" title="Was: ' + esc(pack.changes[code - OPEN0].was || '(nothing)') + '">' : '';
        else if (ch === CLOSE) h += tc ? '</mark>' : '';
        else h += esc(ch);
      }
      document.querySelector('[data-frame="' + k + '"]').innerHTML = h;
    }
    $('layers').innerHTML = '<span>Artwork</span><span>Text</span><span>Cutter</span><span>Varnish</span>' +
      (tc ? '<span class="on">Text changes</span>' : '') + (marks ? '<span class="sm">Spec check marks</span>' : '');
  }
  function step() {
    const order = ['load', 'replace', 'specs', 'finish', 'send'];
    const now = order.find((s) => !done[s]) || 'send';
    document.querySelectorAll('#steps li').forEach((li) => { li.className = done[li.dataset.s] ? 'done' : li.dataset.s === now ? 'now' : ''; });
  }
  const setStatus = (st) => { const s = STATUS[st] || [st, '']; $('jobStatus').textContent = s[0]; $('jobStatus').className = 'chip' + (s[1] ? ' ' + s[1] : ''); };

  // ---- open a job: the panel matches the open document to the job and loads its approved text
  function open(id) {
    job = JOBS.find((j) => j.id === id) || JOBS.find((j) => j.id === 'j24') || JOBS[0];
    data = R[job.id];
    pack = data.textPack || null;
    spec = (job.specChecks || []).filter((c) => c.source === 'ai').pop() || null;
    frames = Object.fromEntries(data.artwork.frames.map((f) => [f.key, f.text]));
    todo = [];
    tc = false;
    marks = false;
    done = {};
    $('jobSel').value = job.id;
    $('docName').textContent = job.jobNumber + '_' + job.jobName.replace(/\s+/g, '_') + '.ai @ 150%';
    $('jobNo').textContent = job.jobNumber;
    $('jobName').textContent = job.jobName + ' · Matched open doc';
    $('signed').textContent = 'Signed in as ' + (job.assignee ? job.assignee.name : 'Ploy') + ' (Operator)';
    setStatus(job.waiting ? 'WAITING' : job.status);
    $('sendBox').innerHTML = '';
    $('report').hidden = true;
    $('copyToast').textContent = '';
    drawArt();
    load();
    renderFrames();
    step();
    history.replaceState(null, '', '?job=' + job.id + (location.search.includes('show=') ? '&show=1' : ''));
  }

  // ---- Replace approved text (panel.js renderApproval / replaceApproved)
  function load() {
    if (!pack) {
      const ta = data.textApproval;
      const why = ta && ta.readiness && !ta.readiness.ready ? ta.readiness.reasons.join(' ') : 'QC has not approved the text yet.';
      $('apprInfo').innerHTML = '<p class="hint">Not approved yet. ' + esc(why) + '</p><p class="hint"><a href="../#compare/' + esc(job.id) + '">Open the text compare</a></p>';
      $('copyRes').innerHTML = '';
      $('apply').disabled = true;
      $('apply').textContent = 'Replace text';
      return;
    }
    const who = pack.approvedBy ? esc(pack.approvedBy.name) + ' (' + esc(pack.approvedBy.role === 'QC' ? 'QC' : pack.approvedBy.role) + ')' : '';
    const when = new Date(pack.approvedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok' });
    $('apprInfo').innerHTML = '<p class="sum">Approved text v' + pack.version + ' · ' + esc(pack.job.jobNumber) + '</p>' +
      '<p class="hint">' + who + ' · ' + esc(when) + ' · from Studio PM</p>' +
      '<ul class="srcs">' + pack.sources.map((s) => '<li title="' + esc(s.path) + '"><span class="chip ok">same</span>' + esc(s.name) +
        ' <span class="p">' + esc(s.path.split('/').slice(0, -1).join('/')) + '</span></li>').join('') +
      '<li title="' + esc(pack.file) + '"><span class="chip">file</span>' + esc(pack.file.split('/').pop()) + '</li></ul>';
    todo = pack.changes.map((c, i) => ({ c, i })).filter((x) => x.c.decision === 'accept' && locate(x.c));
    const byHand = pack.changes.filter((c) => c.decision === 'accept' && !locate(c));
    done.load = true;
    const acc = pack.counts.accept, left = pack.counts.reject + pack.counts.flag, n = todo.length;
    let out = '<p class="sum" style="margin-top:10px">' + n + ' of ' + acc + ' accepted change' + (acc === 1 ? '' : 's') + ' found in the artwork</p>';
    if (left) out += '<p class="hint">' + left + ' rejected or flagged: left alone.</p>';
    const rej = pack.changes.filter((c) => c.decision !== 'accept');
    if (rej.length) out += '<details><summary>Left alone (' + rej.length + ')</summary>' + rej.map(hk).join('') + '</details>';
    if (byHand.length) out += '<details open><summary class="warn">Do by hand (' + byHand.length + ')</summary>' + byHand.map(hk).join('') + '</details>';
    if (n) out += '<details open><summary>Changes to make (' + n + ')</summary>' + todo.map((x) => hk(x.c)).join('') + '</details>';
    $('copyRes').innerHTML = out;
    $('apply').disabled = !n;
    $('apply').textContent = n ? 'Replace ' + n + ' change' + (n === 1 ? '' : 's') : 'Replace text';
  }
  function hk(c) {
    const m = /^(…?)(.*)\[\[(.*)\]\](.*)$/.exec(c.context || '') || ['', '', '', c.was, ''];
    return '<div class="hk1"><b>' + esc(c.field) + '</b>' + (c.lang ? ' ' + esc(c.lang) : '') +
      (c.note ? ' <span class="chip wait" title="' + esc(c.note) + '">' + esc(c.decision) + '</span>' : '') +
      '<div class="ctx">' + esc(m[1] + m[2]) + '<del' + (c.was ? '' : ' class="empty"') + '>' + esc(c.was) + '</del><ins' + (c.now ? '' : ' class="empty"') + '>' + esc(c.now) + '</ins>' + esc(m[4]) + '</div>' +
      (c.note ? '<p class="hint">' + esc(c.by) + ': ' + esc(c.note) + '</p>' : '') + '</div>';
  }
  $('apply').addEventListener('click', () => {
    if (!todo.length) return;
    $('apply').disabled = true;
    $('apply').textContent = 'Replacing…';
    setTimeout(() => {
      let n = 0;
      todo.forEach((x) => { if (applyOne(x.c, x.i)) n++; });
      tc = true;
      todo = [];
      renderFrames();
      $('copyRes').innerHTML = '<p class="sum" style="margin-top:10px">' + n + ' change' + (n === 1 ? '' : 's') + ' replaced · magenta marks on the “Text changes” layer</p>' +
        '<p class="hint">Log saved: ' + esc(pack.file.replace(/\.json$/, '_applied.json').split('/').pop()) + '</p>' +
        '<p class="hint">Check the marks, then Finish to remove them before Send to Check.</p>';
      $('apply').textContent = 'Replace text';
      done.replace = true;
      step();
    }, 450);
  });
  $('finish').addEventListener('click', () => {
    const had = tc || marks;
    tc = false;
    marks = false;
    $('markLayer').innerHTML = '';
    renderFrames();
    $('copyToast').textContent = had ? 'Removed the review marks (“Text changes” layer). Save the .ai, then Send to Check.' : 'No review marks in this document.';
    const sm = $('specMarks');
    if (had && sm) sm.textContent = 'Marks removed.';
    if (had) { done.finish = true; step(); }
  });

  // ---- Check specs (panel.js drawSpecMarks)
  $('specs').addEventListener('click', () => {
    const r = $('report');
    r.hidden = false;
    if (!spec) { r.innerHTML = '<h2>Spec check</h2><p class="hint">Not run on this job in the demo yet: the job is still waiting for an operator.</p>'; return; }
    r.innerHTML = '<p class="hint">Checking active .ai document…</p>';
    setTimeout(() => {
      const rows = spec.rows, bad = rows.filter((x) => x.status !== 'pass'), okRows = rows.filter((x) => x.status === 'pass');
      const s = spec.summary;
      const row = (x) => '<li><span class="chip ' + (x.status === 'fail' ? 'fail' : x.status === 'warn' ? 'wait' : 'ok') + '">' + x.status + '</span><span>' + esc(x.label) +
        ' <span class="hint">' + esc(x.actual || '') + '</span></span>' + (x.status !== 'pass' ? '<span class="d">' + esc(x.detail) + '</span>' : '') + '</li>';
      bad.sort((a, b) => (a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1));
      const brief = job.jobSheet && job.jobSheet.briefing ? job.jobSheet.briefing.split('\n').slice(1).join(' ') : '';
      r.innerHTML = '<h2>Spec check</h2><p class="hint mono">' + esc(spec.fileName) + '</p>' +
        '<p class="sum">' + s.fail + ' fail · ' + s.warn + ' warn · ' + s.pass + ' pass</p>' +
        (brief ? '<p class="hint">Rules from the job sheet: ' + esc(brief) + '</p>' : '') +
        '<ul class="rows">' + bad.map(row).join('') + '</ul>' +
        '<details><summary>Pass (' + okRows.length + ')</summary><ul class="rows">' + okRows.map(row).join('') + '</ul></details>' +
        '<p class="hint" id="specMarks"></p>';
      drawMarks(rows);
      done.specs = true;
      step();
    }, 500);
  });
  function drawMarks(rows) {
    const H = data.artwork.H, list = [];
    rows.forEach((r) => { if (r.status !== 'pass') (r.marks || []).forEach((m) => list.push({ b: m.b, status: m.status || r.status, note: m.note })); });
    $('markLayer').innerHTML = list.map((m) => {
      const [x1, y1, x2, y2] = m.b, x = Math.min(x1, x2), y = H - Math.max(y1, y2), w = Math.max(Math.abs(x2 - x1), 4), h = Math.max(Math.abs(y1 - y2), 4);
      const ty = y > 12 ? y - 2.5 : y + h + 7;
      return '<g class="' + (m.status === 'fail' ? 'fail' : 'warn') + '"><rect x="' + (x - 2) + '" y="' + (y - 2) + '" width="' + (w + 4) + '" height="' + (h + 4) + '"/>' +
        '<text x="' + x + '" y="' + ty + '">' + esc(m.note || '') + '</text></g>';
    }).join('');
    marks = !!list.length;
    renderFrames();
    const nf = list.filter((m) => m.status === 'fail').length, nw = list.length - nf;
    const noBox = rows.filter((r) => r.status === 'fail' && !(r.marks && r.marks.length)).map((r) => r.label);
    $('specMarks').innerHTML = (list.length ? 'Boxes on the “Spec check marks” layer: ' + nf + ' on sublayer “Fail” (red), ' + nw +
      ' on “Warn” (orange). Hide either in the Layers panel. It does not print; remove it before Send to Check.' : '') +
      (noBox.length ? ' <b>Fail with no box</b> (not one place on the artwork): ' + esc(noBox.join(', ')) + '.' : '') +
      (list.length ? ' <button type="button" id="specMarksOff" class="btn s">Remove marks</button>' : '');
  }
  document.addEventListener('click', (e) => {
    if (!e.target || e.target.id !== 'specMarksOff') return;
    $('markLayer').innerHTML = '';
    marks = false;
    renderFrames();
    $('specMarks').textContent = 'Marks removed.';
  });

  // ---- Send to Check (files hashed, then confirmed)
  $('send').addEventListener('click', () => {
    if (done.send) return;
    const base = job.jobNumber + '_' + job.jobName.replace(/\s+/g, '_');
    // a stand-in fingerprint: the real panel sends the files' SHA-256
    const h = (s) => { let x = 2166136261; for (const ch of s) x = Math.imul(x ^ ch.charCodeAt(0), 16777619) >>> 0; return x.toString(16).padStart(8, '0'); };
    const warn = tc || marks ? '<p class="warn">Review or spec marks are still in the document: Finish first, or they go to QC too.</p>' : '';
    $('sendBox').innerHTML = '<p class="hint">Hashing active .ai and PDF…</p>';
    setTimeout(() => {
      $('sendBox').innerHTML = warn + '<p class="sum" style="margin-top:10px">Files sent to check</p><ul class="sent">' +
        ['.ai', '.pdf'].map((ext) => '<li><span>' + esc(base + ext) + '</span><span class="h">SHA-256 ' + h(base + ext) + '…</span></li>').join('') + '</ul>' +
        '<div class="acts"><button class="btn s p" type="button" id="sendGo">Confirm Send to Check</button></div>';
    }, 450);
  });
  document.addEventListener('click', (e) => {
    if (!e.target || e.target.id !== 'sendGo') return;
    $('sendBox').innerHTML = '<p class="okmsg">Sent to Check. QC sees ' + esc(job.jobNumber) + ' in Waiting for QC, with the files and their SHA-256.</p>';
    setStatus('QC_PENDING');
    done.send = true;
    step();
  });

  $('jobSel').innerHTML = JOBS.map((j) => `<option value="${esc(j.id)}">${esc(j.jobNumber)} · ${esc(j.jobName)} · ${esc((STATUS[j.waiting ? 'WAITING' : j.status] || [j.status])[0])}</option>`).join('');
  $('jobSel').addEventListener('change', (e) => open(e.target.value));
  const q = new URLSearchParams(location.search);
  open(q.get('job'));
  // ?show=1 plays Replace text and Check specs (the portfolio's screenshot of this page)
  if (q.get('show')) setTimeout(() => { $('apply').click(); setTimeout(() => $('specs').click(), 700); }, 200);
})();

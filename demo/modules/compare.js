/* Studio PM text compare page (slice 52): #compare/<job id>.
   The old PDF's words (live text or OCR) beside the new approved copy (F8), one row per piece of copy, grouped by
   field and language, with a crop of the old PDF on rows read by OCR. Anyone signed in accepts, rejects or flags
   each change; QC or a Manager then approves the text, which is saved to the job folder (Z_INFORMATION/07_Text) and
   the Illustrator panel applies the accepted changes from it. Calls go through POST /api/jobs/<id>/review.
   Zero-build module loaded before app.js; attaches window.SPMCompare. */
(function (root) {
  'use strict';

  function createCompare(ctx) {
    const U = root.SPMUtils;
    const { esc, hhmm, dayOf, fmtDay, ico } = U;
    // only: null = on while changes are open; unfold: blocks showing their unchanged lines; showB: unchanged blocks shown;
    // pdf: per-piece crop overrides (true = open, false = closed); cur: the change the bar and the keys act on; order: every change key in page order
    const C = { jobId: null, data: null, err: null, busy: false, saving: false, hide: false, note: null, pdf: {}, only: null, unfold: {}, showB: {}, cur: null, focusCur: false, order: [] };

    const LEVEL = { sure: ['Sure', 'ok'], likely: ['Likely', 'acc'], maybe: ['Check', 'wait'] };
    const CALL = { accept: 'Accepted', reject: 'Rejected', flag: 'Flagged' };
    const ROLE = { OPERATOR: 'Operator', QC: 'QC', MANAGER: 'Manager' };
    const base = (id) => '/api/jobs/' + encodeURIComponent(id);
    const q = (s) => '"' + String(s).replace(/\s+/g, ' ').trim() + '"';
    const edit = (c) => (!c.now ? 'remove ' + q(c.was) : !c.was ? 'add ' + q(c.now) : q(c.was) + ' → ' + q(c.now));
    const fieldOf = (x) => x.field + (x.lang ? ' (' + x.lang + ')' : '');

    // ---- each change said in words, the characters shown large (a lone full stop is easy to miss) ----
    const MARK = { '.': 'full stop', ',': 'comma', ':': 'colon', ';': 'semicolon', '-': 'hyphen', '\u2013': 'en dash', '\u2014': 'em dash',
      '(': 'opening bracket', ')': 'closing bracket', '[': 'opening bracket', ']': 'closing bracket', '%': 'per cent sign', '*': 'asterisk',
      '/': 'slash', "'": 'apostrophe', '\u2019': 'apostrophe', '"': 'quote mark', '!': 'exclamation mark', '?': 'question mark', '&': 'ampersand', '+': 'plus sign' };
    const markName = (s) => { const t = String(s).trim(); return MARK[t] || (t.length === 1 ? q(t) : null); };
    const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const big = (s, tag) => `<${tag} class="cmp-big">${esc(String(s).trim() || '\u2423')}</${tag}>`;
    function said(c) {
      const was = String(c.was || '').trim(), now = String(c.now || '').trim();
      if (c.kind === 'punctuation' || (!/[\p{L}\p{N}]/u.test(was + now) && (was + now).length <= 3)) {
        const a = markName(was), b = markName(now);
        if (!now && a) return { words: cap1(a) + ' removed', marks: big(was, 'del') };
        if (!was && b) return { words: cap1(b) + ' added', marks: big(now, 'ins') };
        if (a && b) return { words: cap1(a) + ' becomes ' + b, marks: big(was, 'del') + ' ' + big(now, 'ins') };
      }
      if (c.kind === 'case') return { words: 'Capitals change', marks: `<del>${esc(was)}</del> → <ins>${esc(now)}</ins>` };
      if (c.kind === 'year') return { words: 'Year changes', marks: big(was, 'del') + ' → ' + big(now, 'ins') };
      if (c.kind === 'number') return { words: 'Number changes', marks: big(was, 'del') + ' → ' + big(now, 'ins') };
      if (!now) return { words: 'Words removed', marks: `<del>${esc(was)}</del>` };
      if (!was) return { words: 'Words added', marks: `<ins>${esc(now)}</ins>` };
      return { words: 'Words change', marks: `<del>${esc(was)}</del> → <ins>${esc(now)}</ins>` };
    }
    /** The change as plain words, for labels and announcements. */
    const plain = (c) => { const w = said(c).words; return /^(Words|Capitals|Year|Number)/.test(w) ? w + ': ' + edit(c) : w; };

    // ---- word-level difference between the old and the new words, for marking both sides ----
    const tokens = (s) => String(s).match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) || [];
    function diff(a, b) {
      const A = tokens(a), B = tokens(b), n = A.length, m = B.length;
      if (n * m > 400000) return { old: [[0, a]], now: [[0, b]] }; // very long: no marks rather than a slow page
      const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
      for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
      const old = [], now = [], push = (arr, k, t) => { const last = arr[arr.length - 1]; if (last && last[0] === k) last[1] += t; else arr.push([k, t]); };
      let i = 0, j = 0;
      while (i < n || j < m) {
        if (i < n && j < m && A[i] === B[j]) { push(old, 0, A[i]); push(now, 0, B[j]); i++; j++; }
        else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) push(now, 1, B[j++]);
        else push(old, 1, A[i++]);
      }
      return { old, now };
    }
    const marked = (parts, tag) => parts.map(([k, t]) => (k && t.trim() ? `<${tag}>${esc(t)}</${tag}>` : esc(t))).join('');

    // ---- crop of the old PDF where a piece was read ----
    function crop(d, p, big) {
      const ck = d.check, size = ck.pageSizes && ck.pageSizes[p.page - 1];
      if (!size || !ck.images || p.page > ck.images) {
        return `<div class="cmp-crop cmp-crop-err" role="status">Page ${p.page} image not saved — run the old-PDF compare again in Files &amp; History to see the PDF crop.</div>`;
      }
      // readable scale (artwork text is small: about 2.6 px a point), a window centred on the piece; a piece taller
      // than the window shows its top
      const W = big ? 560 : 400, H = big ? 300 : 180, M = 8;
      const k = Math.max(1, Math.min(4, 2.6, H / Math.max(1, p.box[1] - p.box[3] + 2 * M)));
      const cx = (p.box[0] + p.box[2]) / 2;
      const w = Math.min(size.width, W / k), h = Math.min(size.height, Math.min(H / k, p.box[1] - p.box[3] + 2 * M));
      const l = Math.max(0, Math.min(size.width - w, cx - w / 2));
      const top = Math.max(0, Math.min(size.height - h, size.height - p.box[1] - M));
      const url = ctx.oldPdfPage ? ctx.oldPdfPage(d.jobId, p.page) : base(d.jobId) + '/old-pdf/page/' + p.page + '?v=' + encodeURIComponent(ck.at);
      return `<div class="cmp-crop" style="width:${Math.round(w * k)}px;height:${Math.round(h * k)}px" data-crop-page="${p.page}">` +
        `<img class="cmp-crop-img" src="${url}" alt="The old PDF where this was read, page ${p.page}" loading="lazy" style="width:${Math.round(size.width * k)}px;left:${-Math.round(l * k)}px;top:${-Math.round(top * k)}px">` +
        `<i class="cmp-hit" aria-hidden="true" style="left:${Math.round((p.box[0] - l) * k) - 3}px;top:${Math.round((size.height - p.box[1] - top) * k) - 3}px;width:${Math.round((p.box[2] - p.box[0]) * k) + 6}px;height:${Math.round((p.box[1] - p.box[3]) * k) + 6}px"></i>` +
        `<span class="cmp-crop-msg" hidden>Page ${p.page} image could not be loaded — run the old-PDF compare again in Files &amp; History.</span></div>`;
    }

    function load(jobId) {
      C.busy = true;
      // the approved text (slice 66) loads beside the compare; if it cannot be read the compare still shows
      const appr = ctx.RV.req('GET', base(jobId) + '/text-approval').then((a) => a, (e) => ({ error: e.message }));
      return Promise.all([ctx.RV.req('GET', base(jobId) + '/compare'), appr])
        .then(([d, a]) => { if (C.jobId === jobId) { C.data = d; C.appr = a; C.err = null; } }, (e) => { if (C.jobId === jobId) C.err = e.message; })
        .then(() => { C.busy = false; if (C.jobId === jobId) paint(); });
    }

    // ---- approved text (slice 66): QC or a Manager approves; the file goes to the job folder for the Illustrator panel ----
    const SRC = { same: ['ok', 'Unchanged'], changed: ['acc', 'Changed'], missing: ['acc', 'Missing'], unchecked: ['wait', 'Not checked'] };
    function approvalPanel() {
      const a = C.appr;
      if (!a) return '';
      if (a.error) return `<section class="panel cmp-appr"><p class="muted rv-note">Approved text: could not be read (${esc(a.error)}).</p></section>`;
      const r = a.readiness, p = a.approval;
      const changed = (a.sources || []).filter((s) => s.status === 'changed' || s.status === 'missing');
      const redo = p && (a.stale || changed.length);
      const btn = a.canApprove && (!p || redo)
        ? `<button class="btn s p" type="button" data-cmp="approve"${r.ready && !C.approving ? '' : ' disabled'}>${C.approving ? 'Approving…' : p ? `Approve again (v${p.version + 1})` : 'Approve text'}</button>` : '';
      let head, body = '';
      if (!p) {
        head = `<b>Not approved yet</b>` + (r.ready ? (a.canApprove ? '' : ' · waiting for QC to approve') : ` · ${esc(r.reasons.join(' '))}`);
      } else {
        const by = esc(p.approvedBy.name) + ' (' + esc(ROLE[p.approvedBy.role] || p.approvedBy.role) + ')';
        head = `<b>Approved text v${p.version}</b> · ${by} · ${fmtDay(dayOf(p.approvedAt))} ${hhmm(p.approvedAt)} · ${p.counts.accept} accepted, ${p.counts.reject} rejected${p.counts.flag ? `, ${p.counts.flag} flagged` : ''}`;
        if (a.stale) body += `<p class="cmp-appr-warn">${esc(a.stale)}</p>`;
        if (changed.length) body += `<p class="cmp-appr-warn">Source file ${changed.map((s) => esc(s.name)).join(', ')} changed since v${p.version}: the panel will not replace until it is approved again.</p>`;
        // one line when every source is unchanged; the list opens by itself when one is not
        const srcs = a.sources || [], allSame = srcs.every((s) => s.status === 'same');
        const sumLine = `${srcs.length} source file${srcs.length === 1 ? '' : 's'} · ${allSame ? 'all unchanged' : srcs.filter((s) => s.status !== 'same').length + ' not unchanged'} · saved as <span class="mono">${esc(p.file.split('/').pop())}</span>`;
        body += `<details class="cmp-srcs"${allSame ? '' : ' open'}><summary class="muted">${sumLine}</summary><ul class="cmp-src">` +
          srcs.map((s) => `<li title="${esc(s.path)}"><span class="chip ${SRC[s.status][0]}">${SRC[s.status][1]}</span> ${esc(s.name)}${s.from === 'backup' ? ' <span class="muted">(saved to 05_Backup_Link)</span>' : ''}</li>`).join('') +
          `<li class="muted">Folder: <span class="mono">${esc(p.file.split('/').slice(0, -1).join('/'))}</span></li></ul></details>`;
      }
      // static demo: the next step happens in Illustrator; the panel mock replays it on this job
      const next = p && !ctx.API ? `<a class="btn s" href="illustrator/?job=${encodeURIComponent(C.data ? C.data.jobId : '')}">Replace in Illustrator ↗</a>` : '';
      return `<section class="panel cmp-appr"><div class="cmp-appr-head"><p>${head}</p>${btn}${next}</div>${body}</section>`;
    }
    function approve() {
      const d = C.data;
      if (C.approving) return;
      C.approving = true;
      paint();
      return ctx.RV.req('POST', base(d.jobId) + '/text-approval', {})
        .then((a) => { C.approving = false; C.appr = a; ctx.toast(`Approved text v${a.approval.version} saved to the job folder.`); paint(); if (ctx.reload) ctx.reload(); })
        .catch((e) => { C.approving = false; ctx.toast('Approve text: ' + esc(e.message)); load(d.jobId); });
    }

    function post(body) {
      const d = C.data;
      C.saving = true;
      const bar = ctx.view && ctx.view.querySelector('.cmp-bar');
      if (bar) { bar.setAttribute('aria-busy', 'true'); const st = bar.querySelector('.cmp-saving'); if (st) st.hidden = false; }
      return ctx.RV.req('POST', base(d.jobId) + '/review', body)
        .then(() => { C.saving = false; return load(d.jobId); })
        .then(() => ctx.reload && ctx.reload())
        .catch((e) => { C.saving = false; ctx.toast('Text compare: ' + esc(e.message)); load(d.jobId); });
    }

    const STAGE_LBL = { op: 'Operator', qc: 'QC' };
    const stageOfChange = (d, c) => (c.stages && (c.stages.op || c.stages.qc) ? c.stages : (c.decision ? { [c.decision.role === 'OPERATOR' ? 'op' : 'qc']: c.decision } : {}));
    const myStageOf = (d) => (d && d.myStage) || ((d && d.me && d.me.stage) || (d && d.me && d.me.role === 'OPERATOR' ? 'op' : 'qc'));
    const myCallOf = (d, c) => {
      if (Object.prototype.hasOwnProperty.call(c, 'myDecision')) return c.myDecision || null;
      return stageOfChange(d, c)[myStageOf(d)] || null;
    };
    function stagePills(d, c) {
      const st = stageOfChange(d, c), mine = myStageOf(d), out = [];
      ['op', 'qc'].forEach((sk) => {
        const dec = st[sk];
        if (!dec) return;
        const who = sk === 'qc' && dec.role === 'MANAGER' ? 'Manager' : STAGE_LBL[sk];
        const cls = `rv-st rv-st-${dec.decision}${sk !== mine ? ' rv-st-other' : ''}`;
        out.push(`<span class="${cls}"><b>${esc(who)}</b> ${esc(CALL[dec.decision])} by ${esc(dec.by)} · ${fmtDay(dayOf(dec.at))} ${hhmm(dec.at)}${dec.note ? ' — ' + esc(dec.note) : ''}</span>`);
      });
      if (st.op && st.qc && st.op.decision !== st.qc.decision) out.push('<span class="chip bad">Different calls</span>');
      return out.length ? `<div class="rv-stages">${out.join('')}</div>` : '';
    }

    const isSuggested = (c, myStage) => (root.QCReadiness && root.QCReadiness.isSuggestedChange
      ? root.QCReadiness.isSuggestedChange(c, myStage)
      : Boolean(c && c.level === 'sure' && !c.small && !c.ocr && !(myStage === 'qc' && c.stages && c.stages.op && c.stages.op.decision && c.stages.op.decision !== 'accept')));

    function changeRow(d, c) {
      const myStage = myStageOf(d);
      const myDec = myCallOf(d, c);
      const myCall = myDec && myDec.decision;
      const effCall = c.decision && c.decision.decision;
      const suggested = !myCall && isSuggested(c, myStage);
      const lv = c.small ? ['OCR misread?', ''] : LEVEL[c.level] || [c.level, ''];
      const sd = said(c);
      const editing = C.note && C.note.key === c.key;
      const btn = (k, label) => `<button class="btn s rv-${k}${suggested && k === 'accept' ? ' rv-suggested' : ''}" type="button" data-cmp="call" data-key="${esc(c.key)}" data-call="${k}" aria-pressed="${myCall === k}">${label}</button>`;
      const stagesHtml = stagePills(d, c);
      const sugChip = suggested ? ' <span class="chip cmp-sug" title="Live-text sure match — confirm individually or with Confirm suggested">Suggested: Accept</span>' : '';
      return `<li class="cmp-c${myCall ? ' rv-is-' + myCall : effCall ? ' rv-is-' + effCall : ''}${suggested ? ' is-sug' : ''}${C.cur === c.key ? ' is-cur' : ''}" data-ckey="${esc(c.key)}" tabindex="-1">` +
        `<div class="cmp-c-main"><p class="cmp-said"><b class="cmp-words">${esc(sd.words)}</b> <span class="cmp-edit">${sd.marks}</span> <span class="chip cmp-lv"${c.small ? ' title="Read by OCR and only one or two characters differ: most likely a misread, not a copy change"' : ` title="How sure the match is: ${esc(c.level)}"`}>${lv[0]}</span>${sugChip}</p>` +
        stagesHtml +
        (editing ? `<div class="rvf-note"><input class="field" id="cmpNoteIn" maxlength="500" placeholder="${C.note.call === 'reject' ? 'Why is it wrong? (optional)' : 'What to check? (optional)'}"><button class="btn s p" type="button" data-cmp="save">${C.note.call === 'reject' ? 'Reject' : 'Flag'}</button><button class="btn s" type="button" data-cmp="cancel">Cancel</button></div>` : '') +
        `</div><div class="rvf-acts" role="group" aria-label="Your ${STAGE_LBL[myStage]} call on ${esc(fieldOf(c) + ': ' + plain(c))}">${btn('accept', 'Accept')}${btn('reject', 'Reject')}${btn('flag', 'Flag')}</div></li>`;
    }

    /**
     * One block of the old PDF, all its text, as aligned lines: each piece of the new copy beside the old words it
     * matched (with its calls under it), and old text no copy matched on the left alone.
     */
    function blockRow(d, b, bi, byPiece, only) {
      const pieces = d.check.pieces, rows = [];
      let hasChg = false;
      b.parts.forEach((x) => {
        if (x.piece === undefined) {
          if (!x.text.trim()) return;
          const last = rows[rows.length - 1];
          // only punctuation or a few characters between two pieces: keep it on the line before
          if (last && last.gap === undefined && x.text.trim().length <= 2) { last.tail = (last.tail || '') + x.text; return; }
          rows.push({ gap: x.text });
          return;
        }
        const p = pieces[x.piece];
        if (!x.text || !p) return;
        rows.push({ piece: x.piece, text: x.text });
      });
      // "only text with changes": a run of two or more unchanged lines folds into one line that opens the block
      const fold = only && !C.unfold[bi];
      const isChg = (r) => r.gap === undefined && (byPiece[r.piece] || []).length > 0;
      const canFold = only && rows.some((r, idx) => !isChg(r) && idx + 1 < rows.length && !isChg(rows[idx + 1]));
      const out = [];
      for (let i = 0; i < rows.length;) {
        if (fold && !isChg(rows[i])) {
          let j = i;
          while (j < rows.length && !isChg(rows[j])) j++;
          if (j - i >= 2) { out.push({ folded: j - i }); i = j; continue; }
        }
        out.push(rows[i++]);
      }
      const refoldBtn = only && C.unfold[bi] && canFold ? `<button class="cmp-fold" type="button" data-cmp="refold" data-b="${bi}">− Hide unchanged lines</button>` : '';
      const html = refoldBtn + out.map((r) => {
        if (r.folded) return `<button class="cmp-fold" type="button" data-cmp="unfold" data-b="${bi}">… ${r.folded} lines unchanged</button>`;
        if (r.gap !== undefined) {
          return `<div class="cmp-line"><p class="cmp-t cmp-old"><span class="cmp-oldonly" title="In the old PDF, not matched by any piece of the new copy">${esc(r.gap.trim())}</span></p><p class="cmp-t cmp-new"><span class="muted cmp-none">not in the new copy</span></p></div>`;
        }
        const p = pieces[r.piece], list = byPiece[r.piece] || [];
        const df = p.same ? null : diff(r.text, p.now);
        const shown = C.hide ? list.filter((c) => !myCallOf(d, c)) : list;
        if (list.length) hasChg = true;
        const pdfPref = Object.prototype.hasOwnProperty.call(C.pdf, r.piece) ? C.pdf[r.piece] : !!p.ocr;
        const showCrop = !!(list.length && pdfPref);
        const canShowPdf = !!(list.length && (p.ocr || d.check.images));
        const pdfBtn = canShowPdf ? `<button class="btn s ghost" type="button" data-cmp="pdf" data-i="${r.piece}" data-def="${p.ocr ? '1' : '0'}" aria-expanded="${showCrop}">${ico(showCrop ? 'x' : 'search', 13)}${showCrop ? 'Hide the PDF' : 'See in PDF'}</button>` : '';
        return `<div class="cmp-line${list.length ? ' has-chg' : ''}">` +
          `<p class="cmp-t cmp-old">${df ? marked(df.old, 'del') : esc(r.text)}${r.tail ? esc(r.tail) : ''}</p>` +
          `<p class="cmp-t cmp-new">${df ? marked(df.now, 'ins') : esc(p.now)}<span class="cmp-fld" title="Field in the new copy">${esc(fieldOf(p))}</span></p>` +
          (showCrop || pdfBtn ? `<div class="cmp-crops">${showCrop ? crop(d, p) : ''}${pdfBtn}</div>` : '') +
          (shown.length ? `<ul class="cmp-cl">${shown.map((c) => changeRow(d, c)).join('')}</ul>` : '') + `</div>`;
      }).join('');
      return `<article class="cmp-blk${hasChg ? ' has-chg' : ''}" id="cmp-b${bi}">${b.ocr ? '<span class="chip wait cmp-ocr" title="Read by OCR: compare with the crop">OCR</span>' : ''}${html}</article>`;
    }

    function paint() {
      const view = ctx.view, d = C.data;
      if (!view || location.hash !== '#compare/' + C.jobId) return;
      const back = `<a class="btn s" href="#job/${esc(C.jobId)}">← Back to the job</a>`;
      if (C.err) { view.innerHTML = `<div class="cmp">${back}<section class="panel"><p class="empty"><b>Could not load the text compare:</b> ${esc(C.err)}</p></section></div>`; return; }
      if (!d) { view.innerHTML = `<div class="cmp">${back}<section class="panel"><p class="empty">Loading the text compare…</p></section></div>`; return; }
      const job = (ctx.getState && ctx.getState().jobs || []).find((x) => x.id === C.jobId);
      const head = `<header class="cmp-head">${back}<div><h2 class="h2"><span class="mono">${esc(job ? U.jobCode(job) : d.jobNumber)}</span> Text compare</h2><p class="muted cmp-name">${esc(d.jobName)}</p></div></header>`;
      const ck = d.check;
      if (!ck) {
        if (d.autoCompare && d.autoCompare.running) {
          view.innerHTML = `<div class="cmp">${head}<section class="panel"><p class="empty"><b>Comparing old PDF${d.autoCompare.fileName ? ' ' + esc(d.autoCompare.fileName) : ''} automatically…</b><br>Outlined artwork takes ~1 minute with OCR. This page will update as soon as it finishes.</p></section></div>`;
          if (!C.pollTimer) {
            C.pollTimer = setTimeout(() => { C.pollTimer = null; if (C.jobId === d.jobId && location.hash === '#compare/' + C.jobId && !C.busy) load(C.jobId); }, 4000);
          }
          return;
        }
        view.innerHTML = `<div class="cmp">${head}<section class="panel"><p class="empty">No old-PDF compare on this job yet. Open the job → Files &amp; History → <b>Changes from the old job PDF</b>, pick the ref's PDF; the compare then shows here.${d.copies.length ? '' : ' Add the approved copy (F8) first.'}</p></section></div>`;
        return;
      }
      if (C.pollTimer) { clearTimeout(C.pollTimer); C.pollTimer = null; }
      const myStage = myStageOf(d), otherStage = myStage === 'op' ? 'qc' : 'op';
      const n = d.myCounts || d.counts, otherN = d.stageCounts && d.stageCounts[otherStage];
      const changes = ck.changes, pieces = ck.pieces || [], blocks = ck.textBlocks || [];
      const byPiece = {};
      changes.forEach((c) => { if (typeof c.piece === 'number' && pieces[c.piece]) (byPiece[c.piece] = byPiece[c.piece] || []).push(c); });
      const sure = changes.filter((c) => !myCallOf(d, c) && isSuggested(c, myStage));
      const sureOcr = changes.filter((c) => !myCallOf(d, c) && c.level === 'sure' && !c.small && c.ocr);
      C.sureKeys = sure.map((c) => c.key);
      const only = C.only === null ? n.open > 0 : C.only;

      // every change in page order: what Next / Previous and the keys walk through
      const order = [], seen = {};
      const add = (c) => { if (!seen[c.key]) { seen[c.key] = 1; order.push(c); } };
      if (blocks.length) blocks.forEach((b) => b.parts.forEach((x) => { if (x.piece !== undefined && x.text) (byPiece[x.piece] || []).forEach(add); }));
      changes.forEach(add);
      C.order = order;
      if (!C.cur || !seen[C.cur]) { const first = order.find((c) => !myCallOf(d, c)) || order[0]; C.cur = first ? first.key : null; }

      let body;
      if (!blocks.length) {
        // a compare from before the full text was kept: the changes alone
        const list = C.hide ? changes.filter((c) => !myCallOf(d, c)) : changes;
        body = `<section class="panel"><p class="muted rv-note">This compare was run before the whole text was kept: run it again (Files &amp; History → Changes from the old job PDF) to see the old and new text side by side.</p><ul class="cmp-cl">` +
          list.map((c) => `${c.context ? `<li class="cmp-ctx muted"><b>${esc(fieldOf(c))}</b> · ${esc(c.context).replace(/\[\[/g, '<mark>').replace(/\]\]/g, '</mark>')}</li>` : ''}${changeRow(d, c)}`).join('') + `</ul></section>`;
      } else {
        let page = 0, rows = '', run = [];
        // blocks with no change, one after another: one line that shows them
        const flush = () => {
          if (run.length) rows += `<button class="cmp-fold cmp-fold-b" type="button" data-cmp="unfoldb" data-bs="${run.join(',')}">… ${run.length} block${run.length === 1 ? '' : 's'} with no change</button>`;
          run = [];
        };
        blocks.forEach((b, bi) => {
          const hasChg = b.parts.some((x) => x.piece !== undefined && byPiece[x.piece]);
          if (b.page !== page) {
            flush();
            page = b.page;
            rows += `<div class="cmp-page">Page ${page}</div>`;
          }
          if (only && !hasChg && !C.showB[bi]) { run.push(bi); return; }
          flush();
          rows += blockRow(d, b, bi, byPiece, only);
        });
        flush();
        body = `<section class="panel cmp-full"><div class="cmp-cols"><span>Old PDF</span><span>New copy (F8)</span></div>${rows || '<p class="empty">No changes.</p>'}</section>`;
      }
      const nf = ck.notFound || [];
      const nfHtml = nf.length ? `<section class="panel cmp-full"><h3 class="h3">New copy not found in the old PDF <span class="mono">${nf.length}</span></h3><p class="muted rv-note">New copy, or text the old PDF does not have in readable form (nutrition rows, outlined text).</p>` +
        `<article class="cmp-blk">` + nf.map((x) => `<div class="cmp-line"><p class="cmp-t cmp-old"><span class="muted cmp-none">not in the old PDF</span></p><p class="cmp-t cmp-new"><ins>${esc(x.text)}</ins><span class="cmp-fld">${esc(fieldOf(x))}</span></p></div>`).join('') + `</article>` + `</section>` : '';

      const myRoleLbl = STAGE_LBL[myStage], otherRoleLbl = STAGE_LBL[otherStage];
      const otherLine = otherN && (otherN.accept || otherN.reject || otherN.flag)
        ? `<span class="muted">${esc(otherRoleLbl)}: ${otherN.accept} accepted · ${otherN.reject} rejected · ${otherN.flag} flagged · ${otherN.open} open</span>`
        : '';
      const sum = `<section class="panel cmp-sum">` +
        `<div class="rv-stage-bar"><p class="rv-sum" style="margin:0"><span class="chip">${esc(myRoleLbl)} calls</span> <b>${n.open}</b> to decide · ${n.accept} accepted · ${n.reject} rejected · ${n.flag} flagged <span class="muted">of ${n.total} changes</span>` +
        (sure.length ? ` <button class="btn s p" type="button" data-cmp="allsure" title="Confirm every suggested live-text 'sure' change for ${esc(myRoleLbl)}; each is logged individually">Confirm ${sure.length} suggested</button>` : '') +
        (!sure.length && sureOcr.length ? ` <span class="muted">(${sureOcr.length} OCR 'sure' — verify crop before accepting)</span>` : '') +
        `</p>${otherLine}</div>` +
        `<p class="muted rv-note">Old PDF <b>${esc(ck.fileName)}</b>${ck.from === 'ref' ? ' (ref)' : ''}${ck.ocr ? ', read by OCR: check each change against the crop, a misread letter looks like a change' : ''} · compared ${fmtDay(dayOf(ck.at))} ${hhmm(ck.at)} by ${esc(ck.by)} with ${esc(d.copies.join(', ') || 'the approved copy')}.</p>` +
        `<p class="muted rv-note cmp-legend">All the text, block by block as in the old PDF. <del>Struck</del>: going away · <ins>marked</ins>: new · <span class="cmp-oldonly">dotted</span>: in the old PDF but in no piece of the new copy. Operator and QC calls are stored separately so neither overwrites the other; every call is logged with who made it.</p>` +
        `<label class="rv-hide"><input type="checkbox" data-cmponly${only ? ' checked' : ''}> Only text with changes</label> <label class="rv-hide"><input type="checkbox" data-cmphide${C.hide ? ' checked' : ''}> Hide my decided</label></section>`;

      const open = order.filter((c) => !myCallOf(d, c)), ci = order.findIndex((c) => c.key === C.cur);
      const bar = `<div class="cmp-bar" role="toolbar" aria-label="Decide the changes (${esc(myRoleLbl)})"${C.saving ? ' aria-busy="true"' : ''}>` +
        `<p class="cmp-bar-n">${open.length ? `<b>${open.length}</b> to decide (${esc(myRoleLbl)})` : `<b>All decided (${esc(myRoleLbl)})</b>`}${ci >= 0 ? ` <span class="muted">· change ${ci + 1} of ${order.length}</span>` : ''}<span class="cmp-saving muted"${C.saving ? '' : ' hidden'}> · Saving…</span></p>` +
        (sure.length ? `<button class="btn s p" type="button" data-cmp="allsure">Confirm ${sure.length} suggested</button>` : '') +
        `<button class="btn s" type="button" data-cmp="prev"${open.length ? '' : ' disabled'} aria-keyshortcuts="K">${ico('up', 13)}Previous open</button>` +
        `<button class="btn s" type="button" data-cmp="next"${open.length ? '' : ' disabled'} aria-keyshortcuts="J">${ico('down', 13)}Next open</button>` +
        `<p class="cmp-keys muted" aria-hidden="true"><kbd>J</kbd> <kbd>K</kbd> next, previous · <kbd>A</kbd> accept · <kbd>R</kbd> reject · <kbd>F</kbd> flag · <kbd>U</kbd> take back</p></div>`;

      const y = view.querySelector('.cmp')?.scrollTop || 0;
      view.innerHTML = `<div class="cmp">${head}${approvalPanel()}${sum}${bar}${body}${nfHtml}</div>`;
      const box = view.querySelector('.cmp');
      box.scrollTop = y;
      const barEl = box.querySelector('.cmp-bar');
      if (barEl) box.style.setProperty('--cmp-bar-h', barEl.offsetHeight + 'px');
      if (C.note) { const inp = view.querySelector('#cmpNoteIn'); if (inp) inp.focus(); }
      else if (C.focusCur) showCur();
      C.focusCur = false;
    }

    // ---- the current change: Next / Previous, keys, and where focus goes after a call ----
    const curEl = () => C.cur && ctx.view.querySelector(`.cmp-c[data-ckey="${CSS.escape(C.cur)}"]`);
    function showCur() {
      const el = curEl();
      if (!el) return;
      // already in full view (below the bar): stay put; otherwise bring it to the middle, with its line above it
      const box = ctx.view.querySelector('.cmp'), r = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      const barH = parseFloat(getComputedStyle(box).getPropertyValue('--cmp-bar-h')) || 0;
      if (r.top < b.top + barH + 40 || r.bottom > b.bottom - 8) el.scrollIntoView({ block: 'center' });
      el.focus({ preventScroll: true });
    }
    function setCur(key) {
      C.cur = key;
      ctx.view.querySelectorAll('.cmp-c.is-cur').forEach((x) => x.classList.remove('is-cur'));
      const el = curEl();
      if (el) el.classList.add('is-cur');
      const i = C.order.findIndex((c) => c.key === key), n = ctx.view.querySelector('.cmp-bar-n .muted');
      if (n && i >= 0) n.textContent = '· change ' + (i + 1) + ' of ' + C.order.length;
    }
    /** The next (or previous) open change after `from`, going round; the change itself when it is the only one. */
    function nextOpen(from, step) {
      const o = C.order, n = o.length;
      if (!n) return null;
      const i = Math.max(-1, o.findIndex((c) => c.key === from));
      for (let k = 1; k <= n; k++) {
        const c = o[(((i + step * k) % n) + n) % n];
        if (!myCallOf(C.data, c) && c.key !== from) return c.key;
      }
      return null;
    }
    function go(step) {
      const key = nextOpen(C.cur, step);
      if (!key) return say('No other change to decide.');
      // a change inside a hidden block or folded run: show it first
      if (!curElFor(key)) { C.cur = key; C.focusCur = true; openFor(key); return paint(); }
      setCur(key);
      showCur();
    }
    const curElFor = (key) => ctx.view.querySelector(`.cmp-c[data-ckey="${CSS.escape(key)}"]`);
    function openFor(key) {
      const c = C.order.find((x) => x.key === key), blocks = (C.data.check.textBlocks || []);
      if (!c) return;
      if (C.hide && myCallOf(C.data, c)) C.hide = false;
      blocks.forEach((b, bi) => { if (b.parts.some((x) => x.piece === c.piece)) C.showB[bi] = true; });
    }

    // one live region outside the view, so repainting the page does not cut an announcement short
    function say(msg) {
      let el = document.getElementById('cmpLive');
      if (!el) { el = document.createElement('p'); el.id = 'cmpLive'; el.className = 'sr-only'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
      el.textContent = '';
      setTimeout(() => { el.textContent = msg; }, 30);
    }

    /** Make a call on a change, then move to the next open one. */
    function decide(key, call, note) {
      const c = C.order.find((x) => x.key === key);
      if (!c) return;
      const next = call ? nextOpen(key, 1) : key;
      C.note = null;
      C.cur = next || key;
      C.focusCur = true;
      const open = C.order.filter((x) => !myCallOf(C.data, x) && x.key !== key).length + (call ? 0 : 1);
      say((call ? CALL[call] : 'Taken back') + ': ' + fieldOf(c) + ', ' + plain(c) + '. ' + (open ? open + ' to decide.' : 'All changes decided.'));
      return post(call ? { key, decision: call, note: note || '' } : { key, decision: null });
    }

    function render(jobId) {
      if (C.jobId !== jobId) { C.jobId = jobId; C.data = null; C.appr = null; C.err = null; C.note = null; C.pdf = {}; C.only = null; C.unfold = {}; C.showB = {}; C.cur = null; }
      paint();
      if (!C.busy) load(jobId);
    }

    /** A call from a button or a key: Accept goes at once; Reject and Flag ask for a note first; the same call again takes it back. */
    function callOn(c, call) {
      const myDec = myCallOf(C.data, c);
      if (myDec && myDec.decision === call) return decide(c.key, null);
      if (call === 'accept') return decide(c.key, 'accept');
      C.note = { key: c.key, call };
      return paint();
    }

    function bind() {
      ctx.view.addEventListener('click', (e) => {
        const a = e.target.closest('[data-cmp]');
        if (!a || !C.data || location.hash !== '#compare/' + C.jobId) return;
        const act = a.dataset.cmp, d = C.data;
        if (act === 'call') {
          const c = d.check.changes.find((x) => x.key === a.dataset.key);
          if (!c) return;
          C.cur = c.key;
          return callOn(c, a.dataset.call);
        }
        if (act === 'save' && C.note) { const n = C.note, inp = ctx.view.querySelector('#cmpNoteIn'); return decide(n.key, n.call, inp ? inp.value : ''); }
        if (act === 'cancel') { C.cur = C.note ? C.note.key : C.cur; C.note = null; C.focusCur = true; return paint(); }
        if (act === 'pdf') {
          const id = a.dataset.i;
          const cur = Object.prototype.hasOwnProperty.call(C.pdf, id) ? C.pdf[id] : a.dataset.def === '1';
          C.pdf[id] = !cur;
          return paint();
        }
        if (act === 'next') return go(1);
        if (act === 'prev') return go(-1);
        if (act === 'unfold') { C.unfold[a.dataset.b] = true; return paint(); }
        if (act === 'refold') { delete C.unfold[a.dataset.b]; return paint(); }
        if (act === 'unfoldb') { a.dataset.bs.split(',').forEach((bi) => { C.showB[bi] = true; }); return paint(); }
        if (act === 'approve') return approve();
        if (act === 'allsure' && C.sureKeys && C.sureKeys.length) return post({ keys: C.sureKeys, decision: 'accept' });
      });
      // Catch missing/broken crop images (img error doesn't bubble, so listen in capture phase)
      ctx.view.addEventListener('error', (e) => {
        const img = e.target;
        if (!img || !img.classList || !img.classList.contains('cmp-crop-img')) return;
        const wrap = img.closest('.cmp-crop');
        if (!wrap) return;
        wrap.classList.add('cmp-crop-err');
        wrap.removeAttribute('style');
        img.hidden = true;
        const hit = wrap.querySelector('.cmp-hit'); if (hit) hit.hidden = true;
        const msg = wrap.querySelector('.cmp-crop-msg'); if (msg) msg.hidden = false;
      }, true);
      // keys on the page: J / K walk the open changes, A R F decide the current one, U takes its call back
      document.addEventListener('keydown', (e) => {
        if (!C.data || location.hash !== '#compare/' + C.jobId || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        const k = e.key.toLowerCase();
        if (k === 'j' || k === 'k') { e.preventDefault(); return go(k === 'j' ? 1 : -1); }
        const c = C.order.find((x) => x.key === C.cur);
        if (!c) return;
        if (k === 'a' || k === 'r' || k === 'f') { e.preventDefault(); return callOn(c, { a: 'accept', r: 'reject', f: 'flag' }[k]); }
        if (k === 'u' && myCallOf(C.data, c)) { e.preventDefault(); return decide(c.key, null); }
      });
      ctx.view.addEventListener('focusin', (e) => {
        const li = e.target.closest && e.target.closest('.cmp-c[data-ckey]');
        if (li && li.dataset.ckey !== C.cur) setCur(li.dataset.ckey);
      });
      ctx.view.addEventListener('change', (e) => {
        if (e.target.matches('[data-cmphide]') && location.hash === '#compare/' + C.jobId) { C.hide = e.target.checked; paint(); }
        if (e.target.matches('[data-cmponly]') && location.hash === '#compare/' + C.jobId) { C.only = e.target.checked; paint(); }
      });
      ctx.view.addEventListener('keydown', (e) => {
        if (e.target.id === 'cmpNoteIn' && e.key === 'Enter') { e.preventDefault(); const b = ctx.view.querySelector('[data-cmp="save"]'); if (b) b.click(); }
        if (e.target.id === 'cmpNoteIn' && e.key === 'Escape') { C.note = null; C.focusCur = true; paint(); }
      });
    }

    return { render, bind, refresh: () => { if (C.jobId && !C.busy) load(C.jobId); } };
  }

  root.SPMCompare = { createCompare };
})(window);

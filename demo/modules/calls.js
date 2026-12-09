/* Studio PM Cross-Job "My Calls" Inbox (#calls, Slice 75 / P1-9).
   Zero-build module loaded before app.js; attaches window.SPMCalls. */
(function (root) {
  'use strict';

  function createCalls(ctx) {
    const U = root.SPMUtils;
    const { esc, hhmm, dayOf, fmtDay, tag, ico, jobCode } = U;

    const LEVEL = {
      fail: ['Fail', 'bad'], sure: ['Sure', 'ok'], warn: ['Warn', 'acc'], likely: ['Likely', 'acc'],
      maybe: ['Check', 'wait'], info: ['Read', ''], past: ['Past', 'wait'],
    };
    const STAGE_LBL = { op: 'Operator', qc: 'QC' };
    const CALL_WORD = { accept: 'Accepted', reject: 'Rejected', flag: 'Flagged' };

    const K = { data: null, err: null, busy: false, filter: 'all', cur: null, note: null, rows: [], userId: null };

    function fetchInbox(silent) {
      if (!ctx.API) return Promise.resolve(null);
      const ME = ctx.getMe();
      K.busy = true;
      K.userId = ME.id;
      return ctx.API.req('GET', '/api/calls')
        .then((d) => {
          K.data = d;
          K.err = null;
          const S = ctx.getState();
          S.callsCount = d && d.counts ? d.counts.total : 0;
          return d;
        }, (err) => {
          if (!silent) K.err = err.message;
          return null;
        })
        .then((d) => {
          K.busy = false;
          if (!silent && location.hash === '#calls') paint();
          else if (ctx.renderTabsOnly) ctx.renderTabsOnly();
          return d;
        });
    }

    function postDecision(jobId, body, okMsg) {
      return ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(jobId) + '/review', body)
        .then(() => {
          const S = ctx.getState();
          if (S.reviews) delete S.reviews[jobId];
          if (okMsg) ctx.toast(okMsg);
          return Promise.all([ctx.reload(), fetchInbox(false)]);
        })
        .then(() => { if (location.hash === '#calls') paint(); })
        .catch((err) => ctx.toast('<b>Call not saved.</b> ' + esc(err.message)));
    }

    function otherStagePill(f, myStage) {
      const other = myStage === 'op' ? 'qc' : 'op';
      const dec = f.stages && f.stages[other];
      if (!dec) return '';
      const who = other === 'qc' && dec.role === 'MANAGER' ? 'Manager' : STAGE_LBL[other];
      return `<span class="rv-st rv-st-${dec.decision} rv-st-other"><b>${esc(who)}</b> ${esc(CALL_WORD[dec.decision] || dec.decision)} by ${esc(dec.by)}${dec.note ? ' — ' + esc(dec.note) : ''}</span>`;
    }

    function paint() {
      const view = ctx.view;
      if (!view || location.hash !== '#calls') return;
      if (!ctx.API) {
        view.innerHTML = '<div class="calls"><section class="panel"><p class="empty">My Calls inbox is available in server mode.</p></section></div>';
        return;
      }
      if (K.err) {
        view.innerHTML = `<div class="calls"><section class="panel"><p class="empty"><b>Could not load My Calls:</b> ${esc(K.err)}</p></section></div>`;
        return;
      }
      const d = K.data;
      if (!d) {
        view.innerHTML = '<div class="calls"><section class="panel"><p class="empty">Gathering every open call across live jobs…</p></section></div>';
        return;
      }

      const myStage = d.me.stage;
      const roleLbl = d.me.role === 'MANAGER' ? 'Manager' : STAGE_LBL[myStage];
      const c = d.counts;
      const flt = K.filter;
      const fBtn = (id, label, count) =>
        `<button class="choice" type="button" data-cflt="${id}" aria-pressed="${flt === id}">${label} <span class="mono">${count}</span></button>`;

      const header = `<header class="calls-head">` +
        `<div><h1 class="h2" style="margin:0">My calls <span class="chip">${esc(roleLbl)} · ${esc(d.me.name)}</span></h1>` +
        `<p class="muted" style="margin:4px 0 0;font-size:13px">Everything waiting for your call across live jobs, ordered by urgency and deadline.</p></div>` +
        `<div class="calls-acts"><button class="btn s" type="button" data-cact="refresh"${K.busy ? ' disabled' : ''}>${K.busy ? 'Refreshing…' : 'Refresh'}</button><a class="btn s" href="#board">Board →</a></div>` +
        `</header>` +
        `<div class="calls-bar"><div class="choices" role="group" aria-label="Filter calls">` +
        fBtn('all', 'All', c.total) +
        fBtn('changes', 'Copy changes', c.changes) +
        fBtn('findings', 'Findings', c.findings) +
        (d.me.role !== 'OPERATOR' ? fBtn('approvals', 'QC approvals', c.approvals) : '') +
        `</div><span class="calls-keys muted"><kbd>J</kbd> <kbd>K</kbd> next / prev · <kbd>A</kbd> accept · <kbd>R</kbd> reject · <kbd>F</kbd> flag</span></div>`;

      const flatRows = [];
      const cards = d.jobs.map((jb) => {
        const showChg = flt === 'all' || flt === 'changes';
        const showFnd = flt === 'all' || flt === 'findings';
        const showApp = flt === 'all' || flt === 'approvals';
        const chgs = showChg ? jb.changes : [];
        const fnds = showFnd ? jb.findings : [];
        const hasApp = showApp && (jb.needsApproval || jb.needsEscalation);
        if (!chgs.length && !fnds.length && !hasApp) return '';

        const liveJ = ctx.job(jb.jobId);
        const slaChip = liveJ ? ctx.leftHtml(liveJ) : `<span class="mono muted">${fmtDay(dayOf(jb.deadlineAt))} ${hhmm(jb.deadlineAt)}</span>`;
        const code = liveJ ? jobCode(liveJ) : (jb.waveId || jb.jobNumber);

        const jobBtns = [];
        if (jb.suggestedKeys.length && showChg) {
          jobBtns.push(`<button class="btn s p" type="button" data-cact="confirm-sug" data-jid="${esc(jb.jobId)}">Confirm ${jb.suggestedKeys.length} suggested</button>`);
        }
        if (jb.changes.length) {
          jobBtns.push(`<a class="btn s" href="#compare/${esc(jb.jobId)}">Text compare (${jb.changes.length})</a>`);
        }
        if (jb.needsApproval && !jb.filesVerified && jb.hasFolder) {
          jobBtns.push(`<button class="btn s" type="button" data-cact="verfolder" data-jid="${esc(jb.jobId)}">Verify from folder</button>`);
        }
        if (jb.needsApproval) {
          const clean = !jb.filesChanged && !jb.changes.length && !jb.findings.some((f) => f.level === 'fail');
          jobBtns.push(`<button class="btn s${clean ? ' p' : ''}" type="button" data-cact="approve" data-jid="${esc(jb.jobId)}">${ico('check', 13)}Approve</button>`);
          jobBtns.push(`<button class="btn s" type="button" data-cact="fix" data-jid="${esc(jb.jobId)}">Request fix</button>`);
        }
        if (jb.needsEscalation) {
          jobBtns.push(`<button class="btn s p" type="button" data-cact="mgrapprove" data-jid="${esc(jb.jobId)}">Manager approve…</button>`);
        }

        const renderRow = (f, isChange) => {
          const rid = `${jb.jobId}|${f.key}`;
          flatRows.push({ rid, jobId: jb.jobId, key: f.key, title: f.title, isChange });
          const lv = LEVEL[f.level] || [f.level, ''];
          const isCur = K.cur === rid;
          const editing = K.note && K.note.rid === rid;
          const sugChip = f.suggested ? ' <span class="chip cmp-sug">Suggested: Accept</span>' : '';
          const otherHtml = otherStagePill(f, myStage);
          const acceptLbl = f.group === 'past' ? 'Checked' : (f.group === 'checks' || f.group === 'in') ? 'Done' : 'Accept';
          const rejectLbl = f.group === 'past' ? 'Not relevant' : (f.group === 'checks' || f.group === 'in') ? 'Ignore' : 'Reject';
          return `<div class="rvf call-row${isCur ? ' is-cur' : ''}" data-callrid="${esc(rid)}" tabindex="-1">` +
            `<div class="rvf-main"><div class="rvf-t"><span class="chip ${lv[1]}">${lv[0]}</span>` +
            (isChange ? ' <span class="chip">Copy</span>' : '') +
            (f.ocr ? ' <span class="chip wait">OCR</span>' : '') +
            sugChip +
            ` <span class="rvf-title">${esc(f.title)}</span></div>` +
            (f.context ? `<div class="rvf-ctx">${esc(f.context).replace(/\[\[/g, '<mark>').replace(/\]\]/g, '</mark>')}</div>` : '') +
            `<div class="rvf-src muted">${esc(f.source)}</div>` +
            (otherHtml ? `<div class="rv-stages">${otherHtml}</div>` : '') +
            (editing ? `<div class="rvf-note"><input class="field" id="callNoteIn" maxlength="500" placeholder="${K.note.call === 'reject' ? 'Why reject / ignore? (optional)' : 'What to flag? (optional)'}"><button class="btn s p" type="button" data-cact="notesave">${K.note.call === 'reject' ? rejectLbl : 'Flag'}</button><button class="btn s" type="button" data-cact="notecancel">Cancel</button></div>` : '') +
            `</div><div class="rvf-acts">` +
            `<button class="btn s rv-accept${f.suggested ? ' rv-suggested' : ''}" type="button" data-cact="call" data-jid="${esc(jb.jobId)}" data-key="${esc(f.key)}" data-call="accept">${acceptLbl}</button>` +
            `<button class="btn s rv-reject" type="button" data-cact="call" data-jid="${esc(jb.jobId)}" data-key="${esc(f.key)}" data-call="reject">${rejectLbl}</button>` +
            `<button class="btn s rv-flag" type="button" data-cact="call" data-jid="${esc(jb.jobId)}" data-key="${esc(f.key)}" data-call="flag">Flag</button>` +
            `</div></div>`;
        };

        const rowsHtml = chgs.map((f) => renderRow(f, true)).join('') + fnds.map((f) => renderRow(f, false)).join('');
        const appNote = hasApp && !rowsHtml
          ? `<p class="muted" style="margin:4px 0 0;font-size:12.5px">${jb.needsEscalation ? 'Round 3 escalation — Manager decision required.' : jb.filesChanged ? '⚠ Files changed after Send to Check — inspect QC & Proofs before deciding.' : jb.filesVerified ? '✓ All checks & review calls complete — ready for QC approval.' : 'Waiting for QC verification & approval.'}</p>`
          : '';

        return `<section class="panel call-job">` +
          `<div class="call-job-hdr"><div class="call-job-meta">` +
          `<a class="code mono call-job-link" href="#job/${esc(jb.jobId)}">${esc(code)}</a>` +
          `<b>${esc(jb.jobName)}</b>${tag(jb.brand)}` +
          (jb.urgency === 'URGENT' ? '<span class="chip acc">Urgent</span>' : '') +
          (jb.needsEscalation ? '<span class="chip bad">Escalated R3</span>' : jb.needsApproval ? '<span class="chip wait">In Check</span>' : '') +
          slaChip +
          (jb.assignee ? `<span class="muted">${esc(jb.assignee.name)}</span>` : '') +
          `</div><div class="call-job-acts">${jobBtns.join('')}</div></div>` +
          `${rowsHtml}${appNote}</section>`;
      }).filter(Boolean).join('');

      K.rows = flatRows;
      if (!K.cur || !flatRows.some((r) => r.rid === K.cur)) {
        K.cur = flatRows.length ? flatRows[0].rid : null;
      }

      const empty = `<section class="panel"><p class="empty"><b>All caught up.</b> No open calls waiting for ${esc(roleLbl)} across live jobs. <a href="#board">Back to Board</a></p></section>`;
      const y = view.querySelector('.calls')?.scrollTop || 0;
      view.innerHTML = `<div class="calls">${header}${cards || empty}</div>`;
      const wrap = view.querySelector('.calls');
      if (wrap && y) wrap.scrollTop = y;
      if (K.note) { const inp = view.querySelector('#callNoteIn'); if (inp) inp.focus(); }
      else if (K.cur) {
        const el = view.querySelector(`.call-row[data-callrid="${CSS.escape(K.cur)}"]`);
        if (el) el.classList.add('is-cur');
      }
    }

    function step(delta) {
      if (!K.rows.length) return;
      const idx = K.rows.findIndex((r) => r.rid === K.cur);
      const next = K.rows[(((idx < 0 ? 0 : idx) + delta) % K.rows.length + K.rows.length) % K.rows.length];
      K.cur = next.rid;
      ctx.view.querySelectorAll('.call-row.is-cur').forEach((el) => el.classList.remove('is-cur'));
      const el = ctx.view.querySelector(`.call-row[data-callrid="${CSS.escape(K.cur)}"]`);
      if (el) { el.classList.add('is-cur'); el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); }
    }

    function triggerRow(row, call) {
      if (!row) return;
      if (call === 'accept') {
        K.note = null;
        return postDecision(row.jobId, { key: row.key, decision: 'accept' }, `✓ Accepted: ${esc(row.title.slice(0, 80))}`);
      }
      K.note = { rid: row.rid, jobId: row.jobId, key: row.key, title: row.title, call };
      paint();
    }

    function bind() {
      ctx.view.addEventListener('click', (e) => {
        if (location.hash !== '#calls') return;
        const f = e.target.closest('[data-cflt]');
        if (f) { K.filter = f.dataset.cflt; K.note = null; paint(); return; }
        const a = e.target.closest('[data-cact]');
        if (!a) return;
        const act = a.dataset.cact, jid = a.dataset.jid;
        if (act === 'refresh') { fetchInbox(false); return; }
        if (act === 'call') {
          const row = K.rows.find((r) => r.jobId === jid && r.key === a.dataset.key);
          if (row) { K.cur = row.rid; triggerRow(row, a.dataset.call); }
          return;
        }
        if (act === 'notesave' && K.note) {
          const n = K.note, inp = ctx.view.querySelector('#callNoteIn');
          K.note = null;
          return postDecision(n.jobId, { key: n.key, decision: n.call, note: inp ? inp.value : '' }, `${n.call === 'reject' ? 'Rejected' : 'Flagged'}: ${esc(n.title.slice(0, 80))}`);
        }
        if (act === 'notecancel') { K.note = null; paint(); return; }
        if (act === 'confirm-sug' && K.data) {
          const jb = K.data.jobs.find((x) => x.jobId === jid);
          if (!jb || !jb.suggestedKeys.length) return;
          return postDecision(jid, { keys: jb.suggestedKeys, decision: 'accept' }, `✓ Confirmed ${jb.suggestedKeys.length} suggested changes on ${esc(jb.jobNumber)}`);
        }
        if (act === 'verfolder') {
          ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(jid) + '/verify-files', { fromFolder: true })
            .then((r) => {
              ctx.toast(r.verify.ok ? '✓ ' + esc(r.verify.detail) : '⚠ ' + esc(r.verify.detail));
              return Promise.all([ctx.reload(), fetchInbox(false)]);
            })
            .then(() => paint())
            .catch((err) => ctx.toast('<b>Verify failed.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'approve') {
          const j = ctx.job(jid);
          if (!j) return;
          ctx.jobAct(j, 'approve')
            .then(() => {
              ctx.toast(`${esc(j.jobNumber)} approved.`);
              return Promise.all([ctx.reload(), fetchInbox(false)]);
            })
            .then(() => paint())
            .catch((err) => ctx.toast('<b>Not approved.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'fix' || act === 'mgrapprove') {
          const j = ctx.job(jid);
          if (j) ctx.openFlow(j, act);
        }
      });

      ctx.view.addEventListener('keydown', (e) => {
        if (location.hash !== '#calls') return;
        if (e.target.id === 'callNoteIn' && e.key === 'Enter') { e.preventDefault(); const b = ctx.view.querySelector('[data-cact="notesave"]'); if (b) b.click(); }
        if (e.target.id === 'callNoteIn' && e.key === 'Escape') { K.note = null; paint(); }
      });

      document.addEventListener('keydown', (e) => {
        if (location.hash !== '#calls' || e.metaKey || e.ctrlKey || e.altKey) return;
        if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
        if (ctx.drawerRoot && ctx.drawerRoot.firstChild) return;
        const k = e.key.toLowerCase();
        if (k === 'j') { e.preventDefault(); return step(1); }
        if (k === 'k') { e.preventDefault(); return step(-1); }
        const row = K.rows.find((r) => r.rid === K.cur);
        if (!row) return;
        if (k === 'a' || k === 'r' || k === 'f') {
          e.preventDefault();
          triggerRow(row, { a: 'accept', r: 'reject', f: 'flag' }[k]);
        }
      });
    }

    function render() {
      paint();
      if (!K.busy) fetchInbox(false);
    }

    return { render, bind, refresh: (silent) => fetchInbox(!!silent) };
  }

  root.SPMCalls = { createCalls };
})(window);

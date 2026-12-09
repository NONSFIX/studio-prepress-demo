/* Studio PM Full-Page Job Workspace (#job/:id) + Overlay Modals & Drafts module (Slice 33).
   Zero-build module loaded before app.js; attaches window.SPMDrawer. */
(function (root) {
  'use strict';

  function createDrawer(ctx) {
    const U = root.SPMUtils;
    const { esc, clone, bkk, hhmm, dayOf, fmtDay, cap, dur, thb, fmtBytes, tag, ico, bkkIso, hashBrowserFile, download, CATS, PRINTS, PROGS, WAITON, LEADW, WD, jobCode } = U;
    const M = ctx.M, A = ctx.A, O = ctx.O;

    function lidShot() {
      return `<svg viewBox="0 0 340 190" role="img" aria-label="Screenshot from QC: lid artwork with two areas marked">
        <rect width="340" height="190" fill="#2B1F18"/><rect x="18" y="16" width="304" height="158" rx="6" fill="#4A2E1F"/>
        <path d="M18 22a6 6 0 0 1 6-6h110l-34 158H24a6 6 0 0 1-6-6Z" fill="#B98F3E"/><path d="M134 16 100 174" stroke="#3A2416" stroke-width="2"/>
        <ellipse cx="214" cy="84" rx="58" ry="26" fill="#F1E6D2"/><ellipse cx="214" cy="84" rx="46" ry="17" fill="#4A2E1F"/>
        <rect x="168" y="128" width="96" height="7" rx="3" fill="#D9C7A8"/><rect x="186" y="142" width="60" height="5" rx="2.5" fill="#BFA982"/>
        <rect x="94" y="10" width="54" height="90" rx="3" fill="none" stroke="#F07F55" stroke-width="2" stroke-dasharray="5 3"/>
        <rect x="150" y="52" width="128" height="64" rx="3" fill="none" stroke="#F07F55" stroke-width="2" stroke-dasharray="5 3"/>
        <circle cx="94" cy="10" r="9" fill="#F07F55"/><text x="94" y="14.5" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-size="12" font-weight="600" fill="#1A0F0A">1</text>
        <circle cx="278" cy="52" r="9" fill="#F07F55"/><text x="278" y="56.5" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" font-size="12" font-weight="600" fill="#1A0F0A">2</text>
      </svg>`;
    }

    const PAST_ORIGIN_RANK = { ref: 0, item: 1, brand: 2 };
    const PAST_ORIGIN_META = {
      ref: { label: 'Ref job', cls: 'acc' },
      item: { label: 'Same item', cls: 'wait' },
      brand: { label: 'Brand', cls: '' },
    };

    function itemCodesOf(j) {
      const out = new Set();
      const mat = j && j.jobSheet && j.jobSheet.materialNo;
      if (mat) out.add(String(mat).trim().toUpperCase());
      for (const m of String((j && j.jobName) || '').match(/\b\d{6,9}\b/g) || []) out.add(m);
      return [...out];
    }

    function localPastChecklist(j) {
      const S = ctx.getState();
      const jobs = S.jobs || [];
      const parent = j.parentJob && jobs.find((x) => (j.parentJob.id && x.id === j.parentJob.id) || x.jobNumber === j.parentJob.jobNumber);
      const codes = new Set(itemCodesOf(j));
      const seenId = new Set();
      const raw = [];
      const pushQc = (srcJob, why, origin) => {
        for (const r of srcJob.qcHistory || []) {
          if (r.result !== 'fix') continue;
          const id = `${srcJob.jobNumber}|${r.at}`;
          if (seenId.has(id)) continue;
          seenId.add(id);
          raw.push({
            key: `local:qc:${id}`,
            title: `${r.types && r.types.length ? r.types.join(', ') : 'Fix'}${r.note ? `: ${r.note.slice(0, 140)}` : ''}`,
            source: `QC on ${srcJob.jobNumber} (${why})`,
            detail: `${srcJob.jobName}${r.round ? ` · round ${r.round}` : ''} · ${r.by}`,
            origin,
            at: r.at || '',
          });
        }
      };
      if (parent) {
        pushQc(parent, 'ref job', 'ref');
        for (const c of parent.changes || []) {
          raw.push({
            key: `local:refch:${c.at}|${c.summary}`,
            title: c.summary,
            source: `Client change on ref ${parent.jobNumber}`,
            detail: c.detail || '',
            origin: 'ref',
            at: c.at || '',
          });
        }
        for (const f of parent.files || []) {
          if (f.kind !== 'client corrections') continue;
          raw.push({
            key: `local:refcorr:${f.name}`,
            title: `The client sent corrections on the ref: ${f.name}`,
            source: `Client corrections on ref ${parent.jobNumber}`,
            detail: 'Check the same points on this job.',
            origin: 'ref',
            at: f.at || '',
          });
        }
      }
      const rest = jobs.filter((x) => x.id !== j.id && (!parent || x.id !== parent.id));
      if (codes.size) {
        for (const x of rest) if (itemCodesOf(x).some((c) => codes.has(c))) pushQc(x, 'same item code', 'item');
      }
      const lastFixAt = (x) => (x.qcHistory || []).filter((r) => r.result === 'fix').reduce((m, r) => (r.at > m ? r.at : m), '');
      const brandJobs = rest
        .filter((x) => x.brand && j.brand && x.brand.id === j.brand.id && (x.qcHistory || []).some((r) => r.result === 'fix'))
        .sort((a, b) => lastFixAt(b).localeCompare(lastFixAt(a)))
        .slice(0, 5);
      for (const x of brandJobs) pushQc(x, 'same brand', 'brand');
      let brandN = 0;
      for (const f of S.brandFixes || []) {
        if (!j.brand || f.brand !== j.brand.id || f.job === j.jobNumber || brandN >= 5) continue;
        if (seenId.has(`${f.job}|${f.at}`)) continue;
        brandN++;
        raw.push({
          key: `local:brand:${f.job}|${f.at}|${f.type}`,
          title: `${f.type}: ${String(f.note || '').slice(0, 140)}`,
          source: `Brand fix on ${f.job}`,
          detail: `${j.brand.name} · ${f.by}`,
          origin: 'brand',
          at: f.at || '',
        });
      }
      raw.sort((a, b) => (PAST_ORIGIN_RANK[a.origin] ?? 9) - (PAST_ORIGIN_RANK[b.origin] ?? 9) || (b.at || '').localeCompare(a.at || ''));
      const seenTitle = new Set();
      const out = [];
      const decs = j.reviewDecisions || {};
      for (const it of raw) {
        const norm = it.title.trim().toLowerCase().replace(/\s+/g, ' ');
        if (seenTitle.has(norm)) continue;
        seenTitle.add(norm);
        const dec = decs[it.key];
        out.push({ ...it, checked: !!(dec && dec.decision === 'accept'), decision: dec });
        if (out.length >= 6) break;
      }
      return out;
    }

    function pastItemsFor(j) {
      const S = ctx.getState();
      const rvc = S.reviews && S.reviews[j.id];
      if (ctx.hasReview(j) && rvc && rvc.data && Array.isArray(rvc.data.pastChecklist)) return rvc.data.pastChecklist;
      if (ctx.hasReview(j) && rvc && rvc.busy) return [];
      return localPastChecklist(j);
    }

    function checksFor(j) {
      const ev = root.QCReadiness && root.QCReadiness.computeCoreEvidence ? root.QCReadiness.computeCoreEvidence(j) : {};
      const past = pastItemsFor(j).map((it) => ({
        id: it.key,
        pastKey: it.key,
        group: 'past',
        t: it.title,
        s: it.source,
        origin: it.origin || 'brand',
        checkedInReview: it.opChecked !== undefined ? !!it.opChecked : !!it.checked,
        decision: it.decision || null,
        stages: it.stages || null,
      }));
      return [
        { id: 'core:0', group: 'core', t: 'Text matches latest legend', s: 'All pack languages', evidence: ev['core:0'] || null },
        { id: 'core:1', group: 'core', t: 'Barcodes scan & match job sheet', s: '', evidence: ev['core:1'] || null },
        { id: 'core:2', group: 'core', t: 'Current cutter version', s: '', evidence: ev['core:2'] || null },
        ...past,
      ];
    }

    const tickedCheck = (it, x) => (
      Object.prototype.hasOwnProperty.call(x.ticks, it.id)
        ? !!x.ticks[it.id]
        : (it.group === 'core' ? !!(it.evidence && it.evidence.autoTick) : !!it.checkedInReview)
    );
    const tickedPastKeys = (j, x) => checksFor(j).filter((it) => it.pastKey && tickedCheck(it, x)).map((it) => it.pastKey);
    const parsedChecklistFor = (j, x) => {
      if (x && x.checklistReport) return x.checklistReport;
      const sc = j && j.folderScan && j.folderScan.qcChecklist;
      return sc && sc.status !== 'blank' ? sc : null;
    };
    const effectiveCheckFilesFor = (j, x) => {
      const ff = (j && j.folderScan && j.folderScan.folderFiles) || {};
      const ai = (x && x.cfAi) || ff.ai || null;
      const pdf = (x && x.cfPdf) || ff.pdf || null;
      return { ai, pdf, fromFolderAi: !!(ai && !(x && x.cfAi)), fromFolderPdf: !!(pdf && !(x && x.cfPdf)) };
    };
    function sendBlockersFor(j) {
      const S = ctx.getState(), x = S.fx || {};
      const rvBusy = !!(ctx.hasReview(j) && S.reviews && S.reviews[j.id] && S.reviews[j.id].busy && !S.reviews[j.id].data);
      const items = checksFor(j);
      const qcc = ctx.API ? parsedChecklistFor(j, x) : null;
      const blankScan = ctx.API && !qcc && j.folderScan && j.folderScan.qcChecklist && j.folderScan.qcChecklist.status === 'blank' ? j.folderScan.qcChecklist : null;
      const effCf = effectiveCheckFilesFor(j, x);
      if (root.QCReadiness && root.QCReadiness.computeSendBlockers) {
        return root.QCReadiness.computeSendBlockers(j, {
          unseenCount: ctx.unseen(j).length,
          rvBusy,
          items,
          isTicked: (it) => tickedCheck(it, x),
          qcc,
          blankScan,
          cfAi: effCf.ai,
          cfPdf: effCf.pdf,
          apiMode: !!ctx.API,
          demoMode: M.demoMode,
          pdfSim: x.pdf || 'valid',
          chkBusy: !!x.chkBusy,
          chkErr: x.chkErr || '',
        });
      }
      return [];
    }
    function renderSendBlockers(blockers) {
      if (!blockers.length) return '<div class="send-ready">✓ All self-check requirements met — ready to send to QC.</div>';
      const rows = blockers.map((b) =>
        `<div class="send-blk-row"><span>${esc(b.text)}</span>` +
        (b.action ? `<button class="btn s" type="button" data-act="${esc(b.action)}">${esc(b.actionLabel || 'Fix')}</button>` : '') +
        `</div>`
      ).join('');
      return `<div class="send-blockers" role="status"><div class="send-blk-hdr">Can't send yet (${blockers.length})</div>${rows}</div>`;
    }

    function realOutFiles(j) {
      const out = [];
      const add = (name) => {
        const clean = String(name || '').trim();
        if (!clean || !/\.pdf$/i.test(clean)) return;
        if (/^(?:report|preflight|onlyqs|qs)[_-]|checklist|job_?sheet/i.test(clean)) return;
        if (!out.includes(clean)) out.push(clean);
      };
      for (const f of (j && j.files) || []) {
        const k = String(f.kind || '').toLowerCase();
        if (k === 'sent-pdf' || k === 'sent pdf') add(f.name);
      }
      add(j && j.checkFiles && j.checkFiles.pdf && j.checkFiles.pdf.name);
      add(j && j.folderScan && j.folderScan.folderFiles && j.folderScan.folderFiles.pdf && j.folderScan.folderFiles.pdf.name);
      return out;
    }
    const outFiles = (j) => {
      const real = realOutFiles(j);
      return real.length ? real : [j.jobNumber + '_print.pdf', j.jobNumber + '_preview.pdf', j.jobNumber + '_separations.pdf'];
    };
    const ASKS = ['Legend', 'QR / barcode', 'Image', 'Text / translation', 'Cutter', 'Other'];
    const FLOWS = {
      release: { title: 'Release to pool', reason: true, btn: 'Release', ph: 'Reason (e.g. not my brand)' },
      hold: { title: 'Put on hold', reason: true, btn: 'Hold (pause SLA)', ph: 'Reason (e.g. client paused launch)' },
      cancelj: { title: 'Cancel job', reason: true, btn: 'Cancel job', ph: 'Reason (e.g. duplicate)' },
      assign: { title: 'Assign operator', pick: true, btn: 'Assign' },
      reassign: { title: 'Reassign operator', pick: true, reason: true, btn: 'Reassign', ph: 'Reason (e.g. out this afternoon)' },
      fix: { title: 'Request fix', types: true, note: true, shot: true, btn: 'Send back for fix', ph: 'Where & what to fix (e.g. gold foil trap, top left)' },
      mgrapprove: { title: 'Manager override (Round 3)', reason: true, btn: 'Approve with note', ph: 'Decision note' },
      ask: { title: 'Ask PM team', asks: true, waitOn: true, note: true, btn: 'Send & pause SLA', ph: 'Detail (e.g. missing IT allergen line)' },
      sent: { title: 'Mark sent', files: true, btn: 'Mark sent' },
    };

    function scoreOps(j) {
      const live = ctx.getState().jobs.filter((y) => ctx.colOf(y));
      const recent = A.rows.slice(0, 300);
      return M.people.filter((p) => p.role === 'OPERATOR' && (!j.assignee || p.id !== j.assignee.id)).map((p) => {
        const mine = live.filter((y) => y.assignee && y.assignee.id === p.id);
        const inProg = mine.filter((y) => y.status === 'IN_PROGRESS').length;
        const brand = (p.brands || []).includes(j.brand.id) ? 0.40 : 0;
        const free = inProg === 0 ? 0.30 : inProg === 1 ? 0.20 : inProg === 2 ? 0.10 : 0;
        const load = +(0.20 * Math.max(0, 1 - mine.length / 6)).toFixed(2);
        const recN = recent.filter((r) => r[6] === p.name && A.brands[r[3]] && A.brands[r[3]].id === j.brand.id).length;
        const rec = recN >= 2 ? 0.10 : recN === 1 ? 0.05 : 0;
        const score = +(brand + free + load + rec).toFixed(2);
        return { p, n: mine.length, inProg, knows: brand > 0, brand, free, load, rec, score };
      }).sort((a, b) => b.score - a.score || a.n - b.n);
    }

    function movesFor(j, k) {
      const b = (cls, act, label, icon) => `<button class="btn${cls}" type="button" data-act="${act}">${icon ? ico(icon, 15) : ''}${label}</button>`;
      const st = (t) => `<span class="state">${ico('clock', 14)}${t}</span>`;
      const L = ctx.isLead(), MGR = ctx.isMgr(), o = ctx.own(j), who = j.assignee ? esc(j.assignee.name) + "'s job" : '', out = [];
      if (j.status === 'ON_HOLD' && j.waiting) {
        if (j.waiting.on === 'HOLD') out.push(MGR ? b(' p', 'resume', 'Resume', 'check') : st('On hold — Manager only'));
        else {
          out.push(b(' p', 'answered', j.waiting.on === 'PM' ? 'PM answered' : 'Client answered', 'check'), b('', 'chase', 'Chase PM'));
          if (j.waiting.on === 'PM') out.push(b('', 'toclient', 'Waiting on client'));
        }
        if (L) out.push(b('', 'edit', 'Edit', 'edit'));
        if (MGR) out.push(b(' ghost', 'cancelj', 'Cancel'));
        return out.join('');
      }
      if (k === 'todo') {
        if (L) {
          const top = !j.aiFlagged ? scoreOps(j)[0] : null;
          if (top) out.push(b(' p', 'autoassign', `Auto-assign ${esc(top.p.name)} (${top.score.toFixed(2)})`), b('', 'assign', 'Assign…'));
          else out.push(b(' p', 'assign', 'Assign…'));
          out.push(b('', 'edit', 'Edit', 'edit'), b('', 'pmchange', 'Log change'));
          if (MGR) out.push(b('', 'hold', 'Hold'), b(' ghost', 'cancelj', 'Cancel'));
        } else out.push(b(' p', 'take', 'Take job'));
      }
      if (k === 'doing') {
        if (o && j.status === 'ASSIGNED') out.push(b(' p', 'start', 'Start'));
        else if (o) out.push(b(ctx.unseen(j).length ? '' : ' p', 'check', 'Self-check & send', 'send'), b('', 'ask', 'Ask PM'));
        if (L) out.push(b('', 'reassign', 'Reassign…'), b('', 'edit', 'Edit', 'edit'), b('', 'pmchange', 'Log change'));
        if (MGR) out.push(b('', 'hold', 'Hold'));
        if (o || L) out.push(b(' ghost', 'release', 'Release'));
        if (!o && !L) out.push(st(who));
      }
      if (k === 'fix') {
        if (ctx.isEscalated(j)) {
          if (MGR) out.push(b(' p', 'mgrapprove', 'Manager approve…', 'check'), b('', 'reassign', 'Reassign…'), b('', 'hold', 'Hold'), b(' ghost', 'cancelj', 'Cancel'));
          else out.push(st('Round 3 escalated — Manager review'));
        } else {
          if (o) out.push(j.fixing ? b(' p', 'check', 'Self-check & send', 'send') : b(' p', 'startfix', 'Start fix'), b('', 'ask', 'Ask PM'));
          if (L) out.push(b('', 'reassign', 'Reassign…'), b('', 'edit', 'Edit', 'edit'), b('', 'pmchange', 'Log change'));
          if (MGR) out.push(b('', 'hold', 'Hold'));
          if (o || L) out.push(b(' ghost', 'release', 'Release'));
          if (!o && !L) out.push(st(who + ` · R${j.qcCycle || 1}/3`));
        }
      }
      if (k === 'check') { if (L) out.push(b(' p', 'approve', 'Approve', 'check'), b('', 'fix', 'Request fix', 'fix'), b('', 'edit', 'Edit', 'edit'), b('', 'pmchange', 'Log change'), b(' ghost', 'back', 'Back to Doing')); else out.push(st('Waiting for QC')); }
      if (k === 'ready') { if (o || L) out.push(b(' p', 'sent', 'Mark sent', 'send')); if (L) out.push(b('', 'edit', 'Edit', 'edit'), b(' ghost', 'fix', 'Request fix')); if (!o && !L) out.push(st('Ready to send')); }
      return out.join('');
    }

    const wsRoot = () => ctx.view.querySelector('.jws') || ctx.view;

    function flowReady(j) {
      const S = ctx.getState(), r = wsRoot();
      const f = S.flow, x = S.fx, note = (r.querySelector('#flowNote') || {}).value || '';
      if (f === 'check') return sendBlockersFor(j).length === 0;
      if (f === 'edit') return !!((r.querySelector('#ej-name') || {}).value || '').trim();
      if (f === 'aifix') return !!((r.querySelector('#ai-no') || {}).value || '').trim() && !!((r.querySelector('#ai-name') || {}).value || '').trim();
      if (f === 'pmchange') return !!((r.querySelector('#pc-sum') || {}).value || '').trim();
      const c = FLOWS[f]; if (!c) return false;
      return (!c.reason || note.trim()) && (!c.types || x.pick.length) && (!c.asks || x.pick.length) && (!c.pick || x.op) && (!c.files || Object.values(x.files).some(Boolean));
    }

    const refreshGo = (j) => {
      const r = wsRoot();
      const b = r.querySelector('[data-act="flowgo"]');
      if (b && j) b.disabled = !flowReady(j);
      const blkEl = r.querySelector('[data-send-blockers]');
      if (blkEl && j && ctx.getState().flow === 'check') blkEl.innerHTML = renderSendBlockers(sendBlockersFor(j));
    };

    function flowBox(j) {
      const S = ctx.getState(), ME = ctx.getMe(), x = S.fx;
      const btns = (label) => `<div class="act"><button class="btn p" type="button" data-act="flowgo" disabled>${label}</button><button class="btn" type="button" data-act="cancel">Cancel</button></div>`;
      if (S.flow === 'check') {
        const items = checksFor(j), blocked = ctx.unseen(j).length, pdf = x.pdf || 'valid';
        const coreItems = items.filter((it) => it.group === 'core');
        const pastItems = items.filter((it) => it.group === 'past');
        const pastDone = pastItems.filter((it) => tickedCheck(it, x)).length;
        const rvBusy = !!(ctx.hasReview(j) && S.reviews && S.reviews[j.id] && S.reviews[j.id].busy && !S.reviews[j.id].data);
        const renderCoreRow = (it) => {
          const ev = it.evidence;
          const evChip = ev ? ` <span class="chip${ev.state === 'ok' ? ' ok' : ev.state === 'bad' ? ' bad' : ev.state === 'wait' ? ' wait' : ''}">${esc(ev.badge)}</span>` : '';
          const sub = [it.s, ev && ev.detail ? ev.detail : ''].filter(Boolean).join(' · ');
          return `<label class="check"><input type="checkbox" data-tick="${esc(it.id)}"${tickedCheck(it, x) ? ' checked' : ''}><span><span class="chk-head"><b>${esc(it.t)}</b>${evChip}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</span></label>`;
        };
        const renderPastRow = (it) => {
          const om = PAST_ORIGIN_META[it.origin] || PAST_ORIGIN_META.brand;
          const note = it.checkedInReview ? ' · <b class="cfok">✓ Checked in Review</b>' : '';
          return `<label class="check check-past"><input type="checkbox" data-tick="${esc(it.id)}"${tickedCheck(it, x) ? ' checked' : ''}><span><span class="chk-head"><span class="chip${om.cls ? ' ' + om.cls : ''}">${om.label}</span><b>${esc(it.t)}</b></span><small>${esc(it.s)}${note}</small></span></label>`;
        };
        const pastBlock = pastItems.length
          ? `<div class="chk-sub"><span>Past mistakes to watch</span><span class="mono" data-past-cnt>${pastDone}/${pastItems.length}</span></div>` + pastItems.map(renderPastRow).join('')
          : rvBusy ? `<div class="chk-sub"><span>Past mistakes to watch</span><span class="muted">Loading…</span></div>` : '';
        const qcc = ctx.API ? parsedChecklistFor(j, x) : null;
        const blankScan = ctx.API && !qcc && j.folderScan && j.folderScan.qcChecklist && j.folderScan.qcChecklist.status === 'blank' ? j.folderScan.qcChecklist : null;
        let pdfStatus = '';
        if (ctx.API && x.chkBusy) {
          pdfStatus = `<div class="pdfres"><div class="row2"><span>Checklist PDF</span><span>Checking ${esc(x.chkName || 'PDF')}…</span></div></div>`;
        } else if (ctx.API && x.chkErr) {
          pdfStatus = `<div class="pdfres bad"><b>Refused — ${esc(x.chkErr)}</b></div>`;
        } else if (qcc) {
          const ao = (qcc.stages && qcc.stages[0]) || { role: 'A/O', checked: 0, total: 0, signed: false };
          if (qcc.status === 'pass') {
            pdfStatus = `<div class="pdfres ok"><div class="row2"><span>${esc(qcc.fileName)}</span><span>✓ ${esc(qcc.foundJobNumber || j.jobNumber)} · ${esc(ao.role)} ${ao.checked}/${ao.total}${ao.signed ? ` · signed${ao.signer ? ' by ' + esc(ao.signer) : ''}` : ''}</span></div></div>`;
          } else if (qcc.status === 'blank') {
            pdfStatus = `<div class="pdfres bad"><b>Refused — ${esc(qcc.fileName)} is a blank template (${ao.checked}/${ao.total} boxes, unsigned). Fill &amp; sign it in Acrobat first.</b></div>`;
          } else {
            pdfStatus = `<div class="pdfres bad"><b>Refused — ${esc((qcc.reasons && qcc.reasons.length) ? qcc.reasons.join(' ') : `${ao.role} ${ao.checked}/${ao.total} incomplete`)}</b></div>`;
          }
        } else if (ctx.API && M.demoMode === false) {
          pdfStatus = blankScan
            ? `<div class="pdfres bad"><b>Blank template in folder (${esc(blankScan.fileName)}) — fill &amp; sign in Acrobat, then upload above or click Rescan folder.</b></div>`
            : `<div class="pdfres bad"><b>No signed QC checklist PDF found yet — upload it above${j.nasFolderPath ? ' or click Rescan folder' : ''}.</b></div>`;
        } else {
          pdfStatus = pdf === 'valid'
            ? `<div class="pdfres ok"><div class="row2"><span>Checklist PDF</span><span>✓ ${esc(j.jobNumber)} · signed by ${esc(ME.name)} · 14/14</span></div></div>`
            : pdf === 'unsigned'
              ? `<div class="pdfres bad"><b>Refused — signature missing (13/14 boxes)</b></div>`
              : `<div class="pdfres bad"><b>Refused — PDF says NRD-23877, expected ${esc(j.jobNumber)}</b></div>`;
        }
        const chkHeader = ctx.API
          ? `<div class="arthdr" style="margin-bottom:6px"><span class="flabel" style="margin:0">Signed QC checklist PDF</span><div class="artbtns">` +
            `<label class="btn s"><input type="file" data-chkpdf accept=".pdf,application/pdf" hidden>${ico('plus', 13)}${x.chkBusy ? 'Checking…' : qcc ? 'Replace PDF…' : 'Upload checklist PDF…'}</label>` +
            (j.nasFolderPath ? `<button class="btn s" type="button" data-act="rescan"${S.rescanBusy === j.id ? ' disabled' : ''}>${S.rescanBusy === j.id ? 'Scanning…' : 'Rescan folder'}</button>` : '') +
            `</div></div>`
          : '';
        const demoRefuse = M.demoMode !== false && !qcc
          ? `<details class="demo-refuse"${pdf !== 'valid' ? ' open' : ''}><summary>Demo: test PDF refusal</summary><div class="choices" role="group" aria-label="Checklist PDF test">${[['valid', 'Signed (valid)'], ['unsigned', 'Unsigned'], ['wrongno', 'Wrong job no']].map(([k, l]) => `<button class="choice" type="button" data-pdf="${k}" aria-pressed="${pdf === k}">${l}</button>`).join('')}</div></details>`
          : '';
        const effCf = effectiveCheckFilesFor(j, x);
        const cfStale = effCf.ai && effCf.pdf && Date.parse(effCf.pdf.modifiedAt) < Date.parse(effCf.ai.modifiedAt);
        const cfAutoNote = effCf.ai && effCf.pdf && (effCf.fromFolderAi || effCf.fromFolderPdf) ? ' · auto-read from job folder' : '';
        const cfBox = ctx.API ? `<div class="pdfbox"><span class="flabel">Files (.ai &amp; PDF hashes)${cfAutoNote}</span>` +
          `<div class="fgrid2"><label class="btn s"><input type="file" id="cfAiFile" accept=".ai,.eps" hidden>${ico('plus', 13)}${effCf.ai ? esc(effCf.ai.name) : 'Choose .ai…'}</label>` +
          `<label class="btn s"><input type="file" id="cfPdfFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}${effCf.pdf ? esc(effCf.pdf.name) : 'Choose PDF…'}</label></div>` +
          (cfStale ? `<div class="pdfres bad"><b>Stale PDF — export after saving .ai</b></div>`
            : effCf.ai && effCf.pdf ? `<div class="pdfres ok"><div class="row2"><span>✓ .ai ${esc(effCf.ai.sha256.slice(0, 8))}</span><span>PDF ${esc(effCf.pdf.sha256.slice(0, 8))}</span></div></div>` : '') +
          `</div>` : '';
        return `<div class="box jws-flow" id="flow"><h3>${ico('check', 15)}Self-check &amp; signed PDF</h3>` +
          (blocked ? `<p class="warnline">${ico('warn', 14)}Mark change as seen first.</p>` : '') +
          coreItems.map(renderCoreRow).join('') + pastBlock +
          `<div class="pdfbox">${chkHeader}${pdfStatus}${demoRefuse}</div>` + cfBox +
          `<div data-send-blockers>${renderSendBlockers(sendBlockersFor(j))}</div>` + btns('Send to check') + '</div>';
      }
      if (S.flow === 'aifix') {
        const em = j.sourceEmail, low = j.lowConfidenceFields || [];
        return `<div class="box wait jws-flow" id="flow"><h3>${ico('flag', 15)}Review AI fields (${Math.round((j.aiConfidence || 0.52) * 100)}%)</h3>` +
          (em ? `<div class="email" style="margin:8px 0 10px"><div class="hdr"><b>${esc(em.subject)}</b> · ${esc(em.from)}</div>${esc(em.body)}</div>` : '') +
          `<div class="fgrid2"><div class="fld${low.includes('jobNumber') ? ' unsure' : ''}"><label for="ai-no">Job number${low.includes('jobNumber') ? ' <b>check</b>' : ''}</label><input class="field mono" id="ai-no" value="${esc(j.jobNumber)}"></div>` +
          `<div class="fld${low.includes('printType') ? ' unsure' : ''}"><label for="ai-print">Print${low.includes('printType') ? ' <b>check</b>' : ''}</label><select class="field" id="ai-print">${PRINTS.map((p) => `<option${p === j.printType ? ' selected' : ''}>${esc(p)}</option>`).join('')}</select></div></div>` +
          `<div class="fld"><label for="ai-name">Product</label><input class="field" id="ai-name" value="${esc(j.jobName)}"></div>` +
          btns('Save & clear flag') + '</div>';
      }
      if (S.flow === 'edit') {
        const selOpt = (arr, cur) => arr.map((v) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(v)}</option>`).join('');
        return `<div class="box jws-flow" id="flow"><h3>${ico('edit', 15)}Edit job</h3>` +
          `<div class="fld"><label for="ej-name">Product</label><input class="field" id="ej-name" value="${esc(j.jobName)}"></div>` +
          `<div class="fgrid2"><div class="fld"><label for="ej-brand">Brand</label><select class="field" id="ej-brand">${M.brands.map((b) => `<option value="${b.id}"${b.id === j.brand.id ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>` +
          `<div class="fld"><label for="ej-urg">Urgency</label><select class="field" id="ej-urg"><option value="NORMAL"${j.urgency !== 'URGENT' ? ' selected' : ''}>Normal</option><option value="URGENT"${j.urgency === 'URGENT' ? ' selected' : ''}>Urgent</option></select></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="ej-cat">Category</label><select class="field" id="ej-cat">${selOpt(CATS, j.category)}</select></div>` +
          `<div class="fld"><label for="ej-print">Print</label><select class="field" id="ej-print">${selOpt(PRINTS, j.printType || 'Offset')}</select></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="ej-prog">Program</label><select class="field" id="ej-prog">${selOpt(PROGS, j.program || 'Illustrator')}</select></div>` +
          `<div class="fld"><label for="ej-est">Estimate (min)</label><input class="field mono" id="ej-est" type="number" min="5" step="5" value="${j.estimatedMin || 30}"></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="ej-date">Due date</label><input class="field mono" id="ej-date" type="date" value="${dayOf(j.deadlineAt)}"></div>` +
          `<div class="fld"><label for="ej-time">Due time (BKK)</label><input class="field mono" id="ej-time" type="time" value="${hhmm(j.deadlineAt)}"></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="ej-w">Cutter width (mm)</label><input class="field mono" id="ej-w" type="number" min="1" value="${j.cutterWmm || ''}"></div>` +
          `<div class="fld"><label for="ej-h">Cutter height (mm)</label><input class="field mono" id="ej-h" type="number" min="1" value="${j.cutterHmm || ''}"></div></div>` +
          `<div class="fld"><label for="ej-brief">Brief</label><textarea class="note" id="ej-brief">${esc(j.sourceText ? j.sourceText.text : '')}</textarea></div>` +
          `<div class="fld"><label for="ej-th">Thai notes</label><textarea class="note th" id="ej-th">${esc(j.notesTh || '')}</textarea></div>` +
          btns('Save changes') + '</div>';
      }
      if (S.flow === 'pmchange') {
        return `<div class="box acc jws-flow" id="flow"><h3>${ico('bell', 15)}Log PM change</h3>` +
          `<div class="fld"><label for="pc-sum">Summary</label><input class="field" id="pc-sum" placeholder="e.g. legend_v2.pdf replaces legend_v1.pdf"></div>` +
          `<div class="fgrid2"><div class="fld"><label for="pc-via">Via</label><select class="field" id="pc-via"><option>WJT</option><option>Outlook</option><option>Teams</option></select></div>` +
          `<div class="fld"><label for="pc-file">File (optional)</label><input class="field mono" id="pc-file" placeholder="legend_v2.pdf"></div></div>` +
          `<div class="fld"><label for="pc-det">Detail (optional)</label><textarea class="note" id="pc-det"></textarea></div>` +
          btns('Post alert') + '</div>';
      }
      const c = FLOWS[S.flow]; if (!c) return '';
      let inner = '';
      if (c.pick) {
        const ops = scoreOps(j);
        inner += `<div class="opsel" role="group" aria-label="Suggested operators">${ops.map((o, idx) => {
          const tip = `Score ${o.score.toFixed(2)}: brand ${Math.round(o.brand * 100)}% · free ${Math.round(o.free * 100)}% · load ${Math.round(o.load * 100)}% · recent ${Math.round(o.rec * 100)}%`;
          return `<button class="opcard" type="button" data-op="${o.p.id}" aria-pressed="${x.op === o.p.id}" title="${esc(tip)}">` +
            `<span class="otop"><b>${esc(o.p.name)}</b>${idx < 3 ? '<span class="chip ok">Top 3</span>' : ''}${o.knows ? `<span class="chip">${esc(j.brand.name)}</span>` : ''}${o.inProg === 0 ? '<span class="chip">Free</span>' : ''}<span class="mono">${o.n} live</span><span class="mono op-sc">${o.score.toFixed(2)}</span></span>` +
            `<span class="opbar" aria-hidden="true"><i style="width:${Math.round(o.score * 100)}%"></i></span></button>`;
        }).join('')}</div>`;
      }
      if (S.flow === 'fix' && x.draftCount) {
        inner += `<p class="muted" style="font-size:12px;margin:0 0 8px">Pre-filled from ${x.draftCount} failed check${x.draftCount === 1 ? '' : 's'} — edit mistake types or note before sending.</p>`;
      }
      if (c.types) inner += `<span class="flabel">Mistake type</span><div class="choices" role="group" aria-label="Mistake types">${M.mistakeTypes.map((t) => `<button class="choice" type="button" data-pick="${t}" aria-pressed="${x.pick.includes(t)}">${cap(t)}</button>`).join('')}</div>`;
      if (c.asks) inner += `<span class="flabel">Missing item</span><div class="choices" role="group" aria-label="Missing items">${ASKS.map((t) => `<button class="choice" type="button" data-pick="${t}" aria-pressed="${x.pick.includes(t)}">${t}</button>`).join('')}</div>`;
      if (c.waitOn) inner += `<span class="flabel">Waiting on</span><div class="choices" role="group" aria-label="Waiting on"><button class="choice" type="button" data-waiton="PM" aria-pressed="${(x.waitOn || 'PM') === 'PM'}">PM team</button><button class="choice" type="button" data-waiton="CLIENT_VIA_PM" aria-pressed="${x.waitOn === 'CLIENT_VIA_PM'}">Client (via PM)</button></div>`;
      if (c.files) {
        const realOut = realOutFiles(j);
        if (realOut.length) {
          inner += `<p class="muted" style="font-size:12px;margin:0 0 8px">Real exported PDF${realOut.length === 1 ? '' : 's'} detected from the job folder — 1 click to mark sent.</p>`;
        }
        inner += outFiles(j).map((f, i) => `<label class="check"><input type="checkbox" data-file="${i}"${x.files[i] ? ' checked' : ''}><span class="mono">${esc(f)}</span></label>`).join('');
      }
      if (c.reason || c.note) inner += `<label class="flabel" for="flowNote">${c.reason ? 'Reason' : 'Note'}${c.reason ? '' : ' (optional)'}</label><textarea class="note" id="flowNote" placeholder="${esc(c.ph)}">${esc(x.draftNote || '')}</textarea>`;
      if (c.shot) inner += `<label class="check"><input type="checkbox" data-shot${x.shot ? ' checked' : ''}><span>Attach markup screenshot</span></label>`;
      return `<div class="box jws-flow${S.flow === 'fix' || S.flow === 'cancelj' ? ' acc' : S.flow === 'ask' || S.flow === 'hold' ? ' wait' : ''}" id="flow"><h3>${esc(c.title)}</h3>${inner}${btns(c.btn)}</div>`;
    }

    function runFlow(j) {
      const S = ctx.getState(), ME = ctx.getMe(), r = wsRoot();
      const f = S.flow, x = S.fx, note = ((r.querySelector('#flowNote') || {}).value || '').trim();
      if (ctx.API) return ctx.runFlowServer(j, f, x, note, r);
      if (f === 'check') {
        const items = checksFor(j);
        const pastChecked = items.filter((it) => it.pastKey && tickedCheck(it, x));
        if (pastChecked.length) {
          j.reviewDecisions = Object.assign({}, j.reviewDecisions || {});
          for (const it of pastChecked) {
            if (!j.reviewDecisions[it.pastKey]) {
              j.reviewDecisions[it.pastKey] = { decision: 'accept', by: ME.name, role: ME.role, at: ctx.NOW.toISOString(), title: it.t, note: 'Checked in self-check' };
            }
          }
        }
        if (j.status === 'IN_PROGRESS') j.workedMin = Math.max(0, Math.round((ctx.NOW - new Date(S.startAt[j.id] || j.startedAt || j.updatedAt)) / 60000));
        j.status = 'QC_PENDING'; j.fixing = false;
        ctx.log(j, 'Self-checked (' + items.length + ' items' + (pastChecked.length ? ', ' + pastChecked.length + ' past mistakes checked' : '') + ') + signed PDF verified (14/14), sent to QC');
        return ctx.done(j, 'check');
      }
      if (f === 'aifix') {
        const g = (id) => ((r.querySelector('#' + id) || {}).value || '').trim();
        const oldNo = j.jobNumber, oldPrint = j.printType;
        j.jobNumber = g('ai-no') || j.jobNumber; j.jobName = g('ai-name') || j.jobName; j.printType = g('ai-print') || j.printType;
        j.aiFlagged = false; j.lowConfidenceFields = [];
        const diff = [];
        if (j.jobNumber !== oldNo) diff.push(`job no → ${j.jobNumber}`);
        if (j.printType !== oldPrint) diff.push(`print → ${j.printType}`);
        ctx.log(j, 'AI flag reviewed and cleared' + (diff.length ? ' (' + diff.join(', ') + ')' : ''));
        S.flow = null; ctx.toast(`${esc(j.jobNumber)} AI flag cleared`); return ctx.render();
      }
      if (f === 'mgrapprove') {
        j.status = 'QC_APPROVED'; j.escalated = false; j.fixing = false; ctx.clearWait(j);
        j.qcHistory = (j.qcHistory || []).concat({ at: ctx.NOW.toISOString(), by: ME.name, result: 'ok', types: [], note });
        ctx.log(j, 'Manager resolved Round ' + (j.qcCycle || 3) + ' escalation — approved: ' + note);
        return ctx.done(j, 'ready');
      }
      if (f === 'edit') {
        const g = (id) => ((r.querySelector('#' + id) || {}).value || '').trim();
        const name = g('ej-name'), b = M.brands.find((y) => y.id === g('ej-brand')) || j.brand;
        const cl = (M.clients || []).find((c) => c.id === b.client) || j.client;
        const urg = g('ej-urg') || 'NORMAL', due = bkkIso(g('ej-date'), g('ej-time'), ctx.TODAY);
        const changed = [];
        if (urg !== j.urgency) changed.push(urg === 'URGENT' ? 'marked Urgent' : 'urgency Normal');
        if (due !== j.deadlineAt) changed.push('due ' + hhmm(due));
        if (b.id !== j.brand.id) changed.push('brand ' + b.name);
        j.jobName = name || j.jobName; j.brand = { id: b.id, name: b.name, tag: b.tag }; j.client = { id: cl.id, code: cl.code, name: cl.name };
        j.urgency = urg; j.category = g('ej-cat') || j.category; j.printType = g('ej-print') || j.printType; j.program = g('ej-prog') || j.program;
        j.estimatedMin = Math.max(5, +g('ej-est') || j.estimatedMin || 30); j.deadlineAt = due;
        j.cutterWmm = +g('ej-w') || j.cutterWmm; j.cutterHmm = +g('ej-h') || j.cutterHmm;
        const br = g('ej-brief'), th = g('ej-th');
        j.sourceText = br ? { lang: (j.sourceText && j.sourceText.lang) || 'en', text: br } : null;
        j.notesTh = th || null;
        ctx.log(j, 'Updated job details' + (changed.length ? ' (' + changed.join(', ') + ')' : ''));
        S.flow = null; ctx.toast(`${esc(j.jobNumber)} updated`); return ctx.render();
      }
      if (f === 'pmchange') {
        const g = (id) => ((r.querySelector('#' + id) || {}).value || '').trim();
        const summary = g('pc-sum'), via = g('pc-via') || 'WJT', detail = g('pc-det'), fname = g('pc-file');
        j.changes = (j.changes || []).concat({ at: ctx.NOW.toISOString(), via, kind: fname ? 'file' : 'update', seen: false, summary, detail });
        if (fname) j.files = (j.files || []).concat({ name: fname, kind: 'update', from: via, at: ctx.NOW.toISOString() });
        ctx.log(j, summary, 'PM via ' + via);
        S.flow = null; ctx.toast(`Change alert linked to ${esc(j.jobNumber)}`); return ctx.render();
      }
      if (f === 'release') { j.status = 'POOL'; j.assignee = null; j.fixing = false; ctx.clearWait(j); ctx.log(j, 'Released to pool: ' + note); return ctx.done(j, 'todo'); }
      if (f === 'hold') { j.holdFromStatus = j.status; j.status = 'ON_HOLD'; j.waiting = { on: 'HOLD', since: ctx.NOW.toISOString(), what: note, askedBy: ME.name }; ctx.log(j, 'On hold: ' + note); S.flow = null; ctx.toast(`${esc(j.jobNumber)} on hold`); return ctx.render(); }
      if (f === 'cancelj') { j.status = 'CANCELLED'; ctx.clearWait(j); ctx.log(j, 'Cancelled: ' + note); S.flow = null; ctx.toast(`${esc(j.jobNumber)} cancelled`); location.hash = '#board'; return ctx.render(); }
      if (f === 'assign' || f === 'reassign') {
        const p = ctx.person(x.op), was = j.assignee ? j.assignee.name : null;
        const sc = scoreOps(j).find((o) => o.p.id === p.id);
        j.assignee = { id: p.id, name: p.name }; j.assignedVia = 'ASSIGNED'; j.poolStale = false; if (j.status === 'POOL') j.status = 'ASSIGNED';
        if (j.escalated) { j.escalated = false; j.status = 'ASSIGNED'; }
        ctx.log(j, was ? `Reassigned from ${was} to ${p.name}${sc ? ' (' + sc.score.toFixed(2) + ')' : ''}: ${note}` : `Assigned to ${p.name}${sc ? ' (' + sc.score.toFixed(2) + ')' : ''}`);
        S.flow = null; ctx.toast(`${esc(j.jobNumber)} assigned to ${esc(p.name)}`); return ctx.render();
      }
      if (f === 'fix') return ctx.requestFix(j, x.pick.slice(), note, x.shot);
      if (f === 'ask') {
        const what = x.pick.join(', ') + (note ? ': ' + note : ''), on = x.waitOn || 'PM';
        j.holdFromStatus = j.status === 'ON_HOLD' ? j.holdFromStatus : j.status; j.status = 'ON_HOLD';
        j.waiting = { on, since: ctx.NOW.toISOString(), what, askedBy: ME.name };
        ctx.log(j, (on === 'CLIENT_VIA_PM' ? 'Waiting on client: ' : 'Asked PM: ') + what); S.flow = null;
        ctx.toast(`${esc(j.jobNumber)} waiting on ${on === 'CLIENT_VIA_PM' ? 'client' : 'PM'}`); return ctx.render();
      }
      if (f === 'sent') return ctx.markSent([j], outFiles(j).filter((_, i) => x.files[i]));
    }

    function defaultJobTab(j) {
      const k = ctx.colOf(j);
      if (k === 'check' || k === 'ready') return 'qc';
      return ctx.hasReview(j) && (k === 'todo' || k === 'doing') ? 'review' : 'brief';
    }

    function activeJobTab(j) {
      const S = ctx.getState();
      S.jtab = S.jtab || {};
      return S.jtab[j.id] || defaultJobTab(j);
    }

    const RV_LEVEL = {
      fail: ['Fail', 'bad'], sure: ['Sure', 'ok'], warn: ['Warn', 'acc'], likely: ['Likely', 'acc'],
      maybe: ['Check', 'wait'], info: ['Read', ''], past: ['Past', 'wait'],
    };
    const RV_CALL = { accept: 'Accepted', reject: 'Rejected', flag: 'Flagged' };
    const RV_VERBS = {
      past: { accept: ['Checked', 'Checked'], reject: ['Not relevant', 'Marked not relevant'], flag: ['Flag', 'Flagged'], rejectPh: 'Why not relevant? (optional)' },
      checks: { accept: ['Done', 'Marked done'], reject: ['Ignore', 'Ignored'], flag: ['Flag', 'Flagged'], rejectPh: 'Why ignore? (optional)' },
      in: { accept: ['Done', 'Marked done'], reject: ['Ignore', 'Ignored'], flag: ['Flag', 'Flagged'], rejectPh: 'Why ignore? (optional)' },
      def: { accept: ['Accept', 'Accepted'], reject: ['Reject', 'Rejected'], flag: ['Flag', 'Flagged'], rejectPh: 'Why is it wrong? (optional)' },
    };

    const RV_STAGE_LBL = { op: 'Operator', qc: 'QC' };
    const rvStagesOf = (f) => (f && f.stages && (f.stages.op || f.stages.qc) ? f.stages : (f && f.decision ? { [f.decision.role === 'OPERATOR' ? 'op' : 'qc']: f.decision } : {}));
    const rvMyStageOf = (d, ME) => (d && d.myStage) || (ME && ME.role === 'OPERATOR' ? 'op' : 'qc');
    const rvMyCallOf = (d, f, ME) => (Object.prototype.hasOwnProperty.call(f, 'myDecision') ? (f.myDecision || null) : (rvStagesOf(f)[rvMyStageOf(d, ME)] || null));

    /** The Review tab (slice 49 + slice 63 separate Operator/QC stages): findings by group, each with its source and level, and per-stage calls. */
    function renderReview(j, rv, S) {
      if (rv.err) return `<section class="panel"><p class="empty"><b>Could not load the review:</b> ${esc(rv.err)}</p></section>`;
      const d = rv.data;
      if (!d) return '<section class="panel"><p class="empty">Gathering what the checks found…</p></section>';
      const ME = ctx.getMe();
      const can = ctx.isLead() || (j.assignee && j.assignee.id === ME.id);
      const hide = !!(S.rvHide && S.rvHide[j.id]);
      const myStage = rvMyStageOf(d, ME), otherStage = myStage === 'op' ? 'qc' : 'op';
      const c = d.myCounts || d.counts;
      const otherC = d.stageCounts && d.stageCounts[otherStage];
      const cmpAll = d.findings.filter((f) => f.group === 'changes' && f.change);
      const cmpOpen = cmpAll.filter((f) => !rvMyCallOf(d, f, ME)).length;
      const otherOpen = c.open - cmpOpen;
      const openBreak = cmpAll.length ? ` <span class="muted">(${cmpOpen} in text compare · ${otherOpen} other)</span>` : '';
      const otherSum = otherC && (otherC.accept || otherC.reject || otherC.flag)
        ? `<span class="muted">${RV_STAGE_LBL[otherStage]}: ${otherC.accept} accepted · ${otherC.reject} rejected · ${otherC.flag} flagged · ${otherC.open} open</span>`
        : '';
      const head = `<section class="panel rv-head"><h2 class="h3">Job review</h2>` +
        `<div class="rv-stage-bar"><p class="rv-sum" style="margin:0"><span class="chip">${RV_STAGE_LBL[myStage]} calls</span> <b>${c.open}</b> to decide${openBreak} · ${c.accept} accepted · ${c.reject} rejected · ${c.flag} flagged <span class="muted">of ${c.total}</span></p>${otherSum}</div>` +
        `<p class="muted rv-note">What the automatic steps found on this job: where each line came from and how sure it is. Operator and QC calls are tracked separately so QC checks never overwrite or undo the operator's call. Changes from the old PDF: anyone signed in decides them on the text compare.${can ? '' : ' The other findings: the job\'s operator, QC or a Manager.'}</p>` +
        (c.total ? `<label class="rv-hide"><input type="checkbox" data-rvhide${hide ? ' checked' : ''}> Hide my decided</label>` : '') + `</section>`;
      const groups = Object.keys(d.groups).map((g) => {
        const every = d.findings.filter((f) => f.group === g);
        // changes from the old PDF are decided on the text compare page (slice 52): one line here
        const chg = g === 'changes' ? every.filter((f) => f.change) : [];
        const all = chg.length ? every.filter((f) => !f.change) : every;
        const list = hide ? all.filter((f) => !rvMyCallOf(d, f, ME)) : all;
        if (!every.length) return '';
        const open = all.filter((f) => !rvMyCallOf(d, f, ME)).length;
        const cOpen = chg.filter((f) => !rvMyCallOf(d, f, ME)).length, cBy = (k) => chg.filter((f) => { const md = rvMyCallOf(d, f, ME); return md && md.decision === k; }).length;
        const cmpLine = chg.length ? `<div class="rvf rv-cmp"><div class="rvf-main"><div class="rvf-t"><span class="rvf-title"><b>${chg.length} change${chg.length > 1 ? 's' : ''}</b> from the old PDF (${RV_STAGE_LBL[myStage]}): ${cOpen ? `<b>${cOpen} open</b> · ` : ''}${cBy('accept')} accepted · ${cBy('reject')} rejected · ${cBy('flag')} flagged</span></div>` +
          `<div class="rvf-src muted">Old words beside the new copy, with the PDF where OCR read them. Operator and QC calls stay separate on each change.</div></div>` +
          `<div class="rvf-acts"><a class="btn s${cOpen ? ' p' : ''}" href="#compare/${esc(j.id)}">Open text compare</a>${!ctx.API ? '<a class="btn s" href="illustrator/?job=' + esc(j.id) + '">Illustrator panel ↗</a>' : ''}</div></div>` : '';
        const verbs = RV_VERBS[g] || RV_VERBS.def;
        const rows = list.map((f) => {
          const lv = RV_LEVEL[f.level] || [f.level, ''];
          const myDec = rvMyCallOf(d, f, ME);
          const myCall = myDec && myDec.decision;
          const stages = rvStagesOf(f);
          const editing = S.rvNote && S.rvNote.jobId === j.id && S.rvNote.key === f.key;
          const btn = (k) => `<button class="btn s rv-${k}" type="button" data-act="rvcall" data-key="${esc(f.key)}" data-call="${k}" aria-pressed="${myCall === k}"${can ? '' : ' disabled'}>${verbs[k][0]}</button>`;
          const stageHtml = (() => {
            const pills = [];
            ['op', 'qc'].forEach((sk) => {
              const dec = stages[sk];
              if (!dec) return;
              const who = sk === 'qc' && dec.role === 'MANAGER' ? 'Manager' : RV_STAGE_LBL[sk];
              pills.push(`<span class="rv-st rv-st-${dec.decision}${sk !== myStage ? ' rv-st-other' : ''}"><b>${esc(who)}</b> ${verbs[dec.decision][1]} by ${esc(dec.by)} · ${hhmm(dec.at)}${dec.note ? ` — ${esc(dec.note)}` : ''}</span>`);
            });
            if (stages.op && stages.qc && stages.op.decision !== stages.qc.decision) pills.push('<span class="chip bad">Different calls</span>');
            return pills.length ? `<div class="rv-stages">${pills.join('')}</div>` : '';
          })();
          return `<div class="rvf${myCall ? ' decided rv-is-' + myCall : ''}">` +
            `<div class="rvf-main"><div class="rvf-t"><span class="chip ${lv[1]}">${lv[0]}</span>${f.ocr ? ' <span class="chip wait" title="Read by OCR: check the PDF before trusting it">OCR</span>' : ''} <span class="rvf-title">${esc(f.title)}</span></div>` +
            (f.context ? `<div class="rvf-ctx">${esc(f.context).replace(/\[\[/g, '<mark>').replace(/\]\]/g, '</mark>')}</div>` : '') +
            `<div class="rvf-src muted">${esc(f.source)}${f.at ? ` · ${fmtDay(dayOf(f.at))} ${hhmm(f.at)}` : ''}</div>` +
            (f.detail ? `<details class="rvf-d"><summary>Details</summary><pre>${esc(f.detail)}</pre></details>` : '') +
            stageHtml +
            (editing ? `<div class="rvf-note"><input class="field" id="rvNoteIn" maxlength="500" placeholder="${S.rvNote.call === 'reject' ? verbs.rejectPh : 'What to check? (optional)'}"><button class="btn s p" type="button" data-act="rvsave">${verbs[S.rvNote.call][0]}</button><button class="btn s" type="button" data-act="rvcancel">Cancel</button></div>` : '') +
            `</div><div class="rvf-acts" role="group" aria-label="Your ${RV_STAGE_LBL[myStage]} call on ${esc(f.title)}">${btn('accept')}${btn('reject')}${btn('flag')}</div></div>`;
        }).join('');
        const tot = all.length + chg.length, opn = open + cOpen;
        return `<section class="panel rv-group"><h3 class="h3">${esc(d.groups[g])} <span class="mono">${opn ? opn + ' open · ' : ''}${tot}</span></h3>${cmpLine}${rows || (cmpLine ? '' : '<p class="empty" style="padding:4px 0">All decided.</p>')}</section>`;
      }).join('');
      const earlier = d.earlier.length
        ? `<details class="panel rv-earlier"><summary>${d.earlier.length} call${d.earlier.length > 1 ? 's' : ''} on findings no longer listed</summary>` +
          d.earlier.map((e) => `<div class="fixrow"><b>${RV_CALL[e.decision]}</b> · ${esc(e.title)}<br><small>${esc(e.by)} · ${fmtDay(dayOf(e.at))} ${hhmm(e.at)}${e.note ? ` — ${esc(e.note)}` : ''}</small></div>`).join('') + `</details>`
        : '';
      const autoCmpBanner = d.autoCompare && d.autoCompare.running
        ? `<div class="box wait"><h3>${ico('clock', 15)}Comparing old ref PDF${d.autoCompare.fileName ? ` (${esc(d.autoCompare.fileName)})` : ''}…</h3><p>Running automatically in the background (outlined PDFs take ~1 min with OCR). This page updates automatically when finished.</p></div>`
        : '';
      return head + autoCmpBanner + (groups || '<section class="panel"><p class="empty">Nothing found yet.</p></section>') + earlier;
    }

    function postReview(j, key, decision, note) {
      const S = ctx.getState(), ME = ctx.getMe();
      return ctx.RV.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/review', { key, decision, note: note || '' })
        .then((d) => { S.reviews[j.id] = { version: d.version, userId: ME.id, data: d }; return ctx.reload(); })
        .then(() => ctx.render())
        .catch((err) => { ctx.toast('Review: ' + esc(err.message)); delete S.reviews[j.id]; ctx.render(); });
    }

    /** Render Full-Page Job Workspace inside #view (Slice 33). */
    function renderJobWorkspace(j) {
      const S = ctx.getState(), ME = ctx.getMe();
      const keepY = ctx.view.querySelector('.jws-main')?.scrollTop || 0;
      const k = ctx.colOf(j), ch = ctx.unseen(j), fx = ctx.lastFix(j), stale = ctx.isStale(j), esc3 = ctx.isEscalated(j);
      const tab = activeJobTab(j);
      const past = S.brandFixes.filter((f) => f.brand === j.brand.id).slice(0, 4);
      const where = k ? ctx.colName(k) : j.status === 'CANCELLED' ? 'Cancelled' : 'Sent ' + hhmm(j.sentAt);
      const readiness = root.QCReadiness ? root.QCReadiness.computeQcReadiness(j) : null;

      // Left job-switcher rail: current column jobs + user's other active jobs
      const colJobs = k ? S.jobs.filter((y) => ctx.colOf(y) === k).sort((a, b) => new Date(a.deadlineAt) - new Date(b.deadlineAt)) : [];
      const railList = colJobs.length ? colJobs : S.jobs.filter((y) => ctx.colOf(y)).slice(0, 12);
      const railHtml = `<aside class="jws-rail" aria-label="Job switcher">` +
        `<a class="jws-back" href="#board">← Back to Board</a>` +
        `<div class="jws-rail-hdr"><span>${k ? esc(ctx.colName(k)) : 'Live jobs'}</span><span class="mono">${railList.length}</span></div>` +
        `<div class="jws-rail-list">${railList.map((y) =>
          `<a class="jws-item${y.id === j.id ? ' active' : ''}" href="#job/${y.id}"${y.id === j.id ? ' aria-current="page"' : ''}>` +
          `<div class="t"><span class="code mono">${esc(jobCode(y))}</span>${ctx.leftHtml(y)}</div>` +
          `<div class="nm">${esc(y.jobName)}</div>` +
          `<div class="sub">${tag(y.brand)}<span>${y.assignee ? esc(y.assignee.name) : 'Pool'}</span></div></a>`
        ).join('')}</div></aside>`;

      // Checked Drawing engineering title block (.tb)
      const w = ctx.worked(j), est = j.estimatedMin || 30;
      const timeStr = w == null ? `${est}m est` : `<span class="${w > est ? 'overtxt' : ''}">${w ? dur(w) : '0m'}</span> / ${est}m`;
      const dimHtml = j.cutterWmm
        ? `<div class="dimline mono"><span>${j.cutterWmm} × ${j.cutterHmm} mm</span><i></i></div>`
        : '<span class="muted">–</span>';
      const autoVia = j.assignee && String(j.assignedVia || '').startsWith('AUTO') ? String(j.assignedVia).split(':')[1] || '' : null;
      const autoMeta = autoVia !== null
        ? `<small style="margin-top:2px">Auto-assigned${autoVia ? ` (${esc(autoVia)})` : ''}${ctx.isLead() ? ' · <button class="link" type="button" data-act="reassign">Change</button>' : ''}</small>`
        : '';
      const titleBlock = `<section class="tb jws-tb" aria-label="Job title block">` +
        `<div class="tb-main"><div class="hrow"><span class="mono">v${j.version || 1}</span>` +
        `<span class="chip${k === 'fix' ? ' acc' : k === 'ready' ? ' ok' : ''}">${esc(where)}</span>` +
        (j.urgency === 'URGENT' ? '<span class="chip acc">Urgent</span>' : '') + `</div>` +
        `<h1 class="title mono" id="dTitle" tabindex="-1">${esc(jobCode(j))}</h1>` +
        `<p class="tb-name">${esc(j.jobName)}</p>` +
        `<div class="chips" style="margin-top:6px">${tag(j.brand)}<span class="chip">${esc(j.client.name)}</span></div></div>` +
        `<div><small>Operator</small><b>${j.assignee ? esc(j.assignee.name) : 'Pool'}</b>${autoMeta}<small style="margin-top:6px">Type · App</small><span>${esc(j.category)} · ${esc(j.program || 'Illustrator')}</span></div>` +
        `<div><small>Print</small><b>${esc(j.printType || '–')}</b><small style="margin-top:6px">Cutter size</small>${dimHtml}</div>` +
        `<div><small>Due</small><b class="mono">${ctx.dueText(j)}</b> ${k ? ctx.leftHtml(j) : ''}<small style="margin-top:6px">Time · In</small><span class="mono">${timeStr}</span> · <span class="muted">${LEADW[ctx.leadOf(j)]}</span></div>` +
        `</section>`;

      const sheetBtn = ctx.API && j.jobSheet ? `<a class="btn s" href="/jobsheet/${encodeURIComponent(j.id)}" target="_blank" rel="noopener">${ico('sheet', 14)}Job sheet</a>` : '';
      const folderBtn = j.nasFolderPath ? `<button class="fpath mono" type="button" data-act="copy" data-path="${esc(j.nasFolderPath)}" title="Copy NAS folder path">${ico('copy', 13)}<span>${esc(j.nasFolderPath)}</span></button>` : '';
      const actionBar = `<div class="jws-actbar"><div class="moves">${k ? movesFor(j, k) : ''}</div><div class="jws-act-r">${sheetBtn}${folderBtn}</div></div>`;

      // Workspace sub-tabs
      const briefAlerts = (esc3 ? 1 : 0) + (stale ? 1 : 0) + (j.aiFlagged ? 1 : 0) + ch.length + (j.waiting ? 1 : 0) + (k === 'fix' && fx ? 1 : 0);
      const qcBadge = readiness && readiness.showStrip
        ? `<span class="chip${readiness.overall.state === 'ok' ? ' ok' : readiness.overall.state === 'bad' ? ' bad' : readiness.overall.state === 'wait' ? ' wait' : ''}">${esc(readiness.overall.label)}</span>`
        : '';
      const revItems = S.rev[j.id] || [];
      // the job review (slice 49): every finding on one list, loaded from the server, again when the job changes
      S.reviews = S.reviews || {};
      const rvc = S.reviews[j.id];
      if (ctx.hasReview(j) && (!rvc || (!rvc.busy && (rvc.version !== j.version || rvc.userId !== ME.id)))) {
        S.reviews[j.id] = { busy: true, version: j.version, userId: ME.id, data: rvc && rvc.data };
        ctx.RV.req('GET', '/api/jobs/' + encodeURIComponent(j.id) + '/review')
          .then((d) => { S.reviews[j.id] = { version: j.version, userId: ME.id, data: d }; }, (err) => { S.reviews[j.id] = { version: j.version, userId: ME.id, err: err.message }; })
          .then(() => { if (location.hash === '#job/' + j.id) renderJobWorkspace(ctx.job(j.id) || j); });
      }
      // live folder rescan on job open (slice 72 / P1-8): quietly sync new reports & kick off auto old-PDF compare (20 s cooldown)
      S.autoRescanAt = S.autoRescanAt || {};
      if (ctx.API && k && j.nasFolderPath && (Date.now() - (S.autoRescanAt[j.id] || 0) > 20000)) {
        S.autoRescanAt[j.id] = Date.now();
        ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/folder-sync?auto=1')
          .then((r) => {
            if (!r || r.skipped) return;
            const changed = !!(r.newFiles || r.codeCheck || r.preflight || r.qcChecklist || r.specChecked || r.pdfTextChecked || r.folderFilesChanged);
            const autoStarted = r.autoCompare === 'started';
            if (!changed && !autoStarted) return;
            if (S.reviews) delete S.reviews[j.id];
            if (S.refs) delete S.refs[j.id];
            const notes = [];
            if (r.newFiles) notes.push(`${r.newFiles} new/changed file${r.newFiles === 1 ? '' : 's'}`);
            if (r.specChecked) notes.push('spec check');
            if (r.pdfTextChecked) notes.push('PDF text check');
            if (r.codeCheck) notes.push('code check');
            if (r.preflight) notes.push('preflight');
            if (r.qcChecklist) notes.push('QC checklist');
            if (autoStarted) notes.push('comparing old ref PDF…');
            return ctx.reload().then(() => {
              if (notes.length) ctx.toast(`Folder updated: ${notes.join(' · ')}`);
              if (location.hash === '#job/' + j.id) ctx.render();
            });
          })
          .catch(() => {});
      }
      const rvData = S.reviews[j.id] && S.reviews[j.id].data;
      const rvOpen = rvData ? (rvData.myCounts || rvData.counts).open : 0;
      const tabBar = `<div class="jws-tabs" role="tablist" aria-label="Job workspace sections">` +
        (ctx.hasReview(j) ? `<button type="button" role="tab" data-jtab="review" aria-selected="${tab === 'review'}">Review${rvOpen ? ` <span class="chip acc" title="Findings to decide">${rvOpen}</span>` : rvData ? ' <span class="chip ok">done</span>' : ''}</button>` : '') +
        `<button type="button" role="tab" data-jtab="brief" aria-selected="${tab === 'brief'}">Brief &amp; Spec${briefAlerts ? ` <span class="chip acc">${briefAlerts}</span>` : ''}</button>` +
        `<button type="button" role="tab" data-jtab="qc" aria-selected="${tab === 'qc'}">QC &amp; Proofs ${qcBadge}</button>` +
        `<button type="button" role="tab" data-jtab="files" aria-selected="${tab === 'files'}">Files &amp; History <span class="mono muted">${(j.files || []).length} · v${j.version || 1}</span></button>` +
        `</div>`;

      // Shared disclosure helper
      const dsecOpen = (secKey, defOpen) => {
        const k2 = j.id + ':' + secKey;
        return Object.prototype.hasOwnProperty.call(S.dsec, k2) ? !!S.dsec[k2] : !!defOpen;
      };
      const renderDsec = (secKey, id, title, badgeHtml, summaryText, controlsHtml, bodyHtml, defOpen) => {
        const open = dsecOpen(secKey, defOpen);
        const bodyId = id + '-body';
        return `<section class="dsec" id="${id}" data-dsec="${secKey}" data-open="${open}">` +
          `<div class="dsec-hdr"><button class="dsec-tog" type="button" data-dsectog="${secKey}" aria-expanded="${open}" aria-controls="${bodyId}">` +
          `<span class="dsec-chev" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2.5 8 6 4 9.5"/></svg></span>` +
          `<span class="dsec-title">${title}</span>${badgeHtml || ''}${!open && summaryText ? `<span class="dsec-sum">${esc(summaryText)}</span>` : ''}</button>` +
          (controlsHtml ? `<div class="dsec-acts">${controlsHtml}</div>` : '') +
          `</div><div class="dsec-body" id="${bodyId}"${open ? '' : ' hidden'}>${bodyHtml}</div></section>`;
      };
      const defSec = (secKey, extra) => (root.QCReadiness ? root.QCReadiness.defaultSectionOpen(j, secKey, Object.assign({ readiness }, extra || {})) : true);

      let tabBody = '';

      if (tab === 'review' && ctx.hasReview(j)) {
        tabBody = renderReview(j, S.reviews[j.id] || {}, S);
      } else if (tab === 'brief' || tab === 'review') {
        const prev = j.parentJob ? `<button class="btn s" type="button" data-act="openfile" data-name="${esc(j.parentJob.jobNumber)} (approved)">Open prev ${esc(j.parentJob.jobNumber)}</button>` : '';
        const staleBox = stale ? `<div class="box acc"><h3>${ico('warn', 15)}Pool timeout · ${dur(Math.round((ctx.NOW - new Date(j.createdAt)) / 60000))}</h3><p>Unclaimed >60m · Teams alert sent.</p>${ctx.isLead() ? '<div class="act"><button class="btn s p" type="button" data-act="assign">Assign…</button></div>' : ''}</div>` : '';
        const aiBox = j.aiFlagged ? `<div class="box wait"><h3>${ico('flag', 15)}AI unsure (${Math.round((j.aiConfidence || 0.52) * 100)}%)</h3><p>Verify <b>${esc((j.lowConfidenceFields || []).join(', ') || 'fields')}</b> against source email.</p>${ctx.isLead() ? '<div class="act"><button class="btn s p" type="button" data-act="aifix">Review &amp; clear</button></div>' : ''}</div>` : '';
        const escBox = esc3 ? `<div class="box acc"><h3>${ico('warn', 15)}Escalated · QC Round ${j.qcCycle || 3}/3</h3><p>Manager decision required.</p>${ctx.isMgr() ? '<div class="act"><button class="btn s p" type="button" data-act="mgrapprove">Manager approve…</button><button class="btn s" type="button" data-act="reassign">Reassign…</button></div>' : ''}</div>` : '';
        const fmtChDate = (iso) => `${fmtDay(dayOf(iso))} ${hhmm(iso)}`;
        const cloud = ch.map((c, ci) => {
          const metaChips = [
            c.step ? `<span class="chip">Step: ${esc(c.step)}</span>` : '',
            c.todo ? `<span class="chip">ToDo: ${esc(c.todo)}</span>` : '',
            c.newDeadlineAt ? `<span class="chip acc mono">Due ${c.oldDeadlineAt ? `${fmtChDate(c.oldDeadlineAt)} → ` : ''}${fmtChDate(c.newDeadlineAt)}</span>` : '',
          ].filter(Boolean);
          const tasks = Array.isArray(c.tasks) ? c.tasks : [];
          const doneN = tasks.filter((_, ti) => S.ctick[`${j.id}:${ci}:${ti}`]).length;
          const taskHtml = tasks.length
            ? `<div class="chtasks"><div class="chtasks-hdr"><span>Tasks</span><span class="mono">${doneN}/${tasks.length}</span></div>` +
              tasks.map((t, ti) => {
                const k3 = `${j.id}:${ci}:${ti}`;
                const checked = !!S.ctick[k3];
                return `<label class="chtask${checked ? ' done' : ''}"><input type="checkbox" data-ctick="${esc(k3)}"${checked ? ' checked' : ''}><span>${esc(t)}</span></label>`;
              }).join('') + `</div>` : '';
          const uploads = Array.isArray(c.uploads) && c.uploads.length
            ? `<div class="chups">${c.uploads.map((u) => `<button class="chip chup mono" type="button" data-act="openfile" data-name="${esc(u)}">${ico('sheet', 12)}${esc(u)}</button>`).join('')}</div>` : '';
          const safeLink = c.link && /^https?:\/\//i.test(c.link) ? `<a class="btn s" href="${esc(c.link)}" target="_blank" rel="noopener noreferrer">WJT ↗</a>` : '';
          const detailHtml = c.detail ? (tasks.length ? `<details class="chraw"><summary>Full message</summary><p>${esc(c.detail)}</p></details>` : `<p>${esc(c.detail)}</p>`) : '';
          return `<div class="box acc chcard"><h3>${ico('bell', 15)}${esc(c.summary)}</h3><p class="meta">${hhmm(c.at)} · ${esc(c.via)}</p>` +
            (metaChips.length ? `<div class="chmeta">${metaChips.join('')}</div>` : '') + taskHtml + detailHtml + uploads +
            `<div class="act"><button class="btn s p" type="button" data-act="seen">Mark seen</button>${safeLink}${prev}</div></div>`;
        }).join('');
        const wObj = j.waiting;
        const wait = wObj ? `<div class="box wait"><h3>${ico('clock', 15)}${WAITON[wObj.on] || 'Waiting'} · SLA paused</h3><p>${esc(wObj.what)}</p><p class="meta">${esc(wObj.askedBy)} · ${hhmm(wObj.since)} (${dur(Math.round((ctx.NOW - new Date(wObj.since)) / 60000))} ago)${wObj.chased ? ` · chased ×${wObj.chased}` : ''}</p></div>` : '';
        const fix = k === 'fix' && fx ? `<div class="box acc"><h3>${ico('fix', 15)}${j.fixing ? 'Fixing' : 'Fix requested'} · R${j.qcCycle || 1}/3: ${esc(fx.types.map(cap).join(', '))}</h3><p>${esc(fx.note)}</p><p class="meta">${esc(fx.by)} · ${hhmm(fx.at)}</p>` +
          (fx.screenshot ? `<figure class="shot" style="max-width:360px">${lidShot()}<figcaption>${esc(fx.screenshotCaption || 'QC markup')}</figcaption></figure>` : '') + (prev ? `<div class="act">${prev}</div>` : '') + `</div>` : '';

        const para = (key, lang, text, th) => `<div><div class="lrow2"><span class="lang">${lang}</span><button class="flagbtn" type="button" data-act="flag" data-key="${j.id + key}" aria-pressed="${!!S.flags[j.id + key]}">${ico('flag', 13)}${S.flags[j.id + key] ? 'Flagged' : 'Flag unclear'}</button></div><div class="para${th ? ' th' : ''}${S.flags[j.id + key] ? ' flagged' : ''}"${th ? ' lang="th"' : ''}>${esc(text)}</div></div>`;
        const texts = j.sourceText
          ? `<section class="panel"><h3 class="h3">Brief</h3><div class="texts">${para('src', 'Original · ' + esc(j.sourceText.lang), j.sourceText.text)}${j.notesTh ? para('th', 'Thai', j.notesTh, true) : ''}</div></section>`
          : `<section class="panel"><h3 class="h3">Brief</h3><p class="empty" style="padding:4px 0">No text brief attached.${prev ? ' ' + prev : ''}</p></section>`;

        const pastH = `<section class="panel"><h3 class="h3">Past fixes · ${esc(j.brand.name)} <span class="mono">${past.length}</span></h3>` +
          (past.length ? past.map((f) => `<div class="fixrow"><b>${esc(cap(f.type))}</b> · ${esc(f.note)}<br><small class="mono">${esc(f.job)}</small><small> · ${esc(f.by)}</small></div>`).join('') : '<p class="empty" style="padding:4px 0">No past fixes logged.</p>') + `</section>`;

        const artPacks = j.artworkTexts || [];
        const ae = S.artEdit && S.artEdit.jobId === j.id ? S.artEdit : null;
        const aeForm = ae ? `<div class="artedit" style="margin-top:8px"><div class="aemeta">` +
          `<div class="fld"><label for="ae-label">Label</label><input class="field" id="ae-label" value="${esc(ae.label)}" placeholder="PL"></div>` +
          `<div class="fld"><label for="ae-lang">Lang</label><input class="field mono" id="ae-lang" value="${esc(ae.lang)}" maxlength="10"></div>` +
          `<div class="fld"><label for="ae-var">Variant</label><input class="field mono" id="ae-var" value="${esc(ae.variant || '')}"></div></div>` +
          `<div class="aerows">${ae.rows.map((r, i) => `<div class="aerow" data-aerow="${i}"><input class="field mono" data-aek value="${esc(r.k)}" placeholder="key"><textarea class="field" data-aev rows="2">${esc(r.v)}</textarea><button class="btn s" type="button" data-act="aedelrow" data-idx="${i}" title="Remove">×</button></div>`).join('')}</div>` +
          `<div class="act" style="display:flex;gap:6px;margin-top:8px"><button class="btn s" type="button" data-act="aeaddrow">${ico('plus', 13)}Add key</button><span style="flex:1"></span><button class="btn s" type="button" data-act="aecancel">Cancel</button><button class="btn s p" type="button" data-act="aesave">Save</button></div></div>` : '';
        const artBody = aeForm + (artPacks.length ? `<div style="margin-top:8px">` + artPacks.map((p) => {
          const ks = Object.keys(p.text || {});
          const rows = ks.map((key) => `<tr><td class="mono">${esc(key)}</td><td>${esc(p.text[key])}</td></tr>`).join('');
          return `<div class="artpack"><div class="artrow"><b>${esc(p.label || p.lang || p.id)}</b><span class="chip">${esc(p.lang || '')}</span><span class="mono muted">${ks.length} keys</span><span class="sp"></span>` +
            `<button class="btn s" type="button" data-act="artedit" data-pack="${esc(p.id)}">Edit</button>` +
            `<button class="btn s" type="button" data-act="artdl" data-pack="${esc(p.id)}">JSON</button>` +
            `<button class="btn s" type="button" data-act="artdel" data-pack="${esc(p.id)}" title="Remove">×</button></div>` +
            `<details class="artprev"><summary>Preview · ${esc(p.updatedBy || 'Studio')}</summary><table>${rows}</table></details></div>`;
        }).join('') + `</div>` : (!ae ? `<p class="muted" style="font-size:12.5px;margin-top:6px">No artwork text JSON attached.</p>` : ''));
        const artSec = renderDsec('artwork', 'sec-artwork', 'Artwork text', `<span class="chip">${artPacks.length}</span>`, artPacks.length ? artPacks.map((p) => p.label || p.lang || p.id).join(', ') : 'None',
          `<button class="btn s" type="button" data-act="artnew">${ico('plus', 13)}New</button><label class="btn s"><input type="file" id="artJsonFile" accept=".json,application/json" multiple hidden>${ico('plus', 13)}Upload…</label>`,
          artBody, defSec('artwork', { artEditOpen: !!ae }));

        tabBody = `${escBox}${staleBox}${aiBox}${cloud}${wait}${fix}<div class="jws-grid2">${texts}${pastH}</div>${artSec}`;
      } else if (tab === 'qc') {
        const cf = j.checkFiles;
        const lastVer = cf && cf.verifies && cf.verifies.length ? cf.verifies[cf.verifies.length - 1] : null;
        const verChip = lastVer ? (lastVer.ok ? '<span class="chip ok">Verified</span>' : '<span class="chip bad">Changed</span>') : '<span class="chip">Not verified</span>';
        const verForm = (ctx.API && ctx.isLead() && S.verOpen === j.id)
          ? `<div class="artedit" style="margin-top:8px"><div class="fgrid2"><label class="btn s"><input type="file" id="verAiInput" accept=".ai,.eps" hidden>${ico('plus', 13)}${S.verAi ? esc(S.verAi.name) : 'Choose .ai…'}</label>` +
            `<label class="btn s"><input type="file" id="verPdfInput" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}${S.verPdf ? esc(S.verPdf.name) : 'Choose PDF…'}</label></div>` +
            `<div class="act" style="display:flex;gap:6px;margin-top:8px"><button class="btn s p" type="button" data-act="vergo"${S.verAi || S.verPdf ? '' : ' disabled'}>Verify</button><button class="btn s" type="button" data-act="verclose">Cancel</button></div></div>` : '';
        const checkFilesSec = cf
          ? renderDsec('files', 'sec-qc-files', 'Files sent to check', verChip, `2 files · ${hhmm(cf.recordedAt)}`,
            ctx.API && ctx.isLead()
              ? `${j.nasFolderPath ? `<button class="btn s p" type="button" data-act="verfolder"${S.verBusy === j.id ? ' disabled' : ''}>${S.verBusy === j.id ? 'Verifying…' : 'Verify from folder'}</button>` : ''}<button class="btn s" type="button" data-act="veropen">Verify…</button>`
              : '',
            `<div class="cflist" style="margin-top:6px">` +
              [['.ai', cf.ai], ['PDF', cf.pdf]].map(([lbl, f]) => `<div class="cfrow"><span class="chip">${lbl}</span><span class="mono cfna">${esc(f.name)}</span><small class="mono">${fmtBytes(f.size)} · ${hhmm(f.modifiedAt)} · <span title="${esc(f.sha256)}">${esc(f.sha256.slice(0, 10))}</span></small></div>`).join('') +
              `</div><p class="cfmeta">${esc(cf.recordedBy || 'Operator')} · ${hhmm(cf.recordedAt)}${lastVer ? ` · <b class="${lastVer.ok ? 'cfok' : 'cfbad'}">${lastVer.ok ? '✓ ' : '⚠ '}${esc(lastVer.detail)}</b>` : ''}</p>${verForm}`,
            defSec('files', { verOpen: S.verOpen === j.id }))
          : `<section class="dsec" id="sec-qc-files"><div class="dsec-hdr"><span class="dsec-title" style="padding:4px 6px">Files sent to check</span><span class="chip">Pending</span></div></section>`;

        const artPacks = j.artworkTexts || [];
        const pdfChecks = j.pdfChecks || [];
        const lastPdfChk = pdfChecks.length ? pdfChecks[pdfChecks.length - 1] : null;
        const canPdfChk = !!(ctx.API && (ctx.isLead() || ctx.own(j)) && artPacks.length);
        const pdfChkChip = !lastPdfChk ? '<span class="chip">Pending</span>' : lastPdfChk.noLiveText ? '<span class="chip wait">Outlined</span>'
          : ((lastPdfChk.summary.differs === 0 && lastPdfChk.summary.missing === 0) ? `<span class="chip ok">All ${lastPdfChk.summary.total} found</span>`
          : `<span class="chip bad">${lastPdfChk.summary.differs} diff · ${lastPdfChk.summary.missing} miss</span>`) + (lastPdfChk.textFrom ? ' <span class="chip wait" title="PDF outlined: checked on the .ai\'s live text">.ai text</span>' : '');
        const renderPdfDiff = (parts) => (parts || []).map((p) => (p.type === 'del' ? `<del class="pdfchk-del">${esc(p.text)}</del>` : p.type === 'add' ? `<ins class="pdfchk-add">${esc(p.text)}</ins>` : esc(p.text))).join('');
        const renderPdfBody = (c) => {
          if (!c) return `<p class="muted" style="font-size:12.5px;margin-top:6px">${artPacks.length ? 'Upload PDF to check live text.' : 'Attach artwork text in Brief & Spec first.'}</p>`;
          const meta = `<p class="cfmeta">${esc(c.fileName)} · ${esc(c.packLabel || c.lang)} · ${c.pageCount}p · ${hhmm(c.at)} · ${esc(c.by)}</p>`;
          if (c.noLiveText) return `<div class="pdfchk-warn">⚠ ${esc(c.message || 'Outlined text.')}</div>${meta}`;
          const aiNote = c.textFrom ? `<div class="pdfchk-warn">⚠ Outlined PDF: checked on the live text of <b>${esc(c.textFrom.fileName)}</b> (.ai spec check ${dayOf(c.textFrom.at) === ctx.TODAY ? hhmm(c.textFrom.at) : fmtDay(dayOf(c.textFrom.at))} · ${esc(c.textFrom.by)} · ${c.textFrom.frames} text frames). If the .ai changed since, run its spec check again. Visual compare against the last approved PDF stays the main check.</div>` : '';
          const ord = { differs: 0, missing: 1, found: 2 };
          const sorted = (c.items || []).slice().sort((a, b) => (ord[a.status] ?? 9) - (ord[b.status] ?? 9));
          const rows = sorted.map((it) => {
            const badge = it.status === 'found' ? '<span class="chip ok">✓ Found</span>' : it.status === 'differs' ? '<span class="chip acc">△ Differs</span>' : '<span class="chip wait">⚠ Missing</span>';
            const right = [it.page ? `p.${it.page}` : '', it.status === 'differs' && it.similarity != null ? `${Math.round(it.similarity * 100)}%` : ''].filter(Boolean).join(' · ');
            const detail = it.status === 'differs' ? `<div class="pdfchk-diff">${renderPdfDiff(it.diff)}</div>` : it.status === 'missing' ? `<div class="pdfchk-exp">Expected: ${esc(it.expected)}</div>` : '';
            return `<div class="pdfchk-row"><div class="pdfchk-top">${badge}<span class="mono pdfchk-k">${esc(it.key)}</span>${right ? `<small class="mono">${esc(right)}</small>` : ''}</div>${detail}</div>`;
          }).join('');
          return `${aiNote}<div class="pdfchk-list">${rows}</div>${meta}`;
        };
        const pdfChkControls = canPdfChk
          ? `${artPacks.length > 1 ? `<select id="pdfChkPack" class="field pdfchk-sel" aria-label="Text pack">${artPacks.map((p, idx) => `<option value="${esc(p.id)}"${idx === artPacks.length - 1 ? ' selected' : ''}>${esc(p.label || p.lang || p.id)}</option>`).join('')}</select>` : ''}<label class="btn s"><input type="file" id="pdfChkFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}Check PDF…</label>` : '';
        const pdfCheckSec = renderDsec('pdf', 'sec-qc-pdf', 'PDF text check', pdfChkChip, lastPdfChk ? `${lastPdfChk.packLabel || lastPdfChk.lang}` : 'Ready', pdfChkControls, renderPdfBody(lastPdfChk), defSec('pdf'));

        const specChecks = j.specChecks || [];
        const lastSpec = specChecks.length ? specChecks[specChecks.length - 1] : null;
        const canSpecChk = !!(ctx.API && (ctx.isLead() || ctx.own(j)));
        const specChip = !lastSpec ? (j.jobSheet ? '<span class="chip">Ready</span>' : '<span class="chip">No XML</span>') : lastSpec.noJobSheet ? '<span class="chip">No XML</span>'
          : lastSpec.summary.fail > 0 ? `<span class="chip bad">${lastSpec.summary.fail} fail · ${lastSpec.summary.warn} warn</span>`
          : lastSpec.summary.warn > 0 ? `<span class="chip wait">${lastSpec.summary.pass} pass · ${lastSpec.summary.warn} warn</span>`
          : `<span class="chip ok">All ${lastSpec.summary.pass} pass</span>`;
        const renderSpecBody = (sc) => {
          if (!sc) return `<p class="muted" style="font-size:12.5px;margin-top:6px">${j.jobSheet ? 'Upload PDF or run Check specs in Illustrator.' : 'No job XML attached.'}</p>`;
          const srcTag = sc.source === 'ai' ? '.ai' : 'PDF';
          const meta = `<p class="cfmeta"><span class="chip">${srcTag}</span> ${esc(sc.fileName)} · ${hhmm(sc.at)} · ${esc(sc.by)}</p>`;
          const noXml = sc.noJobSheet ? `<div class="pdfchk-warn">${esc(sc.message || 'No job XML.')} Job colours, sizes and bleed were not checked.</div>` : '';
          if (sc.noJobSheet && !(sc.rows || []).length) return `${noXml}${meta}`;
          // grouped: Fail and Warn open, Pass folded (it needs nothing)
          const row = (r) => {
            const off = r.offenders && r.offenders.length ? `<ul class="spec-off mono">${r.offenders.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : '';
            return `<div class="pdfchk-row"><div class="pdfchk-top"><span class="pdfchk-k">${esc(r.label)}</span>${r.actual ? `<small class="mono">${esc(r.actual)}</small>` : ''}</div><div class="pdfchk-exp">${esc(r.detail)}</div>${off}</div>`;
          };
          const groups = [['fail', 'bad', '✕ Fail'], ['warn', 'wait', '⚠ Warn'], ['pass', 'ok', '✓ Pass']].map(([st, cls, lbl]) => {
            const list = (sc.rows || []).filter((r) => r.status === st);
            return list.length ? `<details class="spec-grp"${st === 'pass' ? '' : ' open'}><summary><span class="chip ${cls}">${lbl}</span> ${list.length}</summary><div class="pdfchk-list">${list.map(row).join('')}</div></details>` : '';
          }).join('');
          return `${noXml}${groups}${meta}`;
        };
        const specControls = canSpecChk && j.jobSheet ? `<label class="btn s"><input type="file" id="specPdfFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}Check specs…</label>` : '';
        const specCheckSec = renderDsec('spec', 'sec-qc-spec', 'Spec check', specChip, lastSpec ? (lastSpec.source === 'ai' ? '.ai' : 'PDF') : '', specControls, renderSpecBody(lastSpec), defSec('spec'));

        const vComps = j.visualCompares || [];
        const lastVc = vComps.length ? vComps[vComps.length - 1] : null;
        const vcChip = !lastVc ? '<span class="chip">Pending</span>' : lastVc.identical ? '<span class="chip ok">✓ Identical</span>' : lastVc.summary.unexpected > 0 ? `<span class="chip bad">${lastVc.summary.unexpected} unexp</span>` : `<span class="chip ok">${lastVc.summary.expected} expected</span>`;
        const vcMeta = lastVc
          ? `<p class="cfmeta" style="margin-top:8px">${lastVc.identical ? 'No visual changes' : `${lastVc.summary.total} regions (${lastVc.summary.expected} exp, ${lastVc.summary.unexpected} unexp)`} · ${esc(lastVc.refFileName)} vs ${esc(lastVc.newFileName)} · ${lastVc.dpi} dpi · ${hhmm(lastVc.at)}</p>`
          : `<p class="muted" style="font-size:12.5px;margin-top:6px">${j.referencePdf ? `Ref PDF: <b>${esc(j.referencePdf.fileName)}</b>` : 'Compare against approved reference PDF.'}</p>`;
        const vcControls = `${ctx.API && ctx.isLead() ? `<label class="btn s"><input type="file" id="refPdfFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}Ref PDF…</label>` : ''}<button class="btn s p" type="button" data-act="viscmp">Visual compare…</button>`;
        const visualCmpSec = renderDsec('visual', 'sec-qc-visual', 'Visual compare', vcChip, lastVc ? '' : 'Ready', vcControls, vcMeta, defSec('visual'));

        const ccr = j.folderScan && j.folderScan.codeCheck;
        const codeCheckSec = ccr
          ? (() => {
            const ccrChip = ccr.status === 'pass' ? '<span class="chip ok">✓ Pass</span>'
              : ccr.status === 'fail' ? '<span class="chip bad">✕ Fail</span>'
              : ccr.status === 'warn' ? '<span class="chip wait">⚠ Warn</span>'
              : '<span class="chip">Skipped</span>';
            let body = '';
            if (ccr.kind === 'skipped') {
              body = `<p class="muted" style="font-size:12.5px;margin-top:6px">Skipped${ccr.skippedBy ? ` by <b>${esc(ccr.skippedBy)}</b>` : ''}${ccr.date ? ` · ${esc(ccr.date)}` : ''}.</p>`;
            } else {
              const blocks = (ccr.codes || []).map((cd) => {
                const rows = (cd.checks || []).map((m) => {
                  const b = m.status === 'pass' ? '<span class="chip ok">✓ Pass</span>' : m.status === 'warn' ? '<span class="chip wait">⚠ Warn</span>' : '<span class="chip bad">✕ Fail</span>';
                  const exp = m.expected ? ` <small class="muted">(exp ${esc(m.expected)}${m.tolerance ? ` ${esc(m.tolerance)}` : ''})</small>` : '';
                  return `<div class="pdfchk-row"><div class="pdfchk-top">${b}<span class="pdfchk-k">${esc(m.name)}</span><small class="mono">${esc(m.value)}</small>${exp}</div></div>`;
                }).join('');
                return `<div style="margin-top:6px"><p class="cfmeta" style="margin:0 0 4px"><b>${esc(cd.type)}</b> <span class="mono">${esc(cd.value)}</span></p><div class="pdfchk-list">${rows}</div></div>`;
              }).join('');
              body = (blocks || '<p class="muted" style="font-size:12.5px;margin-top:6px">No code details.</p>') +
                `<p class="cfmeta">${esc(ccr.fileName)}${ccr.date ? ` · ${esc(ccr.date)}` : ''}</p>`;
            }
            const sum = ccr.kind === 'skipped' ? 'Skipped' : `${(ccr.codes || []).length} code${(ccr.codes || []).length === 1 ? '' : 's'}`;
            return renderDsec('codechk', 'sec-qc-codechk', 'Code check report', ccrChip, sum, '', body, ccr.status === 'fail' || ccr.status === 'warn');
          })()
          : '';

        const pfr = j.folderScan && j.folderScan.preflight;
        const preflightSec = pfr
          ? (() => {
            const s = pfr.summary || { errors: 0, warnings: 0, fixes: 0 };
            const pfrChip = pfr.status === 'fail' ? `<span class="chip bad">${s.errors} err${s.warnings ? ` · ${s.warnings} warn` : ''}</span>`
              : pfr.status === 'warn' ? `<span class="chip wait">${s.warnings} warn</span>`
              : '<span class="chip ok">✓ Pass</span>';
            const rows = (pfr.items || []).map((it) => {
              const b = it.severity === 'error' ? '<span class="chip bad">✕ Error</span>'
                : it.severity === 'warning' ? '<span class="chip wait">⚠ Warn</span>'
                : '<span class="chip ok">✓ Fix</span>';
              const loc = [it.count ? `${it.count}×` : '', it.page ? `p.${it.page}` : ''].filter(Boolean).join(' · ');
              return `<div class="pdfchk-row"><div class="pdfchk-top">${b}<span class="pdfchk-k">${esc(it.message)}</span>${loc ? `<small class="mono">${esc(loc)}</small>` : ''}</div></div>`;
            }).join('');
            const meta = `<p class="cfmeta">${esc(pfr.fileName)}${pfr.profile ? ` · ${esc(pfr.profile)}` : ''}${pfr.pdfVersion ? ` · PDF ${esc(pfr.pdfVersion)}` : ''}${pfr.date ? ` · ${esc(pfr.date)}` : ''}</p>`;
            const body = (rows ? `<div class="pdfchk-list">${rows}</div>` : '<p class="muted" style="font-size:12.5px;margin-top:6px">No errors or warnings.</p>') + meta;
            return renderDsec('preflight', 'sec-qc-preflight', 'Preflight report', pfrChip, pfr.profile || `${s.errors} err · ${s.warnings} warn`, '', body, pfr.status === 'fail' || pfr.status === 'warn');
          })()
          : '';

        const qcc = j.folderScan && j.folderScan.qcChecklist && j.folderScan.qcChecklist.status !== 'blank' ? j.folderScan.qcChecklist : null;
        const checklistSec = qcc
          ? (() => {
            const qccChip = qcc.status === 'pass' ? '<span class="chip ok">✓ Signed</span>'
              : qcc.status === 'fail' ? '<span class="chip bad">✕ Issue</span>'
              : '<span class="chip wait">⚠ Incomplete</span>';
            const stageRows = (qcc.stages || []).map((st) => {
              const b = st.signed && (st.total === 0 || st.checked === st.total) ? '<span class="chip ok">✓ Signed</span>'
                : st.signed || st.checked > 0 ? '<span class="chip bad">✕ Incomplete</span>'
                : '<span class="chip">○ Pending</span>';
              const who = st.signer ? ` · ${esc(st.signer)}` : '';
              const when = st.signedAt ? ` · ${fmtDay(dayOf(st.signedAt))} ${hhmm(st.signedAt)}` : '';
              return `<div class="pdfchk-row"><div class="pdfchk-top">${b}<span class="pdfchk-k">${esc(st.role)}</span><small class="mono">${st.checked}/${st.total} boxes</small><small class="muted">${who}${when}</small></div></div>`;
            }).join('');
            const warnHtml = qcc.reasons && qcc.reasons.length ? `<div class="pdfchk-warn">⚠ ${esc(qcc.reasons.join(' '))}</div>` : '';
            const metaParts = [qcc.fileName, qcc.foundJobNumber ? `Job ${qcc.foundJobNumber}` : '', qcc.jobType, qcc.program, qcc.printProcess].filter(Boolean);
            const body = `${warnHtml}<div class="pdfchk-list">${stageRows}</div><p class="cfmeta">${esc(metaParts.join(' · '))}</p>`;
            const signedN = (qcc.stages || []).filter((s) => s.signed).length;
            const qccCtl = canSpecChk ? `<label class="btn s"><input type="file" data-chkpdf accept=".pdf,application/pdf" hidden>${ico('plus', 13)}Upload PDF…</label>` : '';
            return renderDsec('checklist', 'sec-qc-checklist', 'QC checklist PDF', qccChip, `${signedN}/${(qcc.stages || []).length} signed`, qccCtl, body, qcc.status === 'fail' || qcc.status === 'warn');
          })()
          : '';

        const pastQcItems = pastItemsFor(j);
        const pastQcChecked = pastQcItems.filter((it) => it.checked || (it.decision && it.decision.decision === 'accept')).length;
        const pastQcSec = pastQcItems.length
          ? (() => {
            const allOk = pastQcChecked === pastQcItems.length;
            const chip = allOk ? `<span class="chip ok">✓ ${pastQcChecked}/${pastQcItems.length} checked</span>` : `<span class="chip wait">${pastQcChecked}/${pastQcItems.length} checked</span>`;
            const ctl = ctx.hasReview(j) ? `<button class="btn s" type="button" data-jtab="review">Open Review</button>` : '';
            const rows = pastQcItems.map((it) => {
              const om = PAST_ORIGIN_META[it.origin] || PAST_ORIGIN_META.brand;
              const st = rvStagesOf(it);
              const stageBadge = (lbl, dec) => (!dec ? '' : dec.decision === 'accept' ? `<span class="chip ok">${lbl} ✓ ${esc(dec.by)}</span>` : dec.decision === 'flag' ? `<span class="chip wait">${lbl} ⚑ ${esc(dec.by)}</span>` : `<span class="chip bad">${lbl} ✕ ${esc(dec.by)}</span>`);
              const badges = [stageBadge('A/O', st.op), stageBadge('QC', st.qc)].filter(Boolean).join(' ') || '<span class="chip">○ Not checked</span>';
              const notes = [st.op && st.op.note ? `A/O: ${st.op.note}` : '', st.qc && st.qc.note ? `QC: ${st.qc.note}` : ''].filter(Boolean).join(' · ');
              return `<div class="qcpast-row"><div class="qcpast-top">${badges}<span class="chip${om.cls ? ' ' + om.cls : ''}">${om.label}</span><span class="qcpast-t">${esc(it.title)}</span></div><div class="qcpast-meta">${esc(it.source)}${notes ? ` · ${esc(notes)}` : ''}</div></div>`;
            }).join('');
            return renderDsec('past', 'sec-qc-past', 'Past mistakes', chip, `${pastQcChecked}/${pastQcItems.length} checked`, ctl, `<div class="qcpast-list">${rows}</div>`, j.status === 'QC_PENDING' && !allOk);
          })()
          : '';

        const qcKeysPresent = ['files', 'pdf', 'spec', 'visual']
          .concat(ccr ? ['codechk'] : [])
          .concat(pfr ? ['preflight'] : [])
          .concat(qcc ? ['checklist'] : [])
          .concat(pastQcItems.length ? ['past'] : []);
        const allQcOpen = qcKeysPresent.every((sk) => dsecOpen(sk, sk === 'past' ? (j.status === 'QC_PENDING' && pastQcChecked < pastQcItems.length) : defSec(sk, { verOpen: sk === 'files' && S.verOpen === j.id })));
        const canRescan = !!(ctx.API && j.nasFolderPath && (ctx.isLead() || ctx.own(j)));
        const rescanBtn = canRescan ? `<button class="btn s" type="button" data-act="rescan"${S.rescanBusy === j.id ? ' disabled' : ''}>${S.rescanBusy === j.id ? 'Scanning…' : 'Rescan folder'}</button>` : '';
        const qcStrip = readiness
          ? `<section class="qcstrip ${readiness.overall.state}" aria-label="QC readiness">` +
            `<div class="qcstrip-top"><h3>QC readiness</h3><span class="chip${readiness.overall.state === 'ok' ? ' ok' : readiness.overall.state === 'bad' ? ' bad' : readiness.overall.state === 'wait' ? ' wait' : ''}">${esc(readiness.overall.label)}</span>` +
            `<span style="flex:1"></span>${rescanBtn}<button class="qcstrip-act" type="button" data-qcexpand="${allQcOpen ? 'reset' : 'all'}">${allQcOpen ? 'Collapse clean' : 'Expand all'}</button></div>` +
            `<div class="qcstrip-pills">${readiness.items.map((it) =>
              `<button class="qcpill ${it.state}" type="button" data-qcjump="${it.key}" title="${esc(it.title + ': ' + it.detail)}">` +
              `<span class="qcp-k">${esc(it.title)}</span><span class="qcp-v"><span aria-hidden="true">${it.icon}</span><span>${esc(it.label)}</span></span></button>`
            ).join('')}</div></section>` : '';

        const qcVerdict = (k === 'check' && ctx.isLead() && root.QCReadiness && root.QCReadiness.computeQcVerdict)
          ? root.QCReadiness.computeQcVerdict(j, { readiness, review: rvData, allowedTypes: M.mistakeTypes })
          : null;
        const qcVerdictHtml = qcVerdict
          ? (() => {
            const listItems = (qcVerdict.issues.length ? qcVerdict.issues : qcVerdict.warnings).slice(0, 4);
            const extraN = (qcVerdict.issues.length ? qcVerdict.issues.length : qcVerdict.warnings.length) - listItems.length;
            const listHtml = listItems.length
              ? `<ul class="qcv-list">${listItems.map((it) => `<li><b>${esc(it.source)}:</b> ${esc(it.text)}</li>`).join('')}${extraN > 0 ? `<li class="muted">+${extraN} more…</li>` : ''}</ul>`
              : '';
            const acts = qcVerdict.verdict === 'approve'
              ? `<button class="btn s p" type="button" data-act="approve">${ico('check', 14)}Approve</button><button class="btn s" type="button" data-act="fix">Request fix</button>`
              : qcVerdict.verdict === 'fix'
                ? `<button class="btn s p" type="button" data-act="fix">${ico('fix', 14)}Request fix (pre-filled)</button><button class="btn s ghost" type="button" data-act="approve">Approve anyway</button>`
                : `${readiness && readiness.byKey.files && readiness.byKey.files.state === 'wait' && ctx.API && j.nasFolderPath ? `<button class="btn s p" type="button" data-act="verfolder">Verify from folder</button>` : ctx.API ? `<button class="btn s p" type="button" data-jtab="review">Open Review</button>` : ''}<button class="btn s" type="button" data-act="approve">Approve</button><button class="btn s" type="button" data-act="fix">Request fix</button>`;
            return `<section class="qcverdict ${esc(qcVerdict.tone)}" aria-label="QC proposed verdict">` +
              `<div class="qcv-top"><div><b>${esc(qcVerdict.headline)}</b><small>${esc(qcVerdict.summary)}</small></div><div class="qcv-acts">${acts}</div></div>${listHtml}</section>`;
          })()
          : '';

        const roundDiff = (root.QCReadiness && root.QCReadiness.computeRoundDiff)
          ? root.QCReadiness.computeRoundDiff(j)
          : null;
        const roundDiffHtml = roundDiff
          ? (() => {
            const fChip = (lbl, st) => st === 'changed'
              ? `<span class="chip ok">${lbl} updated</span>`
              : st === 'unchanged'
                ? `<span class="chip${roundDiff.samePdfWarning && lbl === 'PDF' ? ' bad' : ' wait'}">${lbl} unchanged</span>`
                : '';
            const chips = [fChip('.ai', roundDiff.files.ai), fChip('PDF', roundDiff.files.pdf)].filter(Boolean).join(' ');
            const askHtml = roundDiff.ask
              ? `<p class="rdiff-ask"><b>Round ${roundDiff.round} asked (${esc(roundDiff.ask.by)}):</b> ${esc((roundDiff.ask.types || []).map(cap).join(', '))}${roundDiff.ask.note ? ` — ${esc(roundDiff.ask.note)}` : ''}</p>`
              : '';
            const warnHtml = roundDiff.samePdfWarning
              ? `<p class="rdiff-warn">⚠ Exported PDF matches Round ${roundDiff.round} byte-for-byte — verify a fresh PDF was exported.</p>`
              : '';
            const rows = [];
            if (roundDiff.fixed.length) {
              rows.push(`<div class="rdiff-row ok"><b>✓ Fixed (${roundDiff.fixed.length}):</b> ${roundDiff.fixed.map((x) => `${esc(x.source)}: ${esc(x.label)}`).join(' · ')}</div>`);
            }
            if (roundDiff.remaining.length) {
              rows.push(`<div class="rdiff-row bad"><b>✕ Still failing (${roundDiff.remaining.length}):</b> ${roundDiff.remaining.map((x) => `${esc(x.source)}: ${esc(x.label)}`).join(' · ')}</div>`);
            }
            if (roundDiff.regressions.length) {
              rows.push(`<div class="rdiff-row bad"><b>✕ New issue (${roundDiff.regressions.length}):</b> ${roundDiff.regressions.map((x) => `${esc(x.source)}: ${esc(x.label)}`).join(' · ')}</div>`);
            }
            if (roundDiff.unchangedChecks.length) {
              rows.push(`<div class="rdiff-row muted">${roundDiff.unchangedChecks.map(esc).join(' · ')}</div>`);
            }
            return `<section class="rdiff" aria-label="Changes since Round ${roundDiff.round}">` +
              `<div class="rdiff-top"><b>Since Round ${roundDiff.round}</b><div class="rdiff-chips">${chips}</div></div>` +
              `${askHtml}${warnHtml}${rows.join('')}</section>`;
          })()
          : '';

        tabBody = `${qcStrip}${roundDiffHtml}${qcVerdictHtml}<div class="jws-qcgrid">${checkFilesSec}${pdfCheckSec}${specCheckSec}${visualCmpSec}</div>${codeCheckSec}${preflightSec}${checklistSec}${pastQcSec}`;
      } else {
        const fsc = j.folderScan;
        const canRescan = !!(ctx.API && j.nasFolderPath && (ctx.isLead() || ctx.own(j)));
        const rescanBtn = canRescan ? ` <button class="btn s" type="button" data-act="rescan"${S.rescanBusy === j.id ? ' disabled' : ''}>${S.rescanBusy === j.id ? 'Scanning…' : 'Rescan folder'}</button>` : '';
        const folderRead = fsc ? `<p class="muted" style="margin:0 0 6px">Job folder read ${dayOf(fsc.at) === ctx.TODAY ? hhmm(fsc.at) : fmtDay(dayOf(fsc.at))} · ${Object.keys(fsc.files || {}).length} files by role · new client files raise a change alert</p>` : '';
        const filesList = (j.files || []).length
          ? `<section class="panel"><h3 class="h3">Job folder files <span class="mono">${j.files.length}</span>${rescanBtn}</h3>${folderRead}` +
            j.files.map((f) => `<div class="file${ch.some((c) => c.summary.includes(f.name) || (c.uploads || []).includes(f.name)) ? ' changed' : ''}"><button class="link name mono" type="button" data-act="openfile" data-name="${esc(f.name)}">${esc(f.name)}</button><small>${esc(f.kind)} · ${esc(f.from)}</small></div>`).join('') + `</section>`
          : `<section class="panel"><h3 class="h3">Job folder files${rescanBtn}</h3>${folderRead}<p class="empty" style="padding:4px 0">No files listed.</p></section>`;

        const emailCard = j.sourceEmail
          ? `<section class="panel"><h3 class="h3">Source email <span class="mono">${esc(j.sourceEmail.from)}</span></h3><div class="email"><div class="hdr"><b>${esc(j.sourceEmail.subject)}</b> · ${hhmm(j.sourceEmail.receivedAt)}</div>${esc(j.sourceEmail.body)}</div></section>`
          : '';

        const revTable = `<section class="rev" aria-label="Audit history"><table><thead><tr><th>When</th><th>Event</th><th>By</th></tr></thead><tbody>` +
          revItems.map((r) => `<tr><td class="mono">${dayOf(r.at) === ctx.TODAY ? hhmm(r.at) : fmtDay(dayOf(r.at))}</td><td>${esc(r.text)}</td><td class="muted">${esc(r.by)}</td></tr>`).join('') +
          `</tbody></table></section>`;

        // approved copy PDFs read for the Illustrator panel: each can be saved as an F8 JSON (server mode)
        const copies = j.labellingCopies || [];
        const copyList = copies.length
          ? `<section class="panel"><h3 class="h3">Approved copy (F8) <span class="mono">${copies.length}</span></h3>` +
            copies.map((c) => `<div class="file"><span class="name mono">${esc(c.fileName)}</span><small>${(c.fields || []).length} fields · ${(c.units || []).length} pieces${c.nutrition ? ' · nutrition table' : ''}</small>` +
              (ctx.API ? ` <button class="btn s" type="button" data-act="f8json" data-copy="${esc(c.id)}" title="Fields, Y/N flags, copy by language and the nutrition table, as JSON">F8 JSON ↓</button>` : '') + `</div>`).join('') + `</section>`
          : '';
        // the job's ref: the earlier job it starts from (XML / client's reference_job folder / same tags), and jobs it could be
        S.refs = S.refs || {};
        const rf = S.refs[j.id];
        if (ctx.API && !rf) {
          S.refs[j.id] = { busy: true };
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/ref', { headers: { 'x-studio-user-id': ME.id } })
            .then((r) => r.json().then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((d) => { S.refs[j.id] = { data: d }; }, (err) => { S.refs[j.id] = { err: err.message }; })
            .then(() => ctx.render());
        }
        const canRef = ctx.API && (ctx.isLead() || (j.assignee && j.assignee.id === ME.id));
        const VIA = { xml: 'previous Ref. in the job XML', folder: "client's reference_job folder", tags: 'same tags as an earlier job', manual: 'set by hand' };
        const tagChips = (list) => (list || []).map((t) => `<span class="chip mono">${esc(t)}</span>`).join(' ');
        let refBody = '';
        const rd = rf && rf.data;
        if (!ctx.API) refBody = j.parentJob ? `<p><b class="mono">${esc(j.parentJob.jobNumber)}</b></p>` : '<p class="empty" style="padding:4px 0">No ref.</p>';
        else if (!rf || rf.busy) refBody = '<p class="empty" style="padding:4px 0">Looking for the ref…</p>';
        else if (rf.err) refBody = `<p class="empty"><b>Could not load the ref:</b> ${esc(rf.err)}</p>`;
        else {
          const m = rd.ref && rd.ref.match;
          refBody = rd.ref
            ? `<div class="refnow"><b class="mono">${esc(rd.ref.jobNumber)}</b>${m && m.jobName ? ` <span class="muted mono">${esc(m.jobName)}</span>` : ''}` +
              `<div class="muted" style="margin-top:4px">${m ? esc(VIA[m.via] || m.via) + ` · ${esc(m.by)}` : ''}${rd.ref.id ? '' : ' · not in Studio PM'}${m && m.folders ? ` · ${m.folders} reference folder${m.folders > 1 ? 's' : ''}` : ''}</div>` +
              (m && m.shared && m.shared.length ? `<div style="margin-top:6px">matched on ${tagChips(m.shared)}</div>` : '') + `</div>`
            : `<p class="empty" style="padding:4px 0">No ref${rd.ref === null && j.refMatch && j.refMatch.via === 'manual' ? ' (removed by hand)' : ''}.${rd.hasRefFolder ? '' : ' This job has no job folder, so the client\'s reference_job folder is not read.'}</p>`;
          if (rd.suggestions.length) {
            refBody += `<h4 class="h3" style="margin-top:10px;font-size:13px">${rd.ref ? 'Other jobs it could be' : 'Jobs it could be'}</h4>` +
              rd.suggestions.map((s) => `<div class="file"><span class="name mono">${esc(s.jobNumber)}</span><small>${esc(s.jobName)} · ${Math.round(s.score * 100)}%${s.exact ? ' · same tags' : ''}${s.source !== 'job' ? ' · in reference folder' : ''}</small>` +
                `<div style="margin-top:4px">${tagChips(s.shared)}</div>` +
                (canRef ? ` <button class="btn s" type="button" data-act="refuse" data-num="${esc(s.jobNumber)}">Use as ref</button>` : '') + `</div>`).join('');
          }
          if (canRef && S.refEdit === j.id) {
            refBody += `<div class="act" style="display:flex;gap:6px;margin-top:8px"><input class="field mono" id="refNum" placeholder="Job number of the ref" style="flex:1"><button class="btn s p" type="button" data-act="refset">Set ref</button><button class="btn s" type="button" data-act="refcancel">Cancel</button></div>`;
          }
        }
        const refCtl = canRef && rd ? `<button class="btn s" type="button" data-act="refedit">Change ref…</button>${rd.ref ? ' <button class="btn s" type="button" data-act="refclear">Remove</button>' : ''}` : '';
        const refSec = `<section class="panel"><h3 class="h3">Ref ${refCtl}</h3>${refBody}</section>`;
        const refPdfList = rd && rd.pdfs && rd.pdfs.length ? rd.pdfs : [];

        // the old job's PDF compared with that copy: a change list without the .ai (server mode; nothing is kept)
        const op = (S.oldPdf || {})[j.id] || (j.oldPdfCheck ? { name: j.oldPdfCheck.fileName, res: j.oldPdfCheck, saved: true } : null);
        const oldPdfCtl = ctx.API && copies.length
          ? `<label class="btn s"><input type="file" id="oldPdfFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}Old job PDF → change list…</label>` +
            (refPdfList.length ? ` <select class="field s" id="refPdfPick" aria-label="Ref PDF"><option value="">Ref PDF…</option>${refPdfList.map((p, i) => `<option value="${i}">${esc(p.name)}</option>`).join('')}</select>` : '') : '';
        const opMark = (t) => esc(t).replace(/\[\[/g, '<mark>').replace(/\]\]/g, '</mark>');
        const opRows = (list) => `<section class="rev oldpdf"><table><thead><tr><th>Level</th><th>Field</th><th>Old PDF</th><th>Approved copy</th><th>Where (old PDF)</th></tr></thead><tbody>` +
          list.map((c) => `<tr><td><span class="chip ${c.level === 'sure' ? 'ok' : c.level === 'likely' ? 'acc' : 'wait'}">${c.level === 'maybe' ? 'check' : c.level}</span>${c.ocr ? ' <span class="chip wait" title="Read by OCR: check the PDF">OCR</span>' : ''}</td>` +
            `<td>${esc(c.field)}${c.lang ? ` <span class="muted">(${esc(c.lang)})</span>` : ''}</td><td class="mono">${esc(c.was) || '—'}</td><td class="mono d">${esc(c.now) || '—'}</td><td class="muted">p${c.page} ${opMark(c.context)}</td></tr>`).join('') +
          `</tbody></table></section>`;
        let oldPdfBody = '';
        if (op && op.busy) oldPdfBody = `<p class="empty">Reading ${esc(op.name)}… (an outlined PDF is read by OCR: about a minute)</p>`;
        else if (op && op.err) oldPdfBody = `<p class="empty"><b>Could not compare:</b> ${esc(op.err)}</p>`;
        else if (op && op.res) {
          const r = op.res, main = r.changes.filter((c) => !c.small), small = r.changes.filter((c) => c.small);
          const absent = r.notFound.filter((n) => n.reason === 'absent' || n.reason === 'table');
          oldPdfBody = r.ocrSkipped
            ? `<p class="empty"><b>${esc(op.name)}:</b> ${esc(r.ocrSkipped)}</p>`
            : `<p class="muted" style="margin:4px 0 8px"><b>${esc(op.name)}</b>${op.saved ? ` · ${esc(r.by)} ${fmtDay(dayOf(r.at))} ${hhmm(r.at)}` : ''} · ${main.length} change${main.length === 1 ? '' : 's'} · ${r.same} already the same · nutrition tables ${r.tables.paired}/${r.tables.of}</p>` +
              (r.ocr ? `<p class="empty" style="padding:0 0 8px"><b>Outlined PDF, read by OCR.</b> Check each change against the PDF: a misread letter looks like a change. Nothing here is applied.</p>` : '') +
              (main.length ? opRows(main) : '<p class="empty">No changes: the old PDF already says what the approved copy says.</p>') +
              (small.length ? `<details style="margin-top:10px"><summary>${small.length} one- or two-character differences (likely OCR misreads)</summary>${opRows(small)}</details>` : '') +
              (absent.length ? `<details style="margin-top:10px"><summary>${absent.length} pieces of approved copy not in the old PDF</summary><ul class="muted">${absent.map((n) => `<li>${esc(n.field)}${n.lang ? ` (${esc(n.lang)})` : ''}: ${esc(n.text.slice(0, 140))}</li>`).join('')}</ul></details>` : '');
        }
        const oldPdfSec = oldPdfCtl || (op && op.saved) // the static demo has no upload, but shows a saved compare
          ? `<section class="panel"><h3 class="h3">Changes from the old job PDF ${oldPdfCtl}${op && !op.busy && !op.saved ? ' <button class="btn s" type="button" data-act="oldpdfclear">Clear</button>' : ''}${j.oldPdfCheck && !(op && op.busy) ? ` <a class="btn s p" href="#compare/${esc(j.id)}">Open text compare</a>${!ctx.API ? ' <a class="btn s" href="illustrator/?job=' + esc(j.id) + '">Illustrator panel ↗</a>' : ''}` : ''}</h3>${oldPdfBody || '<p class="empty" style="padding:4px 0">Choose the old job\'s artwork PDF: its text is compared with the approved copy above. Outlined text is read by OCR.</p>'}</section>`
          : '';
        tabBody = `${refSec}${copyList}${oldPdfSec}<div class="jws-grid2">${filesList}${emailCard || '<section class="panel"><h3 class="h3">Source email</h3><p class="empty" style="padding:4px 0">Created manually / via XML.</p></section>'}</div><h3 class="h3 sp2">Revision log <span class="mono">v${j.version || 1}</span></h3>${revTable}`;
      }

      const nextAct = !S.flow && root.QCReadiness && root.QCReadiness.computeNextAction
        ? root.QCReadiness.computeNextAction(j, {
          col: k, role: ME.role, isOwner: ctx.own(j), isLead: ctx.isLead(), isMgr: ctx.isMgr(),
          unseenCount: ch.length, escalated: esc3, readiness, review: rvData, apiMode: !!ctx.API,
          topOp: (k === 'todo' && ctx.isLead() && !j.aiFlagged) ? (scoreOps(j)[0] || null) : null,
        })
        : null;
      const nextActHtml = nextAct
        ? (() => {
          const primaryBtn = nextAct.href
            ? `<a class="btn s p" href="${esc(nextAct.href)}">${esc(nextAct.cta)}</a>`
            : nextAct.tab
              ? `<button class="btn s p" type="button" data-jtab="${esc(nextAct.tab)}">${esc(nextAct.cta)}</button>`
              : nextAct.act
                ? `<button class="btn s p" type="button" data-act="${esc(nextAct.act)}">${esc(nextAct.cta)}</button>`
                : '';
          const secondaryBtn = nextAct.secondaryTab
            ? `<button class="btn s" type="button" data-jtab="${esc(nextAct.secondaryTab)}">${esc(nextAct.secondaryLabel || 'Inspect')}</button>`
            : nextAct.secondaryAct
              ? `<button class="btn s" type="button" data-act="${esc(nextAct.secondaryAct)}">${esc(nextAct.secondaryLabel || 'Continue')}</button>`
              : '';
          return `<section class="nextact ${esc(nextAct.tone || 'muted')}" aria-label="Next action">` +
            `<span class="nextact-k">Next</span>` +
            `<div class="nextact-body"><b>${esc(nextAct.title)}</b>${nextAct.detail ? `<small>${esc(nextAct.detail)}</small>` : ''}</div>` +
            (primaryBtn || secondaryBtn ? `<div class="nextact-acts">${secondaryBtn}${primaryBtn}</div>` : '') +
            `</section>`;
        })()
        : '';

      ctx.view.innerHTML = `<div class="jws">${railHtml}<div class="jws-main">${titleBlock}${nextActHtml}${actionBar}${flowBox(j)}${tabBar}<div class="jws-tabbody">${tabBody}</div></div></div>`;
      const mainEl = ctx.view.querySelector('.jws-main');
      if (mainEl && keepY) mainEl.scrollTop = keepY;
      refreshGo(j);
    }

    function renderDrawer(j) {
      const S = ctx.getState();
      if (S.draft) return renderDraft();
      if (S.modal) return renderModal();
      if (S.panel) return ctx.renderPanel();
      ctx.drawerRoot.innerHTML = '';
      if (j) renderJobWorkspace(j);
    }

    // ---------- drafts + modals (stay in #drawerRoot overlays) ----------
    const FIELDS = [['jobNumber', 'Job number'], ['jobName', 'Product'], ['category', 'Job type'], ['printType', 'Print'], ['cutterWmm', 'Cutter width (mm)'], ['cutterHmm', 'Cutter height (mm)'], ['deadlineAt', 'Due']];
    function renderDraft() {
      const S = ctx.getState();
      const d = S.drafts.find((x) => x.id === S.draft);
      if (!d) { S.draft = null; ctx.drawerRoot.innerHTML = ''; return; }
      const pr = d.proposed, b = M.brands.find((x) => x.id === pr.brand);
      const val = (k) => (k === 'deadlineAt' ? dayOf(pr[k]) + ' ' + hhmm(pr[k]) : pr[k]);
      const hi = (txt) => { let out = esc(txt); [pr.jobNumber, pr.jobName].filter(Boolean).forEach((t) => { out = out.split(esc(String(t))).join(`<mark>${esc(String(t))}</mark>`); }); return out; };
      const nav = S.drafts.length > 1 ? `<div class="draftnav" role="group" aria-label="Email drafts">${S.drafts.map((x) => `<button class="choice" type="button" data-dswitch="${x.id}" aria-pressed="${x.id === d.id}">${esc(x.proposed.jobNumber)}</button>`).join('')}</div>` : '';
      ctx.drawerRoot.innerHTML = `<div class="scrim" data-act="dclose"></div><aside class="drawer wide" role="dialog" aria-labelledby="dTitle"><header><div class="hrow"><span class="mono">Email draft</span><span class="chip${d.confidence < 0.8 ? ' wait' : ' ok'}">${Math.round(d.confidence * 100)}%</span><button class="x" type="button" data-act="dclose" aria-label="Close">${ico('x', 18)}</button></div>` +
        `<h2 id="dTitle" tabindex="-1">${esc(d.email.subject)}</h2><div class="chips">${b ? tag(b) : ''}<span class="muted">${esc(d.email.from)} · ${hhmm(d.email.receivedAt)}</span></div>${nav}</header>` +
        `<div class="draft2"><div><span class="flabel">Email</span><div class="email">${hi(d.email.body)}${d.email.attachments.length ? `<div class="hdr" style="margin-top:8px">Attached: ${esc(d.email.attachments.join(', '))}</div>` : ''}</div>` +
        (d.notesTh ? `<span class="flabel" style="margin-top:12px">Thai notes</span><div class="para th" lang="th">${esc(d.notesTh)}</div>` : '') + `</div>` +
        `<div>${FIELDS.map(([k, l]) => { const un = (d.lowConfidenceFields || []).includes(k); return `<div class="fld${un ? ' unsure' : ''}"><label for="df-${k}">${l}${un ? ' <b>check</b>' : ''}</label><input class="field" id="df-${k}" value="${esc(val(k))}"></div>`; }).join('')}` +
        `<div class="act" style="display:flex;gap:8px;margin-top:6px"><button class="btn p" type="button" data-act="post">Post to pool</button><button class="btn" type="button" data-act="discard">Discard</button></div></div></div></aside>`;
    }

    function postDraft(d) {
      const S = ctx.getState(), ME = ctx.getMe();
      const pr = d.proposed, b = M.brands.find((x) => x.id === pr.brand) || M.brands[0], cl = (M.clients || []).find((c) => c.id === pr.client) || { id: pr.client, code: pr.jobNumber.slice(0, 3), name: pr.client };
      const get = (k) => (ctx.drawerRoot.querySelector('#df-' + k) || {}).value;
      const due = (get('deadlineAt') || '').match(/(\d{4}-\d\d-\d\d) (\d\d):(\d\d)/);
      const j = {
        id: 'n' + Date.now(), jobNumber: get('jobNumber') || pr.jobNumber, jobName: get('jobName') || pr.jobName, client: { id: cl.id, code: cl.code, name: cl.name }, brand: { id: b.id, name: b.name, tag: b.tag },
        category: get('category') || pr.category, urgency: 'NORMAL', status: 'POOL', deadlineAt: due ? new Date(Date.UTC(+due[1].slice(0, 4), +due[1].slice(5, 7) - 1, +due[1].slice(8), +due[2] - 7, +due[3])).toISOString() : pr.deadlineAt,
        createdAt: ctx.NOW.toISOString(), printType: get('printType') || pr.printType, program: 'Illustrator', cutterWmm: +get('cutterWmm') || pr.cutterWmm, cutterHmm: +get('cutterHmm') || pr.cutterHmm, estimatedMin: pr.estimatedMin || 30, postedBy: ME.name, assignee: null, version: 1,
        sourceEmail: clone(d.email), files: d.email.attachments.map((n) => ({ name: n, kind: n.split('_')[0].split('.')[0], from: 'Outlook' })), sourceText: { lang: 'en', text: d.email.body.split('\n').filter(Boolean).slice(1, 4).join(' ') }, notesTh: d.notesTh, changes: [], qcHistory: [], waiting: null,
      };
      if (ctx.API) {
        return ctx.sv(ctx.API.req('POST', '/api/drafts/' + encodeURIComponent(d.id), {
          jobNumber: j.jobNumber, jobName: j.jobName, category: j.category, printType: j.printType,
          cutterWmm: j.cutterWmm, cutterHmm: j.cutterHmm, deadlineAt: j.deadlineAt,
        }), `${esc(j.jobNumber)} posted to pool.`);
      }
      S.jobs.push(j); S.rev[j.id] = [{ at: ctx.NOW.toISOString(), text: 'Posted from email draft', by: ME.name }];
      S.drafts = S.drafts.filter((x) => x.id !== d.id); S.draft = S.drafts[0] ? S.drafts[0].id : null;
      ctx.toast(`${esc(j.jobNumber)} posted. <a href="#job/${j.id}">Open</a>`); ctx.render();
    }

    function renderModal() {
      const S = ctx.getState();
      const m = S.modal;
      if (!m) { ctx.drawerRoot.innerHTML = ''; return; }
      let tagTop = 'Board', title = '', body = '';
      if (m === 'newjob') {
        const b0 = M.brands[0], cl0 = (M.clients || []).find((c) => c.id === b0.client) || { code: 'JOB' };
        const sugNo = cl0.code + '-' + S.nextJobNo;
        const ops = M.people.filter((p) => p.role === 'OPERATOR');
        const assignOpts = '<option value="">Pool (To do)</option>' + ops.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('');
        title = 'New job';
        body = `<div class="fgrid2"><div class="fld"><label for="nj-brand">Brand</label><select class="field" id="nj-brand">${M.brands.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div>` +
          `<div class="fld"><label for="nj-no">Job number</label><input class="field mono" id="nj-no" value="${esc(sugNo)}" data-auto="1"></div></div>` +
          `<div class="fld"><label for="nj-name">Product name</label><input class="field" id="nj-name" placeholder="e.g. Milk Chocolate Bar 100g"></div>` +
          `<div class="fgrid2"><div class="fld"><label for="nj-cat">Category</label><select class="field" id="nj-cat">${CATS.map((c) => `<option>${esc(c)}</option>`).join('')}</select></div>` +
          `<div class="fld"><label for="nj-urg">Urgency</label><select class="field" id="nj-urg"><option value="NORMAL">Normal</option><option value="URGENT">Urgent</option></select></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="nj-print">Print</label><select class="field" id="nj-print">${PRINTS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></div>` +
          `<div class="fld"><label for="nj-prog">Program</label><select class="field" id="nj-prog">${PROGS.map((p) => `<option>${esc(p)}</option>`).join('')}</select></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="nj-date">Due date</label><input class="field mono" id="nj-date" type="date" value="${ctx.TODAY}"></div>` +
          `<div class="fld"><label for="nj-time">Due time (BKK)</label><input class="field mono" id="nj-time" type="time" value="17:00"></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="nj-est">Estimate (min)</label><input class="field mono" id="nj-est" type="number" min="5" step="5" value="45"></div>` +
          `<div class="fld"><label for="nj-who">Assign to</label><select class="field" id="nj-who">${assignOpts}</select></div></div>` +
          `<div class="fgrid2"><div class="fld"><label for="nj-w">Cutter width (mm)</label><input class="field mono" id="nj-w" type="number" min="1" value="180"></div>` +
          `<div class="fld"><label for="nj-h">Cutter height (mm)</label><input class="field mono" id="nj-h" type="number" min="1" value="120"></div></div>` +
          `<div class="fld"><label for="nj-brief">Brief (optional)</label><textarea class="note" id="nj-brief"></textarea></div>` +
          `<div class="fld"><label for="nj-th">Thai notes (optional)</label><textarea class="note th" id="nj-th"></textarea></div>` +
          `<div class="act" style="display:flex;gap:8px;margin-top:8px"><button class="btn p" type="button" data-act="createjob">Add job</button><button class="btn" type="button" data-act="mclose">Cancel</button></div>`;
      } else if (m === 'newnotice') {
        tagTop = 'Today'; title = 'New notice';
        body = `<div class="fgrid2"><div class="fld"><label for="nn-kind">Type</label><select class="field" id="nn-kind"><option value="standard">Brand standard</option><option value="studio">Studio rule</option></select></div>` +
          `<div class="fld" id="nn-brand-wrap"><label for="nn-brand">Brand</label><select class="field" id="nn-brand">${M.brands.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></div></div>` +
          `<div class="fld"><label for="nn-title">Headline</label><input class="field" id="nn-title"></div>` +
          `<div class="fld"><label for="nn-body">Details</label><textarea class="note" id="nn-body" rows="4"></textarea></div>` +
          `<div class="act" style="display:flex;gap:8px;margin-top:8px"><button class="btn p" type="button" data-act="createnotice">Post</button><button class="btn" type="button" data-act="mclose">Cancel</button></div>`;
      } else if (m === 'sendall') {
        const list = S.jobs.filter((j) => ctx.colOf(j) === 'ready' && (ctx.isLead() || ctx.own(j)));
        tagTop = 'Ready to send'; title = `Send ${list.length} job${list.length === 1 ? '' : 's'}`;
        body = `<div class="sendlist">${list.map((j) => `<label class="check"><input type="checkbox" data-sendid="${j.id}" checked><span><span class="mono">${esc(jobCode(j))}</span> <b>${esc(j.jobName)}</b> ${tag(j.brand)}<small>${j.assignee ? esc(j.assignee.name) : 'Pool'} · ${outFiles(j).length} files</small></span></label>`).join('')}</div>` +
          `<div class="act" style="display:flex;gap:8px"><button class="btn p" type="button" id="sendallgo" data-act="sendallgo">${ico('send', 14)}Send ${list.length}</button><button class="btn" type="button" data-act="mclose">Cancel</button></div>`;
      } else if (m && m.kind === 'archjob') {
        const r = m.row, liveJ = S.jobs.find((j) => j.jobNumber === r[1]);
        const br = A.brands[r[3]];
        tagTop = 'Past Jobs'; title = r[2];
        const facts = [
          ['Job no', `<span class="mono">${esc(r[1])}</span>`],
          ['Sent', `<span class="mono">${r[0] === ctx.TODAY ? 'Today ' + (r[18] || '') : fmtDay(r[0]) + ' ' + r[0].slice(0, 4)}</span>`],
          ['Brand', br ? tag(br) : '–'], ['Category', esc(r[4])], ['Print', esc(r[5])], ['Program', esc(r[10])],
          ['Operator', esc(r[6])], ['Team', esc(ctx.archiveD.team(r))], ['Shift', esc(r[9])],
          ['Checked by', r[12] === r[6] ? 'Self-check' : esc(r[12] || '–')],
          ['Value', `<span class="mono">${thb(r[11] || 0)}</span>`], ['Due timing', esc(LEADW[r[17] || 0])],
          ['Estimate', `<span class="mono">${r[13] || 0} min</span>`],
          ['Worked', `<span class="mono${r[14] > r[13] ? ' overtxt' : ''}">${r[14] || 0} min</span>`],
          ['Waited', `<span class="mono">${(r[15] || 0) + (r[16] || 0) ? (r[15] ? 'PM ' + dur(r[15]) : '') + (r[15] && r[16] ? ' · ' : '') + (r[16] ? 'Client ' + dur(r[16]) : '') : 'None'}</span>`],
        ];
        const fixBox = r[7] ? `<div class="box acc"><h3>${ico('fix', 15)}${r[7]} fix round${r[7] > 1 ? 's' : ''}</h3><p>${esc(r[8] ? r[8].split(',').map(cap).join(', ') : 'Recorded')}</p></div>` : '';
        const liveExtra = liveJ ? (liveJ.sourceText ? `<div class="sec"><h3>Brief</h3><div class="para">${esc(liveJ.sourceText.text)}</div>${liveJ.notesTh ? `<div class="para th" lang="th">${esc(liveJ.notesTh)}</div>` : ''}</div>` : '') +
          `<div class="sec"><h3>History</h3><ul class="hist">${(S.rev[liveJ.id] || []).map((x) => `<li><span class="mono">${dayOf(x.at) === ctx.TODAY ? hhmm(x.at) : fmtDay(dayOf(x.at))}</span><span>${esc(x.text)} <small>· ${esc(x.by)}</small></span></li>`).join('')}</ul></div>` : '';
        body = `<div class="facts">${facts.map(([a, b]) => `<div><small>${a}</small>${b}</div>`).join('')}</div>${fixBox}${liveExtra}`;
      } else if (m === 'teamsrep') {
        const live = S.jobs.filter((j) => ctx.colOf(j));
        const sentToday = A.rows.filter((r) => r[0] === ctx.TODAY).length + S.jobs.filter((j) => j.status === 'SENT').length;
        const stale = live.filter(ctx.isStale), escL = live.filter(ctx.isEscalated), flagged = live.filter((j) => j.aiFlagged);
        const late = live.filter((j) => ctx.sla(j) === 'late' || ctx.sla(j) === 'risk'), wait = live.filter((j) => j.waiting);
        const txt = [
          `Studio PM — Daily Summary (Tue 8 Dec 2026 · 14:30 BKK)`,
          `Live: ${live.length} | Pool: ${live.filter((j) => ctx.colOf(j) === 'todo').length} | Doing: ${live.filter((j) => ctx.colOf(j) === 'doing').length} | Check: ${live.filter((j) => ctx.colOf(j) === 'check').length} | Fix: ${live.filter((j) => ctx.colOf(j) === 'fix').length} | Ready: ${live.filter((j) => ctx.colOf(j) === 'ready').length}`,
          `Sent today: ${sentToday} of ${(O.week.find((d) => d.date === ctx.TODAY) || {}).due || 96} due`,
          ``,
          `Needs attention:`,
          `- Round 3 escalations (${escL.length}): ${escL.map((j) => j.jobNumber + ' ' + j.jobName).join(', ') || 'None'}`,
          `- Pool timeout >60m (${stale.length}): ${stale.map((j) => j.jobNumber + ' ' + j.jobName).join(', ') || 'None'}`,
          `- AI flags (${flagged.length}): ${flagged.map((j) => j.jobNumber).join(', ') || 'None'}`,
          `- Late / at risk (${late.length}): ${late.map((j) => j.jobNumber).join(', ') || 'None'}`,
          `- Waiting / Hold (${wait.length}): ${wait.map((j) => j.jobNumber).join(', ') || 'None'}`,
        ].join('\n');
        tagTop = 'Teams'; title = 'Daily Teams summary';
        body = `<textarea class="teamsbox" id="teamsTxt" readonly>${esc(txt)}</textarea>` +
          `<div class="act" style="display:flex;gap:8px;margin-top:10px">${ctx.API && ctx.isLead() ? `<button class="btn p" type="button" data-act="sendteams">${ico('send', 14)}Send to Teams</button>` : ''}<button class="btn${ctx.API && ctx.isLead() ? '' : ' p'}" type="button" data-act="copyteams">${ico('copy', 14)}Copy</button><button class="btn" type="button" data-act="mclose">Close</button></div>`;
      } else if (m === 'system') {
        tagTop = 'Studio PM Server'; title = 'Integrations & Audit Log';
        const h = S.sysHealth, aud = S.sysAudit || [];
        const chip = (on, err) => (err ? '<span class="chip bad">Error</span>' : on ? '<span class="chip ok">Active</span>' : '<span class="chip">Off</span>');
        const cards = h ? [
          `<div class="syscard"><div class="sh"><span>Storage & Auth</span><span class="chip ok">${esc(h.storageMode || 'memory')}</span></div><small>Auth: <b>${esc(h.authMode || 'demo')}</b> · Mode: <b>${h.demoMode === false ? 'Clean production' : 'Demo'}</b> · ${h.jobsCount} jobs, ${h.auditCount} audit</small></div>`,
          `<div class="syscard"><div class="sh"><span>IMAP Mail Poller</span>${chip(h.mailPoller && h.mailPoller.enabled, h.mailPoller && h.mailPoller.lastError)}</div><small>${h.mailPoller && h.mailPoller.enabled ? `${esc(h.mailPoller.host)} / ${esc(h.mailPoller.mailbox)} · ${h.mailPoller.filedTotal} filed` : 'Set IMAP_HOST'}</small>${h.mailPoller && h.mailPoller.lastError ? `<div class="serr">${esc(h.mailPoller.lastError)}</div>` : ''}</div>`,
          `<div class="syscard"><div class="sh"><span>Microsoft 365 Graph</span>${chip(h.m365Poller && h.m365Poller.enabled, h.m365Poller && h.m365Poller.lastError)}</div><small>${h.m365Poller && h.m365Poller.enabled ? `${esc(h.m365Poller.mailbox)} / ${esc(h.m365Poller.folder)} · ${h.m365Poller.filedTotal} filed` : 'Set M365_* env vars'}</small>${h.m365Poller && h.m365Poller.lastError ? `<div class="serr">${esc(h.m365Poller.lastError)}</div>` : ''}</div>`,
          `<div class="syscard"><div class="sh"><span>Job XML Folder</span>${chip(h.jobXmlWatcher && h.jobXmlWatcher.enabled, h.jobXmlWatcher && h.jobXmlWatcher.lastError)}</div><small>${h.jobXmlWatcher && h.jobXmlWatcher.enabled ? `${esc(h.jobXmlWatcher.dir)} · ${h.jobXmlWatcher.filedTotal} filed` : 'Set JOB_XML_DIR'}</small>${h.jobXmlWatcher && h.jobXmlWatcher.lastError ? `<div class="serr">${esc(h.jobXmlWatcher.lastError)}</div>` : ''}</div>`,
          `<div class="syscard"><div class="sh"><span>Local AI (Ollama)</span>${chip(h.ollama && h.ollama.enabled, false)}</div><small>${h.ollama && h.ollama.enabled ? `Model: ${esc(h.ollama.model)}` : 'Rule parser active'}</small></div>`,
          `<div class="syscard"><div class="sh"><span>Microsoft Teams</span>${chip(h.teams && h.teams.configured, h.teams && h.teams.lastError)}</div><small>${h.teams && h.teams.configured ? `${h.teams.sentCount} sent · ${h.teams.failedCount} failed` : 'Stub mode'}</small>${h.teams && h.teams.lastError ? `<div class="serr">${esc(h.teams.lastError)}</div>` : ''}</div>`,
          `<div class="syscard"><div class="sh"><span>Live Board Sync (SSE)</span>${chip(h.liveSync && h.liveSync.enabled, false)}</div><small>${h.liveSync ? `${h.liveSync.connectedClients} connected · rev #${h.liveSync.lastRev}` : 'Ready'}</small></div>`,
          `<div class="syscard"><div class="sh"><span>Ghostscript (RIP Plates &amp; TAC)</span>${chip(h.ghostscript && h.ghostscript.available, false)}</div><small>${h.ghostscript && h.ghostscript.available ? `v${esc(h.ghostscript.version)} (${esc(h.ghostscript.bin)})` : 'Not installed (included in Docker)'}</small></div>`,
        ].join('') : '<p class="muted">Loading…</p>';
        const leadTools = ctx.isLead()
          ? `<div class="sec"><div class="arthdr"><h3>Job XML &amp; Teams</h3><div class="artbtns"><label class="btn s p"><input type="file" id="sysXmlFile" accept=".xml,text/xml,application/xml" multiple hidden>${ico('plus', 13)}Upload XML…</label><button class="btn s" type="button" data-act="systeamstest">Test Teams</button><button class="btn s" type="button" data-act="syspoolcheck">Pool check</button><button class="btn s" type="button" data-act="sysrefresh">Refresh</button></div></div></div>`
          : `<div class="act" style="margin-bottom:10px"><button class="btn s" type="button" data-act="sysrefresh">Refresh</button></div>`;
        const qAud = (S.sysAudQ || '').toLowerCase();
        const filteredAud = qAud ? aud.filter((x) => `${x.jobNumber || ''} ${x.action} ${x.detail} ${x.actor}`.toLowerCase().includes(qAud)) : aud;
        const audHtml = `<div class="sec"><div class="arthdr"><h3>Audit Log <span class="mono">${filteredAud.length}</span></h3><input class="field" id="sysAudQ" style="max-width:220px" value="${esc(S.sysAudQ || '')}" placeholder="Filter…"></div>` +
          `<ul class="audlist">${filteredAud.map((x) => `<li><span class="mono">${dayOf(x.at) === ctx.TODAY ? hhmm(x.at) : fmtDay(dayOf(x.at))}</span><span class="chip">${esc(x.action)}</span><span>${x.jobId ? `<a href="#job/${esc(x.jobId)}" class="mono">${esc(x.jobNumber || x.jobId)}</a> · ` : ''}${esc(x.detail)} <small>· ${esc(x.actor)}</small></span></li>`).join('') || '<li class="muted">No entries.</li>'}</ul></div>`;
        body = `<div class="sysgrid">${cards}</div>${leadTools}${audHtml}`;
      } else if (m === 'roster') {
        tagTop = 'Manager'; title = 'Team, Brands & PINs';
        const rd = S.rosterData;
        if (!rd) {
          body = '<p class="muted">Loading…</p>';
        } else {
          const bMap = Object.fromEntries(rd.brands.map((b) => [b.id, b]));
          const cMap = Object.fromEntries(rd.clients.map((c) => [c.id, c]));
          const ed = S.rosterEdit;
          const userForm = ed ? `<div class="box" style="margin:10px 0"><h3 style="margin-bottom:8px">${ed.id ? 'Edit ' + esc(ed.name) : 'Add team member'}</h3>` +
            `<div class="fgrid2"><div class="fld"><label for="ru-name">Name</label><input class="field" id="ru-name" value="${esc(ed.name || '')}" placeholder="e.g. Nook"></div>` +
            `<div class="fld"><label for="ru-role">Role</label><select class="field" id="ru-role">${['OPERATOR', 'QC', 'MANAGER'].map((r) => `<option value="${r}"${ed.role === r ? ' selected' : ''}>${r}</option>`).join('')}</select></div></div>` +
            `<div class="fgrid2"><div class="fld"><label for="ru-team">Team (optional)</label><input class="field" id="ru-team" value="${esc(ed.team || '')}" placeholder="e.g. Team A"></div>` +
            `<div class="fld"><label for="ru-pin">${ed.id ? 'New PIN (4+ chars, blank = keep)' : 'PIN (4+ chars, optional)'}</label><input class="field mono" id="ru-pin" type="password" inputmode="numeric" autocomplete="new-password" placeholder="••••"></div></div>` +
            `<div class="fld"><label>Known brands</label><div class="chips" style="margin-top:4px">${rd.brands.map((b) => `<label class="choice" style="cursor:pointer"><input type="checkbox" data-rubrand="${esc(b.id)}"${(ed.brands || []).includes(b.id) ? ' checked' : ''} style="margin-right:5px">${esc(b.name)}</label>`).join('')}</div></div>` +
            `<div class="act"><button class="btn p s" type="button" data-act="ros-save-user">Save person</button>` +
            (ed.id && ed.hasCustomPin ? '<button class="btn s" type="button" data-act="ros-clear-pin">Clear custom PIN</button>' : '') +
            `<button class="btn s" type="button" data-act="ros-cancel-user">Cancel</button></div></div>` : '';

          const userRows = rd.users.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td><span class="chip">${esc(u.role)}</span></td><td>${esc(u.team || '–')}</td>` +
            `<td>${(u.brands || []).map((bid) => bMap[bid] ? tag(bMap[bid]) : '').join(' ') || '<span class="muted">–</span>'}</td>` +
            `<td>${u.hasCustomPin ? '<span class="chip ok">Custom PIN</span>' : '<span class="muted">Env / default</span>'}</td>` +
            `<td><button class="btn s" type="button" data-act="ros-edit-user" data-uid="${esc(u.id)}">Edit</button></td></tr>`).join('');

          const brandForm = S.brandAdd ? `<div class="box" style="margin:10px 0"><h3 style="margin-bottom:8px">Add brand</h3>` +
            `<div class="fgrid2"><div class="fld"><label for="rb-name">Brand name</label><input class="field" id="rb-name" placeholder="e.g. Sunvale"></div>` +
            `<div class="fld"><label for="rb-tag">Colour tag (1–6)</label><input class="field mono" id="rb-tag" type="number" min="1" max="6" value="1"></div></div>` +
            `<div class="fgrid2"><div class="fld"><label for="rb-cname">Client name</label><input class="field" id="rb-cname" placeholder="e.g. Sunvale Foods"></div>` +
            `<div class="fld"><label for="rb-ccode">Client code (3–6 chars)</label><input class="field mono" id="rb-ccode" placeholder="e.g. SNV" maxlength="6"></div></div>` +
            `<div class="act"><button class="btn p s" type="button" data-act="ros-save-brand">Save brand</button><button class="btn s" type="button" data-act="ros-cancel-brand">Cancel</button></div></div>` : '';

          const brandRows = rd.brands.map((b) => {
            const c = cMap[b.client];
            return `<tr><td>${tag(b)}</td><td class="mono">${esc(c ? c.code : '–')}</td><td>${esc(c ? c.name : b.client)}</td></tr>`;
          }).join('');

          body = `<div class="sec" style="margin-top:0"><div class="arthdr"><h3>Studio Team <span class="mono">${rd.users.length}</span></h3><button class="btn p s" type="button" data-act="ros-new-user">${ico('plus', 13)}Add person</button></div>` +
            `${userForm}<div class="tbl"><table><thead><tr><th>Name</th><th>Role</th><th>Team</th><th>Brands</th><th>PIN</th><th></th></tr></thead><tbody>${userRows}</tbody></table></div></div>` +
            `<div class="sec"><div class="arthdr"><h3>Brands &amp; Clients <span class="mono">${rd.brands.length}</span></h3><button class="btn s" type="button" data-act="ros-new-brand">${ico('plus', 13)}Add brand</button></div>` +
            `${brandForm}<div class="tbl"><table><thead><tr><th>Brand</th><th>Code</th><th>Client</th></tr></thead><tbody>${brandRows}</tbody></table></div></div>`;
        }
      }
      ctx.drawerRoot.innerHTML = `<div class="scrim" data-act="mclose"></div><aside class="drawer${m === 'system' || m === 'roster' ? ' wide' : ''}" role="dialog" aria-labelledby="dTitle"><header><div class="hrow"><span class="mono">${tagTop}</span><button class="x" type="button" data-act="mclose" aria-label="Close">${ico('x', 18)}</button></div><h2 id="dTitle" tabindex="-1">${esc(title)}</h2></header><div class="pbody">${body}</div></aside>`;
    }

    const focusFlow = () => { const t = wsRoot().querySelector('#flow input, #flow .choice, #flow textarea'); if (t) t.focus(); };

    function closeDrawer() {
      const S = ctx.getState();
      if (S.draft) { S.draft = null; ctx.render(); return; }
      if (S.modal) { S.modal = null; ctx.render(); return; }
      if (S.panel) { S.panel = null; ctx.drawerRoot.innerHTML = ''; return; }
      if (S.flow) { S.flow = null; ctx.render(); return; }
      if (S.artEdit) { S.artEdit = null; ctx.render(); return; }
      if (/^#job\//.test(location.hash)) { location.hash = '#board'; }
    }

    function bindDrawerEvents() {
      const dr = ctx.drawerRoot;
      const vw = ctx.view;

      // Overlay modal/draft input + change + click handlers
      dr.addEventListener('input', (e) => {
        const S = ctx.getState();
        if (e.target.id === 'nj-no') e.target.dataset.auto = '';
        if (e.target.id === 'sysAudQ') {
          S.sysAudQ = e.target.value; renderModal();
          const inp = dr.querySelector('#sysAudQ'); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
        }
      });

      dr.addEventListener('change', (e) => {
        const S = ctx.getState(), ME = ctx.getMe(), t = e.target;
        if (t.id === 'nj-brand') {
          const no = dr.querySelector('#nj-no');
          if (no && no.dataset.auto === '1') {
            const b = M.brands.find((x) => x.id === t.value), cl = b && (M.clients || []).find((c) => c.id === b.client);
            if (cl) no.value = cl.code + '-' + S.nextJobNo;
          }
          return;
        }
        if (t.id === 'sysXmlFile' && ctx.API) {
          const files = [...(t.files || [])]; t.value = ''; if (!files.length) return;
          Promise.all(files.map((f) => f.text().then((xml) =>
            fetch('/api/jobs/upload-xml?fileName=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': 'application/xml', 'x-studio-user-id': ME.id }, body: xml })
              .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(`${f.name}: ${d.error || r.status}`); return d; }))
          ))).then((res) => ctx.reload().then(() => ctx.openSystem()).then(() => {
            const last = res[res.length - 1];
            const link = last && last.job ? ` <a href="#job/${esc(last.job.id)}">Open ${esc(last.job.jobNumber)}</a>` : '';
            ctx.toast(`Imported ${res.length} XML.${link}`);
          })).catch((err) => ctx.toast('<b>XML import failed.</b> ' + esc(err.message)));
          return;
        }
        if (t.id === 'nn-kind') { const w = dr.querySelector('#nn-brand-wrap'); if (w) w.style.display = t.value === 'standard' ? '' : 'none'; return; }
        if (t.dataset.sendid !== undefined) {
          const n = dr.querySelectorAll('[data-sendid]:checked').length, btn = dr.querySelector('#sendallgo');
          if (btn) { btn.disabled = !n; btn.innerHTML = `${ico('send', 14)}Send ${n}`; }
        }
      });

      dr.addEventListener('click', (e) => {
        const S = ctx.getState(), ME = ctx.getMe();
        if (e.target.closest('a[href^="#job/"]')) { S.modal = null; S.draft = null; S.panel = null; dr.innerHTML = ''; return; }
        const sw = e.target.closest('[data-dswitch]'); if (sw) { S.draft = sw.dataset.dswitch; renderDraft(); return; }
        const a = e.target.closest('[data-act]'); if (!a) return;
        const act = a.dataset.act;
        if (act === 'mclose') { S.modal = null; ctx.render(); return; }
        if (act === 'copyteams') {
          const txt = (dr.querySelector('#teamsTxt') || {}).value || '';
          try { navigator.clipboard.writeText(txt).then(() => ctx.toast('Copied for Teams.'), () => ctx.toast('Copy summary text.')); } catch (err) { ctx.toast('Copy summary text.'); }
          return;
        }
        if (act === 'sendteams' && ctx.API) {
          ctx.API.req('POST', '/api/reports/teams', { kind: 'daily_digest' }).then((r) => {
            if (r.delivered) ctx.toast('Posted to Microsoft Teams.');
            else if (r.mode === 'stub') ctx.toast('Stub mode (no TEAMS_WEBHOOK_URL).');
            else ctx.toast('<b>Teams error:</b> ' + esc(r.error || 'failed'));
          }).catch((err) => ctx.toast('<b>Teams failed.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'sysrefresh' && ctx.API) { ctx.openSystem(); return; }
        if (act === 'systeamstest' && ctx.API) {
          ctx.API.req('POST', '/api/reports/teams', { kind: 'test' }).then((r) => {
            ctx.toast(r.delivered ? 'Teams test delivered.' : r.mode === 'stub' ? 'Teams stub mode.' : '<b>Teams error:</b> ' + esc(r.error || 'failed'));
            ctx.openSystem();
          }).catch((err) => ctx.toast('<b>Teams test failed.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'syspoolcheck' && ctx.API) {
          ctx.API.req('POST', '/api/reports/teams', { kind: 'pool_check' }).then((r) => {
            ctx.toast(r.alerted ? `Sent ${r.alerted} timeout alert${r.alerted === 1 ? '' : 's'}.` : 'No new pool timeouts.');
            ctx.openSystem();
          }).catch((err) => ctx.toast('<b>Pool check failed.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'ros-new-user') { S.rosterEdit = { id: '', name: '', role: 'OPERATOR', team: '', brands: [], hasCustomPin: false }; renderModal(); return; }
        if (act === 'ros-edit-user') {
          const u = S.rosterData && S.rosterData.users.find((x) => x.id === a.dataset.uid);
          if (u) { S.rosterEdit = clone(u); renderModal(); }
          return;
        }
        if (act === 'ros-cancel-user') { S.rosterEdit = null; renderModal(); return; }
        if ((act === 'ros-save-user' || act === 'ros-clear-pin') && ctx.API && S.rosterEdit) {
          const g = (id) => ((dr.querySelector('#' + id) || {}).value || '').trim();
          const brands = [...dr.querySelectorAll('[data-rubrand]:checked')].map((x) => x.dataset.rubrand);
          const payload = {
            kind: 'user',
            id: S.rosterEdit.id || undefined,
            name: g('ru-name'),
            role: g('ru-role') || 'OPERATOR',
            team: g('ru-team'),
            brands,
          };
          if (act === 'ros-clear-pin') payload.pin = null;
          else if (g('ru-pin')) payload.pin = g('ru-pin');
          ctx.API.req('POST', '/api/admin/roster', payload).then((res) => {
            S.rosterData = res; S.rosterEdit = null;
            return ctx.reload().then(() => { ctx.toast(act === 'ros-clear-pin' ? 'Custom PIN cleared.' : `Saved ${esc(res.user.name)}.`); renderModal(); });
          }).catch((err) => ctx.toast('<b>Not saved.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'ros-new-brand') { S.brandAdd = true; renderModal(); return; }
        if (act === 'ros-cancel-brand') { S.brandAdd = false; renderModal(); return; }
        if (act === 'ros-save-brand' && ctx.API) {
          const g = (id) => ((dr.querySelector('#' + id) || {}).value || '').trim();
          ctx.API.req('POST', '/api/admin/roster', {
            kind: 'brand', name: g('rb-name'), clientName: g('rb-cname'), clientCode: g('rb-ccode'), tag: +g('rb-tag') || 1,
          }).then((res) => {
            S.rosterData = res; S.brandAdd = false;
            return ctx.reload().then(() => { ctx.toast(`Added brand ${esc(res.brand.name)}.`); renderModal(); });
          }).catch((err) => ctx.toast('<b>Not saved.</b> ' + esc(err.message)));
          return;
        }
        if (act === 'createjob') {
          const g = (id) => ((dr.querySelector('#' + id) || {}).value || '').trim();
          const jobNumber = g('nj-no'), jobName = g('nj-name');
          if (!jobNumber || !jobName) { ctx.toast('Enter job number and product.'); return; }
          const b = M.brands.find((x) => x.id === g('nj-brand')) || M.brands[0];
          const cl = (M.clients || []).find((c) => c.id === b.client) || { id: b.client, code: jobNumber.slice(0, 3), name: b.name };
          const whoId = g('nj-who'), whoP = whoId ? ctx.person(whoId) : null;
          const j = {
            id: 'n' + Date.now(), jobNumber, jobName,
            client: { id: cl.id, code: cl.code, name: cl.name }, brand: { id: b.id, name: b.name, tag: b.tag },
            category: g('nj-cat') || 'Client based reloop', urgency: g('nj-urg') || 'NORMAL',
            status: whoP ? (whoP.id === ME.id ? 'IN_PROGRESS' : 'ASSIGNED') : 'POOL',
            deadlineAt: bkkIso(g('nj-date'), g('nj-time'), ctx.TODAY), createdAt: ctx.NOW.toISOString(), updatedAt: ctx.NOW.toISOString(),
            startedAt: whoP && whoP.id === ME.id ? ctx.NOW.toISOString() : null,
            printType: g('nj-print') || 'Offset', program: g('nj-prog') || 'Illustrator',
            cutterWmm: +g('nj-w') || 180, cutterHmm: +g('nj-h') || 120, estimatedMin: Math.max(5, +g('nj-est') || 45),
            qcCycle: 0, source: 'MANUAL', postedBy: ME.name,
            assignee: whoP ? { id: whoP.id, name: whoP.name } : null,
            assignedVia: whoP ? (whoP.id === ME.id ? 'SELF_CLAIMED' : 'ASSIGNED') : null,
            files: [{ name: 'briefing.pdf', kind: 'briefing', from: 'Outlook' }, { name: 'jobsheet.pdf', kind: 'jobsheet', from: 'Outlook' }],
            sourceText: g('nj-brief') ? { lang: 'en', text: g('nj-brief') } : null, notesTh: g('nj-th') || null,
            changes: [], waiting: null, qcHistory: [],
            nasFolderPath: `/Volumes/Jobs/${cl.code}/2026/${jobNumber}_${jobName.replace(/[^a-zA-Z0-9]+/g, '_')}`,
            parentJob: null, holdFromStatus: null, sentAt: null,
          };
          if (ctx.API) {
            return ctx.sv(ctx.API.req('POST', '/api/jobs', {
              jobNumber, jobName, brandId: b.id, category: j.category, urgency: j.urgency, printType: j.printType, program: j.program,
              cutterWmm: j.cutterWmm, cutterHmm: j.cutterHmm, estimatedMin: j.estimatedMin, deadlineAt: j.deadlineAt, assigneeId: whoP ? whoP.id : null,
              sourceText: g('nj-brief') || null, notesTh: g('nj-th') || null,
            }), `${esc(jobNumber)} added.`, () => { if (location.hash !== '#board') location.hash = '#board'; });
          }
          S.jobs.push(j); S.nextJobNo++;
          S.rev[j.id] = [{ at: ctx.NOW.toISOString(), text: whoP ? 'Assigned to ' + whoP.name : 'Added to pool', by: ME.name }];
          S.modal = null; if (location.hash !== '#board') location.hash = '#board';
          ctx.toast(`${esc(j.jobNumber)} added. <a href="#job/${j.id}">Open</a>`); ctx.render(); return;
        }
        if (act === 'createnotice') {
          const g = (id) => ((dr.querySelector('#' + id) || {}).value || '').trim();
          const title = g('nn-title'), body = g('nn-body'), kind = g('nn-kind') || 'standard';
          if (!title || !body) { ctx.toast('Enter headline and details.'); return; }
          if (ctx.API) return ctx.sv(ctx.API.req('POST', '/api/notices', { kind, brand: kind === 'standard' ? g('nn-brand') : null, title, body }), `Posted: ${esc(title)}`);
          const id = 'n' + Date.now();
          S.notices.unshift({ id, kind, brand: kind === 'standard' ? g('nn-brand') : null, at: ctx.NOW.toISOString(), by: ME.name, title, body, seen: [ME.name] });
          S.seen[id] = [ME.name]; S.modal = null; ctx.toast(`Posted: ${esc(title)}`); ctx.render(); return;
        }
        if (act === 'sendallgo') {
          const ids = [...dr.querySelectorAll('[data-sendid]:checked')].map((x) => x.dataset.sendid);
          const list = S.jobs.filter((j) => ids.includes(j.id));
          S.modal = null; if (list.length) ctx.markSent(list); else ctx.render(); return;
        }
        if (act === 'dclose') { S.draft = null; ctx.render(); return; }
        if (S.draft) {
          const d = S.drafts.find((x) => x.id === S.draft);
          if (act === 'post') postDraft(d);
          if (act === 'discard' && ctx.API) return ctx.sv(ctx.API.req('DELETE', '/api/drafts/' + encodeURIComponent(d.id)), 'Draft discarded');
          if (act === 'discard') { S.drafts = S.drafts.filter((x) => x.id !== d.id); S.draft = S.drafts[0] ? S.drafts[0].id : null; ctx.toast('Draft discarded'); ctx.render(); }
        }
      });

      // Full-page Job Workspace (#job/:id) input + change + click handlers on #view
      vw.addEventListener('input', (e) => {
        if (!e.target.closest('.jws')) return;
        if (e.target.id === 'flowNote' || e.target.id === 'ej-name' || e.target.id === 'pc-sum' || e.target.id === 'ai-no' || e.target.id === 'ai-name') {
          refreshGo(ctx.job((location.hash.match(/^#job\/(.+)$/) || [])[1]));
        }
      });

      vw.addEventListener('change', (e) => {
        if (!e.target.closest('.jws')) return;
        const S = ctx.getState(), ME = ctx.getMe(), t = e.target;
        const j = ctx.job((location.hash.match(/^#job\/(.+)$/) || [])[1]); if (!j) return;
        if (t.matches('[data-rvhide]')) { S.rvHide = S.rvHide || {}; S.rvHide[j.id] = t.checked; return renderJobWorkspace(j); }
        if (t.matches('[data-chkpdf]') && ctx.API) {
          const f = t.files && t.files[0]; t.value = ''; if (!f) return;
          if (S.fx) { S.fx.chkBusy = true; S.fx.chkName = f.name; S.fx.chkErr = ''; }
          renderJobWorkspace(j);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/checklist-pdf?fileName=' + encodeURIComponent(f.name), {
            method: 'POST',
            headers: { 'content-type': 'application/pdf', 'x-studio-user-id': ME.id },
            body: f,
          })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((res) => {
              const c = res && res.checklist;
              if (S.fx) { S.fx.chkBusy = false; S.fx.chkName = ''; S.fx.chkErr = ''; S.fx.checklistReport = c || null; }
              if (S.reviews) delete S.reviews[j.id];
              return ctx.reload().then(() => {
                if (c && c.status === 'pass') {
                  const ao = (c.stages && c.stages[0]) || { checked: 0, total: 0 };
                  ctx.toast(`✓ Checklist verified: ${esc(c.fileName)} (${ao.checked}/${ao.total})`);
                } else if (c && c.status === 'blank') {
                  ctx.toast(`<b>Checklist refused:</b> ${esc(c.fileName)} is a blank template.`);
                } else if (c) {
                  ctx.toast(`<b>Checklist refused:</b> ${esc((c.reasons || []).join(' ') || 'Incomplete checklist.')}`);
                }
                ctx.render();
              });
            })
            .catch((err) => {
              if (S.fx) { S.fx.chkBusy = false; S.fx.chkName = ''; S.fx.chkErr = err.message; S.fx.checklistReport = null; }
              ctx.toast('<b>Checklist upload failed.</b> ' + esc(err.message));
              renderJobWorkspace(ctx.job(j.id) || j);
            });
          return;
        }
        if (t.id === 'cfAiFile' || t.id === 'cfPdfFile') {
          const f = t.files && t.files[0]; if (!f) return;
          hashBrowserFile(f).then((fact) => { if (t.id === 'cfAiFile') S.fx.cfAi = fact; else S.fx.cfPdf = fact; renderJobWorkspace(j); });
          return;
        }
        if (t.id === 'verAiInput' || t.id === 'verPdfInput') {
          const f = t.files && t.files[0]; if (!f) return;
          hashBrowserFile(f).then((fact) => { if (t.id === 'verAiInput') S.verAi = fact; else S.verPdf = fact; renderJobWorkspace(j); });
          return;
        }
        if (t.id === 'refPdfPick' && ctx.API && t.value !== '') {
          const rd2 = S.refs && S.refs[j.id] && S.refs[j.id].data, p = rd2 && rd2.pdfs[Number(t.value)];
          if (!p) return;
          S.oldPdf = S.oldPdf || {};
          S.oldPdf[j.id] = { busy: true, name: p.name };
          renderJobWorkspace(j);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/old-pdf?refFolder=' + p.folder + '&refPdf=' + encodeURIComponent(p.path), { method: 'POST', headers: { 'x-studio-user-id': ME.id } })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((res) => { S.oldPdf[j.id] = { name: p.name, res }; })
            .catch((err) => { S.oldPdf[j.id] = { name: p.name, err: err.message }; })
            .then(() => ctx.reload()).then(() => ctx.render());
          return;
        }
        if (t.id === 'oldPdfFile' && ctx.API) {
          const f = t.files && t.files[0]; t.value = ''; if (!f) return;
          S.oldPdf = S.oldPdf || {};
          S.oldPdf[j.id] = { busy: true, name: f.name };
          renderJobWorkspace(j);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/old-pdf?fileName=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': 'application/pdf', 'x-studio-user-id': ME.id }, body: f })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((res) => { S.oldPdf[j.id] = { name: f.name, res }; })
            .catch((err) => { S.oldPdf[j.id] = { name: f.name, err: err.message }; })
            .then(() => ctx.reload()).then(() => ctx.render());
          return;
        }
        if (t.id === 'pdfChkFile' && ctx.API) {
          const f = t.files && t.files[0]; t.value = ''; if (!f) return;
          const sel = wsRoot().querySelector('#pdfChkPack'), packId = sel ? sel.value : '';
          const qs = (packId ? 'pack=' + encodeURIComponent(packId) + '&' : '') + 'fileName=' + encodeURIComponent(f.name);
          ctx.toast(`Checking PDF text in ${esc(f.name)}…`);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/pdf-check?' + qs, { method: 'POST', headers: { 'content-type': 'application/pdf', 'x-studio-user-id': ME.id }, body: f })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((res) => ctx.reload().then(() => {
              const c = res && res.check;
              if (c && c.noLiveText) ctx.toast('<b>Outlined text:</b> ' + esc(c.message || 'Cannot check outlined PDF.'));
              else if (c && c.textFrom) ctx.toast(`<b>Outlined PDF</b>, checked on ${esc(c.textFrom.fileName)}: ${c.summary.found}/${c.summary.total} found, ${c.summary.differs} diff, ${c.summary.missing} miss.`);
              else if (c) ctx.toast(`PDF text: ${c.summary.found}/${c.summary.total} found, ${c.summary.differs} diff, ${c.summary.missing} miss.`);
              ctx.render();
            }))
            .catch((err) => ctx.toast('<b>PDF check failed.</b> ' + esc(err.message)));
          return;
        }
        if (t.id === 'specPdfFile' && ctx.API) {
          const f = t.files && t.files[0]; t.value = ''; if (!f) return;
          ctx.toast(`Checking specs in ${esc(f.name)}…`);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/spec-check?fileName=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': 'application/pdf', 'x-studio-user-id': ME.id }, body: f })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then((res) => ctx.reload().then(() => {
              const c = res && res.check;
              if (c && c.noJobSheet) ctx.toast(esc(c.message || 'No job XML.'));
              else if (c) ctx.toast(`Spec check: ${c.summary.pass} pass, ${c.summary.warn} warn, ${c.summary.fail} fail.`);
              ctx.render();
            }))
            .catch((err) => ctx.toast('<b>Spec check failed.</b> ' + esc(err.message)));
          return;
        }
        if (t.id === 'refPdfFile' && ctx.API) {
          const f = t.files && t.files[0]; t.value = ''; if (!f) return;
          ctx.toast(`Uploading ref PDF ${esc(f.name)}…`);
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/reference-pdf?fileName=' + encodeURIComponent(f.name), { method: 'POST', headers: { 'content-type': 'application/pdf', 'x-studio-user-id': ME.id }, body: f })
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then(() => ctx.reload().then(() => { ctx.toast(`Ref PDF saved: ${esc(f.name)}`); ctx.render(); }))
            .catch((err) => ctx.toast('<b>Ref PDF upload failed.</b> ' + esc(err.message)));
          return;
        }
        if (t.id === 'artJsonFile') {
          const files = [...(t.files || [])]; t.value = ''; if (!files.length) return;
          Promise.all(files.map((f) => f.text().then((raw) => {
            const d = JSON.parse(raw);
            if (!d || typeof d.text !== 'object' || d.text === null || Array.isArray(d.text)) throw new Error(`${f.name}: needs a "text" object.`);
            const stem = f.name.replace(/\.json$/i, '');
            return { id: d.id || d.variant || stem, variant: d.variant || (stem.toLowerCase() !== (d.lang || '').toLowerCase() ? stem : undefined), job: d.job || j.jobNumber, lang: d.lang || 'EN', label: d.label, text: d.text, source: 'web' };
          }))).then((packs) => {
            if (ctx.API) {
              return packs.reduce((p, pack) => p.then(() => ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/artwork-text', pack)), Promise.resolve())
                .then(() => ctx.reload()).then(() => { ctx.toast(`Attached ${packs.length} JSON.`); ctx.render(); });
            }
            j.artworkTexts = (j.artworkTexts || []).slice();
            packs.forEach((p) => {
              const id = String(p.id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
              const pack = { id, label: p.label || (p.variant ? p.variant + ' (' + p.lang + ')' : p.lang), job: p.job, lang: p.lang, variant: p.variant, text: p.text, updatedAt: ctx.NOW.toISOString(), updatedBy: ME.name };
              const ix = j.artworkTexts.findIndex((x) => x.id === id);
              if (ix >= 0) j.artworkTexts[ix] = pack; else j.artworkTexts.push(pack);
            });
            ctx.log(j, `Attached ${packs.length} artwork text JSON`);
            ctx.toast(`Attached ${packs.length} JSON.`); ctx.render();
          }).catch((err) => ctx.toast('<b>Could not attach JSON.</b> ' + esc(err.message)));
          return;
        }
        if (t.dataset.ctick !== undefined) {
          S.ctick[t.dataset.ctick] = t.checked;
          const lbl = t.closest('.chtask'); if (lbl) lbl.classList.toggle('done', t.checked);
          const wrap = t.closest('.chtasks');
          if (wrap) {
            const boxes = [...wrap.querySelectorAll('input[data-ctick]')];
            const ctr = wrap.querySelector('.chtasks-hdr .mono');
            if (ctr) ctr.textContent = `${boxes.filter((b) => b.checked).length}/${boxes.length}`;
          }
          return;
        }
        if (t.dataset.tick !== undefined) {
          S.fx.ticks[t.dataset.tick] = t.checked;
          const cnt = vw.querySelector('[data-past-cnt]');
          if (cnt) {
            const pItems = checksFor(j).filter((it) => it.group === 'past');
            cnt.textContent = `${pItems.filter((it) => tickedCheck(it, S.fx)).length}/${pItems.length}`;
          }
        }
        if (t.dataset.file !== undefined) S.fx.files[t.dataset.file] = t.checked;
        if (t.hasAttribute('data-shot')) S.fx.shot = t.checked;
        refreshGo(j);
      });

      vw.addEventListener('click', (e) => {
        if (!e.target.closest('.jws')) return;
        const S = ctx.getState(), ME = ctx.getMe();
        const j = ctx.job((location.hash.match(/^#job\/(.+)$/) || [])[1]); if (!j) return;

        const jtb = e.target.closest('[data-jtab]');
        if (jtb) {
          S.jtab = S.jtab || {};
          S.jtab[j.id] = jtb.dataset.jtab;
          renderJobWorkspace(j);
          const btn = vw.querySelector(`[data-jtab="${jtb.dataset.jtab}"]`);
          if (btn) btn.focus();
          return;
        }
        const dtog = e.target.closest('[data-dsectog]');
        if (dtog) {
          const sk = dtog.dataset.dsectog, sec = dtog.closest('.dsec');
          S.dsec[j.id + ':' + sk] = !(sec && sec.dataset.open === 'true');
          renderJobWorkspace(j);
          const btn = vw.querySelector(`[data-dsectog="${sk}"]`); if (btn) btn.focus();
          return;
        }
        const qce = e.target.closest('[data-qcexpand]');
        if (qce) {
          const mode = qce.dataset.qcexpand;
          ['files', 'pdf', 'spec', 'visual', 'codechk', 'preflight', 'checklist', 'past'].forEach((sk) => { if (mode === 'all') S.dsec[j.id + ':' + sk] = true; else delete S.dsec[j.id + ':' + sk]; });
          renderJobWorkspace(j);
          return;
        }
        const qcj = e.target.closest('[data-qcjump]');
        if (qcj) {
          const sk = qcj.dataset.qcjump, targetId = 'sec-qc-' + sk;
          S.dsec[j.id + ':' + sk] = true;
          renderJobWorkspace(j);
          const el = vw.querySelector('#' + targetId);
          if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); el.classList.add('dsec-flash'); setTimeout(() => el.classList.remove('dsec-flash'), 1200); }
          return;
        }

        const a = e.target.closest('[data-act], [data-pick], [data-op], [data-waiton], [data-pdf]'); if (!a) return;
        const act = a.dataset.act;
        if (a.dataset.pick) { const t = a.dataset.pick; S.fx.pick = S.fx.pick.includes(t) ? S.fx.pick.filter((y) => y !== t) : S.fx.pick.concat(t); a.setAttribute('aria-pressed', S.fx.pick.includes(t)); return refreshGo(j); }
        if (a.dataset.op) { S.fx.op = a.dataset.op; vw.querySelectorAll('[data-op]').forEach((y) => y.setAttribute('aria-pressed', y.dataset.op === S.fx.op)); return refreshGo(j); }
        if (a.dataset.waiton) { S.fx.waitOn = a.dataset.waiton; vw.querySelectorAll('[data-waiton]').forEach((y) => y.setAttribute('aria-pressed', y.dataset.waiton === S.fx.waitOn)); return refreshGo(j); }
        if (a.dataset.pdf) { S.fx.pdf = a.dataset.pdf; S.fx.checklistReport = null; S.fx.chkErr = ''; renderJobWorkspace(j); return; }
        if (FLOWS[act] || act === 'check' || act === 'edit' || act === 'pmchange' || act === 'aifix') return ctx.openFlow(j, act);
        if (act === 'flowgo') { if (flowReady(j)) runFlow(j); return; }
        if (act === 'cancel') { S.flow = null; return ctx.render(); }
        const SIMPLE = {
          start: ['start', 'started'], startfix: ['start_fix', 'fix started'], back: ['back_to_doing', 'moved to Doing'],
          resume: ['resume', 'resumed'], answered: ['answered', 'answered'],
          toclient: ['escalate_client', 'waiting on client'], chase: ['chase_pm', 'PM chased'], seen: ['mark_seen', 'marked seen'],
        };
        if (ctx.API && SIMPLE[act]) return ctx.sv(ctx.jobAct(j, SIMPLE[act][0]), `${esc(j.jobNumber)} ${SIMPLE[act][1]}`);
        if (act === 'take') return ctx.take(j);
        if (act === 'autoassign') {
          if (ctx.API) return ctx.sv(ctx.jobAct(j, 'auto_assign'), `${esc(j.jobNumber)} auto-assigned to top-scored operator`);
          const top = scoreOps(j)[0];
          if (!top) return ctx.toast('No operator available to auto-assign.');
          j.assignee = { id: top.p.id, name: top.p.name };
          j.assignedVia = 'AUTO:' + top.score.toFixed(2);
          j.poolStale = false;
          j.status = 'ASSIGNED';
          ctx.log(j, `Auto-assigned to ${top.p.name} (score ${top.score.toFixed(2)})`);
          ctx.toast(`${esc(j.jobNumber)} auto-assigned to ${esc(top.p.name)}`);
          return ctx.render();
        }
        if (act === 'start') { S.startAt[j.id] = ctx.NOW.toISOString(); j.status = 'IN_PROGRESS'; ctx.log(j, 'Started'); ctx.toast(`${esc(j.jobNumber)} started`); return ctx.render(); }
        if (act === 'startfix') { j.fixing = true; ctx.log(j, 'Started fix'); ctx.toast('Fix started.'); return ctx.render(); }
        if (act === 'approve') return ctx.approve(j);
        if (act === 'back') { ctx.clearWait(j); j.status = 'IN_PROGRESS'; j.fixing = false; ctx.log(j, 'Moved to Doing'); return ctx.done(j, 'doing'); }
        if (act === 'resume' || act === 'answered') { const was = j.waiting; j.status = j.holdFromStatus || 'IN_PROGRESS'; ctx.clearWait(j); ctx.log(j, act === 'resume' ? 'Resumed' : (was && was.on === 'PM' ? 'PM answered' : 'Client answered')); ctx.toast(`${esc(j.jobNumber)} resumed`); return ctx.render(); }
        if (act === 'toclient') { if (j.waiting) { const m = Math.max(0, Math.round((ctx.NOW - new Date(j.waiting.since)) / 60000)); j.waitedPm = (j.waitedPm || 0) + m; j.waiting.on = 'CLIENT_VIA_PM'; j.waiting.since = ctx.NOW.toISOString(); ctx.log(j, 'Waiting on client'); ctx.toast('Waiting on client'); } return ctx.render(); }
        if (act === 'chase') { j.waiting.chased = (j.waiting.chased || 0) + 1; ctx.log(j, 'Chased PM'); ctx.toast('Reminder sent.'); return ctx.render(); }
        if (act === 'seen') { ctx.unseen(j).forEach((c) => { c.seen = true; }); ctx.log(j, 'Change seen'); return ctx.render(); }
        if (act === 'flag') { const key = a.dataset.key; S.flags[key] = !S.flags[key]; if (S.flags[key]) ctx.log(j, 'Flagged unclear'); return ctx.render(); }
        if (act === 'copy') { const pth = a.dataset.path; try { navigator.clipboard.writeText(pth).then(() => ctx.toast('Path copied.'), () => ctx.toast(esc(pth))); } catch (err) { ctx.toast(esc(pth)); } return; }
        if (act === 'openfile') return ctx.toast(`Opens ${esc(a.dataset.name)} (demo).`);
        if (act === 'refedit') { S.refEdit = j.id; renderJobWorkspace(j); const inp = wsRoot().querySelector('#refNum'); if (inp) inp.focus(); return; }
        if (act === 'refcancel') { S.refEdit = null; return renderJobWorkspace(j); }
        if (act === 'refuse' || act === 'refset' || act === 'refclear') {
          const num = act === 'refuse' ? a.dataset.num : act === 'refset' ? ((wsRoot().querySelector('#refNum') || {}).value || '').trim() : '';
          if (act === 'refset' && !num) return;
          const opts = act === 'refclear'
            ? { method: 'DELETE', headers: { 'x-studio-user-id': ME.id } }
            : { method: 'POST', headers: { 'content-type': 'application/json', 'x-studio-user-id': ME.id }, body: JSON.stringify({ jobNumber: num }) };
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/ref', opts)
            .then((r) => r.json().catch(() => ({})).then((d) => { if (!r.ok) throw new Error(d.error || ('Server ' + r.status)); return d; }))
            .then(() => { S.refEdit = null; delete S.refs[j.id]; if (S.oldPdf) delete S.oldPdf[j.id]; return ctx.reload().then(() => { ctx.toast(act === 'refclear' ? 'Ref removed' : `Ref set: ${esc(num.toUpperCase())}`); ctx.render(); }); })
            .catch((err) => ctx.toast(esc(err.message)));
          return;
        }
        if (act === 'rvcall' && ctx.hasReview(j)) {
          const rv = S.reviews && S.reviews[j.id] && S.reviews[j.id].data;
          const f = rv && rv.findings.find((x) => x.key === a.dataset.key);
          if (!f) return;
          const call = a.dataset.call;
          const myDec = rvMyCallOf(rv, f, ME);
          if (myDec && myDec.decision === call) { S.rvNote = null; return postReview(j, f.key, null); } // pressed again: take back only your own stage's call
          if (call === 'accept') { S.rvNote = null; return postReview(j, f.key, 'accept'); }
          S.rvNote = { jobId: j.id, key: f.key, call };
          renderJobWorkspace(j);
          const inp = wsRoot().querySelector('#rvNoteIn'); if (inp) inp.focus();
          return;
        }
        if (act === 'rvsave' && S.rvNote) { const n = S.rvNote, inp = wsRoot().querySelector('#rvNoteIn'); S.rvNote = null; return postReview(j, n.key, n.call, inp ? inp.value : ''); }
        if (act === 'rvcancel') { S.rvNote = null; return renderJobWorkspace(j); }
        if (act === 'oldpdfclear') { if (S.oldPdf) delete S.oldPdf[j.id]; return renderJobWorkspace(j); }
        if (act === 'rescan' && ctx.API) {
          S.rescanBusy = j.id;
          renderJobWorkspace(j);
          ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/folder-sync')
            .then((r) => {
              S.rescanBusy = null;
              if (S.fx) { S.fx.checklistReport = null; S.fx.chkErr = ''; }
              if (S.reviews) delete S.reviews[j.id];
              if (S.refs) delete S.refs[j.id];
              const notes = [];
              if (r.newFiles) notes.push(`${r.newFiles} new/changed file${r.newFiles === 1 ? '' : 's'}`);
              if (r.specChecked) notes.push('spec check updated');
              if (r.pdfTextChecked) notes.push('PDF text check updated');
              if (r.codeCheck) notes.push('code check updated');
              if (r.preflight) notes.push('preflight updated');
              if (r.qcChecklist) notes.push('QC checklist updated');
              if (r.folderFilesChanged) notes.push('folder files hashed');
              return ctx.reload().then(() => {
                ctx.toast(notes.length ? `Folder scanned: ${notes.join(' · ')}` : 'Folder scanned: up to date.');
                ctx.render();
              });
            })
            .catch((err) => {
              S.rescanBusy = null;
              ctx.toast('<b>Rescan failed.</b> ' + esc(err.message));
              renderJobWorkspace(j);
            });
          return;
        }
        if (act === 'f8json' && ctx.API) {
          fetch('/api/jobs/' + encodeURIComponent(j.id) + '/labelling-copy?format=f8&copyId=' + encodeURIComponent(a.dataset.copy), { headers: { 'x-studio-user-id': ME.id } })
            .then((r) => { if (!r.ok) throw new Error('Server ' + r.status); const name = (/filename="([^"]+)"/.exec(r.headers.get('content-disposition') || '') || [])[1] || 'copy.f8.json'; return r.blob().then((b) => ({ b, name })); })
            .then(({ b, name }) => { const u = URL.createObjectURL(b), el = document.createElement('a'); el.href = u; el.download = name; document.body.appendChild(el); el.click(); el.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); ctx.toast(`Saved ${esc(name)}`); })
            .catch((err) => ctx.toast('F8 JSON: ' + esc(err.message)));
          return;
        }
        if (act === 'pick-chkpdf') { const el = wsRoot().querySelector('#flow [data-chkpdf]'); if (el) el.click(); return; }
        if (act === 'pick-cfai') { const el = wsRoot().querySelector('#cfAiFile'); if (el) el.click(); return; }
        if (act === 'pick-cfpdf') { const el = wsRoot().querySelector('#cfPdfFile'); if (el) el.click(); return; }
        if (act === 'veropen-qc') {
          S.jtab = S.jtab || {}; S.jtab[j.id] = 'qc';
          S.verOpen = j.id; S.verAi = null; S.verPdf = null; S.dsec[j.id + ':files'] = true;
          renderJobWorkspace(j);
          const el = wsRoot().querySelector('#sec-qc-files');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          return;
        }
        if (act === 'verfolder' && ctx.API) {
          S.verBusy = j.id;
          renderJobWorkspace(j);
          return ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/verify-files', { fromFolder: true })
            .then((r) => {
              S.verBusy = null;
              if (S.reviews) delete S.reviews[j.id];
              return ctx.reload().then(() => {
                ctx.toast(r.verify.ok ? '✓ ' + esc(r.verify.detail) : '⚠ ' + esc(r.verify.detail));
                ctx.render();
              });
            })
            .catch((err) => {
              S.verBusy = null;
              ctx.toast('<b>Verify from folder failed.</b> ' + esc(err.message));
              renderJobWorkspace(ctx.job(j.id) || j);
            });
        }
        if (act === 'veropen') { S.verOpen = S.verOpen === j.id ? null : j.id; S.verAi = null; S.verPdf = null; if (S.verOpen === j.id) S.dsec[j.id + ':files'] = true; return renderJobWorkspace(j); }
        if (act === 'verclose') { S.verOpen = null; S.verAi = null; S.verPdf = null; return renderJobWorkspace(j); }
        if (act === 'vergo' && ctx.API) {
          const body = {}; if (S.verAi) body.ai = S.verAi; if (S.verPdf) body.pdf = S.verPdf;
          S.verOpen = null; S.verAi = null; S.verPdf = null;
          return ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/verify-files', body)
            .then((r) => ctx.reload().then(() => { ctx.toast(r.verify.ok ? '✓ ' + esc(r.verify.detail) : '⚠ ' + esc(r.verify.detail)); ctx.render(); }))
            .catch((err) => ctx.toast('<b>Verify failed.</b> ' + esc(err.message)));
        }
        if (act === 'viscmp' && root.VisualCompare) {
          root.VisualCompare.openModal({
            job: j, api: ctx.API, userId: ME.id, isLead: ctx.isLead(), demoMode: M.demoMode !== false,
            onSave: (payload) => {
              if (ctx.API) {
                return ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/visual-compare', payload)
                  .then((r) => ctx.reload().then(() => {
                    const c = r.compare;
                    ctx.toast(c.identical ? 'Visual compare: identical.' : `Visual compare: ${c.summary.expected} exp, ${c.summary.unexpected} unexp.`);
                    ctx.render();
                  }))
                  .catch((err) => ctx.toast('<b>Could not save.</b> ' + esc(err.message)));
              }
              const regs = payload.regions || [];
              const exp = regs.filter((x) => x.decision === 'expected').length;
              const unexp = regs.filter((x) => x.decision === 'unexpected').length;
              const saved = { ...payload, id: 'vc-demo-' + Date.now(), at: ctx.NOW.toISOString(), by: ME.name, summary: { total: regs.length, expected: exp, unexpected: unexp, pending: regs.length - exp - unexp } };
              j.visualCompares = (j.visualCompares || []).concat(saved);
              ctx.log(j, saved.identical ? 'Visual compare: identical' : `Visual compare: ${exp} exp, ${unexp} unexp`);
              ctx.toast(saved.identical ? 'Visual compare: identical.' : `Saved: ${exp} exp, ${unexp} unexp.`);
              ctx.render();
            },
          });
          return;
        }
        if (act === 'artdl') {
          const p = (j.artworkTexts || []).find((x) => x.id === a.dataset.pack); if (!p) return;
          const body = JSON.stringify({ job: p.job || j.jobNumber, lang: p.lang, ...(p.variant ? { variant: p.variant } : {}), text: p.text }, null, 2) + '\n';
          download(`${j.jobNumber}_${p.id}.json`, body, 'application/json'); return;
        }
        if (act === 'artnew') {
          S.artEdit = { jobId: j.id, id: '', label: '', lang: 'EN', variant: '', rows: [{ k: 'brand', v: j.brand.name }, { k: 'product_name', v: j.jobName }] };
          S.dsec[j.id + ':artwork'] = true; return renderJobWorkspace(j);
        }
        if (act === 'artedit') {
          const p = (j.artworkTexts || []).find((x) => x.id === a.dataset.pack); if (!p) return;
          const rows = Object.entries(p.text || {}).map(([k, v]) => ({ k, v: String(v) }));
          S.artEdit = { jobId: j.id, id: p.id, label: p.label || '', lang: p.lang || 'EN', variant: p.variant || '', rows: rows.length ? rows : [{ k: '', v: '' }] };
          S.dsec[j.id + ':artwork'] = true; return renderJobWorkspace(j);
        }
        if (act === 'aeaddrow' || act === 'aedelrow' || act === 'aesave' || act === 'aecancel') {
          if (act === 'aecancel') { S.artEdit = null; return renderJobWorkspace(j); }
          const readEd = () => {
            const rows = [...vw.querySelectorAll('[data-aerow]')].map((el) => ({ k: (el.querySelector('[data-aek]') || {}).value || '', v: (el.querySelector('[data-aev]') || {}).value || '' }));
            return {
              jobId: j.id, id: (S.artEdit && S.artEdit.id) || '',
              label: ((vw.querySelector('#ae-label') || {}).value || '').trim(),
              lang: (((vw.querySelector('#ae-lang') || {}).value || '').trim() || 'EN').toUpperCase(),
              variant: ((vw.querySelector('#ae-var') || {}).value || '').trim(), rows,
            };
          };
          const cur = readEd();
          if (act === 'aeaddrow') { cur.rows.push({ k: '', v: '' }); S.artEdit = cur; return renderJobWorkspace(j); }
          if (act === 'aedelrow') { cur.rows.splice(+a.dataset.idx, 1); if (!cur.rows.length) cur.rows.push({ k: '', v: '' }); S.artEdit = cur; return renderJobWorkspace(j); }
          const text = {}; cur.rows.forEach((r) => { const k = r.k.trim(); if (k) text[k] = r.v; });
          if (!Object.keys(text).length) { ctx.toast('Add at least one key.'); return; }
          const payload = { id: cur.id || cur.variant || cur.lang, label: cur.label || undefined, job: j.jobNumber, lang: cur.lang, variant: cur.variant || undefined, text, source: 'web' };
          S.artEdit = null;
          if (ctx.API) return ctx.sv(ctx.API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/artwork-text', payload), 'Artwork text saved.');
          j.artworkTexts = (j.artworkTexts || []).slice();
          const pid = String(payload.id).toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
          const pack = { id: pid, label: cur.label || (cur.variant ? `${cur.variant} (${cur.lang})` : cur.lang), job: j.jobNumber, lang: cur.lang, variant: cur.variant || undefined, text, updatedAt: ctx.NOW.toISOString(), updatedBy: ME.name };
          const ix = j.artworkTexts.findIndex((x) => x.id === pid);
          if (ix >= 0) j.artworkTexts[ix] = pack; else j.artworkTexts.push(pack);
          ctx.log(j, `Saved artwork text "${pack.label}"`);
          ctx.toast('Artwork text saved.'); return ctx.render();
        }
        if (act === 'artdel') {
          const pid = a.dataset.pack;
          if (ctx.API) return ctx.sv(ctx.API.req('DELETE', '/api/jobs/' + encodeURIComponent(j.id) + '/artwork-text?pack=' + encodeURIComponent(pid)), 'Removed');
          j.artworkTexts = (j.artworkTexts || []).filter((x) => x.id !== pid);
          ctx.log(j, `Removed artwork text "${pid}"`); ctx.toast('Removed'); return ctx.render();
        }
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && (dr.firstChild || ctx.getState().flow || ctx.getState().artEdit)) {
          e.preventDefault();
          closeDrawer();
        }
      });
    }

    return { renderDrawer, renderJobWorkspace, renderDraft, renderModal, runFlow, focusFlow, closeDrawer, bindDrawerEvents, outFiles, realOutFiles, scoreOps, checksFor, tickedPastKeys, parsedChecklistFor, effectiveCheckFilesFor };
  }

  root.SPMDrawer = { createDrawer };
}(typeof globalThis !== 'undefined' ? globalThis : this));

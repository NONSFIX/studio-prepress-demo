/* Studio PM orchestrator: state, API client, workflow rules, routing, auth gate, and module wiring.
   Zero-build modular architecture (Slice 30): works identically on static GitHub Pages and pm/ /studio/. */
(() => {
  'use strict';

  const U = window.SPMUtils;
  const { esc, clone, bkk, hhmm, dayOf, fmtDay, cap, n0, dur, ico, bkkIso, WAITON, WD } = U;
  const M = window.MOCK, A = window.ARCHIVE, O = window.OVERVIEW;
  (O.levels || []).forEach((l) => { if (l.max == null) l.max = Infinity; });

  const API = window.STUDIO_API ? {
    async req(method, url, body) {
      const r = await fetch(url, {
        method,
        headers: { 'content-type': 'application/json', 'x-studio-user-id': ME.id },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Server said ' + r.status);
      return data;
    },
  } : null;
  // static demo: Review and Text compare answered from demo/data/mock-review.js (modules/demo-review.js)
  const DEMO_RV = !API && window.SPMDemoReview;

  const NOW = new Date(M.demoNow);
  const TODAY = new Date(NOW.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  const view = document.getElementById('view');
  const drawerRoot = document.getElementById('drawerRoot');

  const person = (id) => M.people.find((p) => p.id === id);
  let ME = person(M.currentUserId);
  let S;

  const job = (id) => S.jobs.find((j) => j.id === id);
  const dueText = (j) => (dayOf(j.deadlineAt) === TODAY ? '' : WD[bkk(j.deadlineAt).getUTCDay()] + ' ') + hhmm(j.deadlineAt);
  const minsLeft = (j) => Math.round((new Date(j.deadlineAt) - NOW) / 60000);
  const sla = (j) => {
    if (j.status === 'ON_HOLD') return 'paused';
    const m = minsLeft(j);
    return m < 0 ? 'late' : m < Math.max(60, (j.estimatedMin || 30) * 1.5) ? 'risk' : 'ok';
  };
  const leftHtml = (j) => {
    const s = sla(j);
    if (s === 'paused') return '<span class="left paused">SLA paused</span>';
    const m = minsLeft(j);
    return `<span class="left ${s}">${s !== 'ok' ? ico('warn', 12) : ''}${m < 0 ? dur(m) + ' late' : dur(m) + ' left'}${s === 'risk' ? '<span class="sr"> (at risk)</span>' : ''}</span>`;
  };
  const ramp = (j) => {
    const s = sla(j), m = minsLeft(j);
    const pct = m < 0 ? 100 : Math.max(4, Math.min(100, 100 - (m / 360) * 100));
    return `<div class="ramp ${s}" aria-hidden="true"><i style="width:${pct}%"></i></div>`;
  };
  const unseen = (j) => (j.changes || []).filter((c) => !c.seen);
  const lastFix = (j) => { const h = (j.qcHistory || []).filter((q) => q.result === 'fix'); return h[h.length - 1]; };
  const fixRounds = (j) => (j.qcHistory || []).filter((q) => q.result === 'fix');
  const mineBrand = (j) => (ME.brands || []).includes(j.brand.id);
  const sampleCheckFiles = (j) => {
    const base = `${j.jobNumber}_${j.jobName.replace(/[^a-zA-Z0-9]+/g, '_')}`;
    const aiAt = new Date(NOW.getTime() - 120000).toISOString();
    const pdfAt = new Date(NOW.getTime() - 30000).toISOString();
    const hex = (ch) => (ch.repeat(64)).slice(0, 64);
    return {
      ai: { name: base + '.ai', size: 3912400, modifiedAt: aiAt, sha256: hex('a') },
      pdf: { name: base + '.pdf', size: 1842100, modifiedAt: pdfAt, sha256: hex('b') },
    };
  };
  const toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'toast';
    t.innerHTML = msg;
    document.getElementById('toasts').appendChild(t);
    setTimeout(() => t.remove(), 4600);
  };
  const log = (j, text, by) => {
    if (!API) j.version = (j.version || 1) + 1;
    (S.rev[j.id] = S.rev[j.id] || []).unshift({ at: NOW.toISOString(), text, by: by || ME.name, now: true });
  };
  const syncNormalDay = (n) => {
    const v = Math.max(1, +n || 74);
    O.normalDay = v;
    if (O.levels && O.levels.length >= 2) { O.levels[0].max = v; O.levels[1].max = Math.round(v * 103 / 74); }
  };

  // ---------- workflow ----------
  const COLS = [
    { k: 'todo', name: 'To do', drop: 'Release to the pool' },
    { k: 'doing', name: 'Doing', drop: 'Take or move back to Doing' },
    { k: 'waiting', name: 'Waiting', drop: 'Pause — wait on PM, client, or hold' },
    { k: 'check', name: 'Check', drop: 'Send to check' },
    { k: 'fix', name: 'Fix', drop: 'Request a fix' },
    { k: 'ready', name: 'Ready to send', drop: 'Approve' },
  ];
  const ST = { POOL: 'todo', ASSIGNED: 'doing', IN_PROGRESS: 'doing', QC_PENDING: 'check', CORRECTION: 'fix', QC_APPROVED: 'ready' };
  const colOf = (j) => (j.status === 'ON_HOLD' || j.waiting ? 'waiting' : ST[j.status] || null);
  const colName = (k) => COLS.find((c) => c.k === k).name;
  const isMgr = () => S.role === 'mgr';
  const isLead = () => S.role === 'qc' || S.role === 'mgr';
  const isStale = (j) => colOf(j) === 'todo' && !!j.poolStale;
  const isEscalated = (j) => colOf(j) === 'fix' && ((j.qcCycle || 0) >= 3 || !!j.escalated);
  const own = (j) => !!(j.assignee && j.assignee.id === ME.id);
  const clearWait = (j) => {
    if (j.waiting) {
      const m = Math.max(0, Math.round((NOW - new Date(j.waiting.since)) / 60000));
      if (j.waiting.on === 'PM') j.waitedPm = (j.waitedPm || 0) + m;
      if (j.waiting.on === 'CLIENT_VIA_PM') j.waitedClient = (j.waitedClient || 0) + m;
    }
    j.waiting = null; j.holdFromStatus = null;
  };
  const leadOf = (j) => { const a = dayOf(j.createdAt), b = dayOf(j.deadlineAt); return a === b ? 0 : (new Date(b) - new Date(a)) / 864e5 <= 1 ? 1 : 2; };
  const worked = (j) => (j.workedMin != null ? j.workedMin : j.status === 'IN_PROGRESS' ? Math.max(0, Math.round((NOW - new Date((S.startAt && S.startAt[j.id]) || j.startedAt || j.updatedAt)) / 60000)) : null);
  const movedMsg = (j, k) => `${esc(j.jobNumber)} moved to <b>${colName(k)}</b>`;
  const done = (j, k) => { toast(movedMsg(j, k)); S.flow = null; render(); };
  const deny = (msg) => toast(msg);

  const jobAct = (j, action, payload) => API.req('POST', '/api/jobs/' + encodeURIComponent(j.id) + '/transition', Object.assign({ action, expectedVersion: j.version }, payload || {}));

  function applyBootstrap(d) {
    Object.assign(M, d.MOCK); Object.assign(O, d.OVERVIEW);
    (O.levels || []).forEach((l) => { if (l.max == null) l.max = Infinity; });
    S.jobs = clone(M.jobs); S.drafts = clone(M.drafts || []); S.brandFixes = clone(M.brandFixes || []);
    S.notices = clone(O.notices || []); S.seen = Object.fromEntries(S.notices.map((n) => [n.id, n.seen.slice()]));
    if (S.draft && !S.drafts.some((x) => x.id === S.draft)) S.draft = S.drafts[0] ? S.drafts[0].id : null;
    A.rows = d.ARCHIVE.rows; S.dataRows = A.rows;
    S.importLog = clone((d.MOCK.archiveImport || {}).log || []); S.imported = (d.MOCK.archiveImport || {}).imported || 0;
    archiveMod.setSettings(d.MOCK.settings || null);
    seed();
  }

  async function reload() {
    if (!API) { if (S) S.reviews = {}; return; } // static demo: only the review calls change, so load them again
    const d = await API.req('GET', '/api/studio/bootstrap');
    applyBootstrap(d);
    if (callsMod && location.hash !== '#calls') callsMod.refresh(true);
  }

  function sv(promise, msg, after) {
    promise.then(reload).then(() => { S.flow = null; S.modal = null; if (after) after(); if (msg) toast(msg); render(); })
      .catch((e) => { toast('<b>Not saved.</b> ' + esc(e.message)); reload().then(render, () => {}); });
  }

  function runFlowServer(j, f, x, note, rootEl) {
    const scope = rootEl || view;
    const g = (id) => ((scope.querySelector('#' + id) || {}).value || '').trim();
    if (f === 'check') {
      const effCf = drawerMod.effectiveCheckFilesFor ? drawerMod.effectiveCheckFilesFor(j, x) : { ai: x.cfAi, pdf: x.cfPdf };
      const cf = (effCf.ai && effCf.pdf) ? { ai: effCf.ai, pdf: effCf.pdf } : (M.demoMode !== false ? sampleCheckFiles(j) : null);
      const pastMistakeKeys = drawerMod.tickedPastKeys ? drawerMod.tickedPastKeys(j, x) : [];
      const qcc = drawerMod.parsedChecklistFor ? drawerMod.parsedChecklistFor(j, x) : null;
      const useParsed = !!(qcc || M.demoMode === false);
      const ao = qcc && qcc.stages && qcc.stages[0];
      return sv(
        jobAct(j, 'submit_check', {
          checklist: {
            pdfJobNumber: (qcc && qcc.foundJobNumber) || j.jobNumber,
            pdfSigned: ao ? !!ao.signed : true,
            checkedBoxes: ao ? ao.checked : 14,
            totalBoxes: (ao && ao.total) || 14,
            selfChecksPassed: true,
            ...(useParsed ? { useParsedChecklist: true } : {}),
            ...(pastMistakeKeys.length ? { pastMistakeKeys } : {}),
          },
          ...(cf ? { checkFiles: cf } : {}),
        }),
        movedMsg(j, 'check'),
        () => { if (S.reviews) delete S.reviews[j.id]; }
      );
    }
    if (f === 'aifix') return sv(jobAct(j, 'clear_ai_flag', { aiFix: { jobNumber: g('ai-no'), jobName: g('ai-name'), printType: g('ai-print') || undefined } }), 'AI flag cleared');
    if (f === 'mgrapprove') return sv(jobAct(j, 'mgr_approve', { note }), movedMsg(j, 'ready'));
    if (f === 'edit') {
      const b = M.brands.find((y) => y.id === g('ej-brand')) || j.brand;
      return sv(jobAct(j, 'edit_job', {
        edit: {
          jobName: g('ej-name') || j.jobName, brandId: b.id, urgency: g('ej-urg') || 'NORMAL', category: g('ej-cat') || j.category,
          printType: g('ej-print') || j.printType, program: g('ej-prog') || j.program, estimatedMin: Math.max(5, +g('ej-est') || j.estimatedMin || 30), deadlineAt: bkkIso(g('ej-date'), g('ej-time'), TODAY),
          cutterWmm: +g('ej-w') || j.cutterWmm, cutterHmm: +g('ej-h') || j.cutterHmm, sourceText: g('ej-brief') || null, notesTh: g('ej-th') || null,
        },
      }), `${esc(j.jobNumber)} updated`);
    }
    if (f === 'pmchange') return sv(jobAct(j, 'log_change', { changeSummary: g('pc-sum'), changeVia: g('pc-via') || 'WJT', changeDetail: g('pc-det'), changeFile: g('pc-file') || undefined }), `Change alert linked to ${esc(j.jobNumber)}`);
    if (f === 'release') return sv(jobAct(j, 'release', { reason: note }), movedMsg(j, 'todo'));
    if (f === 'hold') return sv(jobAct(j, 'hold', { reason: note }), `${esc(j.jobNumber)} is on hold (SLA paused)`);
    if (f === 'cancelj') return sv(jobAct(j, 'cancel', { reason: note }), `${esc(j.jobNumber)} cancelled`, () => { location.hash = '#board'; });
    if (f === 'assign' || f === 'reassign') return sv(jobAct(j, f, { assigneeId: x.op, reason: note || undefined }), `${esc(j.jobNumber)} assigned to ${esc((person(x.op) || {}).name || '')}`);
    if (f === 'fix') return sv(jobAct(j, 'reject', { mistakeTypes: x.pick.slice(), note }), movedMsg(j, 'fix'));
    if (f === 'ask') return sv(jobAct(j, 'ask_pm', { missingItems: x.pick.slice(), waitOn: x.waitOn || 'PM', note }), `${esc(j.jobNumber)} is ${x.waitOn === 'CLIENT_VIA_PM' ? 'waiting on the client' : 'waiting on the PM'}`);
    if (f === 'sent') return markSent([j], drawerMod.outFiles(j).filter((_, i) => x.files[i]));
  }

  let keepFlow = false;
  function openFlow(j, flow) {
    S.flow = flow;
    const files = {};
    if (flow === 'sent') {
      drawerMod.outFiles(j).forEach((_, i) => { files[i] = true; });
    } else {
      files[0] = true; files[1] = true;
    }
    S.fx = { pick: [], ticks: {}, op: null, shot: true, files, waitOn: 'PM', pdf: 'valid', pdfFile: '', draftNote: '', draftCount: 0 };
    if (flow === 'fix' && window.QCReadiness && window.QCReadiness.computeQcVerdict) {
      const rv = S.reviews && S.reviews[j.id] && S.reviews[j.id].data;
      const v = window.QCReadiness.computeQcVerdict(j, { review: rv, allowedTypes: M.mistakeTypes });
      if (v && v.issues.length) {
        S.fx.pick = v.draftTypes.slice();
        S.fx.draftNote = v.draftNote;
        S.fx.draftCount = v.issues.length;
      }
    }
    if (location.hash === '#job/' + j.id) { render(); drawerMod.focusFlow(); }
    else { keepFlow = true; location.hash = '#job/' + j.id; }
  }

  function moveTo(j, k) {
    const from = colOf(j); if (from === k) return;
    const owner = j.assignee ? j.assignee.name : 'the operator';
    if (j.status === 'ON_HOLD' && j.waiting && j.waiting.on === 'HOLD' && !isMgr()) return deny(`${esc(j.jobNumber)} is on hold. Only a Manager (Wan) can resume it.`);
    if (k === 'todo') { if (!own(j) && !isLead()) return deny(`Only ${esc(owner)}, QC, or Manager can release this job.`); return openFlow(j, 'release'); }
    if (k === 'waiting') {
      if (from === 'todo') return isMgr() ? openFlow(j, 'hold') : deny('Take the job first, or ask a Manager to put it on hold.');
      if ((from === 'doing' || from === 'fix') && own(j)) return openFlow(j, 'ask');
      if (isMgr()) return openFlow(j, 'hold');
      return deny(`Only ${esc(owner)} (Ask PM) or Manager (Hold) can move this job to Waiting.`);
    }
    if (k === 'doing') {
      if (from === 'todo') return isLead() ? openFlow(j, 'assign') : take(j);
      if (from === 'waiting') {
        if (!own(j) && !isLead()) return deny(`Only ${esc(owner)}, QC, or Manager can resume this job.`);
        if (j.waiting && j.waiting.on === 'HOLD') {
          if (API) return sv(jobAct(j, 'resume'), movedMsg(j, 'doing'));
          clearWait(j); j.status = 'IN_PROGRESS'; log(j, 'Resumed from hold'); return done(j, 'doing');
        }
        if (API) return sv(jobAct(j, 'answered'), movedMsg(j, 'doing'));
        clearWait(j); j.status = 'IN_PROGRESS'; log(j, 'Answer received — resumed'); return done(j, 'doing');
      }
      if (!own(j) && !isLead()) return deny(`Only ${esc(owner)}, QC, or Manager can move this job.`);
      if (API) return sv(jobAct(j, 'back_to_doing'), movedMsg(j, 'doing'));
      clearWait(j); j.status = 'IN_PROGRESS'; j.fixing = false; log(j, 'Moved back to Doing'); return done(j, 'doing');
    }
    if (k === 'check') {
      if (from === 'todo') return deny('Take the job first, then do the self-check.');
      if (!own(j)) return deny(`Only ${esc(owner)} can send this job to check, after the self-check.`);
      return openFlow(j, 'check');
    }
    if (k === 'fix') { if (!isLead()) return deny('Only QC or Manager can send a job back for a fix. Switch role in the top bar.'); return openFlow(j, 'fix'); }
    if (k === 'ready') {
      if (isEscalated(j) && isMgr()) return openFlow(j, 'mgrapprove');
      if (!isLead()) return deny('Only QC or Manager can approve a job. Switch role in the top bar.');
      if (from !== 'check') return deny('A job is approved from Check. Send it to check first.');
      return approve(j);
    }
  }

  function take(j) {
    if (API) return sv(jobAct(j, 'take'), movedMsg(j, 'doing'));
    j.assignee = { id: ME.id, name: ME.name }; j.assignedVia = 'SELF_CLAIMED'; j.poolStale = false;
    clearWait(j); j.status = 'IN_PROGRESS'; log(j, 'Taken from the pool'); done(j, 'doing');
  }

  function approve(j) {
    if (API) return sv(jobAct(j, 'approve'), movedMsg(j, 'ready'));
    j.status = 'QC_APPROVED'; j.escalated = false;
    j.qcHistory = (j.qcHistory || []).concat({ at: NOW.toISOString(), by: ME.name, result: 'ok', types: [], note: '' });
    log(j, 'Checked and approved'); done(j, 'ready');
  }

  function requestFix(j, types, note, shot) {
    if (API) return sv(jobAct(j, 'reject', { mistakeTypes: types, note }), movedMsg(j, 'fix'));
    clearWait(j); j.status = 'CORRECTION'; j.fixing = false; j.qcCycle = (j.qcCycle || 0) + 1;
    const esc3 = j.qcCycle >= 3; if (esc3) j.escalated = true;
    j.qcHistory = (j.qcHistory || []).concat({ at: NOW.toISOString(), by: ME.name, result: 'fix', types, note, screenshot: shot ? 'attached' : null, screenshotCaption: shot ? 'Marked up by ' + ME.name : null });
    types.forEach((t) => S.brandFixes.unshift({ brand: j.brand.id, at: NOW.toISOString(), type: t, note: note || cap(t) + ' problem', job: j.jobNumber, by: ME.name }));
    log(j, `Fix requested (round ${j.qcCycle} of 3): ` + types.map(cap).join(', ') + (note ? ' (' + note + ')' : '') + (esc3 ? ' → escalated to Manager (Wan)' : ''));
    if (esc3) { toast(`<b>Round ${j.qcCycle} escalation:</b> ${esc(j.jobNumber)} sent to Manager (Wan) for review.`); S.flow = null; render(); return; }
    done(j, 'fix');
  }

  function markSent(list, files) {
    if (API) {
      const req = list.length === 1 ? jobAct(list[0], 'mark_sent', { filesSent: files || [] }) : API.req('POST', '/api/jobs/send-batch', { jobIds: list.map((j) => j.id) });
      return sv(req, `${list.length === 1 ? esc(list[0].jobNumber) : list.length + ' jobs'} sent. <a href="#archive">Find ${list.length === 1 ? 'it' : 'them'} in Past Jobs</a>`,
        () => { if (list.some((j) => location.hash === '#job/' + j.id)) location.hash = '#board'; });
    }
    list.forEach((j) => { j.status = 'SENT'; j.sentAt = NOW.toISOString(); clearWait(j); log(j, 'Sent' + (files && files.length ? ': ' + files.join(', ') : '') + '. Moved to Past Jobs'); });
    S.flow = null;
    if (list.some((j) => location.hash === '#job/' + j.id)) location.hash = '#board';
    toast(`${list.length === 1 ? esc(list[0].jobNumber) : list.length + ' jobs'} sent. <a href="#archive">Find ${list.length === 1 ? 'it' : 'them'} in Past Jobs</a>`);
    render();
  }

  function seed() {
    S.jobs.forEach((j) => {
      const r = [];
      (j.qcHistory || []).forEach((q) => r.push({ at: q.at, text: q.result === 'fix' ? 'Fix requested: ' + q.types.map(cap).join(', ') : q.result === 'self-check ok' ? 'Self-checked' : 'Checked', by: q.by }));
      (j.changes || []).forEach((c) => r.push({ at: c.at, text: c.summary, by: 'PM via ' + c.via }));
      if (j.waiting) r.push({ at: j.waiting.since, text: (WAITON[j.waiting.on] || 'Waiting') + ': ' + j.waiting.what, by: j.waiting.askedBy });
      if (j.assignee) r.push({ at: new Date(new Date(j.createdAt).getTime() + 20 * 60000).toISOString(), text: j.assignedVia === 'SELF_CLAIMED' ? 'Taken from the pool' : 'Assigned to ' + j.assignee.name, by: j.assignedVia === 'SELF_CLAIMED' ? j.assignee.name : (j.postedBy || 'Oat') });
      r.push({ at: j.createdAt, text: 'Posted with ' + (j.files || []).length + ' files', by: j.postedBy || 'Oat' });
      if (M.rev && M.rev[j.id] && M.rev[j.id].length) {
        const first = Math.min(...M.rev[j.id].map((x) => new Date(x.at).getTime()));
        r.splice(0, r.length, ...r.filter((x) => new Date(x.at).getTime() < first), ...M.rev[j.id]);
      }
      S.rev[j.id] = r.sort((a, b) => new Date(b.at) - new Date(a.at));
    });
  }

  async function openSystem() {
    if (!API) return;
    S.modal = 'system'; drawerMod.renderModal();
    try {
      const [h, a] = await Promise.all([API.req('GET', '/api/health'), API.req('GET', '/api/audit?limit=80')]);
      S.sysHealth = h; S.sysAudit = a.entries || [];
      if (S.modal === 'system') drawerMod.renderModal();
    } catch (err) { toast('<b>Could not load system status.</b> ' + esc(err.message)); }
  }

  async function openRoster() {
    if (!API || !isMgr()) return deny('Only Manager can manage team members, brands, and PINs.');
    S.modal = 'roster'; S.rosterEdit = null; S.brandAdd = false; drawerMod.renderModal();
    try {
      S.rosterData = await API.req('GET', '/api/admin/roster');
      if (S.modal === 'roster') drawerMod.renderModal();
    } catch (err) { toast('<b>Could not load roster.</b> ' + esc(err.message)); }
  }

  // ---------- module instantiation ----------
  const ctx = {
    M, A, O, API, NOW, TODAY, COLS, view, drawerRoot,
    getState: () => S, getMe: () => ME, person, job,
    dueText, minsLeft, sla, leftHtml, ramp, unseen, lastFix, fixRounds, mineBrand,
    colOf, colName, isMgr, isLead, isStale, isEscalated, own, clearWait, leadOf, worked,
    toast, log, done, deny, jobAct, reload, sv, applyBootstrap, runFlowServer,
    openFlow, moveTo, take, approve, requestFix, markSent, syncNormalDay, openSystem, openRoster,
    render: () => render(),
    renderModal: () => drawerMod.renderModal(),
    renderDraft: () => drawerMod.renderDraft(),
    renderDrawer: (j) => drawerMod.renderDrawer(j),
    renderPanel: () => archiveMod.renderPanel(),
    archiveD: null,
    RV: API || (DEMO_RV ? { req: (method, url, body) => DEMO_RV.req(method, url, body, ME) } : null),
    hasReview: (j) => !!API || !!(DEMO_RV && j && DEMO_RV.has(j.id)),
    oldPdfPage: DEMO_RV ? DEMO_RV.pageUrl : null,
  };

  const archiveMod = window.SPMArchive.createArchive(ctx);
  ctx.archiveD = archiveMod.D;
  ctx.getArchiveRows = archiveMod.allRows;
  const boardMod = window.SPMBoard.createBoard(ctx);
  const overviewMod = window.SPMOverview.createOverview(ctx);
  const drawerMod = window.SPMDrawer.createDrawer(ctx);
  const cmdkMod = window.SPMCmdK ? window.SPMCmdK.createCmdK(ctx) : null;
  const compareMod = window.SPMCompare && ctx.RV ? window.SPMCompare.createCompare(ctx) : null;
  const callsMod = window.SPMCalls && API ? window.SPMCalls.createCalls(ctx) : null;

  const fresh = () => ({
    role: 'op', flags: {}, poolMine: true,
    fx: { pick: [], ticks: {}, op: null, shot: true, files: {}, waitOn: 'PM', pdf: 'valid', pdfFile: '' },
    draft: null, drafts: clone(M.drafts || []), brandFixes: clone(M.brandFixes || []),
    notices: clone(O.notices || []), seen: Object.fromEntries((O.notices || []).map((n) => [n.id, n.seen.slice()])),
    openNote: {}, dsec: {}, jtab: {}, ctick: {}, jobs: clone(M.showcase ? M.jobs.filter((j) => M.showcase.includes(j.id)) : M.jobs), rev: {}, // static demo: a few jobs, one way of handling each (the server's seed keeps them all)
    q: '', f: { mine: false, urgent: false, waiting: false, late: false, sameday: false, changed: false },
    bf: { brand: '', person: '', cat: '', prog: '' }, bmore: false, flow: null, fixPick: [], startAt: {},
    arch: archiveMod.ARCH0(), panel: null, modal: null, nextJobNo: 24970, rep: { kind: 'week', from: '' },
    importLog: API ? clone((M.archiveImport || {}).log || []) : [],
    imported: API ? (M.archiveImport || {}).imported || 0 : 0, dataRows: A.rows,
  });

  function renderTabs(route) {
    const live = S.jobs.filter((j) => colOf(j)).length;
    const sent = archiveMod.allRows().length;
    const unread = S.notices.filter((n) => !(S.seen[n.id] || []).includes(ME.name)).length;
    const callsN = S.callsCount || 0;
    document.getElementById('tabs').innerHTML =
      `<a href="#today"${route === 'today' ? ' aria-current="page"' : ''}>${ico('overview', 16)}Today${unread ? ` <span class="n hot" title="Unread notices">${unread}</span>` : ''}</a>` +
      (callsMod ? `<a href="#calls"${route === 'calls' ? ' aria-current="page"' : ''}>${ico('check', 16)}Calls${callsN ? ` <span class="n hot" title="Open calls waiting for you">${callsN}</span>` : ''}</a>` : '') +
      `<a href="#board"${route === 'board' ? ' aria-current="page"' : ''}>${ico('board', 16)}Board <span class="n">${live}</span></a>` +
      `<a href="#archive"${route === 'archive' ? ' aria-current="page"' : ''}>${ico('archive', 16)}Past Jobs <span class="n">${n0(sent)}</span></a>` +
      `<a href="#insights"${route === 'insights' ? ' aria-current="page"' : ''}>${ico('insights', 16)}Insights</a>`;
  }
  ctx.renderTabsOnly = () => {
    const h = location.hash;
    const route = h === '#calls' ? 'calls' : h === '#archive' ? 'archive' : h === '#insights' ? 'insights' : (h === '#board' || /^#(job|compare)\//.test(h)) ? 'board' : 'today';
    renderTabs(route);
  };

  function render() {
    const h = location.hash;
    const cm = h.match(/^#compare\/(.+)$/);
    if (cm && compareMod) {
      renderTabs('board');
      drawerMod.renderDrawer(null);
      compareMod.render(decodeURIComponent(cm[1]));
      return;
    }
    if (h === '#calls' && callsMod) {
      S.bmore = false; S.arch.more = false; S.panel = null;
      renderTabs('calls');
      drawerMod.renderDrawer(null);
      callsMod.render();
      return;
    }
    const m = h.match(/^#job\/(.+)$/);
    const route = h === '#archive' ? 'archive' : h === '#insights' ? 'insights' : h === '#board' || m ? 'board' : 'today';
    renderTabs(route);
    if (route === 'today') { S.bmore = false; S.arch.more = false; overviewMod.renderOverview(); drawerMod.renderDrawer(null); return; }
    if (route !== 'board') { S.bmore = false; if (S.draft) S.draft = null; }
    if (route !== 'archive' && route !== 'insights') { S.panel = null; S.arch.more = false; }
    if (route === 'archive') {
      archiveMod.renderPastJobs();
      drawerMod.renderDrawer(null);
      return;
    }
    if (route === 'insights') {
      archiveMod.renderInsights();
      drawerMod.renderDrawer(null);
      return;
    }
    const j = m && job(m[1]);
    if (m && !j) { location.replace('#board'); return; }
    if (j) {
      if (!colOf(j)) S.flow = null;
      drawerMod.renderDrawer(j);
      return;
    }
    boardMod.renderBoard(null);
    drawerMod.renderDrawer(null);
  }

  // ---------- tooltips, module events, routing ----------
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true; document.body.appendChild(tip);
  view.addEventListener('mousemove', (e) => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.textContent = t.dataset.tip; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(innerWidth - r.width - 8, e.clientX + 12) + 'px';
    tip.style.top = (e.clientY - r.height - 10) + 'px';
  });
  view.addEventListener('mouseleave', () => { tip.hidden = true; });

  boardMod.bindBoardEvents();
  overviewMod.bindOverviewEvents();
  archiveMod.bindArchiveEvents();
  drawerMod.bindDrawerEvents();
  if (cmdkMod) cmdkMod.bindCmdKEvents();
  if (compareMod) compareMod.bind();
  if (callsMod) callsMod.bind();

  window.addEventListener('hashchange', () => {
    if (!keepFlow) S.flow = null;
    keepFlow = false; S.modal = null; S.draft = null;
    render();
    const isJob = /^#job\//.test(location.hash);
    if (isJob) { if (S.flow) drawerMod.focusFlow(); else { const t = view.querySelector('#dTitle'); if (t) t.focus(); } }
    else view.focus();
  });

  // ---------- theme, header ⋯ menu, role, system, reset & PIN auth ----------
  const moreBtn = document.getElementById('moreMenuBtn');
  const moreMenu = document.getElementById('moreMenu');
  const setMoreOpen = (open) => {
    if (!moreBtn || !moreMenu) return;
    moreMenu.hidden = !open;
    moreBtn.setAttribute('aria-expanded', String(open));
  };
  if (moreBtn && moreMenu) {
    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setMoreOpen(moreMenu.hidden);
    });
    document.addEventListener('click', (e) => {
      if (!moreMenu.hidden && !e.target.closest('.morewrap')) setMoreOpen(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !moreMenu.hidden) { setMoreOpen(false); moreBtn.focus(); }
    });
  }

  const themeBtn = document.getElementById('theme');
  const setThemeLabel = () => {
    const light = document.documentElement.dataset.spm === 'light';
    document.getElementById('themeLbl').textContent = light ? 'Dark theme' : 'Light theme';
    themeBtn.setAttribute('aria-label', light ? 'Switch to dark theme' : 'Switch to light theme');
  };
  themeBtn.addEventListener('click', () => {
    const light = document.documentElement.dataset.spm !== 'light';
    if (light) document.documentElement.dataset.spm = 'light'; else delete document.documentElement.dataset.spm;
    try { localStorage.setItem('spm-theme', light ? 'light' : ''); } catch (e) {}
    setThemeLabel();
    setMoreOpen(false);
  });

  const roleSel = document.getElementById('roleSel');
  const ROLE_USER = { op: M.currentUserId, qc: 'u-oat', mgr: 'u-wan' };
  const ROLE_NAME = { op: 'Operator', qc: 'QC', mgr: 'Manager' };
  const setWho = () => {
    if (roleSel) roleSel.value = S.role;
    const rb = document.getElementById('rosterBtn');
    if (rb) rb.hidden = !(API && isMgr());
  };
  if (roleSel) roleSel.addEventListener('change', () => {
    S.role = roleSel.value; ME = person(ROLE_USER[S.role] || M.currentUserId);
    S.flow = null; S.draft = null; S.modal = null; setWho(); render();
    if (callsMod && location.hash !== '#calls') callsMod.refresh(true);
    toast(`You are now <b>${esc(ME.name)}</b> (${ROLE_NAME[S.role]})`);
  });

  const sysBtn = document.getElementById('sysBtn');
  if (API && sysBtn) { sysBtn.hidden = false; sysBtn.addEventListener('click', () => { setMoreOpen(false); openSystem(); }); }
  const rosterBtn = document.getElementById('rosterBtn');
  if (API && rosterBtn) { rosterBtn.addEventListener('click', () => { setMoreOpen(false); openRoster(); }); }

  const resetBtn = document.getElementById('reset');
  if (M.demoMode === false && resetBtn) resetBtn.hidden = true;
  if (M.demoMode === false) {
    const nowEl = document.querySelector('.top .now');
    if (nowEl) { nowEl.textContent = `${fmtDay(TODAY)} · ${hhmm(NOW.toISOString())}`; nowEl.title = 'Live studio clock (Bangkok time)'; }
  }
  resetBtn.addEventListener('click', () => {
    setMoreOpen(false);
    if (API) { API.req('POST', '/api/reset').then(() => { location.hash = '#board'; location.reload(); }, (e) => toast('<b>Reset failed.</b> ' + esc(e.message))); return; }
    S = fresh(); seed(); ME = person(M.currentUserId); setWho();
    if (location.hash.startsWith('#job/')) location.hash = '#board';
    render(); toast('Demo reset. Every job is back where it started.');
  });

  syncNormalDay(archiveMod.getSettings().normalDay);
  S = fresh(); seed(); setThemeLabel();

  if (API && M.authMode === 'pin') {
    const roleMap = { OPERATOR: 'op', QC: 'qc', MANAGER: 'mgr' };
    if (!M.authUser) {
      const gate = document.createElement('div');
      gate.className = 'authgate';
      gate.innerHTML = `<form class="authcard" id="authForm"><h2>Sign in to Studio PM</h2><p class="muted">Select your name and enter your studio PIN.</p>` +
        `<div class="fld"><label for="au-user">Studio user</label><select class="field" id="au-user">${M.people.map((u) => `<option value="${esc(u.id)}">${esc(u.name)} · ${esc(u.role)}</option>`).join('')}</select></div>` +
        `<div class="fld"><label for="au-pin">PIN</label><input class="field mono" id="au-pin" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Enter PIN" required></div>` +
        `<p class="autherr" id="au-err" hidden></p>` +
        `<button class="btn p" type="submit" style="width:100%;margin-top:6px">Sign in</button></form>`;
      document.body.appendChild(gate);
      gate.querySelector('#au-pin').focus();
      gate.querySelector('#authForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const errEl = gate.querySelector('#au-err'); errEl.hidden = true;
        API.req('POST', '/api/auth/login', { userId: gate.querySelector('#au-user').value, pin: gate.querySelector('#au-pin').value })
          .then(() => location.reload())
          .catch((err) => { errEl.textContent = err.message; errEl.hidden = false; });
      });
      return;
    }
    ME = person(M.authUser.id) || ME;
    S.role = roleMap[ME.role] || 'op';
    const wrap = roleSel && roleSel.parentElement;
    if (wrap) {
      wrap.innerHTML = `<span class="authpill">${esc(ME.name)} · ${esc(ROLE_NAME[S.role] || ME.role)}</span><button class="link" id="signOutBtn" type="button">Sign out</button>`;
      const out = document.getElementById('signOutBtn');
      if (out) out.addEventListener('click', () => API.req('POST', '/api/auth/logout').then(() => location.reload()));
    }
  } else {
    setWho();
  }

  render();
  if (callsMod && location.hash !== '#calls') callsMod.refresh(true);
  if (API && window.SPMLiveSync) window.SPMLiveSync.startLiveSync(ctx);
})();

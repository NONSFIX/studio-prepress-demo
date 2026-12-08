/* Static demo only (no server): answers the Review and Text compare requests from window.MOCK_REVIEW
   (demo/data/mock-review.js, made by pm/scripts/demo-review.mts), keeping new calls in this tab until reload.
   The counts follow pm/src/lib/job-review.ts buildReview: QC's call wins over the Operator's.
   Attaches window.SPMDemoReview; app.js uses it only when there is no window.STUDIO_API. */
(function (root) {
  'use strict';
  const DATA = root.MOCK_REVIEW || {};
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const store = {}; // job id → { compare, review, textApproval }, copied on first use
  const of = (id) => store[id] || (DATA[id] && (store[id] = copy(DATA[id])));
  const now = () => (root.MOCK && root.MOCK.demoNow) || new Date().toISOString(); // the demo's frozen clock
  const stageOf = (role) => (role === 'OPERATOR' ? 'op' : 'qc');

  function combined(title, st) {
    const p = st.qc || st.op;
    return p ? Object.assign({}, p, { title, stages: Object.assign({}, st) }) : null;
  }
  function tally(list, myStage) {
    const n = () => ({ total: list.length, open: 0, accept: 0, reject: 0, flag: 0 });
    const counts = n(), stageCounts = { op: n(), qc: n() };
    for (const x of list) {
      const st = x.stages || {};
      x.decision = combined(x.title || '', st);
      x.myDecision = st[myStage] || null;
      counts[x.decision ? x.decision.decision : 'open']++;
      stageCounts.op[st.op ? st.op.decision : 'open']++;
      stageCounts.qc[st.qc ? st.qc.decision : 'open']++;
    }
    return { counts, stageCounts, myStage, myCounts: stageCounts[myStage] };
  }
  /** Both pages for this viewer: their stage, their calls, the counts. */
  function view(d, me) {
    const myStage = stageOf(me.role);
    Object.assign(d.review, tally(d.review.findings, myStage));
    (d.review.pastChecklist || []).forEach((p) => {
      const f = d.review.findings.find((x) => x.key === p.key) || {};
      const st = f.stages || {};
      Object.assign(p, { stages: st, decision: f.decision || undefined, checked: !!(f.decision && f.decision.decision === 'accept'), opChecked: !!(st.op && st.op.decision === 'accept'), qcChecked: !!(st.qc && st.qc.decision === 'accept') });
    });
    if (!d.compare) return d; // a job with no old PDF compared yet (new artwork)
    if (d.compare.check) Object.assign(d.compare, tally(d.compare.check.changes, myStage));
    d.compare.me = { name: me.name, role: me.role, stage: myStage };
    const ch = d.compare.check ? d.compare.check.changes : [];
    const qcDecided = ch.filter((c) => c.stages && c.stages.qc).length;
    const a = d.textApproval, left = ch.length - qcDecided;
    a.canApprove = me.role === 'QC' || me.role === 'MANAGER';
    a.readiness = { ready: !left, reasons: left ? [`${left} change${left === 1 ? '' : 's'} still without a QC call.`] : [], total: ch.length, qcDecided };
    return d;
  }

  function setCall(d, keys, decision, note, me) {
    const sk = stageOf(me.role);
    const call = decision && { decision, by: me.name, role: me.role, at: now(), ...(note ? { note } : {}) };
    for (const key of keys) {
      const items = d.review.findings.filter((x) => x.key === key).concat(d.compare.check ? d.compare.check.changes.filter((x) => x.key === key) : []);
      if (!items.length) throw new Error('That finding is no longer on the review: reload it.');
      for (const x of items) {
        x.stages = Object.assign({}, x.stages);
        if (call) x.stages[sk] = call; else delete x.stages[sk];
      }
    }
  }

  /** Same contract as app.js API.req: resolves with the JSON, rejects with Error(message). */
  function req(method, url, body, me) {
    const m = String(url).match(/^\/api\/jobs\/([^/]+)\/(review|compare|text-approval)$/);
    const d = m && of(decodeURIComponent(m[1]));
    if (!d) return Promise.reject(new Error('Not in the demo: this needs the Studio PM server.'));
    const what = m[2];
    if (what !== 'review' && !d.compare) return Promise.reject(new Error('No old PDF on this job yet: new artwork starts from the copy.'));
    try {
      if (method === 'POST' && what === 'review') {
        const keys = Array.isArray(body.keys) ? body.keys : [body.key];
        setCall(d, keys, body.decision, body.note, me);
      }
      if (method === 'POST' && what === 'text-approval') {
        view(d, me);
        if (!d.textApproval.canApprove) throw new Error('Only QC or a Manager can approve the text.');
        if (!d.textApproval.readiness.ready) throw new Error(d.textApproval.readiness.reasons.join(' '));
        const ch = d.compare.check.changes, n = (k) => ch.filter((c) => c.stages.qc && c.stages.qc.decision === k).length;
        const version = d.textApproval.approval ? d.textApproval.approval.version + 1 : 1;
        d.textApproval.approval = {
          version, approvedAt: now(), approvedBy: { name: me.name, role: me.role },
          counts: { accept: n('accept'), reject: n('reject'), flag: n('flag') },
          file: `Z_INFORMATION/07_Text/${d.compare.jobNumber}_text_v${version}.json`,
        };
        d.textApproval.sources = d.compare.copies.map((name) => ({ role: 'copy', name, path: 'Z_INFORMATION/05_Backup_Link/' + name, status: 'same', from: 'backup' }))
          .concat([{ role: 'old', name: d.compare.check.fileName, path: 'Z_INFORMATION/05_Backup_Link/' + d.compare.check.fileName, status: 'same', from: 'backup' }]);
      }
      view(d, me);
      const out = what === 'compare' ? d.compare : what === 'text-approval' ? d.textApproval : d.review;
      return Promise.resolve(copy(out));
    } catch (e) {
      return Promise.reject(e);
    }
  }

  root.SPMDemoReview = {
    has: (jobId) => !!DATA[jobId],
    req,
    pageUrl: (jobId, n) => `data/review-${jobId}-page-${n}.jpg`,
  };
})(typeof window !== 'undefined' ? window : globalThis);

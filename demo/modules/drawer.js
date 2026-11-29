/* Studio PM Full-Page Job Workspace (#job/:id) + Overlay Modals & Drafts module (Slice 33).
   Zero-build module loaded before app.js; attaches window.SPMDrawer. */
(function (root) {
  'use strict';

  function createDrawer(ctx) {
    const U = root.SPMUtils;
    const { esc, clone, bkk, hhmm, dayOf, fmtDay, cap, dur, thb, fmtBytes, tag, ico, bkkIso, hashBrowserFile, download, CATS, PRINTS, PROGS, WAITON, LEADW, WD } = U;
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

    function checksFor(j) {
      const seenNote = new Set();
      const brandChecks = ctx.getState().brandFixes.filter((f) => f.brand === j.brand.id).filter((f) => !seenNote.has(f.note) && seenNote.add(f.note)).slice(0, 4)
        .map((f) => ({ t: 'Not again: ' + f.note.charAt(0).toLowerCase() + f.note.slice(1), s: f.job + ' · ' + f.type }));
      return [
        { t: 'Text matches latest legend', s: 'All pack languages' },
        { t: 'Barcodes scan & match job sheet', s: '' },
        { t: 'Current cutter version', s: '' },
        ...brandChecks,
      ];
    }

    const outFiles = (j) => [j.jobNumber + '_print.pdf', j.jobNumber + '_preview.pdf', j.jobNumber + '_separations.pdf'];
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
          out.push(b(' p', 'assign', 'Assign…'), b('', 'edit', 'Edit', 'edit'), b('', 'pmchange', 'Log change'));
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
      if (f === 'check') {
        const n = checksFor(j).length;
        const cfStale = x.cfAi && x.cfPdf && Date.parse(x.cfPdf.modifiedAt) < Date.parse(x.cfAi.modifiedAt);
        const cfMissing = ctx.API && M.demoMode === false && (!x.cfAi || !x.cfPdf);
        return !ctx.unseen(j).length && Object.values(x.ticks).filter(Boolean).length === n && x.pdf === 'valid' && !cfStale && !cfMissing;
      }
      if (f === 'edit') return !!((r.querySelector('#ej-name') || {}).value || '').trim();
      if (f === 'aifix') return !!((r.querySelector('#ai-no') || {}).value || '').trim() && !!((r.querySelector('#ai-name') || {}).value || '').trim();
      if (f === 'pmchange') return !!((r.querySelector('#pc-sum') || {}).value || '').trim();
      const c = FLOWS[f]; if (!c) return false;
      return (!c.reason || note.trim()) && (!c.types || x.pick.length) && (!c.asks || x.pick.length) && (!c.pick || x.op) && (!c.files || Object.values(x.files).some(Boolean));
    }

    const refreshGo = (j) => { const b = wsRoot().querySelector('[data-act="flowgo"]'); if (b && j) b.disabled = !flowReady(j); };

    function flowBox(j) {
      const S = ctx.getState(), ME = ctx.getMe(), x = S.fx;
      const btns = (label) => `<div class="act"><button class="btn p" type="button" data-act="flowgo" disabled>${label}</button><button class="btn" type="button" data-act="cancel">Cancel</button></div>`;
      if (S.flow === 'check') {
        const items = checksFor(j), blocked = ctx.unseen(j).length, pdf = x.pdf || 'valid';
        const pdfStatus = pdf === 'valid'
          ? `<div class="pdfres ok"><div class="row2"><span>Checklist PDF</span><span>✓ ${esc(j.jobNumber)} · signed by ${esc(ME.name)} · 14/14</span></div></div>`
          : pdf === 'unsigned'
            ? `<div class="pdfres bad"><b>Refused — signature missing (13/14 boxes)</b></div>`
            : `<div class="pdfres bad"><b>Refused — PDF says NRD-23877, expected ${esc(j.jobNumber)}</b></div>`;
        const demoRefuse = M.demoMode !== false
          ? `<details class="demo-refuse"${pdf !== 'valid' ? ' open' : ''}><summary>Demo: test PDF refusal</summary><div class="choices" role="group" aria-label="Checklist PDF test">${[['valid', 'Signed (valid)'], ['unsigned', 'Unsigned'], ['wrongno', 'Wrong job no']].map(([k, l]) => `<button class="choice" type="button" data-pdf="${k}" aria-pressed="${pdf === k}">${l}</button>`).join('')}</div></details>`
          : '';
        const cfStale = x.cfAi && x.cfPdf && Date.parse(x.cfPdf.modifiedAt) < Date.parse(x.cfAi.modifiedAt);
        const cfBox = ctx.API ? `<div class="pdfbox"><span class="flabel">Files (.ai &amp; PDF hashes)</span>` +
          `<div class="fgrid2"><label class="btn s"><input type="file" id="cfAiFile" accept=".ai,.eps" hidden>${ico('plus', 13)}${x.cfAi ? esc(x.cfAi.name) : 'Choose .ai…'}</label>` +
          `<label class="btn s"><input type="file" id="cfPdfFile" accept=".pdf,application/pdf" hidden>${ico('plus', 13)}${x.cfPdf ? esc(x.cfPdf.name) : 'Choose PDF…'}</label></div>` +
          (cfStale ? `<div class="pdfres bad"><b>Stale PDF — export after saving .ai</b></div>`
            : x.cfAi && x.cfPdf ? `<div class="pdfres ok"><div class="row2"><span>.ai ${esc(x.cfAi.sha256.slice(0, 8))}</span><span>PDF ${esc(x.cfPdf.sha256.slice(0, 8))}</span></div></div>` : '') +
          `</div>` : '';
        return `<div class="box jws-flow" id="flow"><h3>${ico('check', 15)}Self-check &amp; signed PDF</h3>` +
          (blocked ? `<p class="warnline">${ico('warn', 14)}Mark change as seen first.</p>` : '') +
          items.map((it, i) => `<label class="check"><input type="checkbox" data-tick="${i}"${x.ticks[i] ? ' checked' : ''}><span>${esc(it.t)}${it.s ? `<small>${esc(it.s)}</small>` : ''}</span></label>`).join('') +
          `<div class="pdfbox">${pdfStatus}${demoRefuse}</div>` + cfBox + btns('Send to check') + '</div>';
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
      if (c.types) inner += `<span class="flabel">Mistake type</span><div class="choices" role="group" aria-label="Mistake types">${M.mistakeTypes.map((t) => `<button class="choice" type="button" data-pick="${t}" aria-pressed="${x.pick.includes(t)}">${cap(t)}</button>`).join('')}</div>`;
      if (c.asks) inner += `<span class="flabel">Missing item</span><div class="choices" role="group" aria-label="Missing items">${ASKS.map((t) => `<button class="choice" type="button" data-pick="${t}" aria-pressed="${x.pick.includes(t)}">${t}</button>`).join('')}</div>`;
      if (c.waitOn) inner += `<span class="flabel">Waiting on</span><div class="choices" role="group" aria-label="Waiting on"><button class="choice" type="button" data-waiton="PM" aria-pressed="${(x.waitOn || 'PM') === 'PM'}">PM team</button><button class="choice" type="button" data-waiton="CLIENT_VIA_PM" aria-pressed="${x.waitOn === 'CLIENT_VIA_PM'}">Client (via PM)</button></div>`;
      if (c.files) inner += outFiles(j).map((f, i) => `<label class="check"><input type="checkbox" data-file="${i}"${x.files[i] ? ' checked' : ''}><span class="mono">${esc(f)}</span></label>`).join('');
      if (c.reason || c.note) inner += `<label class="flabel" for="flowNote">${c.reason ? 'Reason' : 'Note'}${c.reason ? '' : ' (optional)'}</label><textarea class="note" id="flowNote" placeholder="${esc(c.ph)}"></textarea>`;
      if (c.shot) inner += `<label class="check"><input type="checkbox" data-shot${x.shot ? ' checked' : ''}><span>Attach markup screenshot</span></label>`;
      return `<div class="box jws-flow${S.flow === 'fix' || S.flow === 'cancelj' ? ' acc' : S.flow === 'ask' || S.flow === 'hold' ? ' wait' : ''}" id="flow"><h3>${esc(c.title)}</h3>${inner}${btns(c.btn)}</div>`;
    }

    function runFlow(j) {
      const S = ctx.getState(), ME = ctx.getMe(), r = wsRoot();
      const f = S.flow, x = S.fx, note = ((r.querySelector('#flowNote') || {}).value || '').trim();
      if (ctx.API) return ctx.runFlowServer(j, f, x, note, r);
      if (f === 'check') {
        if (j.status === 'IN_PROGRESS') j.workedMin = Math.max(0, Math.round((ctx.NOW - new Date(S.startAt[j.id] || j.startedAt || j.updatedAt)) / 60000));
        j.status = 'QC_PENDING'; j.fixing = false;
        ctx.log(j, 'Self-checked (' + checksFor(j).length + ' items) + signed PDF verified (14/14), sent to QC');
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
      return (k === 'check' || k === 'ready') ? 'qc' : 'brief';
    }

    function activeJobTab(j) {
      const S = ctx.getState();
      S.jtab = S.jtab || {};
      return S.jtab[j.id] || defaultJobTab(j);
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
          `<div class="t"><span class="mono">${esc(y.jobNumber)}</span>${ctx.leftHtml(y)}</div>` +
          `<div class="nm">${esc(y.jobName)}</div>` +
          `<div class="sub">${tag(y.brand)}<span>${y.assignee ? esc(y.assignee.name) : 'Pool'}</span></div></a>`
        ).join('')}</div></aside>`;

      // Checked Drawing engineering title block (.tb)
      const w = ctx.worked(j), est = j.estimatedMin || 30;
      const timeStr = w == null ? `${est}m est` : `<span class="${w > est ? 'overtxt' : ''}">${w ? dur(w) : '0m'}</span> / ${est}m`;
      const dimHtml = j.cutterWmm
        ? `<div class="dimline mono"><span>${j.cutterWmm} × ${j.cutterHmm} mm</span><i></i></div>`
        : '<span class="muted">–</span>';
      const titleBlock = `<section class="tb jws-tb" aria-label="Job title block">` +
        `<div class="tb-main"><div class="hrow"><span class="mono">${esc(j.jobNumber)} · v${j.version || 1}</span>` +
        `<span class="chip${k === 'fix' ? ' acc' : k === 'ready' ? ' ok' : ''}">${esc(where)}</span>` +
        (j.urgency === 'URGENT' ? '<span class="chip acc">Urgent</span>' : '') + `</div>` +
        `<h1 class="title" id="dTitle" tabindex="-1">${esc(j.jobName)}</h1>` +
        `<div class="chips" style="margin-top:6px">${tag(j.brand)}<span class="chip">${esc(j.client.name)}</span></div></div>` +
        `<div><small>Operator</small><b>${j.assignee ? esc(j.assignee.name) : 'Pool'}</b><small style="margin-top:6px">Type · App</small><span>${esc(j.category)} · ${esc(j.program || 'Illustrator')}</span></div>` +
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
      const tabBar = `<div class="jws-tabs" role="tablist" aria-label="Job workspace sections">` +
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

      if (tab === 'brief') {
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
            ctx.API && ctx.isLead() ? `<button class="btn s" type="button" data-act="veropen">Verify…</button>` : '',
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
          : (lastPdfChk.summary.differs === 0 && lastPdfChk.summary.missing === 0) ? `<span class="chip ok">All ${lastPdfChk.summary.total} found</span>`
          : `<span class="chip bad">${lastPdfChk.summary.differs} diff · ${lastPdfChk.summary.missing} miss</span>`;
        const renderPdfDiff = (parts) => (parts || []).map((p) => (p.type === 'del' ? `<del class="pdfchk-del">${esc(p.text)}</del>` : p.type === 'add' ? `<ins class="pdfchk-add">${esc(p.text)}</ins>` : esc(p.text))).join('');
        const renderPdfBody = (c) => {
          if (!c) return `<p class="muted" style="font-size:12.5px;margin-top:6px">${artPacks.length ? 'Upload PDF to check live text.' : 'Attach artwork text in Brief & Spec first.'}</p>`;
          const meta = `<p class="cfmeta">${esc(c.fileName)} · ${esc(c.packLabel || c.lang)} · ${c.pageCount}p · ${hhmm(c.at)} · ${esc(c.by)}</p>`;
          if (c.noLiveText) return `<div class="pdfchk-warn">⚠ ${esc(c.message || 'Outlined text.')}</div>${meta}`;
          const ord = { differs: 0, missing: 1, found: 2 };
          const sorted = (c.items || []).slice().sort((a, b) => (ord[a.status] ?? 9) - (ord[b.status] ?? 9));
          const rows = sorted.map((it) => {
            const badge = it.status === 'found' ? '<span class="chip ok">✓ Found</span>' : it.status === 'differs' ? '<span class="chip acc">△ Differs</span>' : '<span class="chip wait">⚠ Missing</span>';
            const right = [it.page ? `p.${it.page}` : '', it.status === 'differs' && it.similarity != null ? `${Math.round(it.similarity * 100)}%` : ''].filter(Boolean).join(' · ');
            const detail = it.status === 'differs' ? `<div class="pdfchk-diff">${renderPdfDiff(it.diff)}</div>` : it.status === 'missing' ? `<div class="pdfchk-exp">Expected: ${esc(it.expected)}</div>` : '';
            return `<div class="pdfchk-row"><div class="pdfchk-top">${badge}<span class="mono pdfchk-k">${esc(it.key)}</span>${right ? `<small class="mono">${esc(right)}</small>` : ''}</div>${detail}</div>`;
          }).join('');
          return `<div class="pdfchk-list">${rows}</div>${meta}`;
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
          if (sc.noJobSheet) return `<div class="pdfchk-warn">${esc(sc.message || 'No job XML.')}</div>${meta}`;
          const ord = { fail: 0, warn: 1, pass: 2 };
          const sorted = (sc.rows || []).slice().sort((a, b) => (ord[a.status] ?? 9) - (ord[b.status] ?? 9));
          const rowsHtml = sorted.map((r) => {
            const badge = r.status === 'pass' ? '<span class="chip ok">✓ Pass</span>' : r.status === 'warn' ? '<span class="chip wait">⚠ Warn</span>' : '<span class="chip bad">✕ Fail</span>';
            const off = r.offenders && r.offenders.length ? `<ul class="spec-off mono">${r.offenders.map((o) => `<li>${esc(o)}</li>`).join('')}</ul>` : '';
            return `<div class="pdfchk-row"><div class="pdfchk-top">${badge}<span class="pdfchk-k">${esc(r.label)}</span>${r.actual ? `<small class="mono">${esc(r.actual)}</small>` : ''}</div><div class="pdfchk-exp">${esc(r.detail)}</div>${off}</div>`;
          }).join('');
          return `<div class="pdfchk-list">${rowsHtml}</div>${meta}`;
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

        const qcKeysPresent = ['files', 'pdf', 'spec', 'visual'];
        const allQcOpen = qcKeysPresent.every((sk) => dsecOpen(sk, defSec(sk, { verOpen: sk === 'files' && S.verOpen === j.id })));
        const qcStrip = readiness
          ? `<section class="qcstrip ${readiness.overall.state}" aria-label="QC readiness">` +
            `<div class="qcstrip-top"><h3>QC readiness</h3><span class="chip${readiness.overall.state === 'ok' ? ' ok' : readiness.overall.state === 'bad' ? ' bad' : readiness.overall.state === 'wait' ? ' wait' : ''}">${esc(readiness.overall.label)}</span>` +
            `<button class="qcstrip-act" type="button" data-qcexpand="${allQcOpen ? 'reset' : 'all'}">${allQcOpen ? 'Collapse clean' : 'Expand all'}</button></div>` +
            `<div class="qcstrip-pills">${readiness.items.map((it) =>
              `<button class="qcpill ${it.state}" type="button" data-qcjump="${it.key}" title="${esc(it.title + ': ' + it.detail)}">` +
              `<span class="qcp-k">${esc(it.title)}</span><span class="qcp-v"><span aria-hidden="true">${it.icon}</span><span>${esc(it.label)}</span></span></button>`
            ).join('')}</div></section>` : '';

        tabBody = `${qcStrip}<div class="jws-qcgrid">${checkFilesSec}${pdfCheckSec}${specCheckSec}${visualCmpSec}</div>`;
      } else {
        const filesList = (j.files || []).length
          ? `<section class="panel"><h3 class="h3">Job folder files <span class="mono">${j.files.length}</span></h3>` +
            j.files.map((f) => `<div class="file${ch.some((c) => c.summary.includes(f.name)) ? ' changed' : ''}"><button class="link name mono" type="button" data-act="openfile" data-name="${esc(f.name)}">${esc(f.name)}</button><small>${esc(f.kind)} · ${esc(f.from)}</small></div>`).join('') + `</section>`
          : `<section class="panel"><h3 class="h3">Job folder files</h3><p class="empty" style="padding:4px 0">No files listed.</p></section>`;

        const emailCard = j.sourceEmail
          ? `<section class="panel"><h3 class="h3">Source email <span class="mono">${esc(j.sourceEmail.from)}</span></h3><div class="email"><div class="hdr"><b>${esc(j.sourceEmail.subject)}</b> · ${hhmm(j.sourceEmail.receivedAt)}</div>${esc(j.sourceEmail.body)}</div></section>`
          : '';

        const revTable = `<section class="rev" aria-label="Audit history"><table><thead><tr><th>When</th><th>Event</th><th>By</th></tr></thead><tbody>` +
          revItems.map((r) => `<tr><td class="mono">${dayOf(r.at) === ctx.TODAY ? hhmm(r.at) : fmtDay(dayOf(r.at))}</td><td>${esc(r.text)}</td><td class="muted">${esc(r.by)}</td></tr>`).join('') +
          `</tbody></table></section>`;

        tabBody = `<div class="jws-grid2">${filesList}${emailCard || '<section class="panel"><h3 class="h3">Source email</h3><p class="empty" style="padding:4px 0">Created manually / via XML.</p></section>'}</div><h3 class="h3 sp2">Revision log <span class="mono">v${j.version || 1}</span></h3>${revTable}`;
      }

      ctx.view.innerHTML = `<div class="jws">${railHtml}<div class="jws-main">${titleBlock}${actionBar}${flowBox(j)}${tabBar}<div class="jws-tabbody">${tabBody}</div></div></div>`;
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
        body = `<div class="sendlist">${list.map((j) => `<label class="check"><input type="checkbox" data-sendid="${j.id}" checked><span><span class="mono">${esc(j.jobNumber)}</span> <b>${esc(j.jobName)}</b> ${tag(j.brand)}<small>${j.assignee ? esc(j.assignee.name) : 'Pool'} · ${outFiles(j).length} files</small></span></label>`).join('')}</div>` +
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
        if (t.dataset.tick !== undefined) S.fx.ticks[t.dataset.tick] = t.checked;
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
          ['files', 'pdf', 'spec', 'visual'].forEach((sk) => { if (mode === 'all') S.dsec[j.id + ':' + sk] = true; else delete S.dsec[j.id + ':' + sk]; });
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
        if (a.dataset.pdf) { S.fx.pdf = a.dataset.pdf; renderJobWorkspace(j); return; }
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

    return { renderDrawer, renderJobWorkspace, renderDraft, renderModal, runFlow, focusFlow, closeDrawer, bindDrawerEvents, outFiles, scoreOps };
  }

  root.SPMDrawer = { createDrawer };
}(typeof globalThis !== 'undefined' ? globalThis : this));

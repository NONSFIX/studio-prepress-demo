/* Studio PM Lean 3-Line Kanban Board module (Slice 33).
   Zero-build module loaded before app.js; attaches window.SPMBoard. */
(function (root) {
  'use strict';

  function createBoard(ctx) {
    const U = root.SPMUtils;
    const { esc, dur, cap, tag, ico, WAITON, drawClouds, jobCode } = U;
    const CORE_FILTERS = [['mine', 'Mine'], ['urgent', 'Urgent'], ['late', 'Late'], ['waiting', 'Waiting']];

    function visible(j) {
      const S = ctx.getState();
      const ME = ctx.getMe();
      const q = S.q.trim().toLowerCase();
      if (q && !(jobCode(j) + ' ' + j.jobName + ' ' + j.brand.name + ' ' + (j.assignee ? j.assignee.name : '') + ' ' + (j.category || '') + ' ' + (j.program || '')).toLowerCase().includes(q)) return false;
      if (S.f.mine && !(j.assignee && j.assignee.id === ME.id)) return false;
      if (S.f.urgent && j.urgency !== 'URGENT') return false;
      if (S.f.waiting && !j.waiting) return false;
      if (S.f.late && (ctx.sla(j) === 'ok' || ctx.sla(j) === 'paused')) return false;
      if (S.f.sameday && ctx.leadOf(j) !== 0) return false;
      if (S.f.changed && !ctx.unseen(j).length) return false;
      if (S.bf.brand && j.brand.id !== S.bf.brand) return false;
      if (S.bf.person) {
        if (S.bf.person === '__none') { if (j.assignee) return false; }
        else if (!j.assignee || j.assignee.name !== S.bf.person) return false;
      }
      if (S.bf.cat && j.category !== S.bf.cat) return false;
      if (S.bf.prog && (j.program || 'Illustrator') !== S.bf.prog) return false;
      return true;
    }

    const order = (k) => (a, b) => {
      const S = ctx.getState();
      if (k === 'waiting') {
        const ta = new Date((a.waiting && a.waiting.since) || a.updatedAt).getTime();
        const tb = new Date((b.waiting && b.waiting.since) || b.updatedAt).getTime();
        return ta - tb;
      }
      if (k === 'todo' && ctx.isStale(a) !== ctx.isStale(b)) return ctx.isStale(a) ? -1 : 1;
      if (k === 'fix' && ctx.isEscalated(a) !== ctx.isEscalated(b)) return ctx.isEscalated(a) ? -1 : 1;
      if (k === 'todo' && S.poolMine && ctx.mineBrand(a) !== ctx.mineBrand(b)) return ctx.mineBrand(a) ? -1 : 1;
      if ((a.urgency === 'URGENT') !== (b.urgency === 'URGENT')) return a.urgency === 'URGENT' ? -1 : 1;
      return new Date(a.deadlineAt) - new Date(b.deadlineAt);
    };

    function card(j, k, openId) {
      const ch = ctx.unseen(j), fx = k === 'fix' && ctx.lastFix(j), stale = ctx.isStale(j), esc3 = ctx.isEscalated(j);
      const ageMin = Math.max(1, Math.round((ctx.NOW - new Date(j.createdAt)) / 60000));
      const allBadges = [];
      if (k === 'waiting' && j.waiting) {
        const wLbl = j.waiting.on === 'HOLD' ? 'On hold' : j.waiting.on === 'CLIENT_VIA_PM' ? 'Client' : 'PM';
        allBadges.push({ html: `<span class="chip wait" title="${esc(WAITON[j.waiting.on] || 'Waiting')}">${wLbl}</span>`, label: wLbl });
      }
      if (esc3) allBadges.push({ html: `<span class="chip bad">Esc · R${j.qcCycle || 3}/3</span>`, label: `Escalated round ${j.qcCycle || 3}/3` });
      if (stale) allBadges.push({ html: `<span class="chip bad" title="Unclaimed over 60 min">Unclaimed ${dur(ageMin)}</span>`, label: `Unclaimed ${dur(ageMin)}` });
      if (j.urgency === 'URGENT') allBadges.push({ html: '<span class="chip acc">Urgent</span>', label: 'Urgent' });
      if (j.aiFlagged) allBadges.push({ html: `<span class="chip wait" title="AI confidence ${Math.round((j.aiConfidence || 0.5) * 100)}%">⚑ AI</span>`, label: 'Check AI' });
      if (!esc3 && fx) allBadges.push({ html: `<span class="chip acc">R${j.qcCycle || 1}/3 · ${esc(cap(fx.types[0] || 'fix'))}</span>`, label: `Fix round ${j.qcCycle || 1}/3` });
      if (ch.length) allBadges.push({ html: '<span class="chip acc">Changed</span>', label: 'Changed' });
      if (k === 'todo' && ctx.leadOf(j) === 0) allBadges.push({ html: '<span class="chip">Same day</span>', label: 'Same day' });

      const shownBadges = allBadges.slice(0, 2).map((b) => b.html).join('') +
        (allBadges.length > 2 ? `<span class="chip" title="${esc(allBadges.slice(2).map((b) => b.label).join(', '))}">+${allBadges.length - 2}</span>` : '');

      const who = j.assignee ? esc(j.assignee.name) : k === 'todo' && ctx.mineBrand(j) ? 'Your brand' : 'Pool';
      const rightMeta = j.waiting
        ? `<span class="wtx" title="${esc(WAITON[j.waiting.on] || 'Waiting')}">${ico('clock', 12)}${dur(Math.round((ctx.NOW - new Date(j.waiting.since)) / 60000))}</span>`
        : ctx.leftHtml(j);

      return `<a class="jc${stale ? ' stale' : ''}${esc3 ? ' esc' : ''}" href="#job/${j.id}" draggable="true" data-id="${j.id}"${openId === j.id ? ' aria-current="true"' : ''}>` +
        `<div class="t"><span class="code mono">${esc(jobCode(j))}</span>${shownBadges}</div>` +
        `<span class="nm">${esc(j.jobName)}</span>` +
        `<div class="m3"><span class="m3-l">${tag(j.brand)}<span class="who">${who}</span></span>${rightMeta}</div>` +
        `${ctx.ramp(j)}</a>`;
    }

    function renderBoard(openId) {
      const S = ctx.getState();
      const M = ctx.M;
      const view = ctx.view;
      const keep = { x: view.querySelector('.board')?.scrollLeft || 0, y: [...view.querySelectorAll('.col .list')].map((l) => l.scrollTop) };
      const keepFocus = document.activeElement && (document.activeElement.id || (document.activeElement.dataset && document.activeElement.dataset.bf));
      const live = S.jobs.filter((j) => ctx.colOf(j));
      const shown = live.filter(visible);
      const nPop = (S.bf.brand ? 1 : 0) + (S.bf.person ? 1 : 0) + (S.bf.cat ? 1 : 0) + (S.bf.prog ? 1 : 0) + (S.f.sameday ? 1 : 0) + (S.f.changed ? 1 : 0);
      const anyF = !!(S.q || Object.values(S.f).some(Boolean) || Object.values(S.bf).some(Boolean));
      const peopleOpts = M.people.filter((p) => p.role === 'OPERATOR').map((p) => p.name);
      const catOpts = [...new Set(live.map((j) => j.category).filter(Boolean))].sort();
      const progOpts = [...new Set(live.map((j) => j.program || 'Illustrator'))].sort();
      const bsel = (k, lbl, opts, pairs) => `<div class="fpop-fld"><label>${lbl}<select class="field" data-bf="${k}"><option value="">All</option>${(pairs ? opts : opts.map((o) => [o, o])).map(([v, l]) => `<option value="${esc(v)}"${v === S.bf[k] ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label></div>`;

      const cols = ctx.COLS.map((c) => {
        const all = live.filter((j) => ctx.colOf(j) === c.k), list = shown.filter((j) => ctx.colOf(j) === c.k).sort(order(c.k));
        const count = anyF ? `${list.length}/${all.length}` : `${all.length}`;
        const sendAll = c.k === 'ready' && all.length && (ctx.isLead() || all.some((j) => ctx.own(j))) ? '<button class="btn s" type="button" data-sendall>' + ico('send', 13) + 'Send all</button>' : '';
        const none = all.length ? 'No matches' : { todo: 'Pool empty', doing: 'None', waiting: 'None waiting', check: 'None waiting', fix: 'No fixes', ready: 'None ready' }[c.k];
        return `<section class="col" data-col="${c.k}" aria-labelledby="h-${c.k}"><header><h2 id="h-${c.k}">${c.name}</h2><span class="mono">${count}</span>${sendAll}</header>` +
          `<div class="list">${list.map((j) => card(j, c.k, openId)).join('') || `<p class="none">${none}</p>`}</div></section>`;
      }).join('');

      const filterPop = S.bmore
        ? `<div class="fpop" id="bFilterPop" role="dialog" aria-label="Board filters">` +
          `<div class="fpop-grid">` +
          bsel('brand', 'Brand', M.brands.map((b) => [b.id, b.name]), true) +
          bsel('person', 'Person', [['__none', 'Unassigned (pool)']].concat(peopleOpts.map((n) => [n, n])), true) +
          bsel('cat', 'Category', catOpts) +
          bsel('prog', 'Program', progOpts) +
          `</div>` +
          `<div class="fpop-row"><span class="fpop-lbl">More flags</span><div class="chips">` +
          `<button class="choice" type="button" data-f="sameday" aria-pressed="${S.f.sameday}">Same day</button>` +
          `<button class="choice" type="button" data-f="changed" aria-pressed="${S.f.changed}">Changed</button>` +
          `</div></div>` +
          `<div class="fpop-row"><span class="fpop-lbl">To do order</span><div class="seg" role="group" aria-label="Order of To do">` +
          `<button type="button" data-pool="mine" aria-pressed="${S.poolMine}">My brands first</button>` +
          `<button type="button" data-pool="due" aria-pressed="${!S.poolMine}">Due first</button>` +
          `</div></div></div>`
        : '';

      view.innerHTML = `<div class="bbar"><div class="bar">` +
        `<label class="find">${ico('search', 15)}<span class="sr">Find a job</span><input id="q" type="search" placeholder="Search job, brand, person…" value="${esc(S.q)}" autocomplete="off"></label>` +
        `<div class="chips" role="group" aria-label="Quick filters">${CORE_FILTERS.map(([k, l]) => `<button class="choice" type="button" data-f="${k}" aria-pressed="${S.f[k]}">${l}</button>`).join('')}</div>` +
        `<div class="fpop-wrap"><button class="choice" type="button" id="bmorebtn" aria-expanded="${S.bmore}" aria-controls="bFilterPop">Filters${nPop ? ` (${nPop})` : ''}</button>${filterPop}</div>` +
        (anyF ? '<button class="link" type="button" id="bclear">Clear</button>' : '') +
        `<span class="btools"><span class="shown">${anyF ? `${shown.length} / ${live.length}` : `${live.length} live`}</span>` +
        (ctx.isLead() && S.drafts.length ? `<button class="btn s" type="button" id="openDrafts">Drafts <span class="mono">${S.drafts.length}</span></button>` : '') +
        (ctx.isLead() ? `<button class="btn p s" type="button" id="newjob">${ico('plus', 14)}New job</button>` : '') + `</span></div>` +
        `</div><div class="board">${cols}</div>`;

      const b = view.querySelector('.board'); b.scrollLeft = keep.x;
      view.querySelectorAll('.col .list').forEach((l, i) => { l.scrollTop = keep.y[i] || 0; });
      if (keepFocus && (keepFocus === 'q' || view.querySelector(`[data-bf="${keepFocus}"]`))) {
        const el = document.getElementById(keepFocus) || view.querySelector(`[data-bf="${keepFocus}"]`);
        if (el) { el.focus(); if (el.type === 'search') el.setSelectionRange(el.value.length, el.value.length); }
      }
      drawClouds();
    }

    function bindBoardEvents() {
      const view = ctx.view;
      let dragId = null;
      view.addEventListener('dragstart', (e) => {
        const c = e.target.closest('.jc'); if (!c) return;
        dragId = c.dataset.id; c.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragId);
      });
      view.addEventListener('dragend', () => {
        dragId = null;
        view.querySelectorAll('.dragging, .over').forEach((n) => n.classList.remove('dragging', 'over'));
      });
      view.addEventListener('dragover', (e) => {
        const col = e.target.closest('.col'); if (!col || !dragId) return;
        e.preventDefault();
        view.querySelectorAll('.col.over').forEach((n) => n !== col && n.classList.remove('over'));
        col.classList.add('over');
      });
      view.addEventListener('dragleave', (e) => {
        const col = e.target.closest('.col');
        if (col && !col.contains(e.relatedTarget)) col.classList.remove('over');
      });
      view.addEventListener('drop', (e) => {
        const col = e.target.closest('.col'); if (!col || !dragId) return;
        e.preventDefault();
        const j = ctx.job(dragId); dragId = null;
        ctx.moveTo(j, col.dataset.col);
      });

      view.addEventListener('input', (e) => {
        if (e.target.id === 'q') { ctx.getState().q = e.target.value; renderBoard(); }
      });
      view.addEventListener('change', (e) => {
        const bk = e.target.dataset && e.target.dataset.bf;
        if (bk) { ctx.getState().bf[bk] = e.target.value; renderBoard(); }
      });
      view.addEventListener('click', (e) => {
        const S = ctx.getState();
        const fb = e.target.closest('[data-f]');
        if (fb) { S.f[fb.dataset.f] = !S.f[fb.dataset.f]; renderBoard(); const next = view.querySelector(`[data-f="${fb.dataset.f}"]`); if (next) next.focus(); return; }
        if (e.target.closest('#bmorebtn')) { S.bmore = !S.bmore; renderBoard(); const btn = view.querySelector('#bmorebtn'); if (btn) btn.focus(); return; }
        if (e.target.closest('#bclear')) {
          S.q = '';
          S.f = { mine: false, urgent: false, waiting: false, late: false, sameday: false, changed: false };
          S.bf = { brand: '', person: '', cat: '', prog: '' };
          S.bmore = false;
          renderBoard(); const q = view.querySelector('#q'); if (q) q.focus(); return;
        }
        if (e.target.closest('#newjob')) {
          if (!ctx.isLead()) return ctx.deny('Only QC / Lead can add a new job.');
          S.modal = 'newjob'; ctx.renderModal();
          const nm = ctx.drawerRoot.querySelector('#nj-name'); if (nm) nm.focus(); return;
        }
        if (e.target.closest('#openDrafts')) {
          if (S.drafts.length) {
            S.draft = S.drafts[0].id; ctx.renderDraft();
            const dt = ctx.drawerRoot.querySelector('#dTitle'); if (dt) dt.focus();
          }
          return;
        }
        if (e.target.closest('[data-sendall]')) {
          const l = S.jobs.filter((j) => ctx.colOf(j) === 'ready' && (ctx.isLead() || ctx.own(j)));
          if (!l.length) { ctx.deny("Only a lead or the job's operator can mark it sent."); return; }
          S.modal = 'sendall'; ctx.renderModal();
          const dt = ctx.drawerRoot.querySelector('#dTitle'); if (dt) dt.focus(); return;
        }
        const po = e.target.closest('[data-pool]');
        if (po) { S.poolMine = po.dataset.pool === 'mine'; renderBoard(); const b = view.querySelector(`[data-pool="${po.dataset.pool}"]`); if (b) b.focus(); }
      });

      document.addEventListener('click', (e) => {
        const S = ctx.getState();
        if (S && S.bmore && !e.target.closest('.fpop-wrap')) {
          S.bmore = false;
          if (location.hash === '#board') renderBoard();
        }
      });
      document.addEventListener('keydown', (e) => {
        const S = ctx.getState();
        if (e.key === 'Escape' && S && S.bmore) {
          S.bmore = false;
          if (location.hash === '#board') { renderBoard(); const b = view.querySelector('#bmorebtn'); if (b) b.focus(); }
        }
      });

      new ResizeObserver(() => drawClouds()).observe(document.body);
    }

    return { visible, order, card, renderBoard, bindBoardEvents };
  }

  root.SPMBoard = { createBoard };
}(typeof globalThis !== 'undefined' ? globalThis : this));

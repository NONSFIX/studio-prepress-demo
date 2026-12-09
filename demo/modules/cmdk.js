/* Studio PM Quick Jump / Command Palette (Ctrl+K) & Keyboard Shortcuts module (Slice 36).
   Zero-build module loaded before app.js; attaches window.SPMCmdK. */
(function (root) {
  'use strict';

  function createCmdK(ctx) {
    const U = root.SPMUtils;
    const { esc, fmtDay, tag, ico, jobCode } = U;
    const mount = document.getElementById('cmdkRoot');
    if (!mount) return { open() {}, close() {}, openHelp() {}, bindCmdKEvents() {} };

    let openMode = null; // null | 'cmdk' | 'help'
    let query = '';
    let activeIdx = 0;
    let items = [];
    let prevFocus = null;
    let chord = '';
    let chordTimer = null;

    const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || '');
    const modKey = isMac ? '⌘K' : 'Ctrl K';

    const isEditable = (el) => {
      if (!el) return false;
      const t = el.tagName;
      return t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || el.isContentEditable;
    };

    function buildItems(qRaw) {
      const S = ctx.getState();
      const q = (qRaw || '').trim().toLowerCase();
      const out = [];

      // 1. Live jobs
      const live = S.jobs.filter((j) => ctx.colOf(j));
      const matchedLive = (q
        ? live.filter((j) => (jobCode(j) + ' ' + j.jobName + ' ' + j.brand.name + ' ' + (j.assignee ? j.assignee.name : 'pool') + ' ' + ctx.colName(ctx.colOf(j))).toLowerCase().includes(q))
        : live.slice().sort((a, b) => ctx.minsLeft(a) - ctx.minsLeft(b))
      ).slice(0, q ? 10 : 6);

      matchedLive.forEach((j) => {
        const col = ctx.colName(ctx.colOf(j));
        const who = j.assignee ? j.assignee.name : 'Pool';
        out.push({
          group: q ? 'Live jobs' : 'Urgent / active jobs',
          id: 'job:' + j.id,
          label: `${jobCode(j)} — ${j.jobName}`,
          html: `<span class="cmdk-no mono">${esc(jobCode(j))}</span><span class="cmdk-nm">${esc(j.jobName)}</span>${tag(j.brand)}<span class="cmdk-meta">${esc(col)} · ${esc(who)}</span>`,
          run: () => { location.hash = '#job/' + j.id; },
        });
      });

      // 2. Navigation & actions
      const navActions = [
        { kw: 'today overview pulse heatmap notices', label: 'Go to Today', kbd: 'G T', icon: 'overview', run: () => { location.hash = '#today'; } },
        ...(ctx.API ? [{ kw: 'calls inbox decisions approve review changes', label: 'Go to My Calls', kbd: 'G C', icon: 'check', run: () => { location.hash = '#calls'; } }] : []),
        { kw: 'board kanban columns jobs', label: 'Go to Board', kbd: 'G B', icon: 'board', run: () => { location.hash = '#board'; } },
        { kw: 'past jobs archive history search sent', label: 'Go to Past Jobs', kbd: 'G P', icon: 'archive', run: () => { location.hash = '#archive'; } },
        { kw: 'insights analytics charts qc checks report', label: 'Go to Insights', kbd: 'G I', icon: 'insights', run: () => { location.hash = '#insights'; } },
        { kw: 'theme dark light switch mode', label: document.documentElement.dataset.spm === 'light' ? 'Switch to Dark theme' : 'Switch to Light theme', kbd: '', icon: 'edit', run: () => { const b = document.getElementById('theme'); if (b) b.click(); } },
        { kw: 'keyboard shortcuts help keys ?', label: 'Keyboard shortcuts', kbd: '?', icon: 'sheet', run: () => { openHelp(); return true; } },
      ];
      if (ctx.isLead()) {
        navActions.push(
          { kw: 'new job add create pool', label: 'New job…', kbd: '', icon: 'plus', run: () => { S.modal = 'newjob'; ctx.renderModal(); const nm = ctx.drawerRoot.querySelector('#nj-name'); if (nm) nm.focus(); } },
          { kw: 'new notice post standard studio', label: 'New notice…', kbd: '', icon: 'bell', run: () => { S.modal = 'newnotice'; ctx.renderModal(); const t = ctx.drawerRoot.querySelector('#nn-title'); if (t) t.focus(); } }
        );
      }
      if (ctx.API) {
        navActions.push({ kw: 'system audit health ghostscript imap m365 teams', label: 'Open System & Audit', kbd: '', icon: 'sheet', run: () => { ctx.openSystem(); } });
        if (ctx.isMgr() && ctx.openRoster) {
          navActions.push({ kw: 'team brands roster users pins manager admin', label: 'Manage Team & Brands', kbd: '', icon: 'edit', run: () => { ctx.openRoster(); } });
        }
      }
      if (ctx.M.demoMode !== false) {
        navActions.push({ kw: 'reset demo restore', label: 'Reset demo', kbd: '', icon: 'warn', run: () => { const b = document.getElementById('reset'); if (b) b.click(); } });
      }

      navActions
        .filter((a) => !q || (a.label + ' ' + a.kw).toLowerCase().includes(q))
        .forEach((a) => {
          out.push({
            group: 'Go to & actions',
            id: 'act:' + a.label,
            label: a.label,
            html: `<span class="cmdk-ico">${ico(a.icon, 15)}</span><span class="cmdk-nm">${esc(a.label)}</span>${a.kbd ? `<kbd class="cmdk-kbd">${esc(a.kbd)}</kbd>` : ''}`,
            run: a.run,
          });
        });

      // 3. Past Jobs search (when query has 2+ chars)
      if (q.length >= 2 && ctx.getArchiveRows) {
        const rows = ctx.getArchiveRows();
        const hits = [];
        for (let i = 0; i < rows.length && hits.length < 8; i++) {
          const r = rows[i];
          if ((r[1] + ' ' + r[2] + ' ' + r[6]).toLowerCase().includes(q)) hits.push(r);
        }
        hits.forEach((r) => {
          const br = ctx.A.brands[r[3]];
          out.push({
            group: 'Past Jobs',
            id: 'past:' + r[1],
            label: `${r[1]} — ${r[2]}`,
            html: `<span class="cmdk-no mono">${esc(r[1])}</span><span class="cmdk-nm">${esc(r[2])}</span>${br ? tag(br) : ''}<span class="cmdk-meta">Sent ${esc(fmtDay(r[0]))} · ${esc(r[6])}</span>`,
            run: () => {
              S.modal = { kind: 'archjob', row: r };
              if (location.hash !== '#archive') location.hash = '#archive';
              ctx.renderModal();
              const dt = ctx.drawerRoot.querySelector('#dTitle'); if (dt) dt.focus();
            },
          });
        });
      }

      return out;
    }

    function renderCmdK() {
      if (openMode === 'help') {
        const rows = [
          [modKey, 'Quick jump / Command palette'],
          ['/', 'Focus search bar (or open Quick jump)'],
          ['G then T', 'Go to Today'],
          ['G then B', 'Go to Board'],
          ['G then P', 'Go to Past Jobs'],
          ['G then I', 'Go to Insights'],
          ['1 – 4', 'Switch Job Workspace tabs (Review / Brief / QC / Files)'],
          ['J / K', 'Next / Previous job in Job Workspace rail'],
          ['B', 'Back to Board from Job Workspace'],
          ['Esc', 'Close modal, popover, or active form'],
          ['?', 'Toggle this shortcuts help'],
        ];
        mount.innerHTML = `<div class="cmdk-scrim" data-cmdk-close></div>` +
          `<div class="cmdk-box cmdk-help" role="dialog" aria-modal="true" aria-labelledby="cmdkHelpTitle">` +
          `<div class="cmdk-hdr"><h2 id="cmdkHelpTitle">Keyboard shortcuts</h2><button class="x" type="button" data-cmdk-close aria-label="Close">${ico('x', 16)}</button></div>` +
          `<dl class="cmdk-keys">${rows.map(([k, d]) => `<div><dt><kbd class="cmdk-kbd">${esc(k)}</kbd></dt><dd>${esc(d)}</dd></div>`).join('')}</dl>` +
          `</div>`;
        const closeBtn = mount.querySelector('[data-cmdk-close].x');
        if (closeBtn) closeBtn.focus();
        return;
      }

      if (openMode !== 'cmdk') { mount.innerHTML = ''; return; }

      items = buildItems(query);
      if (activeIdx >= items.length) activeIdx = Math.max(0, items.length - 1);

      let listHtml = '';
      let lastGroup = '';
      items.forEach((it, idx) => {
        if (it.group !== lastGroup) {
          lastGroup = it.group;
          listHtml += `<div class="cmdk-grp">${esc(it.group)}</div>`;
        }
        listHtml += `<button class="cmdk-item${idx === activeIdx ? ' active' : ''}" type="button" role="option" aria-selected="${idx === activeIdx}" data-cmdk-idx="${idx}">${it.html}</button>`;
      });
      if (!items.length) listHtml = '<p class="cmdk-empty">No matching jobs, views, or actions.</p>';

      const existingInput = mount.querySelector('#cmdkInput');
      if (existingInput) {
        const listEl = mount.querySelector('#cmdkList');
        if (listEl) listEl.innerHTML = listHtml;
        const activeEl = listEl && listEl.querySelector('.cmdk-item.active');
        if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
        return;
      }

      mount.innerHTML = `<div class="cmdk-scrim" data-cmdk-close></div>` +
        `<div class="cmdk-box" role="dialog" aria-modal="true" aria-label="Quick jump">` +
        `<div class="cmdk-top">${ico('search', 16)}<input id="cmdkInput" type="search" placeholder="Jump to job no, product, Past Jobs, or action…" value="${esc(query)}" autocomplete="off" spellcheck="false"><kbd class="cmdk-kbd">Esc</kbd></div>` +
        `<div class="cmdk-list" id="cmdkList" role="listbox">${listHtml}</div>` +
        `<div class="cmdk-foot"><span><kbd class="cmdk-kbd">↑↓</kbd> move</span><span><kbd class="cmdk-kbd">↵</kbd> open</span><span><kbd class="cmdk-kbd">?</kbd> all shortcuts</span></div>` +
        `</div>`;
      const inp = mount.querySelector('#cmdkInput');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }

    function open(initialQuery) {
      prevFocus = document.activeElement;
      openMode = 'cmdk';
      query = initialQuery || '';
      activeIdx = 0;
      renderCmdK();
    }

    function openHelp() {
      if (openMode === 'help') return close();
      prevFocus = prevFocus || document.activeElement;
      openMode = 'help';
      renderCmdK();
    }

    function close() {
      if (!openMode) return;
      openMode = null;
      query = '';
      mount.innerHTML = '';
      if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) {
        try { prevFocus.focus(); } catch (e) {}
      }
      prevFocus = null;
    }

    function execute(idx) {
      const it = items[idx];
      if (!it) return;
      const keepOpen = it.run();
      if (!keepOpen) close();
    }

    function stepJobRail(delta) {
      const links = [...ctx.view.querySelectorAll('.jws-rail-list .jws-item')];
      if (!links.length) return;
      const cur = links.findIndex((a) => a.classList.contains('active'));
      const next = links[(cur + delta + links.length) % links.length];
      if (next && next.getAttribute('href')) location.hash = next.getAttribute('href');
    }

    function bindCmdKEvents() {
      const btn = document.getElementById('cmdkBtn');
      if (btn) {
        const kbd = btn.querySelector('kbd');
        if (kbd) kbd.textContent = modKey;
        btn.addEventListener('click', () => open(''));
      }
      const helpMenuBtn = document.getElementById('shortcutsBtn');
      if (helpMenuBtn) helpMenuBtn.addEventListener('click', () => {
        const mm = document.getElementById('moreMenu');
        if (mm) mm.hidden = true;
        const mb = document.getElementById('moreMenuBtn');
        if (mb) mb.setAttribute('aria-expanded', 'false');
        openHelp();
      });

      mount.addEventListener('input', (e) => {
        if (e.target.id === 'cmdkInput') {
          query = e.target.value;
          activeIdx = 0;
          renderCmdK();
        }
      });

      mount.addEventListener('click', (e) => {
        if (e.target.closest('[data-cmdk-close]')) return close();
        const it = e.target.closest('[data-cmdk-idx]');
        if (it) execute(+it.dataset.cmdkIdx);
      });

      mount.addEventListener('mousemove', (e) => {
        const it = e.target.closest('[data-cmdk-idx]');
        if (!it) return;
        const idx = +it.dataset.cmdkIdx;
        if (idx !== activeIdx) {
          activeIdx = idx;
          mount.querySelectorAll('.cmdk-item').forEach((el, i) => {
            el.classList.toggle('active', i === activeIdx);
            el.setAttribute('aria-selected', String(i === activeIdx));
          });
        }
      });

      document.addEventListener('keydown', (e) => {
        // Ctrl+K / Cmd+K works everywhere
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          if (openMode === 'cmdk') close(); else open('');
          return;
        }

        // Inside open CmdK or Help dialog
        if (openMode) {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
          if (openMode === 'cmdk') {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { activeIdx = (activeIdx + 1) % items.length; renderCmdK(); } return; }
            if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { activeIdx = (activeIdx - 1 + items.length) % items.length; renderCmdK(); } return; }
            if (e.key === 'Enter') { e.preventDefault(); execute(activeIdx); return; }
          }
          return;
        }

        // Escape blurs active search bars (#q / #aq) so single-key shortcuts resume immediately
        if (e.key === 'Escape' && e.target && (e.target.id === 'q' || e.target.id === 'aq')) {
          e.target.blur();
          return;
        }

        // Ignore single-key shortcuts when typing, holding modifiers, or a modal/authgate/visual-compare is open
        if (e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
        if (ctx.drawerRoot.firstChild || document.querySelector('.authgate, .vc-fullscreen')) return;

        const k = e.key.toLowerCase();

        // Two-key navigation chords: g + t/b/p/i
        if (chord === 'g') {
          chord = '';
          if (chordTimer) { clearTimeout(chordTimer); chordTimer = null; }
          if (k === 't') { e.preventDefault(); location.hash = '#today'; return; }
          if (k === 'c' && ctx.API) { e.preventDefault(); location.hash = '#calls'; return; }
          if (k === 'b') { e.preventDefault(); location.hash = '#board'; return; }
          if (k === 'p') { e.preventDefault(); location.hash = '#archive'; return; }
          if (k === 'i') { e.preventDefault(); location.hash = '#insights'; return; }
        }
        if (k === 'g') {
          chord = 'g';
          if (chordTimer) clearTimeout(chordTimer);
          chordTimer = setTimeout(() => { chord = ''; }, 800);
          return;
        }

        if (e.key === '?') { e.preventDefault(); openHelp(); return; }
        if (e.key === '/') {
          e.preventDefault();
          const searchEl = ctx.view.querySelector('#q, #aq');
          if (searchEl) searchEl.focus();
          else open('');
          return;
        }

        // Job Workspace shortcuts
        if (/^#job\//.test(location.hash)) {
          if (k === 'b') { e.preventDefault(); location.hash = '#board'; return; }
          if (k === 'j') { e.preventDefault(); stepJobRail(1); return; }
          if (k === 'k') { e.preventDefault(); stepJobRail(-1); return; }
          if (k === '1' || k === '2' || k === '3' || k === '4') {
            const hasReview = !!ctx.view.querySelector('.jws-tabs [data-jtab="review"]');
            const keys = hasReview ? ['review', 'brief', 'qc', 'files'] : ['brief', 'qc', 'files'];
            const tabKey = keys[Number(k) - 1];
            const btnTab = ctx.view.querySelector(`.jws-tabs [data-jtab="${tabKey}"]`);
            if (btnTab) { e.preventDefault(); btnTab.click(); }
          }
        }
      }, true);
    }

    return { open, close, openHelp, bindCmdKEvents };
  }

  root.SPMCmdK = { createCmdK };
}(typeof globalThis !== 'undefined' ? globalThis : this));

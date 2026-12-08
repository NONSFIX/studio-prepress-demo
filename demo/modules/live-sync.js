/* Studio PM Live Board Sync (SSE + polling fallback) module (Slice 29 / modularized in Slice 30).
   Zero-build module loaded before app.js; attaches window.SPMLiveSync. */
(function (root) {
  'use strict';

  function startLiveSync(ctx) {
    if (!ctx.API) return;
    const { esc } = root.SPMUtils;
    const liveEl = document.getElementById('liveSync');

    const setLiveState = (state, label, title) => {
      if (!liveEl) return;
      liveEl.hidden = false;
      liveEl.dataset.state = state;
      liveEl.title = title;
      liveEl.setAttribute('aria-label', title);
      const lbl = liveEl.querySelector('.lbl');
      if (lbl) lbl.textContent = label;
    };

    const stateSig = (d) => [
      d.MOCK.jobs.map((j) => j.id + ':' + j.version).join('|'),
      (d.MOCK.drafts || []).length,
      (d.OVERVIEW.notices || []).map((n) => n.id + ':' + (n.seen || []).length).join('|'),
      (d.ARCHIVE.rows || []).length,
      JSON.stringify(d.MOCK.settings || null),
    ].join('##');

    const localSig = () => {
      const S = ctx.getState();
      return [
        S.jobs.map((j) => j.id + ':' + j.version).join('|'),
        S.drafts.length,
        S.notices.map((n) => n.id + ':' + (S.seen[n.id] || []).length).join('|'),
        S.dataRows.length,
        JSON.stringify(ctx.M.settings || null),
      ].join('##');
    };

    const isEditing = () => {
      const S = ctx.getState();
      return !!(
        S.flow || S.modal || S.draft || S.panel || S.artEdit || S.verOpen ||
        ctx.drawerRoot.querySelector('input:focus, textarea:focus, select:focus') ||
        ctx.view.querySelector('.jws input:focus, .jws textarea:focus, .jws select:focus')
      );
    };

    let pendingSync = false;
    let syncInFlight = false;
    let syncDebounce = null;
    let lastEventRev = 0;

    async function syncFromServer(force) {
      if (document.hidden && !force) { pendingSync = true; return; }
      if (isEditing()) { pendingSync = true; return; }
      if (syncInFlight) { pendingSync = true; return; }
      syncInFlight = true;
      pendingSync = false;
      try {
        const d = await ctx.API.req('GET', '/api/studio/bootstrap');
        if (stateSig(d) === localSig()) return;
        const S = ctx.getState();
        const known = new Set(S.jobs.map((j) => j.id));
        const dr = ctx.drawerRoot.querySelector('.drawer');
        const keepDrY = dr ? dr.scrollTop : 0;
        const keepOvY = ctx.view.querySelector('.ov')?.scrollTop || 0;
        const keepJwsY = ctx.view.querySelector('.jws-main')?.scrollTop || 0;
        ctx.applyBootstrap(d);
        ctx.render();
        const dr2 = ctx.drawerRoot.querySelector('.drawer'); if (dr2 && keepDrY) dr2.scrollTop = keepDrY;
        const ov2 = ctx.view.querySelector('.ov'); if (ov2 && keepOvY) ov2.scrollTop = keepOvY;
        const jws2 = ctx.view.querySelector('.jws-main'); if (jws2 && keepJwsY) jws2.scrollTop = keepJwsY;
        ctx.getState().jobs.filter((j) => !known.has(j.id)).forEach((j) => {
          ctx.toast(`New job <b>${esc(root.SPMUtils.jobCode(j))}</b> ${esc(j.jobName)} · ${esc(j.postedBy || 'Inbox')}. <a href="#job/${j.id}">Open it</a>`);
        });
      } catch (e) { /* server busy or restarting: retry on next event or poll */ }
      finally {
        syncInFlight = false;
        if (pendingSync && !isEditing() && !document.hidden) scheduleSync();
      }
    }

    function scheduleSync() {
      if (syncDebounce) return;
      syncDebounce = setTimeout(() => { syncDebounce = null; syncFromServer(false); }, 120);
    }

    setInterval(() => { if (pendingSync && !isEditing() && !document.hidden) scheduleSync(); }, 1500);

    let es = null;
    let retryMs = 1000;
    let retryTimer = null;
    let pollTimer = null;

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => { syncFromServer(false); }, 10000);
    };
    const stopPolling = () => {
      if (!pollTimer) return;
      clearInterval(pollTimer);
      pollTimer = null;
    };

    function connectSse() {
      if (typeof EventSource === 'undefined') {
        setLiveState('polling', 'Polling', 'Live sync unavailable in this browser — checking every 10 s');
        startPolling();
        return;
      }
      if (es) { try { es.close(); } catch (e) {} es = null; }
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      setLiveState('reconnecting', 'Syncing', 'Connecting to live board sync…');
      const src = new EventSource('/api/events');
      es = src;

      const onDataEvent = (e) => {
        try {
          const ev = JSON.parse(e.data || '{}');
          if (ev.rev && ev.rev <= lastEventRev) return;
          if (ev.rev) lastEventRev = ev.rev;
        } catch (err) { /* ignore malformed payload */ }
        scheduleSync();
      };

      src.addEventListener('connected', (e) => {
        retryMs = 1000;
        stopPolling();
        setLiveState('live', 'Live', 'Live sync connected — updates appear automatically');
        try {
          const ev = JSON.parse(e.data || '{}');
          if (ev.rev && ev.rev > lastEventRev) { lastEventRev = ev.rev; scheduleSync(); }
        } catch (err) { /* ignore */ }
      });
      ['board_updated', 'job_updated', 'notice_updated', 'audit_added', 'settings_updated', 'reset'].forEach((kind) => {
        src.addEventListener(kind, onDataEvent);
      });

      src.onerror = () => {
        if (es !== src) return;
        try { src.close(); } catch (e) {}
        es = null;
        setLiveState('reconnecting', 'Reconnecting', 'Live sync disconnected — reconnecting with polling fallback');
        startPolling();
        if (!document.hidden) {
          const wait = retryMs;
          retryMs = Math.min(30000, retryMs * 2);
          retryTimer = setTimeout(connectSse, wait);
        }
      };
    }

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        if (!es) { retryMs = 1000; connectSse(); }
        if (pendingSync) scheduleSync();
      }
    });
    window.addEventListener('beforeunload', () => { if (es) { try { es.close(); } catch (e) {} } });
    connectSse();
  }

  root.SPMLiveSync = { startLiveSync };
}(typeof globalThis !== 'undefined' ? globalThis : this));

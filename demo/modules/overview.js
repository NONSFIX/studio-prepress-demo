/* Studio PM Overview dashboard module (Slice 30).
   Zero-build module loaded before app.js; attaches window.SPMOverview. */
(function (root) {
  'use strict';

  function createOverview(ctx) {
    const U = root.SPMUtils;
    const { esc, hhmm, dayOf, fmtDay, cap, n0, dur, tag, ico, WD, jobCode } = U;

    const HOURS = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23];
    const LAST = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'];
    const sentOn = (d) => ctx.A.rows.filter((r) => r[0] === d).length;
    const PROFILE = HOURS.map((h) => ctx.O.dueHours[h]);
    let seedN = 7;
    const rnd = () => { seedN = (seedN * 16807) % 2147483647; return seedN / 2147483647; };
    const spread = (total) => {
      const w = PROFILE.map((p) => p * (0.8 + rnd() * 0.4));
      const sum = w.reduce((x, y) => x + y, 0);
      return w.map((x) => Math.round(total * x / sum));
    };
    const GRID = LAST.map((d) => ({ date: d, total: sentOn(d), past: true }))
      .concat(ctx.O.week.map((d) => ({ date: d.date, total: d.due, past: d.date < ctx.TODAY })))
      .map((d) => ({ ...d, hours: spread(d.total) }));
    const hourLevel = (n) => (n <= 8 ? 'quiet' : n <= 13 ? 'busy' : 'over');
    const level = (n) => ctx.O.levels.find((l) => n <= l.max);
    const when = (iso) => (dayOf(iso) === ctx.TODAY ? 'today ' + hhmm(iso) : fmtDay(dayOf(iso)));

    function renderOverview() {
      const S = ctx.getState();
      const ME = ctx.getMe();
      const M = ctx.M, A = ctx.A, O = ctx.O;
      const live = S.jobs.filter((j) => ctx.colOf(j));
      // the cards count the jobs on the board; the load chart below is the studio's sample week (O.week, archive)
      const weekEnd = O.week[O.week.length - 1].date;
      const thisWk = S.jobs.filter((j) => j.status !== 'CANCELLED' && dayOf(j.deadlineAt) >= ctx.TODAY && dayOf(j.deadlineAt) <= weekEnd).length;
      const late = live.filter((j) => ctx.sla(j) !== 'ok' && !j.waiting), waiting = live.filter((j) => j.waiting);
      const sentToday = A.rows.filter((r) => r[0] === ctx.TODAY).length + S.jobs.filter((j) => j.status === 'SENT').length;
      const dueToday = S.jobs.filter((j) => j.status !== 'CANCELLED' && dayOf(j.deadlineAt) === ctx.TODAY).length;
      const chartToday = (O.week.find((d) => d.date === ctx.TODAY) || {}).due || 0;
      // came in between 20:00 last night and 02:00 today (Bangkok)
      const nightFrom = new Date(ctx.TODAY + 'T20:00:00+07:00').getTime() - 864e5, nightTo = nightFrom + 6 * 3600e3;
      const overnight = live.filter((j) => { const t = new Date(j.createdAt).getTime(); return t >= nightFrom && t < nightTo; }).length;
      const sameDay = live.filter((j) => ctx.leadOf(j) === 0 && dayOf(j.deadlineAt) === ctx.TODAY);
      const sameDayPool = sameDay.filter((j) => ctx.colOf(j) === 'todo').length;
      const unread = S.notices.filter((n) => !(S.seen[n.id] || []).includes(ME.name)).length;

      const kpi = (icon, label, value, sub) => `<div class="kpi"><span class="kl">${ico(icon, 15)}${label}</span><b class="mono">${value}</b><span class="ks">${sub}</span></div>`;
      const kpis = kpi('board', 'Due this week', n0(thisWk), 'on the board') +
        kpi('send', 'Sent today', sentToday, `of ${dueToday} due`) +
        kpi('fix', 'Same-day', sameDay.length, `${sameDayPool} in To do`) +
        kpi('warn', 'Late / risk', late.length, late.length ? esc(late.sort((x, y) => ctx.minsLeft(x) - ctx.minsLeft(y))[0].jobNumber) : 'All on time') +
        kpi('clock', 'Waiting', waiting.length, waiting.length ? 'PM / client' : 'None');

      const nowH = 14;
      const cols = GRID.map((d, ci) => {
        const wd = WD[new Date(d.date + 'T12:00:00Z').getUTCDay()], isToday = d.date === ctx.TODAY, lv = level(d.total);
        const cells = HOURS.map((h, hi) => {
          const n = d.hours[hi], future = d.date > ctx.TODAY || (isToday && h > nowH), now = isToday && h === nowH;
          const pct = Math.round(8 + 62 * Math.min(1, n / 16));
          return `<i class="c ${hourLevel(n)}${future ? ' fut' : ''}${now ? ' now' : ''}" style="--p:${pct}%" data-tip="${wd} ${+d.date.slice(8)}, ${h}:00: ${n} jobs ${d.past ? 'sent' : 'due'}">${now ? n : ''}</i>`;
        }).join('');
        return `<div class="hcol${isToday ? ' today' : ''}${ci === 5 ? ' wk' : ''}">${cells}<span class="hd">${wd.slice(0, 2)} ${+d.date.slice(8)}</span>` +
          `<span class="ht ${lv.key}"><b class="mono">${d.total}</b>${lv.label}</span></div>`;
      }).join('');
      const heat = `<div class="heat"><div class="hrs">${HOURS.map((h) => `<span>${h}:00</span>`).join('')}</div>` +
        `<div class="hgrid" role="img" aria-label="Studio load sample: jobs per hour, last week and this week. Today ${chartToday} due, ${level(chartToday).label}.">${cols}</div></div>` +
        `<div class="hlegend"><span class="ramp3"><i class="c" style="--p:15%"></i><i class="c" style="--p:45%"></i><i class="c" style="--p:80%"></i>Fewer → more</span><span><i class="c over" style="--p:90%"></i>Very busy</span>` +
        `<span class="muted">Normal ~${O.normalDay}/day · faded = upcoming</span></div>`;

      const everyone = M.people.map((x) => x.name);
      const notices = S.notices.slice().sort((x, y) => ((S.seen[x.id] || []).includes(ME.name) - (S.seen[y.id] || []).includes(ME.name)) || (new Date(y.at) - new Date(x.at))).map((n) => {
        const seen = S.seen[n.id] || [], mine = seen.includes(ME.name), notYet = everyone.filter((x) => !seen.includes(x));
        const open = !mine || !!S.openNote[n.id];
        const br = n.brand && M.brands.find((x) => x.id === n.brand);
        return `<article class="note${mine ? ' done' : ''}"><div class="nh">${n.kind === 'standard' ? (br ? tag(br) : '') + '<span>Standard</span>' : '<span>Studio</span>'}<span class="muted">${esc(n.by)} · ${when(n.at)}</span></div>` +
          `<h3>${esc(n.title)}</h3>${open ? `<p>${esc(n.body)}</p>` : ''}` +
          `<div class="nf"><span class="seenbar" aria-hidden="true"><i style="width:${seen.length / everyone.length * 100}%"></i></span><span class="mono">${seen.length}/${everyone.length}</span>` +
          (mine ? `<button class="ntog" type="button" data-togglenote="${n.id}" aria-expanded="${open}">${open ? 'Hide' : 'Read'}</button><span class="chip ok">${ico('check', 13)}Done</span>` : `<button class="btn p s" type="button" data-ack="${n.id}">${ico('check', 14)}Got it</button>`) + `</div>` +
          (notYet.length && (!mine || ctx.isLead() || open) ? `<small class="nyet">Pending: ${esc(notYet.join(', '))}</small>` : '') + `</article>`;
      }).join('');

      const attItems = live.map((j) => {
        const tags = []; let prio = 9;
        if (ctx.isEscalated(j)) { tags.push(`<span class="chip bad">Escalated · R${j.qcCycle || 3}/3</span>`); prio = Math.min(prio, 0); }
        if (ctx.isStale(j)) { tags.push(`<span class="chip bad">Unclaimed ${dur(Math.round((ctx.NOW - new Date(j.createdAt)) / 60000))}</span>`); prio = Math.min(prio, 1); }
        if (j.aiFlagged) { tags.push('<span class="chip wait">⚑ AI</span>'); prio = Math.min(prio, 2); }
        if (ctx.sla(j) === 'late' || ctx.sla(j) === 'risk') { tags.push(ctx.leftHtml(j)); prio = Math.min(prio, ctx.sla(j) === 'late' ? 1 : 2); }
        if (ctx.colOf(j) === 'fix' && !ctx.isEscalated(j)) { tags.push(`<span class="chip acc">R${j.qcCycle || 1}/3 · ${esc(ctx.lastFix(j) ? ctx.lastFix(j).types.map(cap).join(', ') : '')}</span>`); prio = Math.min(prio, 3); }
        if (ctx.unseen(j).length) { tags.push('<span class="chip acc">Changed</span>'); prio = Math.min(prio, 3); }
        if (j.waiting) { tags.push(`<span class="wtx">${ico('clock', 12)}${dur(Math.round((ctx.NOW - new Date(j.waiting.since)) / 60000))}</span>`); prio = Math.min(prio, 4); }
        return tags.length ? { j, tags, prio } : null;
      }).filter(Boolean).sort((a, b) => a.prio - b.prio || ctx.minsLeft(a.j) - ctx.minsLeft(b.j));
      const att = attItems.map(({ j, tags }) => `<a class="arow" href="#job/${j.id}"><span class="mono">${esc(jobCode(j))}</span><span class="an">${esc(j.jobName)}</span><span class="aw">${j.assignee ? esc(j.assignee.name) : 'Pool'}</span><span class="atags">${tags.join('')}</span></a>`).join('');

      const ops = M.people.filter((x) => x.role === 'OPERATOR').map((x) => {
        const mine = live.filter((j) => j.assignee && j.assignee.id === x.id);
        return { name: x.name, n: mine.length, late: mine.filter((j) => ctx.sla(j) === 'late' || ctx.sla(j) === 'risk').length };
      }).sort((x, y) => y.n - x.n);
      const maxN = Math.max(1, ...ops.map((o) => o.n));
      const opLv = (n) => (n <= 3 ? ['quiet', 'Quiet'] : n <= 5 ? ['busy', 'Busy'] : ['over', 'Very busy']);
      const people = ops.map((o) => {
        const [k, l] = opLv(o.n);
        return `<button class="op ${k}" type="button" data-opfilter="${esc(o.name)}" title="Filter board to ${esc(o.name)}"><span>${esc(o.name)}</span><span class="ob"><i style="width:${Math.max(6, o.n / maxN * 100)}%"></i></span><span class="mono">${o.n}</span><span class="ol">${l}</span></button>`;
      }).join('');

      // Inbox: client emails, as AI drafts waiting to be posted, or already a job (email → AI draft → job).
      // Leads only on the server; every role sees it in the static demo, to show where jobs come from.
      const mailed = S.jobs.filter((j) => j.sourceEmail).sort((x, y) => (y.sourceEmail.receivedAt || '').localeCompare(x.sourceEmail.receivedAt || ''));
      const drafts = `<div class="drafts"><h2 class="h3">Inbox <span class="mono">${S.drafts.length} draft${S.drafts.length === 1 ? '' : 's'}</span></h2>` +
        S.drafts.map((d) => `<button class="arow dr2" type="button" data-draft="${d.id}" title="AI draft from ${esc(d.email.from)}: open, check, post to pool"><span class="mono">${esc(d.proposed.jobNumber)}</span><span class="an">${esc(d.email.subject)}</span><span class="aw">${hhmm(d.email.receivedAt)}</span><span class="chip${d.confidence < 0.8 ? ' wait' : ' ok'}">Draft ${Math.round(d.confidence * 100)}%</span></button>`).join('') +
        mailed.map((j) => `<a class="arow dr2" href="#job/${j.id}" title="Email from ${esc(j.sourceEmail.from)}, posted as a job"><span class="mono">${esc(jobCode(j))}</span><span class="an">${esc(j.sourceEmail.subject)}</span><span class="aw">${hhmm(j.sourceEmail.receivedAt)}</span><span class="chip acc">Job →</span></a>`).join('') +
        (S.drafts.length || mailed.length ? '' : '<p class="empty" style="padding:6px 0">No email.</p>') + '</div>';
      const H = (t, right) => `<h2 class="h3">${t}${right ? ' ' + right : ''}</h2>`;
      const noteHeadRight = ctx.isLead() ? `<button class="btn s" type="button" data-newnotice>${ico('plus', 13)}New</button>` : `<span class="mono">${unread ? unread + ' unread' : 'All read'}</span>`;
      const teamsBtn = ctx.isLead() ? `<span class="ovact"><button class="btn s" type="button" data-teamsrep>${ico('send', 13)}Teams summary</button></span>` : '';
      const subParts = [`<b>${live.length}</b> live`, `<b>${overnight}</b> overnight`];
      if (unread) subParts.push(`<b>${unread}</b> unread`);
      const body = `<header class="ovh"><h1>Today</h1><p>${subParts.join(' · ')}</p>${teamsBtn}</header>` +
        `<div class="kpis">${kpis}</div>` +
        `<div class="ovmain"><div class="stack ovleft"><section class="panel">${H('Studio load by hour', '<span class="chip">Sample</span> <span class="mono">30 Nov – 11 Dec</span>')}${heat}</section>` +
        `<section class="panel">${H('Who has what', '<span class="mono">live</span>')}<div class="ops">${people}</div></section></div>` +
        `<section class="panel scroll">${ctx.isLead() || !ctx.API ? drafts : ''}${H('Needs attention', '<a class="link" href="#board">Board →</a>')}${att || '<p class="empty">All clear.</p>'}</section>` +
        `<section class="panel side scroll">${H('Notices', noteHeadRight)}<div class="notes">${notices}</div></section></div>`;
      ctx.view.innerHTML = `<div class="ov">${body}</div>`;
    }

    function bindOverviewEvents() {
      ctx.view.addEventListener('click', (e) => {
        const S = ctx.getState();
        const ME = ctx.getMe();
        const dr = e.target.closest('[data-draft]');
        if (dr) { S.draft = dr.dataset.draft; ctx.renderDrawer(null); const t = ctx.drawerRoot.querySelector('#dTitle'); if (t) t.focus(); return; }
        if (e.target.closest('[data-newnotice]')) { S.modal = 'newnotice'; ctx.renderModal(); const t = ctx.drawerRoot.querySelector('#nn-title'); if (t) t.focus(); return; }
        if (e.target.closest('[data-teamsrep]')) { S.modal = 'teamsrep'; ctx.renderModal(); const t = ctx.drawerRoot.querySelector('#dTitle'); if (t) t.focus(); return; }
        const tn = e.target.closest('[data-togglenote]');
        if (tn) { S.openNote[tn.dataset.togglenote] = !S.openNote[tn.dataset.togglenote]; renderOverview(); return; }
        const opf = e.target.closest('[data-opfilter]');
        if (opf) {
          S.q = '';
          S.f = { mine: false, urgent: false, waiting: false, late: false, sameday: false, changed: false };
          S.bf = { brand: '', person: opf.dataset.opfilter, cat: '', prog: '' };
          location.hash = '#board';
          return;
        }
        const a = e.target.closest('[data-ack]'); if (!a) return;
        const n = S.notices.find((x) => x.id === a.dataset.ack);
        if (n && ctx.API && !(S.seen[n.id] || []).includes(ME.name)) {
          return ctx.sv(ctx.API.req('POST', '/api/notices/' + encodeURIComponent(n.id) + '/confirm'), `Confirmed: ${esc(n.title)}`);
        }
        if (n && !(S.seen[n.id] || []).includes(ME.name)) {
          (S.seen[n.id] = S.seen[n.id] || []).push(ME.name);
          ctx.toast(`Confirmed: ${esc(n.title)}`);
          ctx.render();
        }
      });
    }

    return { renderOverview, bindOverviewEvents };
  }

  root.SPMOverview = { createOverview };
}(typeof globalThis !== 'undefined' ? globalThis : this));

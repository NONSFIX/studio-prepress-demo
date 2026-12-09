/* Studio PM Archive + Reports + QC Quality Analytics module (Slice 30).
   Zero-build module loaded before app.js; attaches window.SPMArchive. */
(function (root) {
  'use strict';

  function createArchive(ctx) {
    const U = root.SPMUtils;
    const { esc, hhmm, dayOf, fmtDay, cap, n0, pct, thb, med, hrs, tag, ico, LEADW, MONTHS, download, csvCell, parseCSV, monday, addDays } = U;
    const M = ctx.M, A = ctx.A;

    const BI = Object.fromEntries(A.brands.map((b, i) => [b.id, i]));
    const START = (() => {
      const last = (A.rows[A.rows.length - 1] && A.rows[A.rows.length - 1][0]) || ctx.TODAY;
      const d = new Date(last + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7);
      return d;
    })();
    const LEADS = M.people.filter((x) => x.role === 'QC').map((x) => x.name);
    const FAMILY = {
      'Client based reloop': 'Reloop', 'Repro standard': 'Repro', 'Artwork + repro': 'Repro',
      'Artwork standard': 'Artwork', 'Retouching': 'Artwork', 'Internal correction': 'Correction',
      'Studio mistake': 'Correction', 'Packshot': 'Artwork', 'Clipping path': 'Artwork', '3D': 'Other', 'Other': 'Other',
    };
    const JTYPE = (cat) => (cat === 'Internal correction' ? 'House correction' : cat === 'Studio mistake' ? 'Studio mistake' : cat === 'Client based reloop' ? 'Reloop' : 'New job');
    const SET_DEFAULT = {
      target: 1100000, normalDay: 74, weeks: [4, 4, 5, 4, 4, 5, 4, 4, 5, 4, 4, 5],
      teams: 'Beam => Team A\nMint => Team A\nArm => Team A\nFon => Team A\nKai => Team B\nPloy => Team B\nNat => Team B\nToey => Team B\nOat => Leads\nJoy => Leads',
      autoAssign: false,
    };
    let SET = ctx.API
      ? Object.assign({}, SET_DEFAULT, M.settings || {})
      : (() => {
        try { return Object.assign({}, SET_DEFAULT, JSON.parse(localStorage.getItem('spm-settings') || '{}')); }
        catch (e) { return Object.assign({}, SET_DEFAULT); }
      })();
    const teamMap = () => Object.fromEntries(
      SET.teams.split('\n').map((l) => l.split('=>').map((x) => x.trim())).filter((x) => x[0] && x[1]).map(([n, t]) => [n, t.split(',')[0].trim()])
    );
    let TEAM = teamMap();

    const getSettings = () => SET;
    const setSettings = (next) => { SET = Object.assign({}, SET_DEFAULT, next || {}); TEAM = teamMap(); ctx.syncNormalDay(SET.normalDay); };

    const D = {
      person: (r) => r[6],
      role: (r) => (LEADS.includes(r[6]) ? 'Lead' : 'Operator'),
      team: (r) => TEAM[r[6]] || 'No team',
      shift: (r) => r[9],
      brand: (r) => (A.brands[r[3]] ? A.brands[r[3]].name : 'Unknown'),
      jtype: (r) => JTYPE(r[4]),
      family: (r) => FAMILY[r[4]] || 'Other',
      cat: (r) => r[4],
      print: (r) => r[5],
      prog: (r) => r[10],
      lead: (r) => LEADW[r[17] || 0],
    };
    const FDIMS = [
      ['person', 'Person'], ['role', 'Role'], ['team', 'Team'], ['shift', 'Shift'],
      ['brand', 'Brand'], ['jtype', 'Job type'], ['family', 'Category family'], ['cat', 'Category'],
      ['print', 'Print'], ['prog', 'Program'], ['lead', 'Due'], ['mtype', 'Mistake type'],
    ];
    const ARCH0 = () => ({
      tab: 'volume', q: '', from: '', to: '', month: '', fixed: false, more: false, shown: 50,
      person: '', role: '', team: '', shift: '', brand: '', jtype: '', family: '', cat: '', print: '', prog: '', lead: '', mtype: '',
    });
    const CATPRICE = (() => {
      const m = {};
      A.rows.forEach((r) => { const o = m[r[4]] || (m[r[4]] = [0, 0]); o[0] += r[11] || 0; o[1]++; });
      return Object.fromEntries(Object.entries(m).map(([k, [a, n]]) => [k, Math.round(a / n / 10) * 10]));
    })();

    const liveRows = () => ctx.getState().jobs.filter((j) => j.status === 'SENT').sort((a, b) => new Date(b.sentAt) - new Date(a.sentAt))
      .map((j) => {
        const fr = ctx.fixRounds(j);
        return [
          dayOf(j.sentAt), j.jobNumber, j.jobName, BI[j.brand.id] ?? 0, j.category, j.printType || 'Offset',
          j.assignee ? j.assignee.name : '–', fr.length, [...new Set(fr.flatMap((q) => q.types))].sort().join(','),
          'Day', j.program || 'Illustrator', CATPRICE[j.category] || 0, (j.qcHistory || []).slice(-1).map((q) => q.by)[0] || '',
          j.estimatedMin || 30, j.workedMin || j.estimatedMin || 30, j.waitedPm || 0, j.waitedClient || 0, ctx.leadOf(j), hhmm(j.sentAt),
        ];
      });
    const allRows = () => {
      const live = liveRows(), nos = new Set(live.map((r) => r[1]));
      return live.concat(ctx.getState().dataRows.filter((r) => !nos.has(r[1])));
    };
    const optionsFor = (k, rows) => (k === 'mtype' ? M.mistakeTypes.map(cap) : [...new Set(rows.map(D[k]))].sort());
    function match(r, f, skipDates) {
      const q = f.q.trim().toLowerCase();
      if (q && !(r[1] + ' ' + r[2] + ' ' + r[6]).toLowerCase().includes(q)) return false;
      if (!skipDates) {
        if (f.from && r[0] < f.from) return false;
        if (f.to && r[0] > f.to) return false;
        if (f.month && !r[0].startsWith(f.month)) return false;
      }
      if (f.fixed && !r[7]) return false;
      if (f.mtype && !r[8].split(',').map(cap).includes(f.mtype)) return false;
      for (const [k] of FDIMS) if (k !== 'mtype' && f[k] && D[k](r) !== f[k]) return false;
      return true;
    }
    const archRows = () => allRows().filter((r) => match(r, ctx.getState().arch));

    function weekChart(rows, rate) {
      const wk = (d) => Math.floor((new Date(d + 'T00:00:00Z') - START) / 6048e5);
      const last = Math.max(0, wk(ctx.TODAY)), n = Array(last + 1).fill(0), fx = Array(last + 1).fill(0);
      rows.forEach((r) => { const i = wk(r[0]); if (i >= 0 && i <= last) { n[i]++; if (r[7]) fx[i]++; } });
      const val = rate ? n.map((v, i) => (v ? fx[i] / v * 100 : 0)) : n;
      const W = 560, H = 210, pad = 30, bw = (W - pad) / val.length, max = Math.max(rate ? 5 : 10, ...val);
      const nice = rate ? (max > 20 ? 10 : 5) : max > 400 ? 200 : max > 100 ? 50 : max > 40 ? 20 : 5;
      const top = Math.ceil(max / nice) * nice;
      const y = (v) => H - 18 - (v / top) * (H - 30);
      let g = '';
      for (let v = 0; v <= top; v += nice * (top / nice > 4 ? 2 : 1)) {
        g += `<line class="gl" x1="${pad}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pad - 5}" y="${y(v) + 3.5}" text-anchor="end">${v}${rate ? '%' : ''}</text>`;
      }
      val.forEach((v, i) => {
        const d0 = new Date(START.getTime() + i * 6048e5).toISOString().slice(0, 10);
        const x = pad + i * bw + 1, h = Math.max(v ? 2 : 0, H - 18 - y(v));
        const tipT = rate ? `${v.toFixed(1)}% needed a fix (${fx[i]} of ${n[i]})` : `${n0(v)} sent`;
        g += `<g class="wk" data-tip="Week of ${fmtDay(d0)}${i === last ? ' (so far)' : ''}: ${tipT}"><rect class="hit" x="${x - 1}" y="0" width="${bw}" height="${H - 18}"/>` +
          `<rect class="b${i === last ? ' now' : ''}" x="${x}" y="${y(v)}" width="${Math.max(1, bw - 2)}" height="${h}" rx="${Math.min(3, (bw - 2) / 2)}"/></g>`;
        if (i % 4 === 0) g += `<text class="ax" x="${x}" y="${H - 4}">${fmtDay(d0)}</text>`;
      });
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${rate ? 'Share of jobs that needed a fix' : 'Sent jobs'} per week">${g}</svg>`;
    }

    function hbars(pairs, label, fmt) {
      const max = Math.max(1, ...pairs.map((x) => x[1])), tot = pairs.reduce((a, x) => a + x[1], 0) || 1;
      if (!pairs.length) return '<p class="empty">Nothing to count with these filters.</p>';
      return `<div class="hbar" role="list" aria-label="${label}">${pairs.map(([k, v]) => `<div class="r" role="listitem" data-tip="${esc(k)}: ${fmt ? fmt(v) : n0(v) + ' (' + Math.round(v / tot * 100) + '%)'}"><span>${esc(k)}</span><i style="width:${(v / max) * 100}%"></i><span class="mono">${fmt ? fmt(v) : n0(v)}</span></div>`).join('')}</div>`;
    }

    const countBy = (rows, fn) => {
      const m = new Map();
      rows.forEach((r) => fn(r).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
      return [...m].sort((a, b) => b[1] - a[1]);
    };
    const panel = (title, right, body, cls) => `<section class="panel${cls ? ' ' + cls : ''}"><h3 class="h3">${title}${right ? ` <span class="mono">${right}</span>` : ''}</h3>${body}</section>`;

    function jobsTable(rows) {
      const page = rows.slice(0, ctx.getState().arch.shown);
      return `<div class="tbl"><table><thead><tr><th>Sent</th><th>Job no</th><th>Product</th><th>Brand</th><th>Category</th><th>Print</th><th>Operator</th><th>Team</th><th>Checked by</th><th>Fixes</th></tr></thead><tbody>` +
        (page.map((r) => `<tr class="click" data-archjob="${esc(r[1])}"><td class="mono">${r[0] === ctx.TODAY ? '<span class="chip acc">Today</span> ' + (r[18] || '') : fmtDay(r[0])}</td><td class="mono"><button class="link mono" type="button" data-archjob="${esc(r[1])}">${esc(r[1])}</button></td><td class="wrap">${esc(r[2])}</td><td>${tag(A.brands[r[3]])}</td><td>${esc(r[4])}</td><td>${esc(r[5])}</td><td>${esc(r[6])}</td><td>${esc(D.team(r))}</td><td>${r[12] === r[6] ? 'Self-check' : esc(r[12])}</td>` +
          `<td>${r[7] ? `<span class="fx">${r[7]} · ${esc(r[8].split(',').map(cap).join(', '))}</span>` : '<span class="muted">None</span>'}</td></tr>`).join('') ||
          '<tr><td colspan="10" class="empty" style="padding:18px 12px">No sent jobs match. Try fewer filters.</td></tr>') +
        `</tbody></table></div>` +
        (rows.length ? `<div class="more"><span>Showing ${n0(page.length)} of ${n0(rows.length)}, newest first · click any row for details</span>${page.length < rows.length ? '<button class="btn s" type="button" id="amore">Show 50 more</button>' : ''}</div>` : '');
    }

    function tabVolume(rows) {
      const fixed = rows.filter((r) => r[7] > 0).length;
      const days = new Set(rows.map((r) => r[0])).size || 1;
      const today = rows.filter((r) => r[0] === ctx.TODAY).length;
      const fams = ['Reloop', 'Repro', 'Artwork', 'Correction', 'Other'];
      const mtx = `<div class="tbl"><table><thead><tr><th>Brand</th>${fams.map((f) => `<th>${f}</th>`).join('')}<th>Total</th><th>Needed a fix</th></tr></thead><tbody>` +
        A.brands.map((b) => {
          const br = rows.filter((r) => A.brands[r[3]] && A.brands[r[3]].id === b.id);
          return br.length ? `<tr><td><button class="link" type="button" data-setf="brand" data-v="${esc(b.name)}">${tag(b)}</button></td>${fams.map((f) => `<td class="mono">${n0(br.filter((r) => D.family(r) === f).length)}</td>`).join('')}<td class="mono"><b>${n0(br.length)}</b></td><td class="mono">${pct(br.filter((r) => r[7]).length, br.length)}</td></tr>` : '';
        }).join('') + '</tbody></table></div>';
      return `<div class="stats"><div><b>${n0(rows.length)}</b>sent jobs</div><div><b>${pct(fixed, rows.length)}</b>needed a fix</div><div><b>${Math.round(rows.length / days)}</b>sent / day</div><div><b>${n0(today)}</b>sent today</div><div><b>${thb(rows.reduce((a, r) => a + (r[11] || 0), 0))}</b>value</div></div>` +
        `<div class="charts">${panel('Sent per week', '', weekChart(rows))}${panel('Jobs by brand', '', hbars(countBy(rows, (r) => [D.brand(r)]), 'Jobs by brand'))}${panel('Category family', '', hbars(countBy(rows, (r) => [D.family(r)]), 'Jobs by family'))}</div>` +
        `<div class="charts c3" style="margin-top:12px">${panel('Job type', '', hbars(countBy(rows, (r) => [D.jtype(r)]), 'Jobs by job type'))}${panel('Print', '', hbars(countBy(rows, (r) => [r[5]]), 'Jobs by print'))}${panel('Program', '', hbars(countBy(rows, (r) => [r[10]]), 'Jobs by program'))}</div>` +
        `<h3 class="h3 sp2">Brand by category family</h3>${mtx}`;
    }

    function tabPeopleTime(rows) {
      const days = new Set(rows.map((r) => r[0])).size || 1, by = new Map();
      rows.forEach((r) => {
        const o = by.get(r[6]) || { n: 0, fx: 0, rounds: 0, val: 0, brands: new Map(), days: new Set() };
        o.n++; if (r[7]) o.fx++; o.rounds += r[7]; o.val += r[11] || 0; o.days.add(r[0]);
        o.brands.set(D.brand(r), (o.brands.get(D.brand(r)) || 0) + 1);
        by.set(r[6], o);
      });
      const list = [...by].sort((a, b) => b[1].n - a[1].n);
      const ratio = rows.filter((r) => r[13]).map((r) => r[14] / r[13]);
      const over = ratio.filter((x) => x > 1).length;
      const buckets = [['Under half', (x) => x < 0.5], ['Half to ¾', (x) => x >= 0.5 && x < 0.75], ['¾ to on time', (x) => x >= 0.75 && x <= 1], ['Up to 1.5× over', (x) => x > 1 && x <= 1.5], ['More than 1.5×', (x) => x > 1.5]];
      const pm = rows.filter((r) => r[15]), cl = rows.filter((r) => r[16]);
      const cats = [...new Set(rows.map((r) => r[4]))].map((c) => {
        const rs = rows.filter((r) => r[4] === c);
        return [c, rs.length, med(rs.map((r) => r[13])), med(rs.map((r) => r[14])), rs.filter((r) => r[14] > r[13]).length];
      }).sort((a, b) => b[1] - a[1]);
      const peopleTbl = `<div class="tbl"><table><thead><tr><th>Person</th><th>Team</th><th>Role</th><th>Jobs</th><th>Share</th><th>/ day</th><th>Fix %</th><th>Rounds</th><th>Top brand</th><th>Value</th></tr></thead><tbody>` +
        (list.map(([name, o]) => `<tr><td><button class="link" type="button" data-setf="person" data-v="${esc(name)}">${esc(name)}</button></td><td>${esc(TEAM[name] || 'No team')}</td><td>${LEADS.includes(name) ? 'Lead' : 'Operator'}</td><td class="mono">${n0(o.n)}</td><td class="mono">${pct(o.n, rows.length)}</td><td class="mono">${(o.n / o.days.size).toFixed(1)}</td><td class="mono">${pct(o.fx, o.n)}</td><td class="mono">${o.rounds}</td><td>${esc([...o.brands].sort((a, b) => b[1] - a[1])[0][0])}</td><td class="mono">${thb(o.val)}</td></tr>`).join('') || '<tr><td colspan="10" class="empty">No jobs match.</td></tr>') + '</tbody></table></div>';
      const catTbl = `<div class="tbl"><table><thead><tr><th>Category</th><th>Jobs</th><th>Typical est.</th><th>Typical time</th><th>Time ÷ est.</th><th>Over est.</th></tr></thead><tbody>` +
        (cats.map(([c, n, e, a, o]) => `<tr><td>${esc(c)}</td><td class="mono">${n0(n)}</td><td class="mono">${Math.round(e)} min</td><td class="mono">${Math.round(a)} min</td><td class="mono">${e ? (a / e).toFixed(2) + '×' : '–'}</td><td class="mono">${pct(o, n)}</td></tr>`).join('') || '<tr><td colspan="6" class="empty">No jobs match.</td></tr>') + '</tbody></table></div>';
      return `<div class="stats">` +
        `<div><b>${ratio.length ? med(ratio).toFixed(2) + '×' : '–'}</b>time ÷ estimate</div>` +
        `<div><b>${pct(over, ratio.length)}</b>over estimate</div>` +
        `<div><b>${pct(pm.length, rows.length)}</b>waited on PM · ${hrs(pm.reduce((a, r) => a + r[15], 0))}</div>` +
        `<div><b>${pct(cl.length, rows.length)}</b>waited on client · ${hrs(cl.reduce((a, r) => a + r[16], 0))}</div>` +
        `<div><b>${n0(days)}</b>working days</div></div>` +
        `<div class="charts">${panel('Hours waiting per week', '', waitChart(rows))}${panel('Jobs per person', '', hbars(list.map(([k, o]) => [k, o.n]), 'Jobs per person'))}${panel('Time vs estimate', n0(ratio.length) + ' jobs', hbars(buckets.map(([l, fn]) => [l, ratio.filter(fn).length]), 'Time vs estimate'))}</div>` +
        `<div class="charts c3" style="margin-top:12px">${panel('Jobs per team', '', hbars(countBy(rows, (r) => [D.team(r)]), 'Jobs per team'))}${panel('Shift & role', '', hbars(countBy(rows, (r) => [r[9] + ' shift']), 'Jobs per shift') + '<div style="height:10px"></div>' + hbars(countBy(rows, (r) => [D.role(r)]), 'Jobs per role'))}${panel('Due lead time', '', hbars(countBy(rows, (r) => [LEADW[r[17] || 0]]), 'Due lead time'))}</div>` +
        `<h3 class="h3 sp2">People</h3>${peopleTbl}<h3 class="h3 sp2">Time by category</h3>${catTbl}`;
    }

    function tabMistakesQuality(rows) {
      const fixed = rows.filter((r) => r[7]).length;
      const fx = rows.filter((r) => r[8]), types = M.mistakeTypes.map(cap);
      const hc = rows.filter((r) => D.jtype(r) === 'House correction').length;
      const base = rows.filter((r) => D.jtype(r) !== 'House correction').length;
      const selfc = rows.filter((r) => r[12] && r[12] === r[6]).length;
      const topMistake = (countBy(fx, (r) => r[8].split(',').map(cap))[0] || ['–'])[0];
      const cell = (v, max) => `<td class="mono hm2${v && v === max ? ' top' : ''}" style="--p:${max ? Math.round(v / max * 70) : 0}%">${v || ''}</td>`;
      const grid = (keys, keyFn, label) => {
        const m = keys.map((k) => types.map((t) => fx.filter((r) => keyFn(r) === k && r[8].split(',').map(cap).includes(t)).length));
        const max = Math.max(1, ...m.flat());
        return `<div class="tbl"><table class="mtx"><thead><tr><th>${label}</th>${types.map((t) => `<th>${t}</th>`).join('')}</tr></thead><tbody>${keys.map((k, i) => `<tr><td>${esc(k)}</td>${m[i].map((v) => cell(v, max)).join('')}</tr>`).join('')}</tbody></table></div>`;
      };
      const people = [...new Set(fx.map((r) => r[6]))].sort();
      const latest = fx.slice(0, 15).map((r) => `<div class="fixrow"><b>${esc(r[8].split(',').map(cap).join(', '))}</b> · ${esc(r[2])} <small class="mono">${esc(r[1])}</small><br><small>${fmtDay(r[0])} · ${esc(r[6])} · ${esc(D.brand(r))} · ${r[7]} round${r[7] > 1 ? 's' : ''}</small></div>`).join('');
      return `<div class="stats">` +
        `<div><b>${pct(rows.length - fixed, rows.length)}</b>right first time</div>` +
        `<div><b>${pct(hc, base)}</b>house correction</div>` +
        `<div><b>${n0(fx.length)}</b>jobs needed a fix</div>` +
        `<div><b>${fixed ? (rows.reduce((a, r) => a + r[7], 0) / fixed).toFixed(2) : '–'}</b>rounds / fixed job</div>` +
        `<div><b>${pct(selfc, rows.length)}</b>self-checked</div>` +
        `<div><b>${esc(topMistake)}</b>top mistake</div></div>` +
        `<div class="charts">${panel('Fix rate per week', '', weekChart(rows, true))}${panel('Fixes by mistake', n0(fx.length) + ' jobs', hbars(countBy(fx, (r) => r[8].split(',').map(cap)), 'Fixes by mistake type'))}${panel('Checked by', '', hbars(countBy(rows, (r) => [r[12] === r[6] ? 'Self-check' : r[12] || 'Unknown']), 'Checked by'))}</div>` +
        `<div class="charts c2" style="margin-top:12px">${panel('Fix rounds per job', '', hbars([0, 1, 2, 3].map((k) => [k === 0 ? 'No fix' : k + ' round' + (k > 1 ? 's' : ''), rows.filter((r) => r[7] === k).length]), 'Fix rounds'))}${panel('Latest fixes', '', latest || '<p class="empty">No fixes in this view.</p>', 'scrollp')}</div>` +
        `<h3 class="h3 sp2">Brand by mistake type</h3>${grid(A.brands.map((b) => b.name), D.brand, 'Brand')}<h3 class="h3 sp2">Person by mistake type</h3>${grid(people, (r) => r[6], 'Person')}`;
    }

    function waitChart(rows) {
      const wk = (d) => Math.floor((new Date(d + 'T00:00:00Z') - START) / 6048e5);
      const last = Math.max(0, wk(ctx.TODAY)), pm = Array(last + 1).fill(0), cl = Array(last + 1).fill(0);
      rows.forEach((r) => { const i = wk(r[0]); if (i >= 0 && i <= last) { pm[i] += (r[15] || 0) / 60; cl[i] += (r[16] || 0) / 60; } });
      const W = 560, H = 210, pad = 34, bw = (W - pad) / pm.length, max = Math.max(10, ...pm.map((v, i) => v + cl[i]));
      const nice = max > 400 ? 100 : max > 150 ? 50 : max > 60 ? 20 : 5, top = Math.ceil(max / nice) * nice;
      const y = (v) => H - 18 - (v / top) * (H - 30);
      let g = '';
      for (let v = 0; v <= top; v += nice * (top / nice > 4 ? 2 : 1)) {
        g += `<line class="gl" x1="${pad}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="ax" x="${pad - 5}" y="${y(v) + 3.5}" text-anchor="end">${v}h</text>`;
      }
      pm.forEach((v, i) => {
        const d0 = new Date(START.getTime() + i * 6048e5).toISOString().slice(0, 10), x = pad + i * bw + 1, w = Math.max(1, bw - 2);
        const h1 = H - 18 - y(v), h2 = H - 18 - y(cl[i]);
        g += `<g class="wk" data-tip="Week of ${fmtDay(d0)}: ${Math.round(v)} h waiting on PM, ${Math.round(cl[i])} h waiting on client"><rect class="hit" x="${x - 1}" y="0" width="${bw}" height="${H - 18}"/>` +
          `<rect class="b" x="${x}" y="${y(v)}" width="${w}" height="${Math.max(0, h1)}"/>` +
          (h2 > 0 ? `<rect class="b2" x="${x}" y="${y(v) - h2 - (h1 > 0 ? 2 : 0)}" width="${w}" height="${Math.max(0, h2)}"/>` : '') + `</g>`;
        if (i % 4 === 0) g += `<text class="ax" x="${x}" y="${H - 4}">${fmtDay(d0)}</text>`;
      });
      return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Hours waiting per week, on PM and on client">${g}</svg>` +
        `<div class="hlegend"><span><i class="sw"></i>PM</span><span><i class="sw s2"></i>Client</span></div>`;
    }

    function tabQcChecks() {
      const QA = root.QCAnalytics;
      if (!QA) return '<p class="empty">QC analytics module not loaded.</p>';
      const S = ctx.getState();
      const data = QA.computeQcAnalytics(S.jobs, S.arch);
      const rateFmt = (v) => (v == null ? '–' : v.toFixed(1) + '%');
      const chkCell = (b) => {
        if (!b || !b.total) return '<span class="muted">–</span>';
        const cls = b.fail > 0 ? 'bad' : b.warn > 0 ? 'wait' : 'ok';
        const icon = b.fail > 0 ? '✕' : b.warn > 0 ? '⚠' : '✓';
        return `<span class="chip ${cls}" title="${b.pass} pass, ${b.warn} warn, ${b.fail} fail">${icon} ${rateFmt(b.passRate)} <small class="mono">(${b.pass}/${b.total})</small></span>`;
      };
      const statusChip = (st) => {
        if (!st) return '<span class="muted">–</span>';
        if (st === 'pass') return '<span class="chip ok">✓ Pass</span>';
        if (st === 'warn') return '<span class="chip wait">⚠ Warn</span>';
        return '<span class="chip bad">✕ Fail</span>';
      };

      const stats = `<div class="stats">` +
        `<div><b>${n0(data.checkedJobs)}</b>jobs with QC checks <span class="muted">of ${n0(data.totalJobs)}</span></div>` +
        `<div><b>${rateFmt(data.overall.passRate)}</b>overall check pass rate</div>` +
        `<div><b>${rateFmt(data.checks.files.passRate)}</b>file freshness pass (${data.checks.files.pass}/${data.checks.files.total})</div>` +
        `<div><b>${rateFmt(data.checks.pdf.passRate)}</b>PDF text pass (${data.checks.pdf.pass}/${data.checks.pdf.total})</div>` +
        `<div><b>${rateFmt(data.checks.spec.passRate)}</b>spec checks pass (${data.checks.spec.pass}/${data.checks.spec.total})</div>` +
        `<div><b>${rateFmt(data.checks.visual.passRate)}</b>visual compare clean (${data.checks.visual.pass}/${data.checks.visual.total})</div>` +
        `</div>`;

      if (!data.checkedJobs) {
        return stats + `<section class="panel" style="margin-top:14px"><h3 class="h3">QC Checks</h3><p class="empty" style="padding:14px 0">No QC check records match these filters yet. Run File Freshness, PDF Text, Spec Checks, or Visual Compare on jobs to populate quality analytics.</p></section>`;
      }

      const cards = `<div class="qcan-grid">${QA.CHECK_KEYS.map((k) => {
        const b = data.checks[k];
        const pW = b.total ? (b.pass / b.total) * 100 : 0;
        const wW = b.total ? (b.warn / b.total) * 100 : 0;
        const fW = b.total ? (b.fail / b.total) * 100 : 0;
        return `<article class="panel qcan-card"><div class="qcan-head"><h3 class="h3">${esc(b.label)}</h3><span class="mono qcan-rate">${rateFmt(b.passRate)}</span></div>` +
          `<div class="qcan-bar" role="img" aria-label="${esc(b.label)}: ${b.pass} pass, ${b.warn} warn, ${b.fail} fail of ${b.total}">` +
          (pW > 0 ? `<i class="ok" style="width:${pW.toFixed(1)}%"></i>` : '') +
          (wW > 0 ? `<i class="wait" style="width:${wW.toFixed(1)}%"></i>` : '') +
          (fW > 0 ? `<i class="bad" style="width:${fW.toFixed(1)}%"></i>` : '') +
          `</div><div class="qcan-leg">` +
          `<span class="chip ok">✓ ${b.pass} pass</span>` +
          `<span class="chip wait">⚠ ${b.warn} warn</span>` +
          `<span class="chip bad">✕ ${b.fail} fail</span>` +
          `<span class="mono muted">${b.total} checked</span></div></article>`;
      }).join('')}</div>`;

      const maxSpec = Math.max(1, ...data.topSpecFailures.map((x) => x.total));
      const specFailHtml = data.topSpecFailures.length
        ? `<div class="qcan-specs">${data.topSpecFailures.map((f) =>
          `<div class="qcan-specrow"><div class="qcan-spectop"><b>${esc(f.label)}</b><span class="qcan-specchips">${f.fail ? `<span class="chip bad">✕ ${f.fail} fail</span>` : ''}${f.warn ? `<span class="chip wait">⚠ ${f.warn} warn</span>` : ''}</span></div>` +
          `<div class="qcan-bar sm"><i class="bad" style="width:${(f.fail / maxSpec * 100).toFixed(1)}%"></i><i class="wait" style="width:${(f.warn / maxSpec * 100).toFixed(1)}%"></i></div>` +
          `<small class="muted">${esc(f.brands.join(', '))}${f.sampleDetail ? ' · ' + esc(f.sampleDetail) : ''}</small></div>`
        ).join('')}</div>`
        : '<p class="empty">No spec failures or warnings in this view.</p>';

      const issuesHtml = data.recentIssues.length
        ? data.recentIssues.map((it) =>
          `<div class="fixrow"><div class="qcan-issuetop"><a class="link mono" href="#job/${esc(it.id)}">${esc(it.jobNumber)}</a> <b>${esc(it.jobName)}</b> ${tag({ id: it.brandId, name: it.brandName, tag: it.brandTag })} ${statusChip(it.severity)}</div>` +
          `<small>${esc(it.operator)} · ${esc(it.issueSummary)}</small></div>`
        ).join('')
        : '<p class="empty">Every checked job passed all recorded QC checks.</p>';

      const brandTbl = `<div class="tbl"><table><thead><tr><th>Brand</th><th>Checked jobs</th><th>Pass rate</th><th>File Freshness</th><th>PDF Text</th><th>Spec Checks</th><th>Visual Compare</th><th>Issues</th></tr></thead><tbody>` +
        data.byBrand.map((g) =>
          `<tr><td><button class="link" type="button" data-setf="brand" data-v="${esc(g.brandName)}">${tag({ id: g.brandId, name: g.brandName, tag: g.brandTag })}</button></td>` +
          `<td class="mono">${n0(g.checkedJobs)}</td><td class="mono"><b>${rateFmt(g.passRate)}</b></td>` +
          `<td>${chkCell(g.checks.files)}</td><td>${chkCell(g.checks.pdf)}</td><td>${chkCell(g.checks.spec)}</td><td>${chkCell(g.checks.visual)}</td>` +
          `<td class="mono">${g.fail ? `<span class="chip bad">✕ ${g.fail}</span> ` : ''}${g.warn ? `<span class="chip wait">⚠ ${g.warn}</span>` : (!g.fail ? '<span class="muted">0</span>' : '')}</td></tr>`
        ).join('') + `</tbody></table></div>`;

      const opTbl = `<div class="tbl"><table><thead><tr><th>Operator</th><th>Team</th><th>Checked jobs</th><th>Pass rate</th><th>File Freshness</th><th>PDF Text</th><th>Spec Checks</th><th>Visual Compare</th><th>Issues</th></tr></thead><tbody>` +
        data.byOperator.map((g) =>
          `<tr><td><button class="link" type="button" data-setf="person" data-v="${esc(g.operator)}">${esc(g.operator)}</button></td>` +
          `<td>${esc(TEAM[g.operator] || 'No team')}</td><td class="mono">${n0(g.checkedJobs)}</td><td class="mono"><b>${rateFmt(g.passRate)}</b></td>` +
          `<td>${chkCell(g.checks.files)}</td><td>${chkCell(g.checks.pdf)}</td><td>${chkCell(g.checks.spec)}</td><td>${chkCell(g.checks.visual)}</td>` +
          `<td class="mono">${g.fail ? `<span class="chip bad">✕ ${g.fail}</span> ` : ''}${g.warn ? `<span class="chip wait">⚠ ${g.warn}</span>` : (!g.fail ? '<span class="muted">0</span>' : '')}</td></tr>`
        ).join('') + `</tbody></table></div>`;

      return stats + cards +
        `<div class="charts c2" style="margin-top:14px">${panel('Most common spec failures & warnings', n0(data.topSpecFailures.length) + ' rules', specFailHtml, 'scrollp')}${panel('Jobs with QC failures or warnings', n0(data.recentIssues.length) + ' jobs', issuesHtml, 'scrollp')}</div>` +
        `<h3 class="h3 sp2">QC checks by brand</h3>${brandTbl}` +
        `<h3 class="h3 sp2">QC checks by operator</h3>${opTbl}`;
    }

    function renderFilterBar(mode, f, rows, base) {
      const minDate = base.length ? base[base.length - 1][0] : ctx.TODAY;
      const nMore = FDIMS.filter(([k]) => !['person', 'brand'].includes(k) && f[k]).length + (f.month ? 1 : 0);
      const anyF = f.q || f.from || f.to || f.fixed || f.month || FDIMS.some(([k]) => f[k]);
      const sel = (k, lbl, opts, inPop) => `<div class="${inPop ? 'fpop-fld' : ''}"><label>${inPop ? `<span>${lbl}</span>` : `<span class="sr">${lbl}</span>`}<select class="field" data-af="${k}"><option value="">${inPop ? 'All' : lbl + ': all'}</option>${opts.map((o) => `<option value="${esc(o)}"${o === f[k] ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label></div>`;
      const popHtml = f.more ? `<div class="fpop arch-fpop" id="aFilterPop" role="dialog" aria-label="More archive filters">` +
        `<div class="fpop-grid arch-fgrid">` +
        sel('month', 'Month', [...new Set(base.map((r) => r[0].slice(0, 7)))].sort().reverse(), true) +
        FDIMS.filter(([k]) => !['person', 'brand'].includes(k)).map(([k, l]) => sel(k, l, optionsFor(k, base), true)).join('') +
        `</div></div>` : '';
      const rightTools = mode === 'past'
        ? `<span class="tools"><span class="shown">${n0(rows.length)} of ${n0(base.length)}</span><button class="btn s" type="button" id="csv">Export CSV</button><button class="btn s" type="button" data-panel="data">Import CSV</button></span>`
        : `<span class="tools"><button class="btn s" type="button" data-panel="report">Report</button><button class="btn s" type="button" data-panel="settings">Settings</button></span>`;
      const TABS = [
        ['volume', 'Volume & Brands'],
        ['people', 'People & Time'],
        ['quality', 'Mistakes & Quality'],
        ['qc', 'QC Checks'],
      ];
      const tabsRow = mode === 'insights'
        ? `<div class="bar tabsrow"><div class="seg" role="tablist" aria-label="Insights views">${TABS.map(([k, l]) => `<button type="button" role="tab" data-atab="${k}" aria-selected="${f.tab === k}" aria-pressed="${f.tab === k}">${l}</button>`).join('')}</div>` +
          `<span class="shown">${n0(rows.length)} of ${n0(base.length)} sent</span></div>`
        : '';
      return `<div class="abar"><div class="bar">` +
        `<label class="find">${ico('search', 15)}<span class="sr">Search past jobs</span><input id="aq" type="search" placeholder="Job no, product or operator" value="${esc(f.q)}" autocomplete="off"></label>` +
        `<label class="dt"><span>From</span><input type="date" class="field" data-af="from" value="${f.from}" min="${minDate}" max="${ctx.TODAY}"></label>` +
        `<label class="dt"><span>To</span><input type="date" class="field" data-af="to" value="${f.to}" min="${minDate}" max="${ctx.TODAY}"></label>` +
        `<label><span class="sr">Brand</span><select class="field" data-af="brand"><option value="">Brand: all</option>${optionsFor('brand', base).map((o) => `<option value="${esc(o)}"${o === f.brand ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` +
        `<label><span class="sr">Person</span><select class="field" data-af="person"><option value="">Person: all</option>${optionsFor('person', base).map((o) => `<option value="${esc(o)}"${o === f.person ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>` +
        `<button class="choice" type="button" id="af" aria-pressed="${f.fixed}">Had a fix</button>` +
        `<div class="fpop-wrap"><button class="choice" type="button" id="amorebtn" aria-expanded="${f.more}" aria-controls="aFilterPop">Filters${nMore ? ` (${nMore})` : ''}</button>${popHtml}</div>` +
        (anyF ? '<button class="link" type="button" id="aclear">Clear</button>' : '') +
        rightTools + `</div>` + tabsRow + `</div>`;
    }

    function renderPastJobs() {
      const S = ctx.getState();
      const f = S.arch, rows = archRows(), base = allRows();
      const keepFocus = document.activeElement && (document.activeElement.id || (document.activeElement.dataset && document.activeElement.dataset.af));
      const keepY = ctx.view.querySelector('.arch')?.scrollTop || 0;
      ctx.view.innerHTML = `<div class="arch past-jobs">${renderFilterBar('past', f, rows, base)}${jobsTable(rows)}</div>`;
      ctx.view.querySelector('.arch').scrollTop = keepY;
      if (keepFocus) {
        const el = document.getElementById(keepFocus) || ctx.view.querySelector(`[data-af="${keepFocus}"]`);
        if (el) { el.focus(); if (el.type === 'search') el.setSelectionRange(el.value.length, el.value.length); }
      }
    }

    function renderInsights() {
      const S = ctx.getState();
      const f = S.arch, rows = archRows(), base = allRows();
      const renderers = { volume: tabVolume, people: tabPeopleTime, quality: tabMistakesQuality, qc: tabQcChecks };
      if (!renderers[f.tab]) f.tab = 'volume';
      const keepFocus = document.activeElement && (document.activeElement.id || (document.activeElement.dataset && document.activeElement.dataset.af));
      const keepY = ctx.view.querySelector('.arch')?.scrollTop || 0;
      const body = renderers[f.tab](rows);
      ctx.view.innerHTML = `<div class="arch insights">${renderFilterBar('insights', f, rows, base)}${body}</div>`;
      ctx.view.querySelector('.arch').scrollTop = keepY;
      if (keepFocus) {
        const el = document.getElementById(keepFocus) || ctx.view.querySelector(`[data-af="${keepFocus}"]`);
        if (el) { el.focus(); if (el.type === 'search') el.setSelectionRange(el.value.length, el.value.length); }
      }
    }

    function renderArchive() {
      if (location.hash === '#insights') return renderInsights();
      return renderPastJobs();
    }

    // ---------- export, report, data, settings ----------
    const CSVH = ['Sent', 'Job no', 'Product', 'Brand', 'Category', 'Print', 'Operator', 'Fix rounds', 'Fix types', 'Shift', 'Program', 'Price THB', 'Checked by', 'Estimate min', 'Time min', 'Waited on PM min', 'Waited on client min', 'Due', 'Team', 'Role', 'Category family', 'Job type'];
    const toCSV = (rows) => [CSVH].concat(rows.map((r) => [r[0], r[1], r[2], D.brand(r), r[4], r[5], r[6], r[7], r[8], r[9], r[10], r[11], r[12], r[13], r[14], r[15], r[16], LEADW[r[17] || 0], D.team(r), D.role(r), D.family(r), D.jtype(r)])).map((l) => l.map(csvCell).join(',')).join('\r\n');

    function periods(kind) {
      const first = allRows().reduce((m, r) => (r[0] < m ? r[0] : m), ctx.TODAY);
      if (kind === 'week') {
        const out = [];
        for (let w = monday(ctx.TODAY); w >= monday(first); w = addDays(w, -7)) {
          out.push({ from: w, to: addDays(w, 6), label: 'Week of ' + fmtDay(w) + (w === monday(ctx.TODAY) ? ' (so far)' : '') });
        }
        return out;
      }
      const y0 = monday('2026-01-01'), out = []; let w = y0;
      SET.weeks.forEach((n, i) => {
        const from = w, to = addDays(w, n * 7 - 1);
        out.push({ from, to, label: MONTHS[i] + ' 2026 (' + fmtDay(from) + ' – ' + fmtDay(to) + ')' });
        w = addDays(w, n * 7);
      });
      return out.filter((p) => p.to >= first && p.from <= ctx.TODAY).reverse();
    }

    function reportBody(cur, prev, ctxR) {
      const e = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
      const n = (v) => Number(v).toLocaleString('en-GB');
      const jt = (r) => (r[4] === 'Internal correction' ? 'House correction' : r[4] === 'Studio mistake' ? 'Studio mistake' : r[4] === 'Client based reloop' ? 'Reloop' : 'New job');
      const sum = (rows) => {
        const o = { 'New job': 0, Reloop: 0, 'House correction': 0, 'Studio mistake': 0, fixed: 0, val: 0, total: rows.length, over: 0, wpm: 0, wcl: 0 };
        rows.forEach((r) => { o[jt(r)]++; if (r[7]) o.fixed++; o.val += r[11] || 0; if (r[14] > r[13]) o.over++; o.wpm += (r[15] || 0) / 60; o.wcl += (r[16] || 0) / 60; });
        o.overp = o.total ? o.over / o.total * 100 : 0;
        o.hc = (o['New job'] + o.Reloop) ? o['House correction'] / (o['New job'] + o.Reloop) * 100 : 0;
        o.fr = o.total ? o.fixed / o.total * 100 : 0;
        return o;
      };
      const a = sum(cur), b = sum(prev);
      const ch = (x, y, isPct) => { if (!isPct && !y) return x ? 'new' : '–'; const d = isPct ? x - y : (y ? (x - y) / y * 100 : 0); return (d > 0 ? '▲ ' : d < 0 ? '▼ ' : '') + Math.abs(d).toFixed(1) + (isPct ? ' pts' : '%'); };
      const line = (l, x, y, isPct, money) => `<tr><td>${l}</td><td class="m">${isPct ? x.toFixed(1) + '%' : (money ? '฿' : '') + n(Math.round(x))}</td><td class="m">${isPct ? y.toFixed(1) + '%' : (money ? '฿' : '') + n(Math.round(y))}</td><td class="m">${ch(x, y, isPct)}</td></tr>`;
      const by = (rows, fn) => { const m = {}; rows.forEach((r) => fn(r).forEach((k) => { m[k] = (m[k] || 0) + 1; })); return m; };
      const cmp = (title, fn) => {
        const x = by(cur, fn), y = by(prev, fn);
        const keys = [...new Set(Object.keys(x).concat(Object.keys(y)))].sort((p, q) => (x[q] || 0) - (x[p] || 0));
        return `<h3>${title}</h3><table><thead><tr><th></th><th>${e(ctxR.label)}</th><th>${e(ctxR.prevLabel)}</th><th>Change</th></tr></thead><tbody>${keys.map((k) => line(e(k), x[k] || 0, y[k] || 0)).join('') || '<tr><td colspan="4">No jobs.</td></tr>'}</tbody></table>`;
      };
      return `<h3>${ctxR.monthly ? 'Monthly' : 'Weekly'} summary</h3><table><thead><tr><th></th><th>${e(ctxR.label)}</th><th>${e(ctxR.prevLabel)}</th><th>Change</th></tr></thead><tbody>` +
        line('New job', a['New job'], b['New job']) + line('Reloop', a.Reloop, b.Reloop) + line('House correction', a['House correction'], b['House correction']) + line('Studio mistake', a['Studio mistake'], b['Studio mistake']) + line('<b>Total jobs</b>', a.total, b.total) +
        line('House correction %', a.hc, b.hc, true) + line('Needed a fix', a.fr, b.fr, true) + line('Value', a.val, b.val, false, true) + line('Took longer than estimated', a.overp, b.overp, true) + line('Hours waiting on PM', a.wpm, b.wpm) + line('Hours waiting on the client', a.wcl, b.wcl) +
        (ctxR.monthly ? `<tr><td>Price target</td><td class="m">฿${n(ctxR.target)}</td><td class="m"></td><td class="m">${(a.val / ctxR.target * 100).toFixed(0)}% reached</td></tr>` : '') + `</tbody></table>` +
        cmp('By brand', (r) => [ctxR.brands[r[3]]]) + cmp('By team', (r) => [ctxR.teams[r[6]] || 'No team']) + cmp('By mistake type', (r) => (r[8] ? r[8].split(',').map((t) => t.charAt(0).toUpperCase() + t.slice(1)) : [])) + cmp('By person', (r) => [r[6]]);
    }

    function reportData() {
      const S = ctx.getState();
      const r = S.rep, list = periods(r.kind);
      const i = Math.max(0, list.findIndex((p) => p.from === r.from));
      const cur = list[i] || { from: ctx.TODAY, to: ctx.TODAY, label: 'Current' };
      const prev = list[i + 1] || { from: addDays(cur.from, -7), to: addDays(cur.from, -1), label: 'previous' };
      const rows = allRows().filter((x) => match(x, S.arch, true));
      const inP = (p) => rows.filter((x) => x[0] >= p.from && x[0] <= p.to);
      return { list, cur, prev, curRows: inP(cur), prevRows: inP(prev), ctx: { label: cur.label.replace(/ \(.*/, ''), prevLabel: prev.label.replace(/ \(.*/, ''), monthly: r.kind === 'month', target: SET.target, brands: A.brands.map((b) => b.name), teams: TEAM } };
    }

    const filterText = () => {
      const f = ctx.getState().arch;
      const parts = FDIMS.filter(([k]) => f[k]).map(([k, l]) => l + ': ' + f[k]);
      if (f.q) parts.unshift('Search: ' + f.q);
      if (f.fixed) parts.push('Had a fix');
      return parts.join(' · ') || 'No filters';
    };

    function exportReport() {
      const R = reportData();
      const dims = [['brand', 'Brand'], ['mtype', 'Mistake type'], ['team', 'Team'], ['shift', 'Shift'], ['person', 'Person'], ['family', 'Category family']];
      const rowsOut = R.curRows.concat(R.prevRows).map((r) => r.slice(0, 18).concat([D.team(r), D.family(r)]));
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Studio report · ${esc(R.cur.label)}</title><style>body{font:14px/1.5 system-ui,sans-serif;margin:32px;color:#1A1B1D;max-width:900px}h1{font-size:22px}h3{margin:22px 0 6px;font-size:15px}table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #ddd}th{font-weight:500;color:#5B5F65}.m{font-variant-numeric:tabular-nums;text-align:right}select{margin:0 8px 8px 0;padding:4px}p{color:#5B5F65}</style></head><body>` +
        `<h1>Studio report · ${esc(R.cur.label)}</h1><p>Compared with ${esc(R.prev.label)}. Fictional demo data. Filters when exported: ${esc(filterText())}.</p><div id="f"></div><div id="out"></div>` +
        `<script>const ROWS=${JSON.stringify(rowsOut)};const CTX=${JSON.stringify(R.ctx)};const CUR=${JSON.stringify(R.cur)};const DIMS=${JSON.stringify(dims)};` +
        `const reportBody=${reportBody.toString()};` +
        `const get={brand:r=>CTX.brands[r[3]],team:r=>r[18],shift:r=>r[9],person:r=>r[6],family:r=>r[19]};const F={};` +
        `function opts(k){if(k==='mtype')return [...new Set(ROWS.flatMap(r=>r[8]?r[8].split(','):[]))].sort();return [...new Set(ROWS.map(get[k]))].sort();}` +
        `document.getElementById('f').innerHTML=DIMS.map(([k,l])=>'<label>'+l+' <select data-k="'+k+'"><option value="">All</option>'+opts(k).map(o=>'<option>'+o+'</option>').join('')+'</select></label>').join('');` +
        `document.getElementById('f').addEventListener('change',e=>{F[e.target.dataset.k]=e.target.value;draw();});` +
        `function draw(){const rs=ROWS.filter(r=>Object.entries(F).every(([k,v])=>!v||(k==='mtype'?r[8].split(',').includes(v):get[k](r)===v)));` +
        `document.getElementById('out').innerHTML=reportBody(rs.filter(r=>r[0]>=CUR.from&&r[0]<=CUR.to),rs.filter(r=>!(r[0]>=CUR.from&&r[0]<=CUR.to)),CTX);}draw();<\/script></body></html>`;
      download(`Studio_report_${R.cur.from}.html`, html, 'text/html');
      ctx.toast('Report exported. It opens offline and keeps its own filters.');
    }

    function renderPanel() {
      const S = ctx.getState();
      const k = S.panel; let title = '', body = '';
      if (k === 'report') {
        const R = reportData();
        title = 'Weekly / monthly report';
        body = `<p class="meta2">Filters: ${esc(filterText())} · Report weeks: ${SET.weeks.join('-')}</p>` +
          `<div class="bar" style="padding:8px 0"><div class="seg" role="group" aria-label="Report"><button type="button" data-rk="week" aria-pressed="${S.rep.kind === 'week'}">Weekly</button><button type="button" data-rk="month" aria-pressed="${S.rep.kind === 'month'}">Monthly</button></div>` +
          `<label><span class="sr">Period</span><select class="field" id="rp">${R.list.map((p) => `<option value="${p.from}"${p.from === R.cur.from ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></label>` +
          `<button class="btn p s" type="button" id="rexport">Export report</button><button class="btn s" type="button" id="rprint">Print</button></div>` +
          `<div class="rep">${reportBody(R.curRows, R.prevRows, R.ctx)}</div>`;
      }
      if (k === 'data') {
        const all = allRows(), live = liveRows().length;
        const fromLbl = all.length ? fmtDay(all[all.length - 1][0]) : '–';
        const toLbl = all.length ? fmtDay(all[0][0]) : '–';
        title = 'Data';
        body = `<h3 class="h3">Current data</h3><div class="facts f2"><div><small>Sent jobs</small><b class="mono">${n0(all.length)}</b></div><div><small>From</small><b class="mono">${fromLbl}</b></div><div><small>To</small><b class="mono">${toLbl}</b></div><div><small>Sent from the board today</small><b class="mono">${live}</b></div><div><small>Imported</small><b class="mono">${n0(S.imported)}</b></div><div><small>Source</small><b>${ctx.API ? ((M.archiveImport || {}).replaced ? 'CSV import' : 'Studio history + imports') : 'Demo file'}</b></div></div>` +
          `<h3 class="h3 sp2">Import CSV</h3><p class="meta2">Use the same columns as Export CSV (download a template below). Excel: save the sheet as CSV first. Rows are matched by job number.</p>` +
          `<input type="file" id="imfile" accept=".csv,text/csv" class="field">` +
          `<div class="radios"><label><input type="radio" name="immode" value="add" checked> Add new rows and update changed ones</label><label><input type="radio" name="immode" value="replace"> Replace all data</label></div>` +
          `<div class="act" style="display:flex;gap:8px;margin-top:8px"><button class="btn p s" type="button" id="imgo">Import</button><button class="btn s" type="button" id="imtpl">Download CSV template</button></div>` +
          `<h3 class="h3 sp2">Import log</h3>${S.importLog.length ? `<ul class="hist">${S.importLog.map((l) => `<li><span class="mono">${hhmm(l.at)}</span><span>${esc(l.text)}</span></li>`).join('')}</ul>` : '<p class="empty">Nothing imported yet.</p>'}` +
          `<p class="meta2" style="margin-top:12px">${ctx.API ? 'Imports are saved on the server for everyone (QC and Manager can import). Reset demo removes them.' : 'Imported rows stay until you reload or press Reset demo.'}</p>`;
      }
      if (k === 'settings') {
        title = 'Settings';
        body = `<label class="check" style="margin:4px 0 12px"><input type="checkbox" id="st-autoassign"${SET.autoAssign ? ' checked' : ''}><span><b>Auto-assign new intake jobs to the top-scored operator</b><small>AI-flagged jobs stay in Pool until Lead reviews them.</small></span></label>` +
          `<div class="fld"><label for="st-target">Monthly price target (THB)</label><input class="field mono" id="st-target" type="number" min="0" step="10000" value="${SET.target}"></div>` +
          `<div class="fld"><label for="st-normal">A normal day (jobs), used by the Overview</label><input class="field mono" id="st-normal" type="number" min="1" value="${SET.normalDay}"></div>` +
          `<div class="fld"><label>Report month weeks <span>Weeks (Monday start) in each report month, January to December. ${SET.weeks.reduce((a, b) => a + b, 0)} in total now; a year has 52 or 53.</span></label><div class="wks">${SET.weeks.map((w, i) => `<label><small>${MONTHS[i]}</small><input class="field mono" type="number" min="3" max="6" data-wk="${i}" value="${w}"></label>`).join('')}</div></div>` +
          `<div class="fld"><label for="st-teams">Teams <span>One per line: name => Team A, or name => Team A, resigned</span></label><textarea class="note mono" id="st-teams" rows="10">${esc(SET.teams)}</textarea></div>` +
          `<div class="act" style="display:flex;gap:8px"><button class="btn p" type="button" id="stsave">Save settings</button><button class="btn" type="button" id="stdefault">Back to defaults</button></div>`;
      }
      ctx.drawerRoot.innerHTML = `<div class="scrim" data-act="pclose"></div><aside class="drawer${k === 'report' ? ' wide' : ''}" role="dialog" aria-labelledby="dTitle"><header><div class="hrow"><span class="mono">Archive</span><button class="x" type="button" data-act="pclose" aria-label="Close">${ico('x', 18)}</button></div><h2 id="dTitle" tabindex="-1">${title}</h2></header><div class="pbody">${body}</div></aside>`;
    }

    function openPanel(k) {
      const S = ctx.getState();
      S.panel = k;
      if (k === 'report' && !S.rep.from) {
        const list = periods('week');
        S.rep.from = (list[1] || list[0] || { from: ctx.TODAY }).from;
      }
      renderPanel();
      const t = ctx.drawerRoot.querySelector('#dTitle');
      if (t) t.focus();
    }

    function bindArchiveEvents() {
      ctx.drawerRoot.addEventListener('click', (e) => {
        const S = ctx.getState();
        if (!S.panel) return;
        const t = e.target;
        if (t.closest('[data-act="pclose"]')) { S.panel = null; ctx.drawerRoot.innerHTML = ''; return; }
        const rk = t.closest('[data-rk]');
        if (rk) {
          S.rep.kind = rk.dataset.rk;
          const ps = periods(S.rep.kind);
          S.rep.from = (ps.find((p) => p.to < ctx.TODAY) || ps[0] || { from: ctx.TODAY }).from;
          renderPanel(); return;
        }
        if (t.closest('#rexport')) return exportReport();
        if (t.closest('#rprint')) { document.body.classList.add('printing'); window.print(); setTimeout(() => document.body.classList.remove('printing'), 300); return; }
        if (t.closest('#imtpl')) return download('Studio_archive_template.csv', toCSV(allRows().slice(0, 5)), 'text/csv');
        if (t.closest('#imgo')) {
          const file = ctx.drawerRoot.querySelector('#imfile').files[0], mode = (ctx.drawerRoot.querySelector('[name="immode"]:checked') || {}).value;
          if (!file) { ctx.toast('Choose a CSV file first.'); return; }
          file.text().then((text) => {
            const rows = parseCSV(text), head = rows.shift() || [], ix = (h) => head.findIndex((x) => x.trim().toLowerCase() === h.toLowerCase());
            const need = ['Sent', 'Job no', 'Product', 'Brand', 'Category', 'Operator'], miss = need.filter((h) => ix(h) < 0);
            if (miss.length) { S.importLog.unshift({ at: ctx.NOW.toISOString(), text: `${file.name}: not imported, missing columns ${miss.join(', ')}` }); renderPanel(); return; }
            const bix = Object.fromEntries(A.brands.map((b, i) => [b.name.toLowerCase(), i])); let bad = 0;
            const parsed = rows.map((r) => {
              const g = (h) => (ix(h) >= 0 ? r[ix(h)] : '').trim(); const b = bix[g('Brand').toLowerCase()];
              if (!/^\d{4}-\d\d-\d\d$/.test(g('Sent')) || b === undefined || !g('Job no')) { bad++; return null; }
              return [g('Sent'), g('Job no'), g('Product'), b, g('Category'), g('Print') || 'Offset', g('Operator'), +g('Fix rounds') || 0, g('Fix types').toLowerCase(), g('Shift') || 'Day', g('Program') || 'Illustrator', +g('Price THB') || 0, g('Checked by') || g('Operator'), +g('Estimate min') || 30, +g('Time min') || +g('Estimate min') || 30, +g('Waited on PM min') || 0, +g('Waited on client min') || 0, Math.max(0, LEADW.indexOf(g('Due')))];
            }).filter(Boolean);
            if (ctx.API) {
              ctx.API.req('POST', '/api/archive/import', { mode, fileName: file.name, rows: parsed, skipped: bad })
                .then((r) => ctx.reload().then(() => { ctx.toast(`Imported ${r.added + r.updated} row${r.added + r.updated === 1 ? '' : 's'} for everyone`); ctx.render(); }))
                .catch((e2) => ctx.toast('<b>Not imported.</b> ' + esc(e2.message)));
              return;
            }
            let added = 0, updated = 0;
            if (mode === 'replace') { S.dataRows = parsed.sort((x, y) => y[0].localeCompare(x[0])); added = parsed.length; S.imported = 0; }
            else {
              const byNo = new Map(S.dataRows.map((r, i) => [r[1], i]));
              const copy = S.dataRows.slice();
              parsed.forEach((r) => { if (byNo.has(r[1])) { copy[byNo.get(r[1])] = r; updated++; } else { copy.push(r); added++; } });
              S.dataRows = copy.sort((x, y) => y[0].localeCompare(x[0]));
            }
            S.imported += added;
            S.importLog.unshift({ at: ctx.NOW.toISOString(), added, text: `${file.name}: ${added} added, ${updated} updated${bad ? `, ${bad} rows skipped (bad date or unknown brand)` : ''}${mode === 'replace' ? ', replaced all data' : ''}` });
            ctx.toast(`Imported ${added + updated} row${added + updated === 1 ? '' : 's'}`); renderPanel();
            if (location.hash === '#archive' || location.hash === '#insights') renderArchive();
          });
          return;
        }
        if (t.closest('#stsave') || t.closest('#stdefault')) {
          if (t.closest('#stdefault')) SET = Object.assign({}, SET_DEFAULT);
          else {
            const weeks = [...ctx.drawerRoot.querySelectorAll('[data-wk]')].map((x) => +x.value);
            const tot = weeks.reduce((a, b) => a + b, 0);
            if (tot < 52 || tot > 53) { ctx.toast(`Report months add up to ${tot} weeks. A year has 52 or 53.`); return; }
            SET = {
              target: +ctx.drawerRoot.querySelector('#st-target').value || 0,
              normalDay: +ctx.drawerRoot.querySelector('#st-normal').value || 74,
              weeks,
              teams: ctx.drawerRoot.querySelector('#st-teams').value,
              autoAssign: !!(ctx.drawerRoot.querySelector('#st-autoassign') || {}).checked,
            };
          }
          if (ctx.API) {
            const isDefault = !!t.closest('#stdefault');
            return ctx.sv(ctx.API.req('PUT', '/api/settings', { settings: isDefault ? null : SET }), isDefault ? 'Settings back to defaults for everyone' : 'Settings saved for everyone');
          }
          try { localStorage.setItem('spm-settings', JSON.stringify(SET)); } catch (err) {}
          TEAM = teamMap(); ctx.syncNormalDay(SET.normalDay); ctx.toast('Settings saved'); renderPanel();
          if (location.hash === '#archive' || location.hash === '#insights') renderArchive();
        }
      });

      ctx.drawerRoot.addEventListener('change', (e) => {
        const S = ctx.getState();
        if (S.panel === 'report' && e.target.id === 'rp') { S.rep.from = e.target.value; renderPanel(); }
      });

      ctx.view.addEventListener('input', (e) => {
        if (e.target.id === 'aq') { const S = ctx.getState(); S.arch.q = e.target.value; S.arch.shown = 50; renderArchive(); }
      });

      ctx.view.addEventListener('change', (e) => {
        const k = e.target.dataset && e.target.dataset.af;
        if (k && (location.hash === '#archive' || location.hash === '#insights')) { const S = ctx.getState(); S.arch[k] = e.target.value; S.arch.shown = 50; renderArchive(); }
      });

      ctx.view.addEventListener('click', (e) => {
        if (location.hash !== '#archive' && location.hash !== '#insights') return;
        const S = ctx.getState();
        const t = e.target;
        const tb = t.closest('[data-atab]'); if (tb) { S.arch.tab = tb.dataset.atab; S.arch.shown = 50; renderArchive(); const el = ctx.view.querySelector(`[data-atab="${tb.dataset.atab}"]`); if (el) el.focus(); return; }
        const sf = t.closest('[data-setf]'); if (sf) { S.arch[sf.dataset.setf] = sf.dataset.v; renderArchive(); return; }
        const pb = t.closest('[data-panel]'); if (pb) return openPanel(pb.dataset.panel);
        const aj = t.closest('[data-archjob]'); if (aj) { const row = allRows().find((r) => r[1] === aj.dataset.archjob); if (row) { S.modal = { kind: 'archjob', row }; ctx.renderModal(); const dt = ctx.drawerRoot.querySelector('#dTitle'); if (dt) dt.focus(); } return; }
        if (t.closest('#csv')) { const rows = archRows(); download(`Studio_archive_${ctx.TODAY}.csv`, toCSV(rows), 'text/csv'); ctx.toast(`Exported ${n0(rows.length)} rows`); return; }
        if (t.closest('#amorebtn')) { S.arch.more = !S.arch.more; renderArchive(); const b = ctx.view.querySelector('#amorebtn'); if (b) b.focus(); return; }
        if (t.closest('#af')) { S.arch.fixed = !S.arch.fixed; S.arch.shown = 50; renderArchive(); return; }
        if (t.closest('#aclear')) { const keep = { tab: S.arch.tab, more: false }; S.arch = Object.assign(ARCH0(), keep); renderArchive(); const q = ctx.view.querySelector('#aq'); if (q) q.focus(); return; }
        if (t.closest('#amore')) { S.arch.shown += 50; renderArchive(); }
      });

      document.addEventListener('click', (e) => {
        if (location.hash !== '#archive' && location.hash !== '#insights') return;
        const S = ctx.getState();
        if (S.arch.more && !e.target.closest('.fpop-wrap')) { S.arch.more = false; renderArchive(); }
      });
      document.addEventListener('keydown', (e) => {
        if (location.hash !== '#archive' && location.hash !== '#insights') return;
        const S = ctx.getState();
        if (e.key === 'Escape' && S.arch.more) { S.arch.more = false; renderArchive(); const b = ctx.view.querySelector('#amorebtn'); if (b) b.focus(); }
      });
    }

    return {
      ARCH0, SET_DEFAULT, D, getSettings, setSettings, teamMap,
      allRows, liveRows, archRows, renderPastJobs, renderInsights, renderArchive, renderPanel, openPanel, bindArchiveEvents,
    };
  }

  root.SPMArchive = { createArchive };
}(typeof globalThis !== 'undefined' ? globalThis : this));

/* Pure QC Quality Analytics aggregator (Slice 30).
   Zero-build UMD: attaches window.QCAnalytics in the browser and exports via module.exports in Node/Vitest.
   Evaluates all 4 QC checks (File Freshness, PDF Text, Spec Checks, Visual Compare) across jobs. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QCAnalytics = factory();
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CHECK_KEYS = ['files', 'pdf', 'spec', 'visual'];
  var CHECK_META = {
    files: { key: 'files', label: 'File Freshness', short: 'Files' },
    pdf: { key: 'pdf', label: 'PDF Text', short: 'PDF text' },
    spec: { key: 'spec', label: 'Spec Checks', short: 'Specs' },
    visual: { key: 'visual', label: 'Visual Compare', short: 'Visual' },
  };

  function dayOfBkk(iso) {
    if (!iso) return '';
    var ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    return new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);
  }

  function pctNum(part, total) {
    return total > 0 ? Number(((part / total) * 100).toFixed(1)) : null;
  }

  function emptyBucket(key) {
    var m = CHECK_META[key] || { key: key, label: key, short: key };
    return {
      key: m.key,
      label: m.label,
      short: m.short,
      total: 0,
      pass: 0,
      warn: 0,
      fail: 0,
      passRate: null,
      warnRate: null,
      failRate: null,
    };
  }

  function finalizeBucket(b) {
    b.passRate = pctNum(b.pass, b.total);
    b.warnRate = pctNum(b.warn, b.total);
    b.failRate = pctNum(b.fail, b.total);
    return b;
  }

  function evalFileFreshness(j) {
    var cf = j && j.checkFiles;
    if (!cf) return null;
    var verifies = Array.isArray(cf.verifies) ? cf.verifies : [];
    var last = verifies.length ? verifies[verifies.length - 1] : null;
    if (!last) return { status: 'warn', detail: 'Files sent, not yet verified', at: cf.recordedAt || '' };
    if (last.ok) return { status: 'pass', detail: last.detail || 'Files verified', at: last.at || cf.recordedAt || '' };
    return { status: 'fail', detail: last.detail || 'Files changed after Send to Check', at: last.at || cf.recordedAt || '' };
  }

  function evalPdfText(j) {
    var list = j && Array.isArray(j.pdfChecks) ? j.pdfChecks : [];
    if (!list.length) return null;
    var last = list[list.length - 1];
    if (last.noLiveText) {
      return { status: 'warn', detail: last.message || 'Outlined text — text check skipped', at: last.at || '' };
    }
    var s = last.summary || { total: 0, found: 0, differs: 0, missing: 0 };
    var issues = (s.differs || 0) + (s.missing || 0);
    if (issues === 0) {
      return { status: 'pass', detail: 'All ' + (s.total || 0) + ' keys found', at: last.at || '' };
    }
    var parts = [];
    if (s.differs) parts.push(s.differs + ' differs');
    if (s.missing) parts.push(s.missing + ' missing');
    return { status: 'fail', detail: parts.join(', '), at: last.at || '' };
  }

  function evalSpecCheck(j) {
    var list = j && Array.isArray(j.specChecks) ? j.specChecks : [];
    if (!list.length) return null;
    var last = list[list.length - 1];
    if (last.noJobSheet) return null;
    var s = last.summary || { pass: 0, warn: 0, fail: 0 };
    if ((s.fail || 0) > 0) {
      return {
        status: 'fail',
        detail: s.fail + ' fail' + (s.warn ? ', ' + s.warn + ' warn' : ''),
        at: last.at || '',
        check: last,
      };
    }
    if ((s.warn || 0) > 0) {
      return {
        status: 'warn',
        detail: s.warn + ' warn',
        at: last.at || '',
        check: last,
      };
    }
    return {
      status: 'pass',
      detail: 'All ' + (s.pass || 0) + ' specs pass',
      at: last.at || '',
      check: last,
    };
  }

  function evalVisualCompare(j) {
    var list = j && Array.isArray(j.visualCompares) ? j.visualCompares : [];
    if (!list.length) return null;
    var last = list[list.length - 1];
    var s = last.summary || { total: 0, expected: 0, unexpected: 0, pending: 0 };
    if ((s.unexpected || 0) > 0) {
      return { status: 'fail', detail: s.unexpected + ' unexpected region' + (s.unexpected === 1 ? '' : 's'), at: last.at || '' };
    }
    if (!last.identical && (s.pending || 0) > 0) {
      return { status: 'warn', detail: s.pending + ' pending review', at: last.at || '' };
    }
    return {
      status: 'pass',
      detail: last.identical ? 'No visual changes' : (s.expected || 0) + ' expected change' + (s.expected === 1 ? '' : 's'),
      at: last.at || '',
    };
  }

  function evaluateJobChecks(j) {
    return {
      files: evalFileFreshness(j),
      pdf: evalPdfText(j),
      spec: evalSpecCheck(j),
      visual: evalVisualCompare(j),
    };
  }

  function matchesFilters(j, f) {
    if (!f) return true;
    var q = String(f.q || '').trim().toLowerCase();
    var brandName = (j.brand && j.brand.name) || '';
    var brandId = (j.brand && j.brand.id) || '';
    var opName = (j.assignee && j.assignee.name) || '';
    if (q) {
      var hay = ((j.jobNumber || '') + ' ' + (j.jobName || '') + ' ' + brandName + ' ' + opName + ' ' + (j.category || '')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (f.brand && brandName !== f.brand && brandId !== f.brand) return false;
    if (f.person && opName !== f.person) return false;
    if (f.cat && j.category !== f.cat) return false;
    if (f.prog && (j.program || 'Illustrator') !== f.prog) return false;
    if (f.print && (j.printType || 'Offset') !== f.print) return false;
    if (f.fixed) {
      var hasFix = (j.qcCycle || 0) > 0 || (Array.isArray(j.qcHistory) && j.qcHistory.some(function (h) { return h.result === 'fix'; }));
      if (!hasFix) return false;
    }
    if (f.from || f.to || f.month) {
      var d = dayOfBkk(j.sentAt || j.updatedAt || j.createdAt);
      if (f.from && d && d < f.from) return false;
      if (f.to && d && d > f.to) return false;
      if (f.month && d && !d.startsWith(f.month)) return false;
    }
    return true;
  }

  function makeGroup(extra) {
    var checks = {};
    CHECK_KEYS.forEach(function (k) { checks[k] = emptyBucket(k); });
    return Object.assign({
      jobs: 0,
      checkedJobs: 0,
      totalChecks: 0,
      pass: 0,
      warn: 0,
      fail: 0,
      passRate: null,
      checks: checks,
    }, extra);
  }

  function recordIntoGroup(g, ev) {
    var any = false;
    CHECK_KEYS.forEach(function (k) {
      var r = ev[k];
      if (!r) return;
      any = true;
      g.totalChecks++;
      g[r.status]++;
      g.checks[k].total++;
      g.checks[k][r.status]++;
    });
    g.jobs++;
    if (any) g.checkedJobs++;
  }

  function finalizeGroup(g) {
    g.passRate = pctNum(g.pass, g.totalChecks);
    CHECK_KEYS.forEach(function (k) { finalizeBucket(g.checks[k]); });
    return g;
  }

  function computeQcAnalytics(jobs, filters) {
    var list = Array.isArray(jobs) ? jobs.filter(function (j) {
      return j && j.status !== 'CANCELLED' && matchesFilters(j, filters);
    }) : [];

    var checks = {};
    CHECK_KEYS.forEach(function (k) { checks[k] = emptyBucket(k); });
    var overall = { totalChecks: 0, pass: 0, warn: 0, fail: 0, passRate: null, warnRate: null, failRate: null };

    var brandMap = new Map();
    var opMap = new Map();
    var specFailMap = new Map();
    var recentIssues = [];
    var checkedJobs = 0;

    list.forEach(function (j) {
      var ev = evaluateJobChecks(j);
      var hasAny = CHECK_KEYS.some(function (k) { return !!ev[k]; });

      var bId = (j.brand && j.brand.id) || 'unknown';
      var bName = (j.brand && j.brand.name) || 'Unknown';
      var bTag = (j.brand && typeof j.brand.tag === 'number') ? j.brand.tag : 0;
      if (!brandMap.has(bId)) brandMap.set(bId, makeGroup({ brandId: bId, brandName: bName, brandTag: bTag }));
      recordIntoGroup(brandMap.get(bId), ev);

      var op = (j.assignee && j.assignee.name) || 'Unassigned';
      if (!opMap.has(op)) opMap.set(op, makeGroup({ operator: op }));
      recordIntoGroup(opMap.get(op), ev);

      if (!hasAny) return;
      checkedJobs++;

      var issueParts = [];
      var latestAt = '';
      var hasFail = false;
      var hasWarn = false;

      CHECK_KEYS.forEach(function (k) {
        var r = ev[k];
        if (!r) return;
        checks[k].total++;
        checks[k][r.status]++;
        overall.totalChecks++;
        overall[r.status]++;
        if (r.at && r.at > latestAt) latestAt = r.at;
        if (r.status === 'fail') {
          hasFail = true;
          issueParts.push(CHECK_META[k].short + ': ' + r.detail);
        } else if (r.status === 'warn') {
          hasWarn = true;
          issueParts.push(CHECK_META[k].short + ': ' + r.detail);
        }
      });

      if (ev.spec && ev.spec.check && Array.isArray(ev.spec.check.rows)) {
        ev.spec.check.rows.forEach(function (row) {
          if (!row || (row.status !== 'fail' && row.status !== 'warn')) return;
          var key = row.id || row.label || 'unknown';
          var entry = specFailMap.get(key);
          if (!entry) {
            entry = {
              id: key,
              label: row.label || key,
              fail: 0,
              warn: 0,
              total: 0,
              brandsSet: new Set(),
              sampleDetail: row.detail || '',
            };
            specFailMap.set(key, entry);
          }
          if (row.status === 'fail') entry.fail++;
          else entry.warn++;
          entry.total++;
          entry.brandsSet.add(bName);
          if (row.status === 'fail' && row.detail) entry.sampleDetail = row.detail;
        });
      }

      if (hasFail || hasWarn) {
        recentIssues.push({
          id: j.id,
          jobNumber: j.jobNumber,
          jobName: j.jobName,
          brandId: bId,
          brandName: bName,
          brandTag: bTag,
          operator: op,
          status: j.status,
          severity: hasFail ? 'fail' : 'warn',
          at: latestAt || j.sentAt || j.updatedAt || j.createdAt || '',
          checks: {
            files: ev.files ? ev.files.status : null,
            pdf: ev.pdf ? ev.pdf.status : null,
            spec: ev.spec ? ev.spec.status : null,
            visual: ev.visual ? ev.visual.status : null,
          },
          issueSummary: issueParts.join(' · '),
        });
      }
    });

    CHECK_KEYS.forEach(function (k) { finalizeBucket(checks[k]); });
    overall.passRate = pctNum(overall.pass, overall.totalChecks);
    overall.warnRate = pctNum(overall.warn, overall.totalChecks);
    overall.failRate = pctNum(overall.fail, overall.totalChecks);

    var byBrand = Array.from(brandMap.values())
      .map(finalizeGroup)
      .filter(function (g) { return g.checkedJobs > 0; })
      .sort(function (a, b) { return b.checkedJobs - a.checkedJobs || b.fail - a.fail || a.brandName.localeCompare(b.brandName); });

    var byOperator = Array.from(opMap.values())
      .map(finalizeGroup)
      .filter(function (g) { return g.checkedJobs > 0; })
      .sort(function (a, b) { return b.checkedJobs - a.checkedJobs || b.fail - a.fail || a.operator.localeCompare(b.operator); });

    var topSpecFailures = Array.from(specFailMap.values())
      .map(function (e) {
        return {
          id: e.id,
          label: e.label,
          fail: e.fail,
          warn: e.warn,
          total: e.total,
          brands: Array.from(e.brandsSet).sort(),
          sampleDetail: e.sampleDetail,
        };
      })
      .sort(function (a, b) { return b.fail - a.fail || b.warn - a.warn || a.label.localeCompare(b.label); });

    recentIssues.sort(function (a, b) {
      if (a.severity !== b.severity) return a.severity === 'fail' ? -1 : 1;
      return String(b.at).localeCompare(String(a.at));
    });

    return {
      totalJobs: list.length,
      checkedJobs: checkedJobs,
      checks: checks,
      overall: overall,
      byBrand: byBrand,
      byOperator: byOperator,
      topSpecFailures: topSpecFailures,
      recentIssues: recentIssues.slice(0, 15),
    };
  }

  return {
    CHECK_KEYS: CHECK_KEYS,
    CHECK_META: CHECK_META,
    dayOfBkk: dayOfBkk,
    evaluateJobChecks: evaluateJobChecks,
    computeQcAnalytics: computeQcAnalytics,
  };
}));

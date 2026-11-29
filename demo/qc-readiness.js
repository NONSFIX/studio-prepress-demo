/* Pure QC readiness summary & drawer disclosure defaults (shared by demo/app.js and unit tests). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.QCReadiness = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  function evalFiles(j) {
    const cf = j && j.checkFiles;
    if (!cf) {
      return {
        key: 'files',
        title: 'Files',
        state: 'muted',
        icon: '○',
        label: 'Pending',
        detail: 'Not sent to check yet',
        openByDefault: false,
      };
    }
    const verifies = Array.isArray(cf.verifies) ? cf.verifies : [];
    const lastVer = verifies.length ? verifies[verifies.length - 1] : null;
    if (lastVer && !lastVer.ok) {
      return {
        key: 'files',
        title: 'Files',
        state: 'bad',
        icon: '✕',
        label: 'Changed',
        detail: lastVer.detail || 'File changed after Send to Check',
        openByDefault: true,
      };
    }
    if (lastVer && lastVer.ok) {
      return {
        key: 'files',
        title: 'Files',
        state: 'ok',
        icon: '✓',
        label: 'Verified',
        detail: '2 files match Send to Check',
        openByDefault: false,
      };
    }
    if (j.status === 'QC_PENDING') {
      return {
        key: 'files',
        title: 'Files',
        state: 'wait',
        icon: '⚠',
        label: 'Needs verify',
        detail: '2 files sent, not yet verified by QC',
        openByDefault: true,
      };
    }
    return {
      key: 'files',
      title: 'Files',
      state: 'muted',
      icon: '○',
      label: 'Sent',
      detail: '2 files recorded',
      openByDefault: false,
    };
  }

  function evalPdf(j) {
    const checks = (j && Array.isArray(j.pdfChecks)) ? j.pdfChecks : [];
    const last = checks.length ? checks[checks.length - 1] : null;
    const hasPacks = !!(j && Array.isArray(j.artworkTexts) && j.artworkTexts.length);
    if (!last) {
      return {
        key: 'pdf',
        title: 'PDF text',
        state: 'muted',
        icon: '○',
        label: hasPacks ? 'Pending' : 'No text',
        detail: hasPacks ? 'PDF text not checked yet' : 'No artwork text pack attached',
        openByDefault: false,
      };
    }
    if (last.noLiveText) {
      return {
        key: 'pdf',
        title: 'PDF text',
        state: 'wait',
        icon: '⚠',
        label: 'Outlined',
        detail: last.message || 'Text is outlined in this PDF',
        openByDefault: true,
      };
    }
    const s = last.summary || { total: 0, found: 0, differs: 0, missing: 0 };
    if (s.differs > 0 || s.missing > 0) {
      const label = (s.differs > 0 && s.missing > 0)
        ? `${s.differs + s.missing} issues`
        : s.differs > 0
          ? `${s.differs} diff`
          : `${s.missing} miss`;
      return {
        key: 'pdf',
        title: 'PDF text',
        state: 'bad',
        icon: '✕',
        label,
        detail: `${s.found}/${s.total} found, ${s.differs} differs, ${s.missing} missing`,
        openByDefault: true,
      };
    }
    return {
      key: 'pdf',
      title: 'PDF text',
      state: 'ok',
      icon: '✓',
      label: `Pass (${s.total})`,
      detail: `All ${s.total} keys found`,
      openByDefault: false,
    };
  }

  function evalSpec(j) {
    const checks = (j && Array.isArray(j.specChecks)) ? j.specChecks : [];
    const last = checks.length ? checks[checks.length - 1] : null;
    if (!last) {
      if (!j || !j.jobSheet) {
        return {
          key: 'spec',
          title: 'Specs',
          state: 'muted',
          icon: '○',
          label: 'No XML',
          detail: 'No job XML attached',
          openByDefault: false,
        };
      }
      return {
        key: 'spec',
        title: 'Specs',
        state: 'muted',
        icon: '○',
        label: 'Pending',
        detail: 'Specs not checked yet',
        openByDefault: false,
      };
    }
    if (last.noJobSheet) {
      return {
        key: 'spec',
        title: 'Specs',
        state: 'muted',
        icon: '○',
        label: 'No XML',
        detail: last.message || 'No job XML for this job',
        openByDefault: false,
      };
    }
    const s = last.summary || { pass: 0, warn: 0, fail: 0 };
    if (s.fail > 0) {
      return {
        key: 'spec',
        title: 'Specs',
        state: 'bad',
        icon: '✕',
        label: `${s.fail} fail`,
        detail: `${s.fail} fail · ${s.warn} warn · ${s.pass} pass`,
        openByDefault: true,
      };
    }
    if (s.warn > 0) {
      return {
        key: 'spec',
        title: 'Specs',
        state: 'wait',
        icon: '⚠',
        label: `${s.warn} warn`,
        detail: `${s.pass} pass · ${s.warn} warn`,
        openByDefault: true,
      };
    }
    return {
      key: 'spec',
      title: 'Specs',
      state: 'ok',
      icon: '✓',
      label: `Pass (${s.pass})`,
      detail: `All ${s.pass} spec checks pass`,
      openByDefault: false,
    };
  }

  function evalVisual(j) {
    const comps = (j && Array.isArray(j.visualCompares)) ? j.visualCompares : [];
    const last = comps.length ? comps[comps.length - 1] : null;
    if (!last) {
      return {
        key: 'visual',
        title: 'Visual',
        state: 'muted',
        icon: '○',
        label: 'Pending',
        detail: j && j.referencePdf ? `Reference PDF: ${j.referencePdf.fileName}` : 'Not visually compared yet',
        openByDefault: false,
      };
    }
    if (last.identical) {
      return {
        key: 'visual',
        title: 'Visual',
        state: 'ok',
        icon: '✓',
        label: 'Identical',
        detail: 'No visual changes',
        openByDefault: false,
      };
    }
    const s = last.summary || { total: 0, expected: 0, unexpected: 0, pending: 0 };
    if (s.unexpected > 0) {
      return {
        key: 'visual',
        title: 'Visual',
        state: 'bad',
        icon: '✕',
        label: `${s.unexpected} unexp`,
        detail: `${s.unexpected} unexpected · ${s.expected} expected`,
        openByDefault: true,
      };
    }
    if (s.pending > 0) {
      return {
        key: 'visual',
        title: 'Visual',
        state: 'wait',
        icon: '⚠',
        label: `${s.pending} open`,
        detail: `${s.pending} region${s.pending === 1 ? '' : 's'} still unreviewed`,
        openByDefault: true,
      };
    }
    return {
      key: 'visual',
      title: 'Visual',
      state: 'ok',
      icon: '✓',
      label: `Pass (${s.expected})`,
      detail: `${s.expected} expected change${s.expected === 1 ? '' : 's'}`,
      openByDefault: false,
    };
  }

  function computeQcReadiness(j) {
    const items = [evalFiles(j), evalPdf(j), evalSpec(j), evalVisual(j)];
    const byKey = {};
    let bad = 0, wait = 0, ok = 0, muted = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      byKey[it.key] = it;
      if (it.state === 'bad') bad++;
      else if (it.state === 'wait') wait++;
      else if (it.state === 'ok') ok++;
      else muted++;
    }
    let overall;
    if (bad > 0) overall = { state: 'bad', label: `${bad} issue${bad === 1 ? '' : 's'}` };
    else if (wait > 0) overall = { state: 'wait', label: `${wait} warning${wait === 1 ? '' : 's'}` };
    else if (ok > 0 && muted === 0) overall = { state: 'ok', label: 'All clear' };
    else if (ok > 0) overall = { state: 'ok', label: `${ok}/4 clear` };
    else overall = { state: 'muted', label: 'Not started' };

    const hasQcData = !!(
      j && (
        j.checkFiles ||
        (j.pdfChecks && j.pdfChecks.length) ||
        (j.specChecks && j.specChecks.length) ||
        (j.visualCompares && j.visualCompares.length) ||
        j.referencePdf
      )
    );
    const showStrip = !!(j && (j.status !== 'POOL' || hasQcData));
    return { showStrip, overall, items, byKey };
  }

  function defaultSectionOpen(j, key, ctx) {
    const c = ctx || {};
    if (key === 'artwork') return !!c.artEditOpen;
    if (key === 'jobfiles') return !!c.hasChangedFile;
    if (key === 'hist') return false;
    const r = c.readiness || computeQcReadiness(j);
    const item = r.byKey[key];
    if (key === 'files') return !!c.verOpen || !!(item && item.openByDefault);
    return !!(item && item.openByDefault);
  }

  return { computeQcReadiness, defaultSectionOpen };
});

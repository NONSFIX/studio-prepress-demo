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
    // outlined PDF checked on the .ai's live text (slice 46): say so; visual compare stays the main check
    const fromAi = last.textFrom && last.textFrom.source === 'ai';
    const aiNote = fromAi ? ` · PDF outlined: checked on the .ai's live text (${last.textFrom.fileName}); visual compare is the main check` : '';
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
        label: fromAi ? `${label} (.ai text)` : label,
        detail: `${s.found}/${s.total} found, ${s.differs} differs, ${s.missing} missing${aiNote}`,
        openByDefault: true,
      };
    }
    return {
      key: 'pdf',
      title: 'PDF text',
      state: 'ok',
      icon: '✓',
      label: fromAi ? `Pass (${s.total}, .ai text)` : `Pass (${s.total})`,
      detail: `All ${s.total} keys found${aiNote}`,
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

  function evalCodeCheck(j) {
    const ccr = j && j.folderScan && j.folderScan.codeCheck;
    if (!ccr) return null;
    const xmlBarcodes = (j && j.jobSheet && Array.isArray(j.jobSheet.barcodes))
      ? j.jobSheet.barcodes.map((b) => String((b && b.number) || '').replace(/\s+/g, '')).filter(Boolean)
      : [];
    if (ccr.kind === 'skipped') {
      if (xmlBarcodes.length) {
        return {
          key: 'codechk',
          title: 'Code check',
          state: 'bad',
          icon: '✕',
          label: 'Skipped',
          detail: `Skipped${ccr.skippedBy ? ' by ' + ccr.skippedBy : ''}, but job XML expects ${xmlBarcodes.length} barcode${xmlBarcodes.length === 1 ? '' : 's'}`,
          openByDefault: true,
        };
      }
      return {
        key: 'codechk',
        title: 'Code check',
        state: 'muted',
        icon: '○',
        label: 'Skipped',
        detail: `Skipped${ccr.skippedBy ? ' by ' + ccr.skippedBy : ''} (no barcodes in job XML)`,
        openByDefault: false,
      };
    }
    const seen = new Set((ccr.codes || []).map((c) => String(c.value || '').replace(/\s+/g, '')).filter(Boolean));
    const missingXml = xmlBarcodes.filter((n) => !seen.has(n));
    if (ccr.status === 'fail' || missingXml.length || (ccr.notFoundCount || 0) > 0) {
      return {
        key: 'codechk',
        title: 'Code check',
        state: 'bad',
        icon: '✕',
        label: missingXml.length ? `${missingXml.length} miss` : 'Fail',
        detail: missingXml.length ? `XML barcode not in report: ${missingXml.join(', ')}` : `${ccr.fileName} reported failures`,
        openByDefault: true,
      };
    }
    if (ccr.status === 'warn') {
      const wCount = (ccr.codes || []).reduce((n, c) => n + (c.checks || []).filter((m) => m.status === 'warn').length, 0);
      return {
        key: 'codechk',
        title: 'Code check',
        state: 'wait',
        icon: '⚠',
        label: wCount ? `${wCount} warn` : 'Warn',
        detail: `${ccr.fileName} · ${wCount || 1} barcode warning${wCount === 1 ? '' : 's'}`,
        openByDefault: true,
      };
    }
    const cnt = (ccr.codes || []).length || ccr.foundCount || 0;
    return {
      key: 'codechk',
      title: 'Code check',
      state: 'ok',
      icon: '✓',
      label: cnt ? `Pass (${cnt})` : 'Pass',
      detail: `${ccr.fileName} passed`,
      openByDefault: false,
    };
  }

  function evalPreflight(j) {
    const pfr = j && j.folderScan && j.folderScan.preflight;
    if (!pfr) return null;
    const s = pfr.summary || { errors: 0, warnings: 0, fixes: 0 };
    if (pfr.status === 'fail' || s.errors > 0) {
      return {
        key: 'preflight',
        title: 'Preflight',
        state: 'bad',
        icon: '✕',
        label: `${s.errors || 1} err`,
        detail: `${pfr.fileName}${pfr.profile ? ' (' + pfr.profile + ')' : ''}: ${s.errors} error${s.errors === 1 ? '' : 's'}, ${s.warnings} warn`,
        openByDefault: true,
      };
    }
    if (pfr.status === 'warn' || s.warnings > 0) {
      return {
        key: 'preflight',
        title: 'Preflight',
        state: 'wait',
        icon: '⚠',
        label: `${s.warnings || 1} warn`,
        detail: `${pfr.fileName}${pfr.profile ? ' (' + pfr.profile + ')' : ''}: ${s.warnings} warning${s.warnings === 1 ? '' : 's'}`,
        openByDefault: true,
      };
    }
    return {
      key: 'preflight',
      title: 'Preflight',
      state: 'ok',
      icon: '✓',
      label: 'Pass',
      detail: `${pfr.fileName}${pfr.profile ? ' (' + pfr.profile + ')' : ''} passed`,
      openByDefault: false,
    };
  }

  function evalQcChecklist(j) {
    const qcc = j && j.folderScan && j.folderScan.qcChecklist;
    if (!qcc || qcc.status === 'blank') return null;
    const stages = Array.isArray(qcc.stages) ? qcc.stages : [];
    const signedRoles = stages.filter((s) => s.signed).map((s) => s.role);
    const ao = stages[0];
    if (qcc.status === 'fail') {
      return {
        key: 'checklist',
        title: 'Checklist',
        state: 'bad',
        icon: '✕',
        label: qcc.jobNumberMatch === false ? 'Wrong job' : 'Incomplete',
        detail: (qcc.reasons && qcc.reasons.join(' ')) || `${qcc.fileName} failed verification`,
        openByDefault: true,
      };
    }
    if (qcc.status === 'warn') {
      return {
        key: 'checklist',
        title: 'Checklist',
        state: 'wait',
        icon: '⚠',
        label: ao ? `${ao.checked}/${ao.total}` : 'Incomplete',
        detail: (qcc.reasons && qcc.reasons.join(' ')) || `${qcc.fileName} incomplete`,
        openByDefault: true,
      };
    }
    const lbl = signedRoles.length > 1
      ? signedRoles.join('+')
      : ao && ao.total ? `A/O ${ao.checked}/${ao.total}` : 'Signed';
    return {
      key: 'checklist',
      title: 'Checklist',
      state: 'ok',
      icon: '✓',
      label: lbl,
      detail: `${qcc.fileName}: ${signedRoles.join(', ') || 'A/O'} signed`,
      openByDefault: false,
    };
  }

  function computeQcReadiness(j) {
    const items = [evalFiles(j), evalPdf(j), evalSpec(j), evalVisual(j)];
    const cc = evalCodeCheck(j);
    if (cc) items.push(cc);
    const pf = evalPreflight(j);
    if (pf) items.push(pf);
    const chk = evalQcChecklist(j);
    if (chk) items.push(chk);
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
    else if (ok > 0) overall = { state: 'ok', label: `${ok}/${items.length} clear` };
    else overall = { state: 'muted', label: 'Not started' };

    const hasQcData = !!(
      j && (
        j.checkFiles ||
        (j.pdfChecks && j.pdfChecks.length) ||
        (j.specChecks && j.specChecks.length) ||
        (j.visualCompares && j.visualCompares.length) ||
        j.referencePdf ||
        (j.folderScan && (j.folderScan.codeCheck || j.folderScan.preflight || (j.folderScan.qcChecklist && j.folderScan.qcChecklist.status !== 'blank')))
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

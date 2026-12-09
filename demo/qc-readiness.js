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

  /**
   * Slice 71 (P0-4): Compute automated evidence for the 3 core self-check boxes.
   * Returns a map { 'core:0': Evidence | null, 'core:1': Evidence | null, 'core:2': Evidence | null }.
   * Evidence: { autoTick: boolean, state: 'ok' | 'wait' | 'bad' | 'muted', badge: string, detail: string }.
   */
  function computeCoreEvidence(j) {
    const out = { 'core:0': null, 'core:1': null, 'core:2': null };
    if (!j) return out;

    // core:0 — Text matches latest legend (from latest PDF text check)
    const pdfChecks = Array.isArray(j.pdfChecks) ? j.pdfChecks : [];
    const lastPdf = pdfChecks.length ? pdfChecks[pdfChecks.length - 1] : null;
    if (lastPdf) {
      if (lastPdf.noLiveText) {
        out['core:0'] = {
          autoTick: false,
          state: 'wait',
          badge: '⚠ PDF outlined',
          detail: 'PDF text is outlined — check visually or run .ai spec check',
        };
      } else {
        const s = lastPdf.summary || { total: 0, found: 0, differs: 0, missing: 0 };
        const fromAi = lastPdf.textFrom && lastPdf.textFrom.source === 'ai';
        if (s.total > 0 && s.differs === 0 && s.missing === 0) {
          out['core:0'] = {
            autoTick: true,
            state: 'ok',
            badge: fromAi ? '✓ .ai text pass' : '✓ PDF text pass',
            detail: `All ${s.total} keys found in ${lastPdf.fileName}${fromAi ? ' (.ai live text)' : ''}`,
          };
        } else if (s.differs > 0 || s.missing > 0) {
          out['core:0'] = {
            autoTick: false,
            state: 'bad',
            badge: '✕ Text mismatch',
            detail: `${s.differs} differs · ${s.missing} missing in ${lastPdf.fileName}`,
          };
        }
      }
    }

    // core:1 — Barcodes scan & match job sheet (from folder code-check report, else spec barcode row, else 0 XML barcodes)
    const ccEval = evalCodeCheck(j);
    const specChecks = Array.isArray(j.specChecks) ? j.specChecks : [];
    const lastSpec = specChecks.length ? specChecks[specChecks.length - 1] : null;
    const specRows = (lastSpec && Array.isArray(lastSpec.rows)) ? lastSpec.rows : [];
    const barcodeRow = specRows.find((r) => r.id === 'barcode' || /barcode/i.test(r.label || ''));
    if (ccEval) {
      if (ccEval.state === 'ok') {
        out['core:1'] = { autoTick: true, state: 'ok', badge: '✓ Code check pass', detail: ccEval.detail };
      } else if (ccEval.state === 'muted') {
        out['core:1'] = { autoTick: true, state: 'ok', badge: '✓ No barcodes in XML', detail: ccEval.detail };
      } else if (ccEval.state === 'wait') {
        out['core:1'] = { autoTick: false, state: 'wait', badge: '⚠ Code check warn', detail: ccEval.detail };
      } else {
        out['core:1'] = { autoTick: false, state: 'bad', badge: '✕ Code check fail', detail: ccEval.detail };
      }
    } else if (barcodeRow) {
      if (barcodeRow.status === 'pass') {
        out['core:1'] = { autoTick: true, state: 'ok', badge: '✓ Spec barcode pass', detail: barcodeRow.detail || 'Matches job XML' };
      } else if (barcodeRow.status === 'warn') {
        out['core:1'] = { autoTick: false, state: 'wait', badge: '⚠ Spec barcode warn', detail: barcodeRow.detail || 'Check barcode' };
      } else {
        out['core:1'] = { autoTick: false, state: 'bad', badge: '✕ Spec barcode fail', detail: barcodeRow.detail || 'Barcode mismatch' };
      }
    } else if (j.jobSheet && Array.isArray(j.jobSheet.barcodes) && j.jobSheet.barcodes.length === 0) {
      out['core:1'] = { autoTick: true, state: 'ok', badge: '✓ No barcodes in XML', detail: 'Job XML lists 0 barcodes' };
    }

    // core:2 — Current cutter version (from latest spec check size/trim/cutter + bleed rows, incl. Slice 70 cutter checks)
    if (specRows.length) {
      const cutterRows = specRows.filter((r) => r.id === 'trim' || r.id === 'size' || r.id === 'cutter' || /trim|cutter|dimension|size/i.test(r.label || ''));
      const bleedRow = specRows.find((r) => r.id === 'bleed' || /bleed/i.test(r.label || ''));
      const failCutter = cutterRows.find((r) => r.status === 'fail');
      const warnCutter = cutterRows.find((r) => r.status === 'warn');
      const passCutter = cutterRows.find((r) => r.status === 'pass');
      if (failCutter) {
        out['core:2'] = { autoTick: false, state: 'bad', badge: '✕ Size/cutter fail', detail: failCutter.detail || 'Cutter / size check failed' };
      } else if (bleedRow && bleedRow.status === 'fail') {
        out['core:2'] = { autoTick: false, state: 'bad', badge: '✕ Bleed fail', detail: bleedRow.detail || 'Bleed check failed' };
      } else if (warnCutter) {
        out['core:2'] = { autoTick: false, state: 'wait', badge: '⚠ Check cutter', detail: warnCutter.detail || 'Review cutter warning' };
      } else if (bleedRow && bleedRow.status === 'warn') {
        out['core:2'] = { autoTick: false, state: 'wait', badge: '⚠ Check die-cut bleed', detail: bleedRow.detail || 'Verify bleed along dieline visually' };
      } else if (passCutter) {
        out['core:2'] = { autoTick: true, state: 'ok', badge: '✓ Cutter size pass', detail: passCutter.actual ? `${passCutter.label}: ${passCutter.actual}` : (passCutter.detail || 'Matches job XML') };
      }
    }

    return out;
  }

  /**
   * Slice 71 (P0-3): Explicit ordered list of reasons blocking "Send to check", each with an optional 1-click fix action.
   * Empty array === ready to send (single source of truth for enabling the Send button).
   */
  function computeSendBlockers(j, opts) {
    const o = opts || {};
    const blockers = [];
    const unseenCount = o.unseenCount || 0;
    if (unseenCount > 0) {
      blockers.push({
        id: 'unseen',
        text: `Mark ${unseenCount} unseen PM change alert${unseenCount === 1 ? '' : 's'} as seen first.`,
        action: 'seen',
        actionLabel: 'Mark seen',
      });
    }
    if (o.rvBusy) {
      blockers.push({ id: 'rvbusy', text: 'Loading past mistakes from Review…' });
    } else if (Array.isArray(o.items) && typeof o.isTicked === 'function') {
      const unticked = o.items.filter((it) => !o.isTicked(it));
      if (unticked.length > 0) {
        const pastLeft = unticked.filter((it) => it.group === 'past').length;
        const coreLeft = unticked.length - pastLeft;
        const parts = [];
        if (coreLeft) parts.push(`${coreLeft} core check${coreLeft === 1 ? '' : 's'}`);
        if (pastLeft) parts.push(`${pastLeft} past mistake${pastLeft === 1 ? '' : 's'}`);
        blockers.push({
          id: 'ticks',
          text: `Tick remaining self-check items (${parts.join(' and ')}).`,
        });
      }
    }

    // Checklist PDF status
    if (o.chkBusy) {
      blockers.push({ id: 'chkbusy', text: 'Checking uploaded QC checklist PDF…' });
    } else if (o.chkErr) {
      blockers.push({
        id: 'chkerr',
        text: `Checklist PDF refused: ${o.chkErr}`,
        action: 'pick-chkpdf',
        actionLabel: 'Upload PDF…',
      });
    } else if (o.qcc) {
      if (o.qcc.status === 'blank') {
        blockers.push({
          id: 'chkblank',
          text: `Checklist PDF (${o.qcc.fileName}) is a blank template — fill & sign in Acrobat first.`,
          action: 'pick-chkpdf',
          actionLabel: 'Upload signed PDF…',
        });
      } else if (o.qcc.status !== 'pass') {
        const why = (o.qcc.reasons && o.qcc.reasons.length) ? o.qcc.reasons.join(' ') : 'Checklist incomplete.';
        blockers.push({
          id: 'chkfail',
          text: `Checklist PDF refused: ${why}`,
          action: 'pick-chkpdf',
          actionLabel: 'Replace PDF…',
        });
      }
    } else if (o.apiMode && o.demoMode === false) {
      blockers.push({
        id: 'chkmissing',
        text: o.blankScan
          ? `Blank checklist template in folder (${o.blankScan.fileName}) — fill & sign in Acrobat, then upload or rescan.`
          : 'Signed Acrobat QC checklist PDF is required before sending to QC.',
        action: (j && j.nasFolderPath) ? 'rescan' : 'pick-chkpdf',
        actionLabel: (j && j.nasFolderPath) ? 'Rescan folder' : 'Upload PDF…',
      });
    } else if (!o.qcc && o.pdfSim && o.pdfSim !== 'valid') {
      blockers.push({
        id: 'chksim',
        text: o.pdfSim === 'unsigned' ? 'Checklist PDF is unsigned (demo simulation).' : 'Checklist PDF has the wrong job number (demo simulation).',
      });
    }

    // .ai + PDF file hash status (server mode)
    const cfStale = !!(o.cfAi && o.cfPdf && Date.parse(o.cfPdf.modifiedAt) < Date.parse(o.cfAi.modifiedAt));
    if (cfStale) {
      blockers.push({
        id: 'cfstale',
        text: 'Exported PDF is older than the .ai file — re-export the PDF after saving .ai.',
        action: 'pick-cfpdf',
        actionLabel: 'Choose new PDF…',
      });
    } else if (o.apiMode && o.demoMode === false && (!o.cfAi || !o.cfPdf)) {
      if (!o.cfAi && !o.cfPdf) {
        blockers.push({
          id: 'cfboth',
          text: 'Select both the .ai artwork and exported PDF to record file hashes.',
          action: 'pick-cfai',
          actionLabel: 'Choose .ai…',
        });
      } else if (!o.cfAi) {
        blockers.push({
          id: 'cfai',
          text: 'Select the .ai artwork file to record its hash.',
          action: 'pick-cfai',
          actionLabel: 'Choose .ai…',
        });
      } else {
        blockers.push({
          id: 'cfpdf',
          text: 'Select the exported PDF file to record its hash.',
          action: 'pick-cfpdf',
          actionLabel: 'Choose PDF…',
        });
      }
    }

    return blockers;
  }

  /**
   * Slice 71 (P1-5): Single clear "Next action" guidance banner for the Job Workspace.
   * Returns { tone: 'accent' | 'ok' | 'wait' | 'bad' | 'muted', title, detail, cta?, act?, tab?, href?, secondaryTab?, secondaryLabel? } | null.
   */
  function computeNextAction(j, ctx) {
    if (!j) return null;
    const c = ctx || {};
    const col = c.col;
    if (!col) return null;
    const isOwner = !!c.isOwner;
    const isLead = !!c.isLead;
    const isMgr = !!c.isMgr;
    const unseenCount = c.unseenCount || 0;
    const escalated = !!c.escalated;
    const readiness = c.readiness || computeQcReadiness(j);
    const rv = c.review || null;
    const myStage = c.role === 'OPERATOR' ? 'op' : 'qc';
    const roleLbl = myStage === 'op' ? 'Operator' : 'QC';

    // Count open findings for the signed-in user's stage
    let cmpOpen = 0, otherOpen = 0;
    if (rv && Array.isArray(rv.findings)) {
      for (let i = 0; i < rv.findings.length; i++) {
        const f = rv.findings[i];
        const dec = Object.prototype.hasOwnProperty.call(f, 'myDecision')
          ? f.myDecision
          : (f.stages && f.stages[myStage]) || (!f.stages ? f.decision : null);
        if (!dec) {
          if (f.group === 'changes' && f.change) cmpOpen++;
          else otherOpen++;
        }
      }
    }

    if (col === 'waiting') {
      const w = j.waiting || {};
      if (w.on === 'HOLD') {
        return isMgr
          ? { tone: 'wait', title: 'Job is on hold (SLA paused)', detail: w.what || 'Resume when ready to continue.', cta: 'Resume job', act: 'resume' }
          : { tone: 'wait', title: 'On hold — waiting for Manager', detail: w.what || 'SLA paused until Manager resumes this job.' };
      }
      const who = w.on === 'CLIENT_VIA_PM' ? 'client (via PM)' : 'PM team';
      return (isOwner || isLead)
        ? { tone: 'wait', title: `Waiting on ${who} (SLA paused)`, detail: w.what || 'Mark answered as soon as you receive the reply.', cta: w.on === 'CLIENT_VIA_PM' ? 'Client answered' : 'PM answered', act: 'answered' }
        : { tone: 'wait', title: `Waiting on ${who}`, detail: w.what || 'SLA paused.' };
    }

    if (col === 'todo') {
      if (isLead) {
        if (j.aiFlagged) {
          return { tone: 'wait', title: 'AI flagged unsure intake fields', detail: `Check ${(j.lowConfidenceFields || []).join(', ') || 'fields'} against the source email before assigning.`, cta: 'Review AI fields', act: 'aifix' };
        }
        if (c.topOp && c.topOp.p) {
          const sc = typeof c.topOp.score === 'number' ? c.topOp.score.toFixed(2) : '';
          return {
            tone: j.poolStale ? 'bad' : 'accent',
            title: j.poolStale ? 'Unclaimed >60m — assign an operator' : 'In the pool — ready to assign',
            detail: `Top match: ${c.topOp.p.name}${sc ? ' (score ' + sc + ')' : ''} based on brand fit and live load.`,
            cta: `Auto-assign ${c.topOp.p.name}${sc ? ' (' + sc + ')' : ''}`,
            act: 'autoassign',
            secondaryAct: 'assign',
            secondaryLabel: 'Pick operator…',
          };
        }
        return {
          tone: j.poolStale ? 'bad' : 'accent',
          title: j.poolStale ? 'Unclaimed >60m — assign an operator' : 'In the pool — assign an operator',
          detail: 'Pick from the top-scored operators for this brand and current load.',
          cta: 'Assign…',
          act: 'assign',
        };
      }
      return { tone: 'accent', title: 'In the pool — ready to pick up', detail: 'Take this job to claim it and start artwork.', cta: 'Take job', act: 'take' };
    }

    if (col === 'doing' || col === 'fix') {
      if (escalated) {
        return isMgr
          ? { tone: 'bad', title: 'Round 3 escalation — Manager decision needed', detail: 'Approve with a decision note or reassign to another operator.', cta: 'Manager approve…', act: 'mgrapprove' }
          : { tone: 'bad', title: 'Escalated to Manager (Round 3)', detail: 'Waiting for Manager decision before work continues.' };
      }
      if (isOwner && j.status === 'ASSIGNED') {
        return { tone: 'accent', title: 'Assigned to you — start work', detail: 'Starts the job timer and unlocks Self-check & send.', cta: 'Start', act: 'start' };
      }
      if (isOwner && col === 'fix' && !j.fixing) {
        return { tone: 'bad', title: 'Fix requested by QC — start fix', detail: 'Read the QC markup note in Brief & Spec, then start fixing.', cta: 'Start fix', act: 'startfix', secondaryTab: 'brief', secondaryLabel: 'Read QC note' };
      }
      if (unseenCount > 0 && (isOwner || isLead)) {
        return {
          tone: 'bad',
          title: `${unseenCount} unseen change alert${unseenCount === 1 ? '' : 's'} from PM`,
          detail: 'Read the update and mark it seen before sending to QC.',
          cta: 'Mark seen',
          act: 'seen',
          secondaryTab: 'brief',
          secondaryLabel: 'Read alert',
        };
      }
      if (cmpOpen > 0) {
        return {
          tone: 'accent',
          title: `Decide ${cmpOpen} copy change${cmpOpen === 1 ? '' : 's'} from the old PDF`,
          detail: 'Accept changes to apply in Illustrator, or reject/flag misreads.',
          cta: 'Open text compare',
          href: '#compare/' + encodeURIComponent(j.id),
        };
      }
      if (rv && rv.autoCompare && rv.autoCompare.running) {
        return {
          tone: 'wait',
          title: `Comparing old ref PDF${rv.autoCompare.fileName ? ` (${rv.autoCompare.fileName})` : ''}…`,
          detail: 'Running automatically in the background — changes will appear in Review & Text Compare when ready.',
        };
      }
      if (c.apiMode && !j.oldPdfCheck && j.parentJob && (j.labellingCopies || []).length > 0 && (isOwner || isLead)) {
        return {
          tone: 'accent',
          title: 'Generate the copy change list from the ref PDF',
          detail: `Approved copy and ref ${j.parentJob.jobNumber} are ready — pick the ref PDF in Files & History.`,
          cta: 'Open Files & History',
          tab: 'files',
        };
      }
      if (otherOpen > 0 && (isOwner || isLead)) {
        return {
          tone: 'wait',
          title: `Review ${otherOpen} open finding${otherOpen === 1 ? '' : 's'} (${roleLbl})`,
          detail: 'Confirm automated checks and past mistakes so nothing is missed.',
          cta: 'Open Review',
          tab: 'review',
        };
      }
      if (readiness.overall.state === 'bad') {
        return {
          tone: 'bad',
          title: `${readiness.overall.label} in automated checks`,
          detail: 'Inspect failed checks in QC & Proofs before sending to QC.',
          cta: 'Open QC & Proofs',
          tab: 'qc',
        };
      }
      if (isOwner) {
        return {
          tone: 'ok',
          title: 'Ready for Self-check & send',
          detail: 'Verify the signed QC checklist PDF and file hashes to send to QC.',
          cta: 'Self-check & send',
          act: 'check',
        };
      }
      return {
        tone: 'muted',
        title: `In progress with ${j.assignee ? j.assignee.name : 'operator'}`,
        detail: col === 'fix' ? `Fix round ${j.qcCycle || 1} of 3.` : 'Artwork is currently being worked on.',
      };
    }

    if (col === 'check') {
      if (!isLead) {
        return { tone: 'muted', title: 'Waiting for QC review', detail: 'Sent to QC — no action needed unless QC requests a fix.' };
      }
      if (readiness.byKey.files && readiness.byKey.files.state === 'bad') {
        return { tone: 'bad', title: 'Files changed after Send to Check', detail: readiness.byKey.files.detail, cta: 'Open QC & Proofs', tab: 'qc' };
      }
      if (cmpOpen > 0) {
        return {
          tone: 'accent',
          title: `QC: decide ${cmpOpen} copy change${cmpOpen === 1 ? '' : 's'}`,
          detail: 'Your QC calls stay separate from the Operator\'s calls.',
          cta: 'Open text compare',
          href: '#compare/' + encodeURIComponent(j.id),
        };
      }
      if (otherOpen > 0) {
        return {
          tone: 'wait',
          title: `QC: review ${otherOpen} open finding${otherOpen === 1 ? '' : 's'}`,
          detail: 'Verify automated checks and past mistakes for your QC sign-off.',
          cta: 'Open Review',
          tab: 'review',
        };
      }
      if (readiness.overall.state === 'bad') {
        return {
          tone: 'bad',
          title: `QC: ${readiness.overall.label} found`,
          detail: 'Inspect failed checks in QC & Proofs or send the job back for a fix.',
          cta: 'Request fix',
          act: 'fix',
          secondaryTab: 'qc',
          secondaryLabel: 'Inspect QC & Proofs',
        };
      }
      if (c.apiMode && readiness.byKey.files && readiness.byKey.files.state === 'wait') {
        return {
          tone: 'wait',
          title: 'QC: verify sent .ai & PDF files',
          detail: j.nasFolderPath
            ? 'Verify the live job folder files match Send to Check in 1 click, then approve.'
            : 'Confirm the files match what the operator sent, then approve.',
          cta: j.nasFolderPath ? 'Verify from folder' : 'Verify files…',
          act: j.nasFolderPath ? 'verfolder' : 'veropen-qc',
          secondaryAct: 'approve',
          secondaryLabel: 'Approve',
        };
      }
      return {
        tone: 'ok',
        title: 'All QC checks clear — ready to approve',
        detail: 'Checks passed and your QC calls are complete.',
        cta: 'Approve',
        act: 'approve',
      };
    }

    if (col === 'ready') {
      return (isOwner || isLead)
        ? { tone: 'ok', title: 'Approved by QC — ready to send', detail: 'Deliver the final PDFs and mark the job sent.', cta: 'Mark sent', act: 'sent' }
        : { tone: 'ok', title: 'Approved by QC — ready to send', detail: 'Waiting to be marked sent.' };
    }

    return null;
  }

  /**
   * Slice 74 (P1-6): Decide whether an open Text Compare change qualifies as "Suggested: Accept".
   * Only high-confidence live-text ('sure', non-OCR, non-small) changes are suggested; OCR and
   * Operator-rejected/flagged changes are never suggested so a human always checks them.
   */
  function isSuggestedChange(c, myStage) {
    if (!c || c.level !== 'sure' || c.small || c.ocr) return false;
    if (myStage === 'qc' && c.stages && c.stages.op && c.stages.op.decision && c.stages.op.decision !== 'accept') {
      return false;
    }
    return true;
  }

  function mapSpecRowToMistakeType(row) {
    const id = String((row && row.id) || '').toLowerCase();
    const lbl = String((row && row.label) || '').toLowerCase();
    const s = id + ' ' + lbl;
    if (/cutter|dieline|keyline/.test(s)) return 'cutter';
    if (/trim|size|bleed|dimension/.test(s)) return 'size';
    if (/text|font|overset|squeeze|cyan/.test(s)) return 'text';
    if (/image|raster|link|ppi/.test(s)) return 'image';
    if (/overprint|knockout|trap/.test(s)) return 'trap';
    if (/ink|spot|sep|tac|black|varnish|white|registration|color|colour/.test(s)) return 'separation';
    return 'artwork';
  }

  /**
   * Slice 74 (P1-7): Compute a proposed QC verdict ("approve" | "review" | "fix") plus pre-selected
   * mistake types and a drafted Request-fix note from every failed check and QC rejection on the job.
   */
  function computeQcVerdict(j, opts) {
    if (!j) return null;
    const o = opts || {};
    const readiness = o.readiness || computeQcReadiness(j);
    const rv = o.review || null;
    const allowed = Array.isArray(o.allowedTypes) && o.allowedTypes.length ? new Set(o.allowedTypes) : null;
    const pickType = (t) => (!allowed || allowed.has(t) ? t : allowed.has('other') ? 'other' : o.allowedTypes[0]);

    const issues = [];
    const warnings = [];
    const typeSet = new Set();
    const addIssue = (source, text, type) => {
      if (!text) return;
      const mapped = pickType(type || 'other');
      issues.push({ source, text, type: mapped });
      typeSet.add(mapped);
    };

    // 1. Files changed after Send to Check
    if (readiness.byKey.files && readiness.byKey.files.state === 'bad') {
      addIssue('Files', `Files changed after Send to Check: ${readiness.byKey.files.detail}`, 'other');
    } else if (readiness.byKey.files && readiness.byKey.files.state === 'wait') {
      warnings.push({ source: 'Files', text: readiness.byKey.files.detail });
    }

    // 2. PDF text check failures
    const pdfChecks = Array.isArray(j.pdfChecks) ? j.pdfChecks : [];
    const lastPdf = pdfChecks.length ? pdfChecks[pdfChecks.length - 1] : null;
    if (lastPdf && !lastPdf.noLiveText && lastPdf.summary && (lastPdf.summary.differs > 0 || lastPdf.summary.missing > 0)) {
      const badKeys = (lastPdf.items || []).filter((it) => it.status !== 'found').slice(0, 3).map((it) => `${it.key} (${it.status})`);
      addIssue('PDF text', `PDF text check (${lastPdf.fileName}): ${badKeys.length ? badKeys.join(', ') : `${lastPdf.summary.differs} diff, ${lastPdf.summary.missing} miss`}`, 'text');
    } else if (readiness.byKey.pdf && readiness.byKey.pdf.state === 'wait') {
      warnings.push({ source: 'PDF text', text: readiness.byKey.pdf.detail });
    }

    // 3. Spec check failures (latest .ai and latest PDF)
    const specChecks = Array.isArray(j.specChecks) ? j.specChecks : [];
    const latestBySrc = {};
    for (let i = 0; i < specChecks.length; i++) {
      const sc = specChecks[i];
      if (sc && !sc.noJobSheet) latestBySrc[sc.source || 'pdf'] = sc;
    }
    const specFailSeen = new Set();
    Object.keys(latestBySrc).forEach((src) => {
      const sc = latestBySrc[src];
      const rows = Array.isArray(sc.rows) ? sc.rows : [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r.status === 'fail') {
          const msg = `${r.label}: ${r.detail || 'failed'}`;
          if (!specFailSeen.has(msg)) {
            specFailSeen.add(msg);
            addIssue(`Spec (${src === 'ai' ? '.ai' : 'PDF'})`, msg, mapSpecRowToMistakeType(r));
          }
        } else if (r.status === 'warn') {
          warnings.push({ source: `Spec (${src === 'ai' ? '.ai' : 'PDF'})`, text: `${r.label}: ${r.detail || 'warning'}` });
        }
      }
    });

    // 4. Barcode code-check failures / warnings
    if (readiness.byKey.codechk) {
      if (readiness.byKey.codechk.state === 'bad') addIssue('Code check', readiness.byKey.codechk.detail, 'artwork');
      else if (readiness.byKey.codechk.state === 'wait') warnings.push({ source: 'Code check', text: readiness.byKey.codechk.detail });
    }

    // 5. PitStop preflight errors / warnings
    const pfr = j.folderScan && j.folderScan.preflight;
    if (pfr && readiness.byKey.preflight) {
      if (readiness.byKey.preflight.state === 'bad') {
        const errs = (pfr.items || []).filter((it) => it.severity === 'error').slice(0, 3).map((it) => it.message);
        addIssue('Preflight', `Preflight errors: ${errs.length ? errs.join('; ') : readiness.byKey.preflight.detail}`, 'artwork');
      } else if (readiness.byKey.preflight.state === 'wait') {
        warnings.push({ source: 'Preflight', text: readiness.byKey.preflight.detail });
      }
    }

    // 6. QC checklist PDF issues
    if (readiness.byKey.checklist) {
      if (readiness.byKey.checklist.state === 'bad') addIssue('Checklist', `QC checklist PDF: ${readiness.byKey.checklist.detail}`, 'other');
      else if (readiness.byKey.checklist.state === 'wait') warnings.push({ source: 'Checklist', text: readiness.byKey.checklist.detail });
    }

    // 7. Visual compare unexpected / pending regions
    const vComps = Array.isArray(j.visualCompares) ? j.visualCompares : [];
    const lastVc = vComps.length ? vComps[vComps.length - 1] : null;
    if (lastVc && !lastVc.identical && lastVc.summary && lastVc.summary.unexpected > 0) {
      const notes = (lastVc.regions || []).filter((r) => r.decision === 'unexpected' && r.note).slice(0, 2).map((r) => r.note);
      addIssue('Visual', `Visual compare: ${lastVc.summary.unexpected} unexpected region${lastVc.summary.unexpected === 1 ? '' : 's'}${notes.length ? ` (${notes.join('; ')})` : ''}`, 'artwork');
    } else if (readiness.byKey.visual && readiness.byKey.visual.state === 'wait') {
      warnings.push({ source: 'Visual', text: readiness.byKey.visual.detail });
    }

    // 8. Review / Text Compare QC rejects, flags, and open QC findings
    if (rv && Array.isArray(rv.findings)) {
      let openQc = 0;
      for (let i = 0; i < rv.findings.length; i++) {
        const f = rv.findings[i];
        const qcDec = (f.stages && f.stages.qc) || (f.decision && f.decision.role !== 'OPERATOR' ? f.decision : null);
        if (!qcDec) {
          openQc++;
          continue;
        }
        if (qcDec.decision === 'reject' || qcDec.decision === 'flag') {
          const verb = qcDec.decision === 'reject' ? 'Rejected' : 'Flagged';
          const notePart = qcDec.note ? ` — ${qcDec.note}` : '';
          addIssue('Review', `${verb}: ${f.title}${notePart}`, f.group === 'changes' ? 'text' : 'artwork');
        }
      }
      if (openQc > 0) {
        warnings.push({ source: 'Review', text: `${openQc} open finding${openQc === 1 ? '' : 's'} still undecided by QC` });
      }
    }

    // 8b. Round-diff same-PDF warning (slice 78 / P2-11)
    const rdiff = computeRoundDiff(j);
    if (rdiff && rdiff.samePdfWarning) {
      warnings.push({
        source: `Round ${rdiff.round}`,
        text: `Exported PDF (${rdiff.files.pdfName || 'PDF'}) has the exact same hash as Round ${rdiff.round} — confirm whether a fresh PDF was exported.`,
      });
    }

    const draftTypes = [...typeSet];
    const draftNote = issues
      .slice(0, 8)
      .map((it) => `- ${it.text}`)
      .join('\n')
      .slice(0, 900);

    if (issues.length > 0) {
      return {
        verdict: 'fix',
        tone: 'bad',
        headline: `Proposed verdict: Request fix (${issues.length} issue${issues.length === 1 ? '' : 's'})`,
        summary: `${issues.length} failure${issues.length === 1 ? '' : 's'} detected — Request fix form is pre-filled with mistake types and notes.`,
        issues,
        warnings,
        draftTypes: draftTypes.length ? draftTypes : [pickType('other')],
        draftNote,
      };
    }
    if (warnings.length > 0) {
      return {
        verdict: 'review',
        tone: 'wait',
        headline: `Needs QC review (${warnings.length} item${warnings.length === 1 ? '' : 's'})`,
        summary: 'No hard failures, but some warnings or open QC calls still need your eye before approving.',
        issues,
        warnings,
        draftTypes: [],
        draftNote: '',
      };
    }
    return {
      verdict: 'approve',
      tone: 'ok',
      headline: 'Proposed verdict: Ready to approve',
      summary: 'All automated checks passed and QC review calls are complete.',
      issues,
      warnings,
      draftTypes: [],
      draftNote: '',
    };
  }

  /**
   * Slice 78 (P2-11): Compare current files and automated checks against the snapshot from the
   * most recent QC rejection round so fix rounds highlight ONLY what changed and flag unchanged PDFs.
   */
  function computeRoundDiff(j) {
    if (!j) return null;
    const snap = j.folderScan && j.folderScan.lastRoundSnapshot ? j.folderScan.lastRoundSnapshot : null;
    const fixes = (j.qcHistory || []).filter((q) => q && q.result === 'fix');
    const lastFix = fixes.length ? fixes[fixes.length - 1] : null;
    if (!snap && !lastFix) return null;

    const round = (snap && snap.round) || (lastFix && lastFix.round) || j.qcCycle || 1;
    const curAi = (j.checkFiles && j.checkFiles.ai) || (j.folderScan && j.folderScan.folderFiles && j.folderScan.folderFiles.ai) || null;
    const curPdf = (j.checkFiles && j.checkFiles.pdf) || (j.folderScan && j.folderScan.folderFiles && j.folderScan.folderFiles.pdf) || null;

    const fileState = (prevSha, curFact) => {
      if (!prevSha || !curFact || !curFact.sha256) return 'unknown';
      return prevSha === curFact.sha256 ? 'unchanged' : 'changed';
    };
    const aiState = fileState(snap && snap.aiSha, curAi);
    const pdfState = fileState(snap && snap.pdfSha, curPdf);

    // Current failing spec rows (union of latest PDF spec + latest .ai spec)
    const curSpecFails = new Set();
    const specs = Array.isArray(j.specChecks) ? j.specChecks : [];
    const latestPdfSpec = specs.slice().reverse().find((s) => s.source === 'pdf');
    const latestAiSpec = specs.slice().reverse().find((s) => s.source === 'ai');
    [latestPdfSpec, latestAiSpec].forEach((sp) => {
      if (!sp || !Array.isArray(sp.rows)) return;
      sp.rows.forEach((r) => {
        if (r.status === 'fail') curSpecFails.add(r.label || r.id);
      });
    });

    const curPdfDiffs = new Set();
    const pdfChecks = Array.isArray(j.pdfChecks) ? j.pdfChecks : [];
    const lastPdfChk = pdfChecks.length ? pdfChecks[pdfChecks.length - 1] : null;
    if (lastPdfChk && !lastPdfChk.noLiveText && Array.isArray(lastPdfChk.items)) {
      lastPdfChk.items.forEach((it) => {
        if (it.status === 'differs' || it.status === 'missing') curPdfDiffs.add(it.key);
      });
    }

    const prevSpecFails = new Set((snap && Array.isArray(snap.specFails)) ? snap.specFails : []);
    const prevPdfDiffs = new Set((snap && Array.isArray(snap.pdfDiffKeys)) ? snap.pdfDiffKeys : []);

    const fixed = [];
    const remaining = [];
    const regressions = [];
    const unchangedChecks = [];

    if (snap) {
      prevSpecFails.forEach((lbl) => {
        if (curSpecFails.has(lbl)) remaining.push({ source: 'Spec', label: lbl });
        else fixed.push({ source: 'Spec', label: lbl });
      });
      curSpecFails.forEach((lbl) => {
        if (!prevSpecFails.has(lbl)) regressions.push({ source: 'Spec', label: lbl });
      });

      prevPdfDiffs.forEach((k) => {
        if (curPdfDiffs.has(k)) remaining.push({ source: 'PDF text', label: k });
        else fixed.push({ source: 'PDF text', label: k });
      });
      curPdfDiffs.forEach((k) => {
        if (!prevPdfDiffs.has(k)) regressions.push({ source: 'PDF text', label: k });
      });

      // Code check status transition
      const curCc = j.folderScan && j.folderScan.codeCheck;
      const curCcSt = curCc ? (curCc.kind === 'skipped' ? 'skipped' : curCc.status) : null;
      if (snap.codeCheckStatus === 'fail' && curCcSt === 'pass') {
        fixed.push({ source: 'Code check', label: 'Barcodes pass' });
      } else if (snap.codeCheckStatus === 'fail' && curCcSt === 'fail') {
        remaining.push({ source: 'Code check', label: 'Barcodes still failing' });
      } else if (snap.codeCheckStatus !== 'fail' && curCcSt === 'fail') {
        regressions.push({ source: 'Code check', label: 'Barcodes failed' });
      }

      // Preflight error count transition
      const curPf = j.folderScan && j.folderScan.preflight;
      const curPfErr = curPf && curPf.summary ? (curPf.summary.errors || 0) : null;
      if (typeof snap.preflightErrors === 'number' && snap.preflightErrors > 0 && curPfErr === 0) {
        fixed.push({ source: 'Preflight', label: `PitStop errors ${snap.preflightErrors} → 0` });
      } else if (typeof snap.preflightErrors === 'number' && snap.preflightErrors > 0 && curPfErr !== null && curPfErr > 0) {
        remaining.push({ source: 'Preflight', label: `PitStop errors: ${curPfErr}` });
      } else if ((snap.preflightErrors || 0) === 0 && curPfErr !== null && curPfErr > 0) {
        regressions.push({ source: 'Preflight', label: `New PitStop errors: ${curPfErr}` });
      }

      if (pdfState === 'unchanged') {
        unchangedChecks.push(`PDF spec & text checks skipped (unchanged PDF hash since Round ${round})`);
      }
      if (aiState === 'unchanged') {
        unchangedChecks.push(`.ai file unchanged since Round ${round}`);
      }
    }

    const samePdfWarning = Boolean(
      j.status === 'QC_PENDING' && snap && snap.pdfSha && j.checkFiles && j.checkFiles.pdf && j.checkFiles.pdf.sha256 === snap.pdfSha
    );

    return {
      round,
      at: (snap && snap.at) || (lastFix && lastFix.at) || null,
      ask: lastFix ? { by: lastFix.by, at: lastFix.at, types: lastFix.types || [], note: lastFix.note || '' } : null,
      files: {
        ai: aiState,
        pdf: pdfState,
        aiName: (curAi && curAi.name) || (snap && snap.aiName) || '',
        pdfName: (curPdf && curPdf.name) || (snap && snap.pdfName) || '',
      },
      fixed,
      remaining,
      regressions,
      unchangedChecks,
      samePdfWarning,
    };
  }

  return { computeQcReadiness, defaultSectionOpen, computeCoreEvidence, computeSendBlockers, computeNextAction, isSuggestedChange, computeQcVerdict, computeRoundDiff };
});

/*
 * Studio PM — Browser Visual PDF Compare (Slice 25).
 * Renders reference vs new PDFs in the browser using vendored pdf.js (demo/vendor/pdfjs/),
 * diffs pixels with anti-aliasing tolerance, groups changed pixels into regions on a coarse grid,
 * and provides Side-by-side, Overlay slider, and Blink views with full keyboard support.
 */
(function () {
  'use strict';

  var TARGET_DPI = 100;
  var MAX_PIXELS = 30000000; // 30 megapixels cap
  var DEFAULT_THRESHOLD_PCT = 5;
  var MIN_CELL_RATIO = 0.015;

  function tolFromPct(pct) {
    var clamped = Math.min(100, Math.max(0, Number(pct) || 0));
    if (clamped <= 0) return 0;
    return Math.max(1, Math.floor((clamped / 100) * 255));
  }

  var pdfjsPromise = null;
  function loadPdfJs() {
    if (pdfjsPromise) return pdfjsPromise;
    var base = new URL('.', window.location.href);
    var libUrl = new URL('vendor/pdfjs/pdf.min.mjs', base).href;
    var workerUrl = new URL('vendor/pdfjs/pdf.worker.min.mjs', base).href;
    pdfjsPromise = import(libUrl).then(function (mod) {
      if (mod && mod.GlobalWorkerOptions) {
        mod.GlobalWorkerOptions.workerSrc = workerUrl;
      }
      return mod;
    });
    return pdfjsPromise;
  }

  function nextFrame() {
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { resolve(); });
      else setTimeout(resolve, 0);
    });
  }

  function computeDpi(wPt, hPt) {
    var w100 = Math.max(1, Math.round((wPt / 72) * TARGET_DPI));
    var h100 = Math.max(1, Math.round((hPt / 72) * TARGET_DPI));
    if (w100 * h100 <= MAX_PIXELS) {
      return { dpi: TARGET_DPI, widthPx: w100, heightPx: h100, downscaled: false, notice: '' };
    }
    var scale = Math.sqrt(MAX_PIXELS / (w100 * h100));
    var dpi = Math.max(12, Math.floor(TARGET_DPI * scale));
    return {
      dpi: dpi,
      widthPx: Math.max(1, Math.round((wPt / 72) * dpi)),
      heightPx: Math.max(1, Math.round((hPt / 72) * dpi)),
      downscaled: true,
      notice: 'Page exceeds 30 MP at 100 dpi; compared at ' + dpi + ' dpi.'
    };
  }

  function posLabel(x, y, w, h) {
    var cx = x + w / 2;
    var cy = y + h / 2;
    var v = cy < 0.33 ? 'top' : cy > 0.67 ? 'bottom' : 'middle';
    var hz = cx < 0.33 ? 'left' : cx > 0.67 ? 'right' : 'center';
    if (v === 'middle' && hz === 'center') return 'center';
    return v + '-' + hz;
  }

  function bytesToLatin1(bytes) {
    var chunks = [];
    for (var o = 0; o < bytes.length; o += 32768) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(o, Math.min(bytes.length, o + 32768))));
    }
    return chunks.join('');
  }

  function collectPageDicts(latin, indirect, boxes) {
    var objRe = /(\d+)\s+(\d+)\s+obj\b[\s\S]{0,60}?\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]\s*endobj/g;
    var om;
    while ((om = objRe.exec(latin)) !== null) {
      indirect[om[1] + ' ' + om[2]] = [Number(om[3]), Number(om[4]), Number(om[5]), Number(om[6])];
    }
    var len = latin.length, i = 0;
    while (i < len - 1) {
      if (latin[i] === '<' && latin[i + 1] === '<') {
        var start = i, depth = 0, j = i;
        while (j < len - 1) {
          if (latin[j] === '<' && latin[j + 1] === '<') { depth++; j += 2; continue; }
          if (latin[j] === '>' && latin[j + 1] === '>') { depth--; j += 2; if (depth === 0) break; continue; }
          j++;
        }
        var dict = latin.slice(start, j);
        if (/\/Type\s*\/Page\b(?!s)/.test(dict)) {
          var im = dict.match(/\/TrimBox\s*\[\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s*\]/);
          if (im) {
            var b = [Number(im[1]), Number(im[2]), Number(im[3]), Number(im[4])];
            boxes.push(b[2] > b[0] && b[3] > b[1] ? b : null);
          } else {
            var rm = dict.match(/\/TrimBox\s+(\d+)\s+(\d+)\s+R\b/);
            if (rm) {
              var ib = indirect[rm[1] + ' ' + rm[2]] || null;
              boxes.push(ib && ib[2] > ib[0] && ib[3] > ib[1] ? ib : null);
            } else {
              boxes.push(null);
            }
          }
        }
        i = j;
        continue;
      }
      i++;
    }
  }

  async function inflateBytes(u8) {
    if (typeof DecompressionStream !== 'function') return null;
    try {
      var ds = new DecompressionStream('deflate');
      var w = ds.writable.getWriter();
      var writeP = w.write(u8).then(function () { return w.close(); }).catch(function () {});
      var ab = await new Response(ds.readable).arrayBuffer();
      await writeP;
      return new Uint8Array(ab);
    } catch (e) {
      return null;
    }
  }

  /** Extract /TrimBox rectangles per page from raw PDF bytes (inline, indirect, or /ObjStm). */
  async function extractPdfTrimBoxes(buf) {
    if (!buf) return [];
    var bytes = new Uint8Array(buf);
    var latin = bytesToLatin1(bytes);
    var indirect = {};
    var boxes = [];
    collectPageDicts(latin, indirect, boxes);

    var stmRe = /<<(?:(?!<<)[\s\S])*?\/Type\s*\/ObjStm\b(?:(?!<<)[\s\S])*?>>\s*stream\r?\n/g;
    var sm;
    while ((sm = stmRe.exec(latin)) !== null) {
      var start = sm.index + sm[0].length;
      var end = latin.indexOf('endstream', start);
      if (end <= start) continue;
      var lenM = sm[0].match(/\/Length\s+(\d+)\b/);
      var sliceEnd = end;
      if (lenM && start + Number(lenM[1]) <= end) {
        sliceEnd = start + Number(lenM[1]);
      } else {
        while (sliceEnd > start && (bytes[sliceEnd - 1] === 10 || bytes[sliceEnd - 1] === 13)) sliceEnd--;
      }
      var inflated = await inflateBytes(bytes.subarray(start, sliceEnd));
      if (inflated) collectPageDicts(bytesToLatin1(inflated), indirect, boxes);
    }
    return boxes;
  }

  function createDiffWorker() {
    if (typeof Worker !== 'function') return null;
    try {
      var base = new URL('.', window.location.href);
      var wUrl = new URL('visual-compare-worker.js?v=1', base).href;
      var w = new Worker(wUrl);
      var pending = {};
      var seq = 0;
      var dead = false;
      w.onmessage = function (e) {
        var msg = e.data || {};
        var slot = pending[msg.id];
        if (!slot) return;
        delete pending[msg.id];
        if (msg.ok) slot.resolve(msg);
        else slot.reject(new Error(msg.error || 'Worker diff error'));
      };
      w.onerror = function (err) {
        dead = true;
        Object.keys(pending).forEach(function (k) {
          pending[k].reject(new Error((err && err.message) || 'Worker error'));
          delete pending[k];
        });
      };
      return {
        call: function (payload) {
          if (dead) return Promise.reject(new Error('Worker stopped'));
          return new Promise(function (resolve, reject) {
            var id = ++seq;
            pending[id] = { resolve: resolve, reject: reject };
            payload.id = id;
            w.postMessage(payload);
          });
        },
        terminate: function () {
          dead = true;
          try { w.terminate(); } catch (e) {}
        }
      };
    } catch (e) {
      return null;
    }
  }

  function autoAlignMain(refData, newData, width, height, maxShift) {
    var limit = Math.max(0, Math.min(12, Math.round(maxShift == null ? 4 : maxShift)));
    if (limit === 0 || width <= limit * 2 + 4 || height <= limit * 2 + 4) {
      return { dx: 0, dy: 0, improvedPct: 0, ms: 0, engine: 'Main' };
    }
    var t0 = Date.now();
    var step = Math.max(2, Math.floor(Math.min(width, height) / 140));
    var y0 = limit, y1 = height - limit, x0 = limit, x1 = width - limit;
    function score(dx, dy, s) {
      var err = 0;
      for (var y = y0; y < y1; y += s) {
        var rRow = y * width * 4;
        var nRow = (y + dy) * width * 4;
        for (var x = x0; x < x1; x += s) {
          var ri = rRow + x * 4;
          var ni = nRow + (x + dx) * 4;
          err += Math.abs(refData[ri] - newData[ni]) + Math.abs(refData[ri + 1] - newData[ni + 1]) + Math.abs(refData[ri + 2] - newData[ni + 2]);
        }
      }
      return err;
    }
    var cDx = 0, cDy = 0, cBest = score(0, 0, step);
    for (var dy = -limit; dy <= limit; dy++) {
      for (var dx = -limit; dx <= limit; dx++) {
        if (dx === 0 && dy === 0) continue;
        var sc = score(dx, dy, step);
        if (sc < cBest || (sc === cBest && Math.abs(dx) + Math.abs(dy) < Math.abs(cDx) + Math.abs(cDy))) {
          cBest = sc; cDx = dx; cDy = dy;
        }
      }
    }
    var fineStep = Math.max(1, Math.floor(Math.min(width, height) / 400));
    var zero = score(0, 0, fineStep);
    if (zero === 0) return { dx: 0, dy: 0, improvedPct: 0, ms: Date.now() - t0, engine: 'Main' };
    var bestDx = 0, bestDy = 0, best = zero;
    for (var fdy = Math.max(-limit, cDy - 1); fdy <= Math.min(limit, cDy + 1); fdy++) {
      for (var fdx = Math.max(-limit, cDx - 1); fdx <= Math.min(limit, cDx + 1); fdx++) {
        var fsc = score(fdx, fdy, fineStep);
        if (fsc < best || (fsc === best && Math.abs(fdx) + Math.abs(fdy) < Math.abs(bestDx) + Math.abs(bestDy))) {
          best = fsc; bestDx = fdx; bestDy = fdy;
        }
      }
    }
    var imp = zero > 0 ? Math.round(((zero - best) / zero) * 1000) / 10 : 0;
    if (imp < 15) return { dx: 0, dy: 0, improvedPct: 0, ms: Date.now() - t0, engine: 'Main' };
    return { dx: bestDx, dy: bestDy, improvedPct: imp, ms: Date.now() - t0, engine: 'Main' };
  }

  /** Chunked non-blocking RGBA diff (main-thread fallback) -> Red/Blue diffCanvas + regions. */
  async function diffCanvasPixelsMain(refData, newData, width, height, pageNum, thresholdPct, offsetX, offsetY) {
    var t0 = Date.now();
    var tol = tolFromPct(thresholdPct == null ? DEFAULT_THRESHOLD_PCT : thresholdPct);
    var ox = Math.round(offsetX || 0);
    var oy = Math.round(offsetY || 0);
    var cell = Math.max(8, Math.round(Math.min(width, height) / 36));
    var cols = Math.max(1, Math.ceil(width / cell));
    var rows = Math.max(1, Math.ceil(height / cell));
    var cellCounts = new Uint32Array(cols * rows);
    var minCellPixels = tol <= 3 ? 2 : Math.max(2, Math.floor(cell * cell * MIN_CELL_RATIO));
    var totalChanged = 0;

    var diffCanvas = document.createElement('canvas');
    diffCanvas.width = width;
    diffCanvas.height = height;
    var dctx = diffCanvas.getContext('2d');
    var diffImg = dctx.createImageData(width, height);
    var dOut = diffImg.data;

    for (var y = 0; y < height; y++) {
      if (y > 0 && y % 128 === 0) await nextFrame();
      var ny = y + oy;
      var inY = ny >= 0 && ny < height;
      var gy = Math.floor(y / cell);
      var rRow = y * width * 4;
      var nRow = ny * width * 4;
      for (var x = 0; x < width; x++) {
        var ri = rRow + x * 4;
        var nx = x + ox;
        if (!inY || nx < 0 || nx >= width) {
          dOut[ri] = 245; dOut[ri + 1] = 245; dOut[ri + 2] = 245; dOut[ri + 3] = 255;
          continue;
        }
        var ni = nRow + nx * 4;
        var r1 = refData[ri], g1 = refData[ri + 1], b1 = refData[ri + 2];
        var r2 = newData[ni], g2 = newData[ni + 1], b2 = newData[ni + 2];
        var dr = Math.abs(r1 - r2);
        var dg = Math.abs(g1 - g2);
        var db = Math.abs(b1 - b2);
        if (dr > tol || dg > tol || db > tol) {
          totalChanged++;
          cellCounts[gy * cols + Math.floor(x / cell)]++;
          var lum1 = r1 * 0.299 + g1 * 0.587 + b1 * 0.114;
          var lum2 = r2 * 0.299 + g2 * 0.587 + b2 * 0.114;
          var refDominant = Math.abs(lum1 - lum2) > 4 ? (lum1 < lum2) : ((r1 - r2) >= (b2 - b1));
          if (refDominant) {
            dOut[ri] = 220; dOut[ri + 1] = 32; dOut[ri + 2] = 38; dOut[ri + 3] = 255;
          } else {
            dOut[ri] = 29; dOut[ri + 1] = 78; dOut[ri + 2] = 228; dOut[ri + 3] = 255;
          }
        } else {
          dOut[ri] = Math.round(255 - (255 - r2) * 0.12);
          dOut[ri + 1] = Math.round(255 - (255 - g2) * 0.12);
          dOut[ri + 2] = Math.round(255 - (255 - b2) * 0.12);
          dOut[ri + 3] = 255;
        }
      }
    }
    dctx.putImageData(diffImg, 0, 0);

    var active = new Uint8Array(cols * rows);
    for (var k = 0; k < cellCounts.length; k++) {
      if (cellCounts[k] >= minCellPixels) active[k] = 1;
    }

    var visited = new Uint8Array(cols * rows);
    var rawRegions = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var start = r * cols + c;
        if (!active[start] || visited[start]) continue;
        visited[start] = 1;
        var q = [start];
        var minGx = c, maxGx = c, minGy = r, maxGy = r, changed = 0;
        while (q.length) {
          var cur = q.pop();
          var cx = cur % cols;
          var cy = (cur - cx) / cols;
          changed += cellCounts[cur];
          if (cx < minGx) minGx = cx;
          if (cx > maxGx) maxGx = cx;
          if (cy < minGy) minGy = cy;
          if (cy > maxGy) maxGy = cy;
          for (var sy = Math.max(0, cy - 1); sy <= Math.min(rows - 1, cy + 1); sy++) {
            for (var sx = Math.max(0, cx - 1); sx <= Math.min(cols - 1, cx + 1); sx++) {
              var si = sy * cols + sx;
              if (active[si] && !visited[si]) {
                visited[si] = 1;
                q.push(si);
              }
            }
          }
        }
        rawRegions.push({ minGx: minGx, minGy: minGy, maxGx: maxGx, maxGy: maxGy, changed: changed });
      }
    }

    rawRegions.sort(function (a, b) { return a.minGy - b.minGy || a.minGx - b.minGx; });
    var r4 = function (n) { return Math.round(n * 10000) / 10000; };
    var regions = rawRegions.map(function (reg, idx) {
      var px0 = reg.minGx * cell;
      var py0 = reg.minGy * cell;
      var px1 = Math.min(width, (reg.maxGx + 1) * cell);
      var py1 = Math.min(height, (reg.maxGy + 1) * cell);
      var rx = r4(px0 / width), ry = r4(py0 / height);
      var rw = r4((px1 - px0) / width), rh = r4((py1 - py0) / height);
      return {
        id: 'p' + pageNum + '-r' + (idx + 1),
        page: pageNum,
        x: rx,
        y: ry,
        w: rw,
        h: rh,
        position: posLabel(rx, ry, rw, rh),
        changedPixels: reg.changed,
        decision: 'pending',
        linkedTo: '',
        note: ''
      };
    });
    return { identical: regions.length === 0, changedPixels: totalChanged, regions: regions, diffCanvas: diffCanvas, ms: Date.now() - t0, engine: 'Main' };
  }

  /** Run pixel diff via Web Worker when available, falling back cleanly to main thread. */
  async function diffCanvasPixels(refData, newData, width, height, pageNum, thresholdPct, offsetX, offsetY, worker) {
    if (worker) {
      try {
        var res = await worker.call({
          type: 'diff',
          refData: new Uint8ClampedArray(refData),
          newData: new Uint8ClampedArray(newData),
          width: width,
          height: height,
          pageNum: pageNum,
          thresholdPct: thresholdPct,
          offsetX: offsetX || 0,
          offsetY: offsetY || 0
        });
        var diffCanvas = document.createElement('canvas');
        diffCanvas.width = width;
        diffCanvas.height = height;
        var dctx = diffCanvas.getContext('2d');
        var img = new ImageData(new Uint8ClampedArray(res.diffRgba), width, height);
        dctx.putImageData(img, 0, 0);
        return {
          identical: res.identical,
          changedPixels: res.changedPixels,
          regions: res.regions,
          diffCanvas: diffCanvas,
          ms: res.ms || 0,
          engine: 'Worker'
        };
      } catch (e) {
        /* fallback to main thread */
      }
    }
    return diffCanvasPixelsMain(refData, newData, width, height, pageNum, thresholdPct, offsetX, offsetY);
  }

  async function autoAlignPixels(refData, newData, width, height, maxShift, worker) {
    if (worker) {
      try {
        var res = await worker.call({
          type: 'autoalign',
          refData: new Uint8ClampedArray(refData),
          newData: new Uint8ClampedArray(newData),
          width: width,
          height: height,
          maxShift: maxShift == null ? 4 : maxShift
        });
        return { dx: res.dx, dy: res.dy, improvedPct: res.improvedPct, ms: res.ms || 0, engine: 'Worker' };
      } catch (e) {
        /* fallback */
      }
    }
    return autoAlignMain(refData, newData, width, height, maxShift);
  }

  function effectivePageBox(page, trimBox, boxMode) {
    var view = (page && page.view && page.view.length === 4) ? page.view : [0, 0, page.getViewport({ scale: 1 }).width, page.getViewport({ scale: 1 }).height];
    var useTrim = boxMode === 'trim' && trimBox && trimBox.length === 4 && trimBox[2] > trimBox[0] && trimBox[3] > trimBox[1];
    var box = useTrim ? trimBox : view;
    return {
      view: view,
      box: box,
      usedTrim: !!useTrim,
      widthPt: Math.max(1, box[2] - box[0]),
      heightPt: Math.max(1, box[3] - box[1])
    };
  }

  async function renderPageToCanvas(page, targetW, targetH, trimBox, boxMode) {
    var info = effectivePageBox(page, trimBox, boxMode);
    var sx = targetW / info.widthPt;
    var sy = targetH / info.heightPt;
    var scale = Math.min(sx, sy);
    var vp = page.getViewport({ scale: scale });

    var tmp = document.createElement('canvas');
    tmp.width = Math.max(1, Math.round(vp.width));
    tmp.height = Math.max(1, Math.round(vp.height));
    var tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#ffffff';
    tctx.fillRect(0, 0, tmp.width, tmp.height);
    await page.render({ canvasContext: tctx, viewport: vp }).promise;

    var cropX = 0, cropY = 0, cropW = tmp.width, cropH = tmp.height;
    if (info.usedTrim) {
      var v = info.view, b = info.box;
      cropX = Math.max(0, Math.round((b[0] - v[0]) * scale));
      cropY = Math.max(0, Math.round((v[3] - b[3]) * scale));
      cropW = Math.max(1, Math.min(tmp.width - cropX, Math.round(info.widthPt * scale)));
      cropH = Math.max(1, Math.min(tmp.height - cropY, Math.round(info.heightPt * scale)));
    }

    var out = document.createElement('canvas');
    out.width = targetW;
    out.height = targetH;
    var ctx = out.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    var ox = Math.floor((targetW - cropW) / 2);
    var oy = Math.floor((targetH - cropH) / 2);
    ctx.drawImage(tmp, cropX, cropY, cropW, cropH, ox, oy, cropW, cropH);
    return out;
  }

  function hasPdfMagic(buf) {
    if (!buf) return false;
    var u = new Uint8Array(buf, 0, Math.min(5, buf.byteLength));
    return u.length >= 5 && u[0] === 0x25 && u[1] === 0x50 && u[2] === 0x44 && u[3] === 0x46 && u[4] === 0x2d;
  }

  var REF_HINT_RE = /(?:^|[\s._-])(ref|reference|approved|prev|previous|old|v0|client)(?:$|[\s._-])/i;

  function fmtSize(n) {
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  }

  function folderRootName(files) {
    for (var i = 0; i < files.length; i++) {
      var rp = files[i].webkitRelativePath || '';
      if (rp.indexOf('/') > 0) return rp.split('/')[0];
    }
    return 'Selected folder';
  }

  function extractFolderEntries(fileList) {
    var arr = Array.prototype.slice.call(fileList || []);
    var out = [];
    for (var i = 0; i < arr.length; i++) {
      var f = arr[i];
      if (!f || !/\.(pdf|ai)$/i.test(f.name) || f.name.indexOf('._') === 0) continue;
      var rp = f.webkitRelativePath || f.name;
      // Strip the top-level folder prefix for compact display
      var shortPath = rp.indexOf('/') > 0 ? rp.slice(rp.indexOf('/') + 1) : rp;
      out.push({
        id: 'f' + i + '-' + f.name + '-' + f.size + '-' + f.lastModified,
        name: f.name,
        relPath: shortPath,
        isPdf: /\.pdf$/i.test(f.name),
        size: f.size,
        lastModified: f.lastModified || 0,
        file: f
      });
    }
    out.sort(function (a, b) {
      if (a.isPdf !== b.isPdf) return a.isPdf ? -1 : 1;
      if (b.lastModified !== a.lastModified) return b.lastModified - a.lastModified;
      return a.relPath.localeCompare(b.relPath);
    });
    return { folderName: folderRootName(arr), entries: out };
  }

  function pickDefaultPair(entries) {
    if (!entries.length) return { ref: null, neu: null };
    if (entries.length === 1) return { ref: entries[0], neu: entries[0] };
    var pdfs = entries.filter(function (e) { return e.isPdf; });
    var pool = pdfs.length >= 2 ? pdfs : entries;
    var hintedRef = null;
    for (var i = 0; i < pool.length; i++) {
      if (REF_HINT_RE.test(pool[i].relPath || pool[i].name)) { hintedRef = pool[i]; break; }
    }
    var neu = null;
    for (var j = 0; j < pool.length; j++) {
      if (!hintedRef || pool[j].id !== hintedRef.id) { neu = pool[j]; break; }
    }
    if (!neu) neu = pool[0];
    var ref = (hintedRef && hintedRef.id !== neu.id) ? hintedRef : null;
    if (!ref) {
      for (var k = 0; k < pool.length; k++) {
        if (pool[k].id !== neu.id) { ref = pool[k]; break; }
      }
    }
    if (!ref) ref = pool[pool.length - 1];
    return { ref: ref, neu: neu };
  }

  async function compareBuffers(refBuf, newBuf, onStatus, thresholdPct, opts) {
    var pct = thresholdPct == null ? DEFAULT_THRESHOLD_PCT : thresholdPct;
    var cfg = opts || {};
    var boxMode = cfg.boxMode === 'trim' ? 'trim' : 'media';
    var offsetX = Math.round(cfg.offsetX || 0);
    var offsetY = Math.round(cfg.offsetY || 0);
    var worker = cfg.worker || null;
    if (!hasPdfMagic(refBuf)) {
      throw new Error('Reference file has no PDF stream (%PDF-). If it is an .ai file, re-save it with "Create PDF Compatible File" enabled or choose its exported PDF.');
    }
    if (!hasPdfMagic(newBuf)) {
      throw new Error('New file has no PDF stream (%PDF-). If it is an .ai file, re-save it with "Create PDF Compatible File" enabled or choose its exported PDF.');
    }
    if (onStatus) onStatus('Loading pdf.js…');
    var pdfjs = await loadPdfJs();
    if (onStatus) onStatus('Opening PDFs…');
    var refTrims = await extractPdfTrimBoxes(refBuf);
    var newTrims = await extractPdfTrimBoxes(newBuf);
    var hasAnyTrimBox = refTrims.some(Boolean) || newTrims.some(Boolean);
    var refTask = pdfjs.getDocument({ data: new Uint8Array(refBuf.slice(0)) });
    var newTask = pdfjs.getDocument({ data: new Uint8Array(newBuf.slice(0)) });
    var refDoc = await refTask.promise;
    var newDoc = await newTask.promise;
    var pageCount = Math.max(refDoc.numPages, newDoc.numPages);
    var pages = [];
    var allRegions = [];
    var anyDownscaled = false;
    var anySizeMismatch = false;
    var mismatchBanner = '';
    var usedDpi = TARGET_DPI;
    var notices = [];
    var totalDiffMs = 0;
    var diffEngine = worker ? 'Worker' : 'Main';
    var mm = function (pt) { return Math.round((pt * 25.4 / 72) * 10) / 10; };

    if (boxMode === 'trim' && !hasAnyTrimBox) {
      notices.push('No /TrimBox metadata found in these PDFs; comparing MediaBox instead.');
    }

    try {
      for (var p = 1; p <= pageCount; p++) {
        if (onStatus) onStatus('Rendering & comparing page ' + p + ' of ' + pageCount + '…');
        await nextFrame();
        var rPage = p <= refDoc.numPages ? await refDoc.getPage(p) : null;
        var nPage = p <= newDoc.numPages ? await newDoc.getPage(p) : null;
        var rTrim = refTrims[p - 1] || null;
        var nTrim = newTrims[p - 1] || null;
        var rBox = rPage ? effectivePageBox(rPage, rTrim, boxMode) : effectivePageBox(nPage, nTrim, boxMode);
        var nBox = nPage ? effectivePageBox(nPage, nTrim, boxMode) : effectivePageBox(rPage, rTrim, boxMode);
        var maxW = Math.max(rBox.widthPt, nBox.widthPt);
        var maxH = Math.max(rBox.heightPt, nBox.heightPt);
        var mismatch = !rPage || !nPage || Math.abs(rBox.widthPt - nBox.widthPt) > 1 || Math.abs(rBox.heightPt - nBox.heightPt) > 1;
        if (mismatch) {
          anySizeMismatch = true;
          var msg = 'Page ' + p + ' ' + (boxMode === 'trim' ? 'TrimBox' : 'MediaBox') + ' sizes differ (Ref ' +
            mm(rBox.widthPt) + '×' + mm(rBox.heightPt) + ' mm vs New ' + mm(nBox.widthPt) + '×' + mm(nBox.heightPt) + ' mm); scaled to fit.';
          if (!mismatchBanner) mismatchBanner = msg;
          else notices.push(msg);
        }

        var plan = computeDpi(maxW, maxH);
        if (plan.downscaled) {
          anyDownscaled = true;
          usedDpi = Math.min(usedDpi, plan.dpi);
          notices.push('Page ' + p + ': ' + plan.notice);
        }

        var blank = function () {
          var c = document.createElement('canvas');
          c.width = plan.widthPx;
          c.height = plan.heightPx;
          var cx = c.getContext('2d', { willReadFrequently: true });
          cx.fillStyle = '#ffffff';
          cx.fillRect(0, 0, c.width, c.height);
          return c;
        };

        var refCanvas = rPage ? await renderPageToCanvas(rPage, plan.widthPx, plan.heightPx, rTrim, boxMode) : blank();
        await nextFrame();
        var newCanvas = nPage ? await renderPageToCanvas(nPage, plan.widthPx, plan.heightPx, nTrim, boxMode) : blank();
        await nextFrame();

        var refImg = refCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, plan.widthPx, plan.heightPx).data;
        var newImg = newCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, plan.widthPx, plan.heightPx).data;
        var diff = await diffCanvasPixels(refImg, newImg, plan.widthPx, plan.heightPx, p, pct, offsetX, offsetY, worker);
        totalDiffMs += diff.ms || 0;
        diffEngine = diff.engine || diffEngine;

        pages.push({
          page: p,
          widthPx: plan.widthPx,
          heightPx: plan.heightPx,
          widthMm: mm(maxW),
          heightMm: mm(maxH),
          dpi: plan.dpi,
          usedTrim: rBox.usedTrim || nBox.usedTrim,
          refCanvas: refCanvas,
          newCanvas: newCanvas,
          diffCanvas: diff.diffCanvas,
          refImg: refImg,
          newImg: newImg,
          regions: diff.regions
        });
        allRegions = allRegions.concat(diff.regions);
      }
    } finally {
      if (refTask.destroy) refTask.destroy().catch(function () {});
      if (newTask.destroy) newTask.destroy().catch(function () {});
    }

    return {
      pageCount: pageCount,
      dpi: usedDpi,
      boxMode: boxMode,
      hasAnyTrimBox: hasAnyTrimBox,
      downscaled: anyDownscaled,
      sizeMismatch: anySizeMismatch,
      mismatchBanner: mismatchBanner,
      notices: notices,
      identical: allRegions.length === 0,
      diffMs: totalDiffMs,
      diffEngine: diffEngine,
      pages: pages,
      regions: allRegions
    };
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function drawRegionsOverlay(ctx, w, h, regions, activeId) {
    for (var i = 0; i < regions.length; i++) {
      var r = regions[i];
      var isAct = r.id === activeId;
      var rx = Math.round(r.x * w);
      var ry = Math.round(r.y * h);
      var rw = Math.max(8, Math.round(r.w * w));
      var rh = Math.max(8, Math.round(r.h * h));
      ctx.save();
      var color = r.decision === 'expected' ? '#38B26E' : r.decision === 'unexpected' ? '#E5484D' : '#E56B2D';
      ctx.strokeStyle = color;
      ctx.lineWidth = isAct ? 3.5 : 2;
      if (isAct) {
        ctx.fillStyle = color + '26';
        ctx.fillRect(rx, ry, rw, rh);
      }
      ctx.strokeRect(rx + 1, ry + 1, Math.max(2, rw - 2), Math.max(2, rh - 2));
      var tag = '#' + (i + 1);
      ctx.font = '600 11px "IBM Plex Mono", monospace';
      var tw = ctx.measureText(tag).width + 8;
      var ty = ry >= 16 ? ry - 15 : ry + 2;
      ctx.fillStyle = color;
      ctx.fillRect(rx, ty, tw, 15);
      ctx.fillStyle = '#111214';
      ctx.fillText(tag, rx + 4, ty + 11);
      ctx.restore();
    }
  }

  /**
   * Open the interactive Visual Compare modal for a job.
   * opts: { job, api, isLead, demoMode, onSave(payload), onClose() }
   */
  function openModal(opts) {
    var root = document.getElementById('vcModalRoot');
    if (!root) {
      root = document.createElement('div');
      root.id = 'vcModalRoot';
      document.body.appendChild(root);
    }

    var diffWorker = createDiffWorker();
    var state = {
      job: opts.job,
      mode: 'tri', // 'tri' (Ref | New | Diff) | 'side' | 'slider' | 'blink'
      boxMode: 'media', // 'media' | 'trim'
      offsetX: 0,
      offsetY: 0,
      alignNote: '',
      thresholdPct: DEFAULT_THRESHOLD_PCT,
      showBoxes: true,
      showRegions: true,
      zoom: 1,
      slider: 50,
      blinkShowNew: true,
      blinkPaused: false,
      blinkTimer: null,
      pageIdx: 0,
      activeRegionId: null,
      hoverReadout: 'Hover over artwork to inspect pixel colour Δ%',
      refName: 'sample-ref.pdf',
      newName: 'sample-new.pdf',
      refFileId: null,
      newFileId: null,
      refBuf: null,
      newBuf: null,
      refFolderName: '',
      newFolderName: '',
      refEntries: [],
      newEntries: [],
      refEntryId: '',
      newEntryId: '',
      fixLinks: [],
      result: null,
      status: 'Preparing visual compare…',
      error: '',
      platesOpen: false,
      platesLoading: false,
      platesError: '',
      platesCache: {},
      selectedPlate: 'composite'
    };

    // Build linkable fix/change notes from job data
    (opts.job.qcHistory || []).forEach(function (q) {
      if (q.result === 'fix') {
        state.fixLinks.push('Fix R' + (q.round || 1) + ': ' + (q.types || []).join(', ') + (q.note ? ' — ' + q.note : ''));
      }
    });
    (opts.job.changes || []).forEach(function (c) {
      state.fixLinks.push('Change (' + c.via + '): ' + c.summary);
    });

    function stopBlink() {
      if (state.blinkTimer) { clearInterval(state.blinkTimer); state.blinkTimer = null; }
    }
    function startBlink() {
      stopBlink();
      if (state.mode !== 'blink' || state.blinkPaused) return;
      state.blinkTimer = setInterval(function () {
        state.blinkShowNew = !state.blinkShowNew;
        paintStage();
      }, 600);
    }

    function cleanup() {
      stopBlink();
      if (diffWorker) { diffWorker.terminate(); diffWorker = null; }
      document.removeEventListener('keydown', onGlobalKey);
      root.innerHTML = '';
      if (opts.onClose) opts.onClose();
    }

    function onGlobalKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); cleanup(); return; }
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA')) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(state.zoom * 1.35); }
      else if (e.key === '-') { e.preventDefault(); setZoom(state.zoom / 1.35); }
      else if (e.key === '0') { e.preventDefault(); setZoom(1); }
    }
    document.addEventListener('keydown', onGlobalKey);

    function setZoom(next) {
      state.zoom = Math.min(6, Math.max(1, Math.round(next * 100) / 100));
      applyZoomStyle();
      var zl = root.querySelector('#vcZoomLbl');
      if (zl) zl.textContent = Math.round(state.zoom * 100) + '%';
    }

    function currentPage() {
      return state.result && state.result.pages[state.pageIdx] ? state.result.pages[state.pageIdx] : null;
    }

    function paintStage() {
      var pg = currentPage();
      if (!pg) return;
      var pageRegs = state.result.regions.filter(function (r) { return r.page === pg.page; });
      if (state.mode === 'tri' || state.mode === 'side') {
        var cRef = root.querySelector('#vcRefCanvas');
        var cNew = root.querySelector('#vcNewCanvas');
        var cDiff = root.querySelector('#vcDiffCanvas');
        if (cRef) {
          cRef.width = pg.widthPx; cRef.height = pg.heightPx;
          var rctx = cRef.getContext('2d');
          rctx.drawImage(pg.refCanvas, 0, 0);
          if (state.showBoxes) drawRegionsOverlay(rctx, pg.widthPx, pg.heightPx, pageRegs, state.activeRegionId);
        }
        if (cNew) {
          cNew.width = pg.widthPx; cNew.height = pg.heightPx;
          var nctx = cNew.getContext('2d');
          nctx.fillStyle = '#ffffff';
          nctx.fillRect(0, 0, pg.widthPx, pg.heightPx);
          nctx.drawImage(pg.newCanvas, -state.offsetX, -state.offsetY);
          if (state.showBoxes) drawRegionsOverlay(nctx, pg.widthPx, pg.heightPx, pageRegs, state.activeRegionId);
        }
        if (cDiff && pg.diffCanvas) {
          cDiff.width = pg.widthPx; cDiff.height = pg.heightPx;
          var dctx = cDiff.getContext('2d');
          dctx.drawImage(pg.diffCanvas, 0, 0);
          if (state.showBoxes) drawRegionsOverlay(dctx, pg.widthPx, pg.heightPx, pageRegs, state.activeRegionId);
        }
      } else {
        var cMain = root.querySelector('#vcMainCanvas');
        if (!cMain) return;
        cMain.width = pg.widthPx; cMain.height = pg.heightPx;
        var ctx = cMain.getContext('2d');
        if (state.mode === 'slider') {
          var splitX = Math.round((state.slider / 100) * pg.widthPx);
          ctx.drawImage(pg.refCanvas, 0, 0);
          if (splitX > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(0, 0, splitX, pg.heightPx);
            ctx.clip();
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, pg.widthPx, pg.heightPx);
            ctx.drawImage(pg.newCanvas, -state.offsetX, -state.offsetY);
            ctx.restore();
          }
          if (state.showBoxes) drawRegionsOverlay(ctx, pg.widthPx, pg.heightPx, pageRegs, state.activeRegionId);
          // Divider line
          ctx.save();
          ctx.strokeStyle = '#E56B2D';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(splitX, 0);
          ctx.lineTo(splitX, pg.heightPx);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, pg.widthPx, pg.heightPx);
          if (state.blinkShowNew) ctx.drawImage(pg.newCanvas, -state.offsetX, -state.offsetY);
          else ctx.drawImage(pg.refCanvas, 0, 0);
          if (state.showBoxes) drawRegionsOverlay(ctx, pg.widthPx, pg.heightPx, pageRegs, state.activeRegionId);
          var badge = root.querySelector('#vcBlinkLbl');
          if (badge) badge.textContent = state.blinkShowNew ? 'Showing: New PDF' : 'Showing: Reference PDF';
        }
      }
      applyZoomStyle();
    }

    function applyZoomStyle() {
      var panes = root.querySelectorAll('.vc-scroll canvas');
      for (var i = 0; i < panes.length; i++) {
        panes[i].style.width = Math.round(state.zoom * 100) + '%';
      }
    }

    function syncScrollPanes(src) {
      var boxes = root.querySelectorAll('.vc-scroll');
      var rx = src.scrollWidth > src.clientWidth ? src.scrollLeft / (src.scrollWidth - src.clientWidth) : 0;
      var ry = src.scrollHeight > src.clientHeight ? src.scrollTop / (src.scrollHeight - src.clientHeight) : 0;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (b === src) continue;
        if (b.scrollWidth > b.clientWidth) b.scrollLeft = Math.round(rx * (b.scrollWidth - b.clientWidth));
        if (b.scrollHeight > b.clientHeight) b.scrollTop = Math.round(ry * (b.scrollHeight - b.clientHeight));
      }
    }

    async function recomputeDiffOnly() {
      if (!state.result || !state.result.pages.length) return;
      var allRegions = [];
      var totalMs = 0;
      var engine = state.result.diffEngine || 'Main';
      for (var i = 0; i < state.result.pages.length; i++) {
        var pg = state.result.pages[i];
        var d = await diffCanvasPixels(pg.refImg, pg.newImg, pg.widthPx, pg.heightPx, pg.page, state.thresholdPct, state.offsetX, state.offsetY, diffWorker);
        pg.diffCanvas = d.diffCanvas;
        pg.regions = d.regions;
        totalMs += d.ms || 0;
        engine = d.engine || engine;
        allRegions = allRegions.concat(d.regions);
      }
      state.result.regions = allRegions;
      state.result.identical = allRegions.length === 0;
      state.result.diffMs = totalMs;
      state.result.diffEngine = engine;
      state.activeRegionId = allRegions[0] ? allRegions[0].id : null;
      renderModal();
    }

    async function runAutoAlign() {
      var pg = currentPage();
      if (!pg || !pg.refImg || !pg.newImg) return;
      var al = await autoAlignPixels(pg.refImg, pg.newImg, pg.widthPx, pg.heightPx, 4, diffWorker);
      state.offsetX = al.dx;
      state.offsetY = al.dy;
      state.alignNote = (al.dx || al.dy)
        ? 'Auto-aligned (' + (al.dx >= 0 ? '+' : '') + al.dx + ', ' + (al.dy >= 0 ? '+' : '') + al.dy + ' px · −' + al.improvedPct + '% noise)'
        : 'Already aligned (0, 0 px)';
      await recomputeDiffOnly();
    }

    function plateCacheKey(pageNum) {
      return [state.refName, state.newName, pageNum].join('|');
    }

    function loadDataUrlToCanvas(dataUrl, w, h) {
      return new Promise(function (resolve, reject) {
        var c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        var ctx2 = c.getContext('2d', { willReadFrequently: true });
        ctx2.fillStyle = '#ffffff';
        ctx2.fillRect(0, 0, w, h);
        if (!dataUrl) { resolve(c); return; }
        var img = new Image();
        img.onload = function () {
          ctx2.drawImage(img, 0, 0, w, h);
          resolve(c);
        };
        img.onerror = function () { reject(new Error('Could not decode separation plate PNG.')); };
        img.src = dataUrl;
      });
    }

    async function loadSeparationsForCurrentPage() {
      if (!opts.api || !state.result) return;
      var pg = currentPage();
      if (!pg) return;
      var key = plateCacheKey(pg.page);
      if (state.platesCache[key]) {
        state.platesOpen = true;
        renderModal();
        return;
      }
      state.platesOpen = true;
      state.platesLoading = true;
      state.platesError = '';
      renderModal();
      try {
        var qs = '?page=' + encodeURIComponent(pg.page) + '&dpi=72';
        var url = '/api/jobs/' + encodeURIComponent(opts.job.id) + '/separations' + qs;
        var postPdf = function (buf) {
          return fetch(url, {
            method: 'POST',
            headers: { 'content-type': 'application/pdf', 'x-studio-user-id': opts.userId || '' },
            body: buf
          }).then(function (r) {
            return r.json().catch(function () { return {}; }).then(function (d) {
              if (!r.ok) throw new Error(d.error || ('Server said ' + r.status));
              return d;
            });
          });
        };
        var r1 = await postPdf(state.refBuf);
        if (!r1.available) {
          state.platesCache[key] = {
            available: false,
            message: r1.message || 'Ghostscript (gs) is not installed on this server.',
            maxInkCoveragePct: r1.maxInkCoveragePct ?? null
          };
          state.platesLoading = false;
          renderModal();
          return;
        }
        var r2 = await postPdf(state.newBuf);
        var refRep = r1.report || null;
        var newRep = r2 && r2.available ? (r2.report || null) : null;
        var plateNames = [];
        var seen = {};
        var addNames = function (rep) {
          if (!rep || !Array.isArray(rep.plates)) return;
          rep.plates.forEach(function (pl) {
            if (!seen[pl.name]) { seen[pl.name] = true; plateNames.push(pl.name); }
          });
        };
        addNames(refRep);
        addNames(newRep);
        state.platesCache[key] = {
          available: true,
          maxInkCoveragePct: r2.maxInkCoveragePct ?? r1.maxInkCoveragePct ?? null,
          ref: refRep,
          neu: newRep,
          plateNames: plateNames
        };
      } catch (err) {
        state.platesError = 'Could not load separation plates: ' + (err && err.message ? err.message : String(err));
      } finally {
        state.platesLoading = false;
        renderModal();
      }
    }

    async function selectPlate(plateName) {
      var pg = currentPage();
      if (!pg) return;
      if (!pg._comp) {
        pg._comp = { refCanvas: pg.refCanvas, newCanvas: pg.newCanvas, refImg: pg.refImg, newImg: pg.newImg };
      }
      if (plateName === 'composite') {
        state.selectedPlate = 'composite';
        pg.refCanvas = pg._comp.refCanvas;
        pg.newCanvas = pg._comp.newCanvas;
        pg.refImg = pg._comp.refImg;
        pg.newImg = pg._comp.newImg;
        await recomputeDiffOnly();
        return;
      }
      var data = state.platesCache[plateCacheKey(pg.page)];
      if (!data || !data.available) return;
      var findPlate = function (rep) {
        if (!rep || !Array.isArray(rep.plates)) return null;
        return rep.plates.find(function (p) { return p.name === plateName; }) || null;
      };
      var refPl = findPlate(data.ref);
      var newPl = findPlate(data.neu);
      var refC = await loadDataUrlToCanvas(refPl ? refPl.dataUrl : null, pg.widthPx, pg.heightPx);
      var newC = await loadDataUrlToCanvas(newPl ? newPl.dataUrl : null, pg.widthPx, pg.heightPx);
      pg.refCanvas = refC;
      pg.newCanvas = newC;
      pg.refImg = refC.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, pg.widthPx, pg.heightPx).data;
      pg.newImg = newC.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, pg.widthPx, pg.heightPx).data;
      state.selectedPlate = plateName;
      await recomputeDiffOnly();
    }

    function renderModal() {
      var res = state.result;
      var pg = currentPage();
      var summaryHtml = '';
      if (res) {
        var exp = 0, unexp = 0, pend = 0;
        res.regions.forEach(function (r) {
          if (r.decision === 'expected') exp++;
          else if (r.decision === 'unexpected') unexp++;
          else pend++;
        });
        summaryHtml = res.identical
          ? '<span class="chip ok">✓ No visual changes</span>'
          : '<span class="chip acc">' + res.regions.length + ' region' + (res.regions.length === 1 ? '' : 's') + '</span>' +
            (exp ? '<span class="chip ok">' + exp + ' expected</span>' : '') +
            (unexp ? '<span class="chip bad">' + unexp + ' unexpected</span>' : '') +
            (pend ? '<span class="chip">' + pend + ' pending</span>' : '');
      }

      var mismatchHtml = res && res.mismatchBanner
        ? '<div class="vc-mismatch"><span>⚠ ' + esc(res.mismatchBanner) + '</span>' +
          (res.hasAnyTrimBox && state.boxMode === 'media'
            ? '<button class="btn s" type="button" data-vcbox="trim">Align by TrimBox</button>'
            : '') + '</div>'
        : '';

      var noticesHtml = res && res.notices.length
        ? '<div class="pdfchk-warn" style="margin:0">' + res.notices.map(esc).join('<br>') + '</div>'
        : '';

      var pageStripHtml = res && res.pageCount > 1
        ? '<div class="vc-pagestrip" role="tablist" aria-label="PDF pages">' +
          res.pages.map(function (pObj, idx) {
            var pRegs = res.regions.filter(function (r) { return r.page === pObj.page; });
            var hasUnexp = pRegs.some(function (r) { return r.decision === 'unexpected'; });
            var badge = pRegs.length === 0
              ? '<span class="chip ok">✓ Same</span>'
              : '<span class="chip ' + (hasUnexp ? 'bad' : 'acc') + '">' + pRegs.length + '</span>';
            return '<button class="vc-pbtn' + (idx === state.pageIdx ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (idx === state.pageIdx) + '" data-vcpage="' + idx + '">' +
              '<span class="mono">p.' + pObj.page + '</span>' + badge + '</button>';
          }).join('') + '</div>'
        : '';

      var pageNav = res && res.pageCount > 1
        ? '<div class="vc-pnav"><button class="btn s" type="button" data-vc="prevp"' + (state.pageIdx === 0 ? ' disabled' : '') + '>← Prev</button>' +
          '<span class="mono">Page ' + (state.pageIdx + 1) + ' of ' + res.pageCount + '</span>' +
          '<button class="btn s" type="button" data-vc="nextp"' + (state.pageIdx >= res.pageCount - 1 ? ' disabled' : '') + '>Next →</button></div>'
        : '';

      var modeControls = '<div class="choices" role="group" aria-label="Compare view mode">' +
        [['tri', '3-pane Diff'], ['side', 'Side by side'], ['slider', 'Overlay slider'], ['blink', 'Blink']].map(function (pair) {
          return '<button class="choice" type="button" data-vcmode="' + pair[0] + '" aria-pressed="' + (state.mode === pair[0]) + '">' + pair[1] + '</button>';
        }).join('') + '</div>';

      var boxControls = '<div class="choices" role="group" aria-label="Page box alignment">' +
        [['media', 'MediaBox'], ['trim', 'TrimBox']].map(function (pair) {
          return '<button class="choice" type="button" data-vcbox="' + pair[0] + '" aria-pressed="' + (state.boxMode === pair[0]) + '" title="' + (pair[0] === 'trim' ? 'Align and compare finished TrimBox artwork area' : 'Compare full sheet MediaBox') + '">' + pair[1] + '</button>';
        }).join('') + '</div>';

      var platesBtn = opts.api && res
        ? '<button class="choice" type="button" data-vc="plates" aria-pressed="' + state.platesOpen + '" title="Inspect individual Ghostscript RIP separation plates &amp; TAC%">Plates' + (state.selectedPlate !== 'composite' ? ': ' + esc(state.selectedPlate) : '') + '</button>'
        : '';

      var platesStripHtml = '';
      if (opts.api && res && pg && state.platesOpen) {
        var pData = state.platesCache[plateCacheKey(pg.page)];
        if (state.platesLoading) {
          platesStripHtml = '<div class="vc-platesbar"><span class="muted">Extracting RIP separation plates &amp; TAC% (Ghostscript)…</span></div>';
        } else if (state.platesError) {
          platesStripHtml = '<div class="vc-platesbar warn"><span>⚠ ' + esc(state.platesError) + '</span>' +
            '<button class="btn s" type="button" data-vc="plates">Hide</button></div>';
        } else if (pData && !pData.available) {
          platesStripHtml = '<div class="vc-platesbar warn"><span>⚠ ' + esc(pData.message) + '</span>' +
            '<button class="btn s" type="button" data-vc="plates">Hide</button></div>';
        } else if (pData && pData.available) {
          var newRep = pData.neu;
          var peakTac = newRep ? newRep.peakTacPct : (pData.ref ? pData.ref.peakTacPct : null);
          var lim = pData.maxInkCoveragePct;
          var tacCls = peakTac == null ? '' : (lim != null ? (peakTac > lim + 0.5 ? ' bad' : peakTac >= lim - 15 ? ' wait' : ' ok') : (peakTac > 320 ? ' wait' : ' ok'));
          var tacLbl = peakTac == null ? '' : '<span class="chip' + tacCls + '" title="Peak Total Area Coverage across all plates on New PDF">Peak TAC ' + peakTac.toFixed(1) + '%' + (lim != null ? ' / ' + lim + '%' : '') + '</span>';
          var plBtns = '<button class="vc-platebtn' + (state.selectedPlate === 'composite' ? ' active' : '') + '" type="button" data-vcplate="composite">Composite</button>' +
            pData.plateNames.map(function (nm) {
              var nPl = newRep && newRep.plates ? newRep.plates.find(function (x) { return x.name === nm; }) : null;
              var cov = nPl ? ' <small class="mono">' + nPl.avgCoveragePct.toFixed(1) + '%</small>' : ' <small class="mono muted">0%</small>';
              return '<button class="vc-platebtn' + (state.selectedPlate === nm ? ' active' : '') + '" type="button" data-vcplate="' + esc(nm) + '">' + esc(nm) + cov + '</button>';
            }).join('');
          platesStripHtml = '<div class="vc-platesbar" role="group" aria-label="Separation plates">' + tacLbl + '<div class="vc-platelist">' + plBtns + '</div></div>';
        }
      }

      var alignControls =
        '<div class="vc-align" title="Micro-shift New PDF (Shift+click for 5 px) or Auto-align ±4 px">' +
        '<button class="btn s vc-nudge" type="button" data-vcnudge="-1,0" aria-label="Nudge left">←</button>' +
        '<button class="btn s vc-nudge" type="button" data-vcnudge="0,-1" aria-label="Nudge up">↑</button>' +
        '<button class="btn s vc-nudge" type="button" data-vcnudge="0,1" aria-label="Nudge down">↓</button>' +
        '<button class="btn s vc-nudge" type="button" data-vcnudge="1,0" aria-label="Nudge right">→</button>' +
        '<span class="mono vc-off" id="vcOffLbl">X ' + (state.offsetX >= 0 ? '+' : '') + state.offsetX + ', Y ' + (state.offsetY >= 0 ? '+' : '') + state.offsetY + '</span>' +
        '<button class="btn s" type="button" data-vc="autoalign">Auto-align</button>' +
        ((state.offsetX || state.offsetY) ? '<button class="btn s" type="button" data-vc="alignreset" title="Reset shift to 0,0">0,0</button>' : '') +
        '</div>';

      var threshControls =
        '<div class="vc-tools">' +
        alignControls +
        '<label class="vc-thresh" title="Colour difference sensitivity (down to 1% colour diff)">' +
        '<span>Diff ≥</span>' +
        '<input id="vcThresh" type="range" min="1" max="25" step="1" value="' + state.thresholdPct + '" aria-label="Colour diff threshold percent">' +
        '<input id="vcThreshNum" class="field mono" type="number" min="1" max="50" step="1" value="' + state.thresholdPct + '" aria-label="Colour diff percent">%' +
        '</label>' +
        '<span class="vc-legend"><i class="vc-dot-ref"></i>Ref <i class="vc-dot-new"></i>New</span>' +
        '<label class="vc-boxchk"><input id="vcBoxes" type="checkbox"' + (state.showBoxes ? ' checked' : '') + '>Boxes</label>' +
        '<div class="vc-zoom">' +
        '<button class="btn s" type="button" data-vc="zout" title="Zoom out">−</button>' +
        '<span class="mono" id="vcZoomLbl">' + Math.round(state.zoom * 100) + '%</span>' +
        '<button class="btn s" type="button" data-vc="zin" title="Zoom in">+</button>' +
        '<button class="btn s" type="button" data-vc="zfit" title="Reset zoom">Fit</button>' +
        '</div>' +
        '</div>';

      var stageExtra = '';
      if (res && state.mode === 'slider') {
        stageExtra = '<div class="vc-sliderrow"><label for="vcSlider">Overlay split (<span id="vcSliderVal" class="mono">' + state.slider + '%</span> New / Reference)</label>' +
          '<input id="vcSlider" type="range" min="0" max="100" step="1" value="' + state.slider + '" aria-label="Overlay slider (use Left and Right arrow keys)"></div>';
      } else if (res && state.mode === 'blink') {
        stageExtra = '<div class="vc-sliderrow"><span id="vcBlinkLbl" class="chip">' + (state.blinkShowNew ? 'Showing: New PDF' : 'Showing: Reference PDF') + '</span>' +
          '<button class="btn s" type="button" data-vc="toggleblink">' + (state.blinkPaused ? 'Resume blink' : 'Pause blink') + '</button></div>';
      }

      var stageHtml = '';
      if (state.error) {
        stageHtml = '<div class="pdfres bad">' + esc(state.error) + '</div>';
      } else if (!res) {
        stageHtml = '<div class="vc-loading">' + esc(state.status) + '</div>';
      } else if (state.mode === 'tri') {
        stageHtml = '<div class="vc-tri">' +
          '<figure><figcaption>Reference · <span class="mono">' + esc(state.refName) + '</span></figcaption><div class="vc-scroll"><canvas id="vcRefCanvas"></canvas></div></figure>' +
          '<figure><figcaption>New · <span class="mono">' + esc(state.newName) + '</span></figcaption><div class="vc-scroll"><canvas id="vcNewCanvas"></canvas></div></figure>' +
          '<figure><figcaption>Pixel diff (≥' + state.thresholdPct + '%) · <span class="vc-red">Red Ref</span> / <span class="vc-blue">Blue New</span></figcaption><div class="vc-scroll"><canvas id="vcDiffCanvas"></canvas></div></figure>' +
          '</div>';
      } else if (state.mode === 'side') {
        stageHtml = '<div class="vc-side">' +
          '<figure><figcaption>Reference · <span class="mono">' + esc(state.refName) + '</span></figcaption><div class="vc-scroll"><canvas id="vcRefCanvas"></canvas></div></figure>' +
          '<figure><figcaption>New · <span class="mono">' + esc(state.newName) + '</span></figcaption><div class="vc-scroll"><canvas id="vcNewCanvas"></canvas></div></figure>' +
          '</div>';
      } else {
        stageHtml = '<div class="vc-single"><div class="vc-scroll"><canvas id="vcMainCanvas"></canvas></div></div>';
      }
      var pgDimStr = pg && pg.widthMm ? (pg.widthMm + '×' + pg.heightMm + ' mm · ' + (pg.usedTrim ? 'TrimBox' : 'MediaBox') + ' · ') : '';
      var readoutHtml = res
        ? '<footer class="vc-footer mono"><span id="vcReadout">' + esc(state.alignNote || state.hoverReadout) + '</span>' +
          '<span class="vc-hints">' + pgDimStr + res.dpi + ' dpi · ' + res.pageCount + 'p · diff ' + (res.diffMs || 0) + ' ms (' + (res.diffEngine || 'Main') + ') · Keys: +/−/0 zoom · ↑/↓ regions · E/U · Esc</span></footer>'
        : '';

      var regListHtml = '';
      if (res) {
        if (res.identical) {
          regListHtml = '<div class="pdfres ok">✓ No visual changes found between ' + esc(state.refName) + ' and ' + esc(state.newName) + ' at ' + res.dpi + ' dpi.</div>';
        } else {
          regListHtml = '<p class="muted" style="font-size:12px;margin:0 0 6px">Click or use ↑/↓ keys to inspect regions · press <b>E</b> (Expected) or <b>U</b> (Unexpected).</p>' +
            '<div class="vc-reglist" id="vcRegList" role="listbox" aria-label="Changed regions" tabindex="0">' +
            res.regions.map(function (r, idx) {
              var active = r.id === state.activeRegionId;
              var linkOpts = '<option value="">Link to fix / change note (optional)</option>' +
                state.fixLinks.map(function (l) {
                  return '<option value="' + esc(l) + '"' + (r.linkedTo === l ? ' selected' : '') + '>' + esc(l) + '</option>';
                }).join('');
              return '<div class="vc-reg' + (active ? ' active' : '') + '" role="option" aria-selected="' + active + '" data-regid="' + esc(r.id) + '">' +
                '<div class="vc-regtop"><span class="mono"><b>#' + (idx + 1) + '</b> · p.' + r.page + ' · ' + esc(r.position) + '</span>' +
                '<small class="mono">' + r.changedPixels + ' px</small></div>' +
                '<div class="vc-regbtns">' +
                '<button class="btn s' + (r.decision === 'expected' ? ' p' : '') + '" type="button" data-regdec="expected" data-regid="' + esc(r.id) + '">✓ Expected</button>' +
                '<button class="btn s' + (r.decision === 'unexpected' ? ' bad' : '') + '" type="button" data-regdec="unexpected" data-regid="' + esc(r.id) + '">⚠ Unexpected</button>' +
                '</div>' +
                (r.decision === 'expected'
                  ? '<select class="field vc-link" data-reglink="' + esc(r.id) + '" aria-label="Link expected region to fix or change">' + linkOpts + '</select>'
                  : '') +
                '</div>';
            }).join('') +
            '</div>';
        }
      }

      var canSave = res && (!opts.api || opts.isLead);
      var entryOpt = function (e, selId) {
        var tag = e.isPdf ? 'PDF' : '.ai';
        return '<option value="' + esc(e.id) + '"' + (e.id === selId ? ' selected' : '') + '>[' + tag + '] ' + esc(e.relPath) + ' (' + fmtSize(e.size) + ')</option>';
      };
      var refDrop = state.refEntries.length
        ? '<select class="field vc-fsel" id="vcRefSel" aria-label="Reference file from folder">' + state.refEntries.map(function (e) { return entryOpt(e, state.refEntryId); }).join('') + '</select>'
        : '<span class="mono vc-curfile" title="' + esc(state.refName) + '">' + esc(state.refName || 'None') + '</span>';
      var newDrop = state.newEntries.length
        ? '<select class="field vc-fsel" id="vcNewSel" aria-label="New file from folder">' + state.newEntries.map(function (e) { return entryOpt(e, state.newEntryId); }).join('') + '</select>'
        : '<span class="mono vc-curfile" title="' + esc(state.newName) + '">' + esc(state.newName || 'None') + '</span>';
      var folderBar =
        '<div class="vc-fbar">' +
        '<div class="vc-fslot" data-vcdrop="ref"><span class="vc-flbl">Ref' + (state.refFolderName ? ' · ' + esc(state.refFolderName) : '') + '</span>' + refDrop +
        '<label class="btn s" title="Pick a folder for Reference PDF/.ai files"><input type="file" id="vcPickRefDir" webkitdirectory directory multiple hidden>Folder…</label>' +
        '<label class="btn s" title="Pick a single Reference PDF or .ai file"><input type="file" id="vcPickRef" accept=".pdf,.ai,application/pdf" hidden>File…</label></div>' +
        '<button class="btn s" type="button" data-vc="swap" title="Swap Reference and New">⇄</button>' +
        '<div class="vc-fslot" data-vcdrop="new"><span class="vc-flbl">New' + (state.newFolderName ? ' · ' + esc(state.newFolderName) : '') + '</span>' + newDrop +
        '<label class="btn s" title="Pick a folder for New PDF/.ai files"><input type="file" id="vcPickNewDir" webkitdirectory directory multiple hidden>Folder…</label>' +
        '<label class="btn s" title="Pick a single New PDF or .ai file"><input type="file" id="vcPickNew" accept=".pdf,.ai,application/pdf" hidden>File…</label></div>' +
        '</div>';

      var sidePanelHtml = state.showRegions
        ? '<aside class="vc-sidepanel"><h3>Changed regions' + (res ? ' <span class="mono">' + res.regions.length + '</span>' : '') + '</h3>' +
          regListHtml +
          '<div class="vc-savebar">' +
          (canSave ? '<button class="btn p" type="button" data-vc="save">Save decision</button>' : '') +
          '<button class="btn" type="button" data-vc="close">Close</button>' +
          '</div></aside>'
        : '';

      root.innerHTML =
        '<div class="vc-fullscreen" role="dialog" aria-modal="true" aria-labelledby="vcTitle">' +
        '<header class="vc-hdr">' +
        '<div class="vc-toprow">' +
        '<span class="vc-brand mono">Visual compare · ' + esc(opts.job.jobNumber) + '</span>' +
        '<h2 id="vcTitle" tabindex="-1">' + esc(opts.job.jobName) + '</h2>' +
        '<div class="vc-chips">' + summaryHtml + '</div>' +
        '<span class="vc-sp"></span>' +
        '<button class="btn s" type="button" data-vc="toggleregs" aria-pressed="' + state.showRegions + '">' + (state.showRegions ? 'Hide regions' : 'Regions' + (res ? ' (' + res.regions.length + ')' : '')) + '</button>' +
        (canSave && !state.showRegions ? '<button class="btn s p" type="button" data-vc="save">Save decision</button>' : '') +
        '<button class="btn s" type="button" data-vc="close" aria-label="Close visual compare">✕ Close</button>' +
        '</div>' +
        '<div class="vc-bar">' + modeControls + boxControls + platesBtn + pageNav +
        '<label class="btn s p" title="Open one job folder containing multiple PDF / .ai files to compare"><input type="file" id="vcPickSameDir" webkitdirectory directory multiple hidden>Open folder (same)…</label>' +
        threshControls +
        '</div>' + folderBar + '</header>' +
        '<div class="vc-workspace' + (state.showRegions ? '' : ' full') + '">' +
        '<div class="vc-stagewrap">' + mismatchHtml + noticesHtml + platesStripHtml + pageStripHtml + stageExtra + stageHtml + '</div>' +
        sidePanelHtml +
        '</div>' + readoutHtml + '</div>';

      if (pg) paintStage();
      // Wire synchronized scroll across all visible panes
      var scrollBoxes = root.querySelectorAll('.vc-scroll');
      for (var si = 0; si < scrollBoxes.length; si++) {
        scrollBoxes[si].onscroll = function () { syncScrollPanes(this); };
      }
      startBlink();
    }

    async function runCompare() {
      if (!state.refBuf || !state.newBuf) {
        state.status = 'Choose both a Reference PDF and a New PDF above to compare.';
        state.result = null;
        renderModal();
        return;
      }
      state.error = '';
      state.result = null;
      state.selectedPlate = 'composite';
      state.status = 'Comparing PDFs at 100 dpi…';
      renderModal();
      try {
        var r = await compareBuffers(state.refBuf, state.newBuf, function (msg) {
          state.status = msg;
          var el = root.querySelector('.vc-loading');
          if (el) el.textContent = msg;
        }, state.thresholdPct, {
          boxMode: state.boxMode,
          offsetX: state.offsetX,
          offsetY: state.offsetY,
          worker: diffWorker
        });
        state.result = r;
        state.pageIdx = 0;
        state.activeRegionId = r.regions[0] ? r.regions[0].id : null;
        renderModal();
      } catch (err) {
        state.error = 'Could not compare PDFs: ' + (err && err.message ? err.message : String(err));
        renderModal();
      }
    }

    function setRegionDecision(regId, dec) {
      if (!state.result) return;
      for (var i = 0; i < state.result.regions.length; i++) {
        if (state.result.regions[i].id === regId) {
          state.result.regions[i].decision = dec;
          state.activeRegionId = regId;
          state.pageIdx = Math.max(0, state.result.regions[i].page - 1);
          break;
        }
      }
      renderModal();
      var list = root.querySelector('#vcRegList');
      if (list) list.focus();
    }

    root.onclick = function (e) {
      var close = e.target.closest('[data-vc="close"]');
      if (close) { cleanup(); return; }
      var mBtn = e.target.closest('[data-vcmode]');
      if (mBtn) {
        state.mode = mBtn.dataset.vcmode;
        renderModal();
        if (state.mode === 'slider') {
          var sl = root.querySelector('#vcSlider');
          if (sl) sl.focus();
        }
        return;
      }
      var boxBtn = e.target.closest('[data-vcbox]');
      if (boxBtn) {
        var nextBox = boxBtn.dataset.vcbox === 'trim' ? 'trim' : 'media';
        if (state.boxMode !== nextBox) {
          state.boxMode = nextBox;
          state.offsetX = 0;
          state.offsetY = 0;
          state.alignNote = '';
          runCompare();
        }
        return;
      }
      var pBtn = e.target.closest('[data-vcpage]');
      if (pBtn && state.result) {
        var pi = Number(pBtn.dataset.vcpage);
        if (Number.isFinite(pi) && pi >= 0 && pi < state.result.pageCount) {
          state.pageIdx = pi;
          state.selectedPlate = 'composite';
          renderModal();
        }
        return;
      }
      var plBtn = e.target.closest('[data-vcplate]');
      if (plBtn) {
        selectPlate(plBtn.dataset.vcplate);
        return;
      }
      var nudgeBtn = e.target.closest('[data-vcnudge]');
      if (nudgeBtn) {
        var parts = nudgeBtn.dataset.vcnudge.split(',').map(Number);
        var mult = e.shiftKey ? 5 : 1;
        state.offsetX = Math.max(-25, Math.min(25, state.offsetX + (parts[0] || 0) * mult));
        state.offsetY = Math.max(-25, Math.min(25, state.offsetY + (parts[1] || 0) * mult));
        state.alignNote = 'Manual shift (' + (state.offsetX >= 0 ? '+' : '') + state.offsetX + ', ' + (state.offsetY >= 0 ? '+' : '') + state.offsetY + ' px)';
        recomputeDiffOnly();
        return;
      }
      var act = e.target.closest('[data-vc]');
      if (act) {
        var v = act.dataset.vc;
        if (v === 'autoalign') { runAutoAlign(); return; }
        if (v === 'alignreset') { state.offsetX = 0; state.offsetY = 0; state.alignNote = ''; recomputeDiffOnly(); return; }
        if (v === 'plates') {
          if (state.platesOpen) {
            state.platesOpen = false;
            if (state.selectedPlate !== 'composite') selectPlate('composite');
            else renderModal();
          } else {
            loadSeparationsForCurrentPage();
          }
          return;
        }
        if (v === 'prevp' && state.pageIdx > 0) { state.pageIdx--; state.selectedPlate = 'composite'; renderModal(); return; }
        if (v === 'nextp' && state.result && state.pageIdx < state.result.pageCount - 1) { state.pageIdx++; state.selectedPlate = 'composite'; renderModal(); return; }
        if (v === 'toggleblink') { state.blinkPaused = !state.blinkPaused; renderModal(); return; }
        if (v === 'toggleregs') { state.showRegions = !state.showRegions; renderModal(); return; }
        if (v === 'zin') { setZoom(state.zoom * 1.4); return; }
        if (v === 'zout') { setZoom(state.zoom / 1.4); return; }
        if (v === 'zfit') { setZoom(1); return; }
        if (v === 'swap') {
          var tmpBuf = state.refBuf; state.refBuf = state.newBuf; state.newBuf = tmpBuf;
          var tmpName = state.refName; state.refName = state.newName; state.newName = tmpName;
          var tmpFid = state.refFileId; state.refFileId = state.newFileId; state.newFileId = tmpFid;
          var tmpF = state.refFolderName; state.refFolderName = state.newFolderName; state.newFolderName = tmpF;
          var tmpEnt = state.refEntries; state.refEntries = state.newEntries; state.newEntries = tmpEnt;
          var tmpEid = state.refEntryId; state.refEntryId = state.newEntryId; state.newEntryId = tmpEid;
          runCompare();
          return;
        }
        if (v === 'save' && state.result && opts.onSave) {
          opts.onSave({
            refFileId: state.refFileId || undefined,
            refFileName: state.refName,
            newFileId: state.newFileId || undefined,
            newFileName: state.newName,
            pageCount: state.result.pageCount,
            dpi: state.result.dpi,
            downscaled: state.result.downscaled,
            sizeMismatch: state.result.sizeMismatch,
            identical: state.result.identical,
            regions: state.result.regions
          });
          cleanup();
          return;
        }
      }
      var decBtn = e.target.closest('[data-regdec]');
      if (decBtn) {
        setRegionDecision(decBtn.dataset.regid, decBtn.dataset.regdec);
        return;
      }
      var regCard = e.target.closest('[data-regid]');
      if (regCard && !e.target.closest('select')) {
        state.activeRegionId = regCard.dataset.regid;
        if (state.result) {
          var found = state.result.regions.find(function (x) { return x.id === state.activeRegionId; });
          if (found) state.pageIdx = Math.max(0, found.page - 1);
        }
        renderModal();
      }
    };

    root.oninput = function (e) {
      if (e.target.id === 'vcSlider') {
        state.slider = Number(e.target.value) || 0;
        var lbl = root.querySelector('#vcSliderVal');
        if (lbl) lbl.textContent = state.slider + '%';
        paintStage();
      } else if (e.target.id === 'vcThresh') {
        var val = Math.min(50, Math.max(1, Number(e.target.value) || 1));
        state.thresholdPct = val;
        var num = root.querySelector('#vcThreshNum');
        if (num) num.value = String(val);
      }
    };

    root.onmousemove = function (e) {
      if (!e.target || e.target.tagName !== 'CANVAS') return;
      var pg = currentPage();
      if (!pg || !pg.refImg || !pg.newImg) return;
      var rect = e.target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var px = Math.min(pg.widthPx - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * pg.widthPx)));
      var py = Math.min(pg.heightPx - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * pg.heightPx)));
      var idx = (py * pg.widthPx + px) * 4;
      var nx = Math.min(pg.widthPx - 1, Math.max(0, px + state.offsetX));
      var ny = Math.min(pg.heightPx - 1, Math.max(0, py + state.offsetY));
      var nidx = (ny * pg.widthPx + nx) * 4;
      var r1 = pg.refImg[idx], g1 = pg.refImg[idx + 1], b1 = pg.refImg[idx + 2];
      var r2 = pg.newImg[nidx], g2 = pg.newImg[nidx + 1], b2 = pg.newImg[nidx + 2];
      var maxD = Math.max(Math.abs(r1 - r2), Math.abs(g1 - g2), Math.abs(b1 - b2));
      var pct = Math.round((maxD / 255) * 1000) / 10;
      state.alignNote = '';
      state.hoverReadout = 'px (' + px + ',' + py + ') · Ref RGB(' + r1 + ',' + g1 + ',' + b1 + ') vs New RGB(' + r2 + ',' + g2 + ',' + b2 + ') · Δ ' + pct.toFixed(1) + '%';
      var out = root.querySelector('#vcReadout');
      if (out) out.textContent = state.hoverReadout;
    };

    root.onchange = function (e) {
      var t = e.target;
      if (t.id === 'vcThresh' || t.id === 'vcThreshNum') {
        state.thresholdPct = Math.min(50, Math.max(1, Math.round(Number(t.value) || 1)));
        recomputeDiffOnly();
        return;
      }
      if (t.id === 'vcBoxes') {
        state.showBoxes = !!t.checked;
        paintStage();
        return;
      }
      if (t.dataset.reglink && state.result) {
        var r = state.result.regions.find(function (x) { return x.id === t.dataset.reglink; });
        if (r) r.linkedTo = t.value;
        return;
      }
      if (t.id === 'vcPickSameDir') {
        var parsedSame = extractFolderEntries(t.files);
        t.value = '';
        if (!parsedSame.entries.length) {
          state.error = 'No .pdf or .ai files were found in "' + parsedSame.folderName + '".';
          renderModal();
          return;
        }
        state.refFolderName = parsedSame.folderName;
        state.newFolderName = parsedSame.folderName;
        state.refEntries = parsedSame.entries;
        state.newEntries = parsedSame.entries;
        var pair = pickDefaultPair(parsedSame.entries);
        state.refEntryId = pair.ref ? pair.ref.id : '';
        state.newEntryId = pair.neu ? pair.neu.id : '';
        state.refFileId = null;
        state.newFileId = null;
        Promise.all([
          pair.ref ? pair.ref.file.arrayBuffer() : Promise.resolve(null),
          pair.neu ? pair.neu.file.arrayBuffer() : Promise.resolve(null)
        ]).then(function (bufs) {
          if (bufs[0]) { state.refBuf = bufs[0]; state.refName = pair.ref.name; }
          if (bufs[1]) { state.newBuf = bufs[1]; state.newName = pair.neu.name; }
          runCompare();
        });
        return;
      }
      if (t.id === 'vcPickRefDir' || t.id === 'vcPickNewDir') {
        var isRefDir = t.id === 'vcPickRefDir';
        var parsedDir = extractFolderEntries(t.files);
        t.value = '';
        if (!parsedDir.entries.length) {
          state.error = 'No .pdf or .ai files were found in "' + parsedDir.folderName + '".';
          renderModal();
          return;
        }
        var chosen = isRefDir ? (pickDefaultPair(parsedDir.entries).ref || parsedDir.entries[0]) : (pickDefaultPair(parsedDir.entries).neu || parsedDir.entries[0]);
        if (isRefDir) {
          state.refFolderName = parsedDir.folderName;
          state.refEntries = parsedDir.entries;
          state.refEntryId = chosen.id;
          state.refFileId = null;
        } else {
          state.newFolderName = parsedDir.folderName;
          state.newEntries = parsedDir.entries;
          state.newEntryId = chosen.id;
          state.newFileId = null;
        }
        chosen.file.arrayBuffer().then(function (ab) {
          if (isRefDir) { state.refBuf = ab; state.refName = chosen.name; }
          else { state.newBuf = ab; state.newName = chosen.name; }
          runCompare();
        });
        return;
      }
      if (t.id === 'vcRefSel' || t.id === 'vcNewSel') {
        var isRefSel = t.id === 'vcRefSel';
        var list = isRefSel ? state.refEntries : state.newEntries;
        var hit = list.find(function (x) { return x.id === t.value; });
        if (!hit) return;
        if (isRefSel) { state.refEntryId = hit.id; state.refFileId = null; }
        else { state.newEntryId = hit.id; state.newFileId = null; }
        hit.file.arrayBuffer().then(function (ab) {
          if (isRefSel) { state.refBuf = ab; state.refName = hit.name; }
          else { state.newBuf = ab; state.newName = hit.name; }
          runCompare();
        });
        return;
      }
      if (t.id === 'vcPickRef' || t.id === 'vcPickNew') {
        var f = t.files && t.files[0];
        if (!f) return;
        f.arrayBuffer().then(function (ab) {
          if (t.id === 'vcPickRef') {
            state.refBuf = ab; state.refName = f.name; state.refFileId = null;
            state.refFolderName = ''; state.refEntries = []; state.refEntryId = '';
          } else {
            state.newBuf = ab; state.newName = f.name; state.newFileId = null;
            state.newFolderName = ''; state.newEntries = []; state.newEntryId = '';
          }
          runCompare();
        });
      }
    };

    root.ondragover = function (e) {
      if (e.target.closest && e.target.closest('[data-vcdrop]')) {
        e.preventDefault();
      }
    };
    root.ondrop = function (e) {
      var slot = e.target.closest && e.target.closest('[data-vcdrop]');
      if (!slot) return;
      e.preventDefault();
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f || !/\.(pdf|ai)$/i.test(f.name)) return;
      var isRef = slot.dataset.vcdrop === 'ref';
      f.arrayBuffer().then(function (ab) {
        if (isRef) { state.refBuf = ab; state.refName = f.name; state.refFileId = null; state.refEntries = []; state.refFolderName = ''; }
        else { state.newBuf = ab; state.newName = f.name; state.newFileId = null; state.newEntries = []; state.newFolderName = ''; }
        runCompare();
      });
    };

    root.onkeydown = function (e) {
      // Keyboard support for slider: Left/Right by 2% (Shift = 10%)
      if (e.target.id === 'vcSlider') {
        var step = e.shiftKey ? 10 : 2;
        if (e.key === 'ArrowLeft') { e.preventDefault(); state.slider = Math.max(0, state.slider - step); e.target.value = String(state.slider); root.oninput({ target: e.target }); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); state.slider = Math.min(100, state.slider + step); e.target.value = String(state.slider); root.oninput({ target: e.target }); return; }
      }
      // Keyboard support for region list: ArrowDown/ArrowUp navigate, E = Expected, U = Unexpected
      if (e.target.closest && e.target.closest('#vcRegList') && state.result && state.result.regions.length) {
        var regs = state.result.regions;
        var idx = regs.findIndex(function (x) { return x.id === state.activeRegionId; });
        if (idx < 0) idx = 0;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          var next = regs[(idx + 1) % regs.length];
          state.activeRegionId = next.id;
          state.pageIdx = Math.max(0, next.page - 1);
          renderModal();
          var l1 = root.querySelector('#vcRegList'); if (l1) l1.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          var prev = regs[(idx - 1 + regs.length) % regs.length];
          state.activeRegionId = prev.id;
          state.pageIdx = Math.max(0, prev.page - 1);
          renderModal();
          var l2 = root.querySelector('#vcRegList'); if (l2) l2.focus();
        } else if (e.key === 'e' || e.key === 'E') {
          e.preventDefault();
          setRegionDecision(regs[idx].id, 'expected');
        } else if (e.key === 'u' || e.key === 'U') {
          e.preventDefault();
          setRegionDecision(regs[idx].id, 'unexpected');
        }
      }
    };

    renderModal();

    // Auto-load PDFs: server sources if available, otherwise sample PDFs in demo mode
    (async function initSources() {
      try {
        var loadedRef = false, loadedNew = false;
        if (opts.api) {
          var meta = await opts.api.req('GET', '/api/jobs/' + encodeURIComponent(opts.job.id) + '/visual-compare');
          if (meta && Array.isArray(meta.fixLinks) && meta.fixLinks.length) {
            state.fixLinks = meta.fixLinks;
          }
          if (meta && meta.refPdf && meta.refPdf.url) {
            var r1 = await fetch(meta.refPdf.url, { headers: { 'x-studio-user-id': opts.userId || '' } });
            if (r1.ok) { state.refBuf = await r1.arrayBuffer(); state.refName = meta.refPdf.fileName; state.refFileId = meta.refPdf.fileId; loadedRef = true; }
          }
          if (meta && meta.newPdf && meta.newPdf.url) {
            var r2 = await fetch(meta.newPdf.url, { headers: { 'x-studio-user-id': opts.userId || '' } });
            if (r2.ok) { state.newBuf = await r2.arrayBuffer(); state.newName = meta.newPdf.fileName; state.newFileId = meta.newPdf.fileId; loadedNew = true; }
          }
        }
        if ((!loadedRef || !loadedNew) && opts.demoMode !== false) {
          var base = new URL('.', window.location.href);
          if (!loadedRef) {
            var sr = await fetch(new URL('data/sample-ref.pdf', base).href);
            if (sr.ok) { state.refBuf = await sr.arrayBuffer(); state.refName = 'NRD-24208_v0_approved.pdf (sample)'; loadedRef = true; }
          }
          if (!loadedNew) {
            var sn = await fetch(new URL('data/sample-new.pdf', base).href);
            if (sn.ok) { state.newBuf = await sn.arrayBuffer(); state.newName = 'NRD-24208_v1_new.pdf (sample)'; loadedNew = true; }
          }
        }
        await runCompare();
      } catch (err) {
        state.error = 'Could not load PDFs: ' + (err && err.message ? err.message : String(err));
        renderModal();
      }
    })();
  }

  window.VisualCompare = {
    openModal: openModal,
    compareBuffers: compareBuffers,
    computeDpi: computeDpi
  };
})();

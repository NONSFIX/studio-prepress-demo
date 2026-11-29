/*
 * Studio PM — Visual Compare Web Worker (Slice 28).
 * Performs Red/Blue pixel diffing, coarse-grid region grouping, and ±N px auto-alignment
 * off the main UI thread so large high-DPI packaging PDFs never freeze the browser tab.
 */
'use strict';

var DEFAULT_THRESHOLD_PCT = 5;
var MIN_CELL_RATIO = 0.015;

function tolFromPct(pct) {
  var clamped = Math.min(100, Math.max(0, Number(pct) || 0));
  if (clamped <= 0) return 0;
  return Math.max(1, Math.floor((clamped / 100) * 255));
}

function posLabel(x, y, w, h) {
  var cx = x + w / 2;
  var cy = y + h / 2;
  var v = cy < 0.33 ? 'top' : cy > 0.67 ? 'bottom' : 'middle';
  var hz = cx < 0.33 ? 'left' : cx > 0.67 ? 'right' : 'center';
  if (v === 'middle' && hz === 'center') return 'center';
  return v + '-' + hz;
}

function runDiff(refData, newData, width, height, pageNum, thresholdPct, offsetX, offsetY) {
  var tol = tolFromPct(thresholdPct == null ? DEFAULT_THRESHOLD_PCT : thresholdPct);
  var ox = Math.round(offsetX || 0);
  var oy = Math.round(offsetY || 0);
  var cell = Math.max(8, Math.round(Math.min(width, height) / 36));
  var cols = Math.max(1, Math.ceil(width / cell));
  var rows = Math.max(1, Math.ceil(height / cell));
  var cellCounts = new Uint32Array(cols * rows);
  var minCellPixels = tol <= 3 ? 2 : Math.max(2, Math.floor(cell * cell * MIN_CELL_RATIO));
  var totalChanged = 0;

  var diffRgba = new Uint8ClampedArray(width * height * 4);

  for (var y = 0; y < height; y++) {
    var ny = y + oy;
    var gy = Math.floor(y / cell);
    var rRow = y * width * 4;
    var inY = ny >= 0 && ny < height;
    var nRow = ny * width * 4;
    for (var x = 0; x < width; x++) {
      var ri = rRow + x * 4;
      var nx = x + ox;
      if (!inY || nx < 0 || nx >= width) {
        diffRgba[ri] = 245; diffRgba[ri + 1] = 245; diffRgba[ri + 2] = 245; diffRgba[ri + 3] = 255;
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
          diffRgba[ri] = 220; diffRgba[ri + 1] = 32; diffRgba[ri + 2] = 38; diffRgba[ri + 3] = 255;
        } else {
          diffRgba[ri] = 29; diffRgba[ri + 1] = 78; diffRgba[ri + 2] = 228; diffRgba[ri + 3] = 255;
        }
      } else {
        diffRgba[ri] = Math.round(255 - (255 - r2) * 0.12);
        diffRgba[ri + 1] = Math.round(255 - (255 - g2) * 0.12);
        diffRgba[ri + 2] = Math.round(255 - (255 - b2) * 0.12);
        diffRgba[ri + 3] = 255;
      }
    }
  }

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

  return {
    identical: regions.length === 0,
    changedPixels: totalChanged,
    regions: regions,
    diffRgba: diffRgba
  };
}

function runAutoAlign(refData, newData, width, height, maxShift) {
  var limit = Math.max(0, Math.min(12, Math.round(maxShift == null ? 4 : maxShift)));
  if (limit === 0 || width <= limit * 2 + 4 || height <= limit * 2 + 4) {
    return { dx: 0, dy: 0, improvedPct: 0 };
  }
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
  var zeroScore = score(0, 0, fineStep);
  if (zeroScore === 0) return { dx: 0, dy: 0, improvedPct: 0 };
  var bestDx = 0, bestDy = 0, bestScore = zeroScore;
  for (var fdy = Math.max(-limit, cDy - 1); fdy <= Math.min(limit, cDy + 1); fdy++) {
    for (var fdx = Math.max(-limit, cDx - 1); fdx <= Math.min(limit, cDx + 1); fdx++) {
      var fsc = score(fdx, fdy, fineStep);
      if (fsc < bestScore || (fsc === bestScore && Math.abs(fdx) + Math.abs(fdy) < Math.abs(bestDx) + Math.abs(bestDy))) {
        bestScore = fsc; bestDx = fdx; bestDy = fdy;
      }
    }
  }
  var improvedPct = zeroScore > 0 ? Math.round(((zeroScore - bestScore) / zeroScore) * 1000) / 10 : 0;
  if (improvedPct < 15) return { dx: 0, dy: 0, improvedPct: 0 };
  return { dx: bestDx, dy: bestDy, improvedPct: improvedPct };
}

self.onmessage = function (e) {
  var msg = e.data || {};
  var t0 = Date.now();
  try {
    if (msg.type === 'diff') {
      var res = runDiff(msg.refData, msg.newData, msg.width, msg.height, msg.pageNum, msg.thresholdPct, msg.offsetX, msg.offsetY);
      self.postMessage(
        {
          id: msg.id,
          type: 'diff',
          ok: true,
          ms: Date.now() - t0,
          identical: res.identical,
          changedPixels: res.changedPixels,
          regions: res.regions,
          diffRgba: res.diffRgba
        },
        [res.diffRgba.buffer]
      );
    } else if (msg.type === 'autoalign') {
      var al = runAutoAlign(msg.refData, msg.newData, msg.width, msg.height, msg.maxShift);
      self.postMessage({
        id: msg.id,
        type: 'autoalign',
        ok: true,
        ms: Date.now() - t0,
        dx: al.dx,
        dy: al.dy,
        improvedPct: al.improvedPct
      });
    }
  } catch (err) {
    self.postMessage({ id: msg.id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};

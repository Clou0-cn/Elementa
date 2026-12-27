/* ELEMENTA · intro
   A compact 118-cell lattice fills H → Og on a light technical drawing, keeping
   the original timed sweep. The percentage beside it is separate and real: it
   is measured from completed page assets (CSS, scripts, the two self-hosted
   fonts) weighted by file size. The overlay leaves after the first full sweep
   coincides with genuinely ready resources. ?skipintro skips it entirely. */
(() => {
  'use strict';

  const root = document.documentElement;
  const loader = document.getElementById('pageLoader');
  const shell = document.getElementById('siteShell');
  const home = window.ElementaHome;

  const skip = new URLSearchParams(location.search).has('skipintro') || !root.classList.contains('is-loading');

  function releaseShell() {
    if (!shell) return;
    shell.inert = false;
    shell.removeAttribute('inert');
    shell.removeAttribute('aria-hidden');
  }

  if (skip || !loader) {
    if (loader) loader.hidden = true;
    root.classList.remove('is-loading');
    releaseShell();
    if (home) requestAnimationFrame(() => home.reveal());
    return;
  }

  // While the overlay is up, the homepage underneath is visible to no one yet.
  if (shell) {
    shell.inert = true;
    shell.setAttribute('inert', '');
    shell.setAttribute('aria-hidden', 'true');
  }

  // ── the lattice ─────────────────────────────────────────────────────────
  const layoutFor = (z) => {
    if (z === 1) return [1, 1];
    if (z === 2) return [18, 1];
    if (z <= 4) return [z - 2, 2];
    if (z <= 10) return [z + 8, 2];
    if (z <= 12) return [z - 10, 3];
    if (z <= 18) return [z, 3];
    if (z <= 36) return [z - 18, 4];
    if (z <= 54) return [z - 36, 5];
    if (z <= 56) return [z - 54, 6];
    if (z <= 71) return [z - 54, 8];
    if (z <= 86) return [z - 68, 6];
    if (z <= 88) return [z - 86, 7];
    if (z <= 103) return [z - 86, 9];
    return [z - 100, 7];
  };

  const table = document.getElementById('introTable');
  const cells = [];
  for (let z = 1; z <= 118; z++) {
    const cell = document.createElement('span');
    const [col, row] = layoutFor(z);
    cell.className = 'mcell';
    cell.style.gridColumn = String(col);
    cell.style.gridRow = String(row);
    cell.setAttribute('aria-hidden', 'true');
    table.appendChild(cell);
    cells[z] = cell;
  }
  // Keep the two range notes in their original places; they are annotations,
  // not element cells, so they never take part in the fill.
  for (const [row, text] of [[6, '57–71'], [7, '89–103']]) {
    const note = document.createElement('span');
    note.className = 'mcell is-placeholder';
    note.style.gridColumn = '3';
    note.style.gridRow = String(row);
    note.textContent = text;
    note.setAttribute('aria-hidden', 'true');
    table.appendChild(note);
  }

  // ── straight-rail HUD lettering, built at the real viewport size ─────────
  const svg = document.getElementById('loaderLines');
  let progressText = null;
  let progressPrefix = '';
  let lastFilled = -1;
  let lastPercent = -1;
  let shownPercent = 0;

  // A straight interface rule with a shallow chamfered centre bay, matching
  // the reference's top / bottom rails. Every part is a straight line segment.
  function steppedPath(W, outerY, innerY, dy = 0) {
    const inset = Math.max(12, W * 0.0135);
    const run = Math.abs(innerY - outerY);
    const centre = W / 2;
    const halfBay = W * 0.133;
    const bayIn = centre - halfBay;
    const bayOut = centre + halfBay;
    const n = (value) => value.toFixed(1);
    return [
      `M ${n(inset)} ${n(outerY + dy)}`,
      `L ${n(bayIn - run)} ${n(outerY + dy)}`,
      `L ${n(bayIn)} ${n(innerY + dy)}`,
      `L ${n(bayOut)} ${n(innerY + dy)}`,
      `L ${n(bayOut + run)} ${n(outerY + dy)}`,
      `L ${n(W - inset)} ${n(outerY + dy)}`,
    ].join(' ');
  }

  const LEFT_WIDE = [
    '// TELEMETRY / FIELD NOTES',
    'PROTON FIELD  001 >>> 118',
    'ELECTRON SHELLS  CALIBRATING',
    'MATTER ASSEMBLY  IN PROGRESS',
  ];
  const RIGHT_WIDE = [
    'ELEMENTA / PERIODIC ATLAS 118',
    'H 1.008 >>> Og 295.216',
    '118 ELEMENTS / 7 PERIODS / 18 GROUPS',
    'DESIGNED BY DEEPSEEK / 2026',
  ];
  const LEFT_COMPACT = [
    '// FIELD NOTES',
    '118 NODES / 7 PERIODS',
    'PROTON LINK: STABLE',
    'ASSEMBLING MATTER...',
  ];
  const RIGHT_COMPACT = [
    'ELEMENTA / ATLAS 118',
    'H 1.008 >>> Og 295.216',
    'ELECTRON FIELD ONLINE',
    'DESIGNED BY DEEPSEEK',
  ];
  const LEFT_TINY = [
    'TELEMETRY',
    '118 NODES',
    'SHELL SYNC',
    'ASSEMBLING',
  ];
  const RIGHT_TINY = [
    'ELEMENTA',
    'H >>> Og',
    '118 / 118',
    'DEEPSEEK',
  ];

  // Four captions become a two-by-two note: rows 1–2 form the first column,
  // rows 3–4 sit right beside them as the second column.
  function noteMarkup(side, rows) {
    return rows.map((text, index) => {
      const column = index < 2 ? 0 : 1;
      const row = index % 2;
      const signature = side === 'right' && index === 3 ? ' loader-signature' : '';
      const anchor = side === 'right' ? ' text-anchor="end"' : '';
      return `<text class="loader-hud loader-note${signature}"${anchor} data-side="${side}" data-col="${column}" data-row="${row}" aria-hidden="true">${text}</text>`;
    }).join('');
  }

  function buildCurves() {
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    const tiny = W < 740;
    const compact = W < 1180;
    const narrow = W < 620;
    const topEdge = H * 0.052;
    // Mirror of the top edge around the viewport's horizontal centre: this is
    // what gives the compact stage equal breathing space above and below.
    const bottomEdge = H * 0.948;
    const step = Math.max(7, Math.min(16, H * 0.012));
    const topD = steppedPath(W, topEdge, topEdge + step);
    const bottomD = steppedPath(W, bottomEdge, bottomEdge - step);
    const topGap = Math.max(18, H * 0.019);
    const topTextD = steppedPath(W, topEdge, topEdge + step, -topGap);

    const hudSize = Math.max(8, Math.min(10.5, W * 0.0066));
    const progressSize = Math.max(9, Math.min(13.5, W * 0.0084));
    const wordSize = Math.max(11, Math.min(38, W * 0.0236));
    const available = H - bottomEdge;
    const startGap = Math.min(15, Math.max(hudSize * 1.15, H * 0.013));
    const rowGap = Math.min(14, Math.max(hudSize * 1.15, available - startGap - hudSize * 1.3));
    const rowOffsets = [startGap, startGap + rowGap];

    const leftRows = tiny ? LEFT_TINY : (compact ? LEFT_COMPACT : LEFT_WIDE);
    const rightRows = tiny ? RIGHT_TINY : (compact ? RIGHT_COMPACT : RIGHT_WIDE);
    const notes = noteMarkup('left', leftRows) + noteMarkup('right', rightRows);

    svg.style.setProperty('--loader-hud-size', `${hudSize.toFixed(2)}px`);
    svg.style.setProperty('--loader-progress-size', `${progressSize.toFixed(2)}px`);
    svg.style.setProperty('--loader-word-size', `${wordSize.toFixed(2)}px`);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML =
      `<defs>` +
      `<path id="loaderTopTextPath" d="${topTextD}"/>` +
      `</defs>` +
      `<path class="loader-rule" d="${topD}"/>` +
      `<path class="loader-rule" d="${bottomD}"/>` +
      `<text class="loader-hud loader-progress" aria-hidden="true"><textPath href="#loaderTopTextPath" startOffset="1.8%"><tspan id="loaderProgressText"></tspan></textPath></text>` +
      `<text class="loader-word" text-anchor="middle" aria-hidden="true"><textPath href="#loaderTopTextPath" startOffset="50%">LOADING</textPath></text>` +
      notes;

    // Measure the actual monospaced text, then fit two readable columns inside
    // each lower corner without guessing at character widths.
    const noteNodes = Array.from(svg.querySelectorAll('.loader-note'));
    const columnWidths = { left: [0, 0], right: [0, 0] };
    for (const node of noteNodes) {
      const side = node.dataset.side;
      const column = Number(node.dataset.col);
      columnWidths[side][column] = Math.max(columnWidths[side][column], node.getComputedTextLength());
    }
    const inset = Math.max(12, W * 0.0135);
    const noteGap = tiny ? 7 : Math.max(12, Math.min(38, W * 0.022));
    const edgePad = tiny ? 2 : Math.max(12, Math.min(24, W * 0.014));
    const leftOrigin = inset + edgePad;
    const rightOrigin = W - inset - edgePad;
    for (const node of noteNodes) {
      const side = node.dataset.side;
      const column = Number(node.dataset.col);
      const row = Number(node.dataset.row);
      const x = side === 'left'
        ? leftOrigin + (column === 0 ? 0 : columnWidths.left[0] + noteGap)
        : rightOrigin - (column === 1 ? 0 : columnWidths.right[1] + noteGap);
      node.setAttribute('x', x.toFixed(1));
      node.setAttribute('y', (bottomEdge + rowOffsets[row]).toFixed(1));
    }

    progressText = document.getElementById('loaderProgressText');
    progressPrefix = narrow ? '// LOAD: ' : '// PROGRESS: ';
    lastPercent = -1;
    updateReadouts();
  }

  function updateReadouts() {
    if (shownPercent !== lastPercent && progressText) {
      progressText.textContent = `${progressPrefix}${String(shownPercent).padStart(2, '0')}%`;
      lastPercent = shownPercent;
    }
  }

  // The top-left number is real resource progress, independent of the sweep.
  function showMeasuredProgress(ratio) {
    const percent = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    if (percent !== shownPercent) {
      shownPercent = percent;
      updateReadouts();
    }
  }

  // ── crisp two-state filling: outline → flat solid, no tween between ─────
  function paint(progress) {
    const filled = Math.floor(progress + 1e-6);
    for (let z = 1; z <= 118; z++) {
      const shouldFill = z <= filled;
      if (cells[z].classList.contains('is-filled') !== shouldFill) {
        cells[z].classList.toggle('is-filled', shouldFill);
      }
    }
    lastFilled = filled;
  }

  buildCurves();
  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(buildCurves);
  }, { passive: true });

  // ── real progress: completed critical resources, weighted by file size ────
  // Keep these weights in step with the files if a resource changes size a lot.
  // The HTML has already parsed and this script is already executing, so those
  // two are known-complete from the first frame; every other item is counted
  // only after Resource Timing reports that it has really been downloaded.
  const INDEX_WEIGHT = 13376;
  const LOADER_WEIGHT = 14250;
  const RESOURCE_WEIGHTS = [
    ['/assets/css/site.css', 10118],
    ['/assets/css/page-transition.css', 15739],
    ['/assets/css/loader.css', 6724],
    ['/assets/css/home.css', 17765],
    ['/assets/js/elements-data.js', 27931],
    ['/assets/js/nav-memory.js', 1591],
    ['/assets/js/page-transition.js', 14072],
    ['/assets/js/home.js', 14933],
    ['/assets/js/runtime-check.js', 8418],
    ['/assets/fonts/elementa-serif.woff2', 240704],
    ['/assets/fonts/elementa-sans.woff2', 184604],
  ];
  const TOTAL_WEIGHT = INDEX_WEIGHT + LOADER_WEIGHT + RESOURCE_WEIGHTS.reduce((sum, item) => sum + item[1], 0);
  // Every synchronous stylesheet and script above this point has necessarily
  // finished before this file can execute, so those bytes are already known.
  const FONT_WEIGHTS = RESOURCE_WEIGHTS.slice(9);
  const BASE_WEIGHT = TOTAL_WEIGHT - FONT_WEIGHTS.reduce((sum, item) => sum + item[1], 0);

  function measuredProgress() {
    let loaded = BASE_WEIGHT;
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const entries = performance.getEntriesByType('resource');
      for (const [suffix, weight] of FONT_WEIGHTS) {
        if (entries.some((entry) => entry.name.split('?')[0].endsWith(suffix))) loaded += weight;
      }
    }
    return Math.min(0.99, loaded / TOTAL_WEIGHT);
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let fontsReady = !document.fonts;
  let finished = false;
  let finishing = false;
  let finishAt = 0;
  let startAt = 0;
  let raf = 0;

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(() => { fontsReady = true; }, () => { fontsReady = true; });
  }

  function resourcesReady() {
    return fontsReady && document.readyState === 'complete';
  }

  function finish() {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    loader.classList.add('is-leaving');
    loader.setAttribute('aria-hidden', 'true');
    root.classList.remove('is-loading');
    releaseShell();
    if (home) home.reveal();
    // CSS owns the 420 ms fade; after it ends the overlay leaves the render tree.
    window.setTimeout(() => { loader.hidden = true; }, 460);
  }

  // No motion: the completed lattice is shown briefly, as before. The label
  // still reflects measured state and never invents a percentage.
  if (reduced) {
    paint(118);
    showMeasuredProgress(measuredProgress());
    window.setTimeout(finish, 180);
    return;
  }

  const FILL = 1150;
  const HOLD = 140;
  const GAP = 110;
  const TOTAL = FILL + HOLD + GAP;

  function frame(now) {
    if (!startAt) startAt = now;
    showMeasuredProgress(resourcesReady() ? 1 : measuredProgress());
    if (finishing) {
      paint(118);
      if (now >= finishAt) {
        finish();
        return;
      }
      raf = requestAnimationFrame(frame);
      return;
    }

    const t = (now - startAt) % TOTAL;
    let progress;
    if (t < FILL) {
      const k = t / FILL;
      progress = 118 * (0.5 - 0.5 * Math.cos(Math.PI * k));
    } else if (t < FILL + HOLD) {
      progress = 118;
    } else {
      progress = 0;
    }
    paint(progress);

    // Only leave when the first complete sweep coincides with ready resources.
    if (t >= FILL && t < FILL + HOLD && resourcesReady()) {
      finishing = true;
      finishAt = now + (FILL + HOLD - t) + 20;
    }
    raf = requestAnimationFrame(frame);
  }

  paint(0);
  showMeasuredProgress(measuredProgress());
  raf = requestAnimationFrame(frame);
})();

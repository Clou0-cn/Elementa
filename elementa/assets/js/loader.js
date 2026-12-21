/* ELEMENTA · intro
   A compact 118-cell lattice fills H → Og on a light technical drawing.
   Cells have only two states — empty outline or one solid flat square — so the
   fill is crisp. Once the first sweep and resources are ready it hands over to
   the prerendered homepage. ?skipintro skips the overlay entirely. */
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
  let lastFilled = 0;
  let lastPercent = -1;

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
  const LEFT_TERSE = [
    '// FIELD NOTES',
    '118 NODES / 7 PERIODS',
    'ASSEMBLING MATTER...',
  ];
  const RIGHT_TERSE = [
    'ELEMENTA / ATLAS 118',
    'H 1.008 >>> Og 295.216',
    'DESIGNED BY DEEPSEEK',
  ];

  function buildCurves() {
    const W = Math.max(1, window.innerWidth);
    const H = Math.max(1, window.innerHeight);
    const compact = W < 900;
    const narrow = W < 620;
    const terse = H < 720;
    const topEdge = H * 0.052;
    const bottomEdge = H * 0.925;
    const step = Math.max(7, Math.min(16, H * 0.012));
    const topD = steppedPath(W, topEdge, topEdge + step);
    const bottomD = steppedPath(W, bottomEdge, bottomEdge - step);
    const topGap = Math.max(18, H * 0.019);
    const topTextD = steppedPath(W, topEdge, topEdge + step, -topGap);

    const hudSize = Math.max(8, Math.min(10.5, W * 0.0066));
    const progressSize = Math.max(9, Math.min(13.5, W * 0.0084));
    const wordSize = Math.max(11, Math.min(38, W * 0.0236));
    const available = H * 0.103;
    const startGap = Math.min(15, Math.max(hudSize * 1.2, H * 0.014));
    const rowGap = Math.min(12.8, available * 0.16, Math.max(hudSize * 1.05, (available - startGap - hudSize * 1.3) / 3));
    const rowOffsets = [0, 1, 2, 3].map((index) => startGap + index * rowGap);
    const rowPaths = rowOffsets.map((offset, index) =>
      `<path id="loaderRowPath${index}" d="${steppedPath(W, bottomEdge, bottomEdge - step, offset)}"/>`
    ).join('');

    const leftRows = terse ? LEFT_TERSE : (compact ? LEFT_COMPACT : LEFT_WIDE);
    const rightRows = terse ? RIGHT_TERSE : (compact ? RIGHT_COMPACT : RIGHT_WIDE);
    const leftStart = compact ? '1.8%' : '1.45%';
    const rightStart = compact ? '98.2%' : '98.55%';
    const leftText = leftRows.map((text, index) =>
      `<text class="loader-hud" aria-hidden="true"><textPath href="#loaderRowPath${index}" startOffset="${leftStart}">${text}</textPath></text>`
    ).join('');
    const rightText = rightRows.map((text, index) =>
      `<text class="loader-hud${index === rightRows.length - 1 ? ' loader-signature' : ''}" text-anchor="end" aria-hidden="true"><textPath href="#loaderRowPath${index}" startOffset="${rightStart}">${text}</textPath></text>`
    ).join('');

    svg.style.setProperty('--loader-hud-size', `${hudSize.toFixed(2)}px`);
    svg.style.setProperty('--loader-progress-size', `${progressSize.toFixed(2)}px`);
    svg.style.setProperty('--loader-word-size', `${wordSize.toFixed(2)}px`);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML =
      `<defs>` +
      `<path id="loaderTopTextPath" d="${topTextD}"/>` +
      rowPaths +
      `</defs>` +
      `<path class="loader-rule" d="${topD}"/>` +
      `<path class="loader-rule" d="${bottomD}"/>` +
      `<text class="loader-hud loader-progress" aria-hidden="true"><textPath href="#loaderTopTextPath" startOffset="1.8%"><tspan id="loaderProgressText"></tspan></textPath></text>` +
      `<text class="loader-word" text-anchor="middle" aria-hidden="true"><textPath href="#loaderTopTextPath" startOffset="50%">LOADING</textPath></text>` +
      leftText + rightText;

    progressText = document.getElementById('loaderProgressText');
    progressPrefix = narrow ? '// LOAD: ' : '// PROGRESS: ';
    lastPercent = -1;
    updateReadouts();
  }

  function updateReadouts() {
    const filled = Math.max(0, Math.min(118, lastFilled));
    const percent = Math.round((filled / 118) * 100);
    if (percent !== lastPercent && progressText) {
      progressText.textContent = `${progressPrefix}${String(percent).padStart(2, '0')}%`;
      lastPercent = percent;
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
    if (filled !== lastFilled || progress === 0) {
      lastFilled = filled;
      updateReadouts();
    }
  }

  buildCurves();
  let resizeFrame = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(buildCurves);
  }, { passive: true });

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

  // No motion: present the finished lattice for a blink, then hand over.
  if (reduced) {
    paint(118);
    window.setTimeout(finish, 180);
    return;
  }

  const FILL = 1150;
  const HOLD = 140;
  const GAP = 110;
  const TOTAL = FILL + HOLD + GAP;

  function frame(now) {
    if (!startAt) startAt = now;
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

    // Only leave when the first complete sweep coincides with loaded resources.
    if (t >= FILL && t < FILL + HOLD && resourcesReady()) {
      finishing = true;
      finishAt = now + (FILL + HOLD - t) + 20;
    }
    raf = requestAnimationFrame(frame);
  }

  paint(0);
  raf = requestAnimationFrame(frame);
})();

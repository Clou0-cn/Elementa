/* ELEMENTA · intro
   One periodic table fills from H to Og, holds for a beat, then loops only while
   the page is still loading. Once resources and fonts are ready it dissolves into
   the prerendered homepage. With ?skipintro present the overlay is skipped. */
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

  const symbols = (window.ELEMENTA && window.ELEMENTA.symbols) || [];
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
    cell.textContent = symbols[z - 1] || '';
    cell.setAttribute('aria-hidden', 'true');
    table.appendChild(cell);
    cells[z] = cell;
  }
  for (const [row, text] of [[6, '57–71'], [7, '89–103']]) {
    const note = document.createElement('span');
    note.className = 'mcell is-placeholder';
    note.style.gridColumn = '3';
    note.style.gridRow = String(row);
    note.textContent = text;
    note.setAttribute('aria-hidden', 'true');
    table.appendChild(note);
  }

  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const mix = (a, b, t) => a + (b - a) * t;
  const rgb = (a, b, t) => `rgb(${Math.round(mix(a[0], b[0], t))}, ${Math.round(mix(a[1], b[1], t))}, ${Math.round(mix(a[2], b[2], t))})`;

  const BASE_A = [44, 115, 255];
  const BASE_B = [14, 73, 223];
  const HOT_A = [130, 211, 255];
  const HOT_B = [45, 128, 255];
  const TRAIL = 8.5;
  let lastFilled = 0;

  // Filled cells settle into cobalt; a short azure tail marks the filling front.
  function paint(progress) {
    const filled = Math.floor(progress + 1e-6);
    for (let z = 1; z <= 118; z++) {
      const cell = cells[z];
      if (z > filled) {
        if (z <= lastFilled) {
          cell.classList.remove('is-filled');
          cell.style.backgroundImage = '';
          cell.style.boxShadow = '';
          cell.style.transform = '';
        }
        continue;
      }
      if (z > lastFilled) cell.classList.add('is-filled');
      const age = progress - z;
      const heat = Math.pow(clamp(1 - age / TRAIL, 0, 1), 1.65);
      if (heat > 0.008) {
        cell.style.backgroundImage = `linear-gradient(145deg, ${rgb(BASE_A, HOT_A, heat)} 0%, ${rgb(BASE_B, HOT_B, heat)} 100%)`;
        cell.style.boxShadow = `0 ${Math.round(2 + heat * 8)}px ${Math.round(7 + heat * 20)}px rgba(32, 122, 255, ${(0.12 + heat * 0.30).toFixed(3)})`;
        cell.style.transform = `translateY(${(-heat * 1.6).toFixed(2)}px) scale(${(1 + heat * 0.045).toFixed(3)})`;
      } else {
        cell.style.backgroundImage = '';
        cell.style.boxShadow = '';
        cell.style.transform = '';
      }
    }
    lastFilled = filled;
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

  // No motion: present the finished table for a blink, then hand over immediately.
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

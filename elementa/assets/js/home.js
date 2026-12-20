/* ELEMENTA · homepage interactions
   - builds the real-element ticker
   - draws the lightweight 2D electron-cloud field
   - wraps a small, shaded wireframe sphere around the pointer (a 2D Canvas optical illusion)
   - reveals the page when the loader hands over
   No dependencies. Works from file:// and any static host. */
(() => {
  'use strict';

  const data = window.ELEMENTA || {};
  const TAU = Math.PI * 2;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));

  // ── Ticker ──────────────────────────────────────────────────────────────
  const tickerTrack = document.getElementById('tickerTrack');
  if (tickerTrack && Array.isArray(data.ticker)) {
    const items = data.ticker.map(({ z, symbol, name, mass }) =>
      `<span class="tk-item"><span class="z">${String(z).padStart(3, '0')}</span><b>${symbol}</b><i>${name}</i><em>${mass}</em></span><span class="tk-sep"></span>`
    ).join('');
    tickerTrack.innerHTML = `<span class="ticker-set">${items}</span><span class="ticker-set" aria-hidden="true">${items}</span>`;
  }

  // ── Links to pages arriving in the next phase ───────────────────────────
  const toast = document.getElementById('siteToast');
  const toastText = document.getElementById('toastText');
  let toastTimer = 0;
  function showToast(message) {
    if (!toast || !toastText) return;
    toastText.textContent = message;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2800);
  }
  document.querySelectorAll('[data-soon]').forEach((link) => {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      showToast(`「${link.dataset.soon}」页面即将开放`);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && toast) toast.classList.remove('is-visible');
  });

  // ── Electron field + spherical lens ─────────────────────────────────────
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('field');
  const orbCanvas = document.getElementById('fieldOrb');
  if (!hero || !canvas || !orbCanvas) return;
  const ctx = canvas.getContext('2d');
  const orbCtx = orbCanvas.getContext('2d');
  if (!ctx || !orbCtx) return;

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;

  const state = {
    w: 0,
    h: 0,
    dpr: 1,
    time: 0,
    raf: 0,
    lastTick: 0,
    visible: true,
    revealed: false,
    pointer: { x: 0, y: 0, tx: 0, ty: 0, strength: 0, targetStrength: 0, active: false },
  };

  function shouldRun() {
    return state.revealed && state.visible && !document.hidden && !reducedMotion;
  }

  function orbRadius() {
    return Math.max(36, Math.min(state.w * 0.035, 56));
  }

  function layout() {
    const rect = hero.getBoundingClientRect();
    const fieldRect = canvas.parentElement.getBoundingClientRect();
    state.w = Math.round(rect.width);
    state.h = Math.round(fieldRect.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.75);

    for (const [target, context] of [[canvas, ctx], [orbCanvas, orbCtx]]) {
      target.width = Math.max(1, Math.round(state.w * state.dpr));
      target.height = Math.max(1, Math.round(state.h * state.dpr));
      context.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);
    }

    // A small idle sphere keeps the field alive before the first pointer movement.
    if (!reducedMotion && state.w > 760 && !state.pointer.active) {
      const p = state.pointer;
      p.x = p.tx = state.w * 0.70;
      p.y = p.ty = state.h * 0.46;
      p.targetStrength = 1;
      p.strength = 1;
      p.active = true;
    }
    render();
  }

  // Radial displacement: lines gather into soft folds around a gentle well.
  function well(x, y, cx, cy, amplitude, sigma) {
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy) || 0.0001;
    const q = r / sigma;
    return (dx / r) * amplitude * q * Math.exp(0.5 - q * q * 0.72);
  }

  function makeWells(t, W, H) {
    return [
      [W * (0.492 + 0.018 * Math.sin(t * 0.17)), H * (0.42 + 0.055 * Math.cos(t * 0.13)), -62, H * 0.185],
      [W * (0.855 + 0.014 * Math.cos(t * 0.11)), H * (0.58 + 0.045 * Math.sin(t * 0.16)), 70, H * 0.22],
      [W * (0.625 + 0.025 * Math.sin(t * 0.09 + 1.3)), H * (0.17 + 0.03 * Math.cos(t * 0.12)), 26, H * 0.155],
    ];
  }

  function ambientX(baseX, i, normalized, y, t, wells) {
    const yn = clamp(y / state.h, 0, 1);
    let dx = 11.5 * Math.sin(yn * 5.3 + i * 0.068 + t * 0.32)
           + 5.2 * Math.sin(yn * 11.2 - i * 0.108 - t * 0.45)
           + 10.5 * Math.sin(yn * 2.42 + i * 0.041 + t * 0.21 + 0.7)
           + 3.3 * Math.sin(yn * 20.4 + i * 0.39 - t * 0.28);
    dx += (normalized - 0.5) * 13 * Math.sin(yn * 3.3 - 0.4 + t * 0.1);
    for (const [cx, cy, amp, sigma] of wells) dx += well(baseX, y, cx, cy, amp, sigma);
    return baseX + dx;
  }

  function drawField(t) {
    const W = state.w, H = state.h;
    ctx.clearRect(0, 0, W, H);
    if (!W || !H) return;

    const wells = makeWells(t, W, H);
    const count = Math.max(58, Math.round(W / 11.5));
    const step = Math.max(4.2, H / 96);
    const softBlue = 'rgba(32, 108, 255,';
    const deepBlue = 'rgba(14, 66, 198,';

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < count; i++) {
      const baseX = (i + 0.5) / count * W;
      const normalized = i / (count - 1);
      const major = i % 9 === 4;
      const secondary = i % 3 === 0;
      const alpha = major ? 0.82 : secondary ? 0.55 : 0.36;
      ctx.strokeStyle = (major || secondary ? deepBlue : softBlue) + alpha.toFixed(3) + ')';
      ctx.lineWidth = major ? 1.35 : secondary ? 1.03 : 0.84;

      ctx.beginPath();
      for (let y = -10; y <= H + 10; y += step) {
        const x = ambientX(baseX, i, normalized, y, t, wells);
        if (y === -10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // Feather the top and bottom edges into the paper; the left fade lives in CSS.
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, 'rgba(0,0,0,0.30)');
    fade.addColorStop(0.13, 'rgba(0,0,0,1)');
    fade.addColorStop(0.72, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* The hover animation is a small glass-like sphere woven from the same line
     field. Vertical lines are wrapped as meridians: they stay apart on the
     equator and gather at the poles, so the distortion reads as a volume rather
     than a flat warp. It lives on its own unmasked canvas, which means it keeps
     working when the pointer travels over the quiet left-hand text area. */
  function drawOrb(t) {
    const W = state.w, H = state.h;
    const p = state.pointer;
    orbCtx.clearRect(0, 0, W, H);
    if (!W || !H || !p.active || p.strength < 0.02) return;

    const strength = Math.min(1, p.strength);
    const alpha = Math.min(1, strength * 1.28);
    const radius = orbRadius() * (0.72 + 0.28 * strength);
    const px = p.x, py = p.y;
    const wells = makeWells(t, W, H);

    orbCtx.save();
    orbCtx.globalAlpha = alpha;

    // Soft contact shadow underneath the sphere.
    const halo = orbCtx.createRadialGradient(px + radius * 0.05, py + radius * 0.14, radius * 0.72, px + radius * 0.05, py + radius * 0.16, radius * 1.52);
    halo.addColorStop(0, 'rgba(17, 82, 205, 0.21)');
    halo.addColorStop(0.48, 'rgba(29, 108, 236, 0.085)');
    halo.addColorStop(1, 'rgba(70, 150, 255, 0)');
    orbCtx.fillStyle = halo;
    orbCtx.beginPath();
    orbCtx.arc(px + radius * 0.05, py + radius * 0.16, radius * 1.52, 0, TAU);
    orbCtx.fill();

    orbCtx.save();
    orbCtx.beginPath();
    orbCtx.arc(px, py, radius, 0, TAU);
    orbCtx.clip();

    // Porcelain-blue body, lit from the upper left.
    const body = orbCtx.createRadialGradient(px - radius * 0.36, py - radius * 0.40, radius * 0.02, px + radius * 0.06, py + radius * 0.10, radius * 1.10);
    body.addColorStop(0, '#ffffff');
    body.addColorStop(0.30, '#eef8ff');
    body.addColorStop(0.63, '#c9e6ff');
    body.addColorStop(0.90, '#92c8ff');
    body.addColorStop(1, '#73b6ff');
    orbCtx.fillStyle = body;
    orbCtx.fillRect(px - radius - 1, py - radius - 1, radius * 2 + 2, radius * 2 + 2);

    // Wrap a handful of neighbouring field lines into meridians of the sphere.
    const count = Math.max(58, Math.round(W / 11.5));
    const stepY = Math.max(1.9, radius / 26);
    orbCtx.lineCap = 'round';
    orbCtx.lineJoin = 'round';
    for (let i = 0; i < count; i++) {
      const baseX = (i + 0.5) / count * W;
      const normalized = i / (count - 1);
      const x0 = ambientX(baseX, i, normalized, py, t, wells);
      if (Math.abs(x0 - px) > radius * 0.995) continue;

      const major = i % 9 === 4;
      const secondary = i % 3 === 0;
      orbCtx.strokeStyle = major ? 'rgba(10, 70, 204, 0.88)' : secondary ? 'rgba(22, 92, 231, 0.70)' : 'rgba(39, 114, 244, 0.48)';
      orbCtx.lineWidth = major ? 1.24 : secondary ? 0.98 : 0.82;

      orbCtx.beginPath();
      let started = false;
      for (let yy = py - radius; yy <= py + radius + 0.001; yy += stepY) {
        const q = (yy - py) / radius;
        const cos = Math.sqrt(Math.max(0, 1 - q * q));
        const x = px + (ambientX(baseX, i, normalized, yy, t, wells) - px) * cos;
        if (!started) { orbCtx.moveTo(x, yy); started = true; }
        else orbCtx.lineTo(x, yy);
      }
      orbCtx.stroke();
    }

    // Specular sheen + a darker lower-right rim give the disk its roundness.
    const sheen = orbCtx.createRadialGradient(px - radius * 0.34, py - radius * 0.41, 0, px - radius * 0.34, py - radius * 0.41, radius * 0.80);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.88)');
    sheen.addColorStop(0.26, 'rgba(255, 255, 255, 0.46)');
    sheen.addColorStop(0.62, 'rgba(255, 255, 255, 0.07)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    orbCtx.fillStyle = sheen;
    orbCtx.fillRect(px - radius, py - radius, radius * 2, radius * 2);

    const innerShade = orbCtx.createRadialGradient(px + radius * 0.26, py + radius * 0.30, radius * 0.04, px, py, radius * 1.07);
    innerShade.addColorStop(0, 'rgba(11, 69, 184, 0)');
    innerShade.addColorStop(0.64, 'rgba(11, 69, 184, 0)');
    innerShade.addColorStop(0.90, 'rgba(14, 78, 199, 0.16)');
    innerShade.addColorStop(1, 'rgba(11, 71, 188, 0.30)');
    orbCtx.fillStyle = innerShade;
    orbCtx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
    orbCtx.restore();

    // Fine glassy rim.
    const rim = orbCtx.createLinearGradient(px - radius, py - radius, px + radius, py + radius);
    rim.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    rim.addColorStop(0.35, 'rgba(190, 228, 255, 0.72)');
    rim.addColorStop(0.68, 'rgba(86, 162, 255, 0.68)');
    rim.addColorStop(1, 'rgba(25, 101, 240, 0.84)');
    orbCtx.strokeStyle = rim;
    orbCtx.lineWidth = 1.1;
    orbCtx.beginPath();
    orbCtx.arc(px, py, Math.max(0.5, radius - 0.55), 0, TAU);
    orbCtx.stroke();

    orbCtx.restore();
  }

  function render() {
    drawField(state.time);
    drawOrb(state.time);
  }

  function tick(now) {
    if (!shouldRun()) {
      state.raf = 0;
      return;
    }
    if (!state.lastTick) state.lastTick = now;
    const dt = Math.min(0.05, (now - state.lastTick) / 1000);
    state.lastTick = now;
    state.time += dt;

    const p = state.pointer;
    const ease = 1 - Math.pow(0.001, dt);
    p.x += (p.tx - p.x) * Math.min(1, ease * 1.5);
    p.y += (p.ty - p.y) * Math.min(1, ease * 1.5);
    p.strength += (p.targetStrength - p.strength) * Math.min(1, dt * 4.2);
    if (p.targetStrength === 0 && p.strength < 0.004) {
      p.strength = 0;
      p.active = false;
    }

    render();
    state.raf = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (shouldRun()) {
      state.lastTick = 0;
      state.raf = requestAnimationFrame(tick);
    } else {
      render();
    }
  }

  function setPointer(event) {
    if (!state.revealed || reducedMotion) return;
    const rect = canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const p = state.pointer;

    if (x < -24 || x > rect.width + 24 || y < -24 || y > rect.height + 24) {
      p.targetStrength = 0;
      return;
    }
    // The sphere follows the pointer over the whole width, including the text side.
    p.tx = clamp(x, 4, Math.max(4, rect.width - 4));
    p.ty = clamp(y, 4, Math.max(4, rect.height - 4));
    if (!p.active) {
      p.x = p.tx;
      p.y = p.ty;
      p.strength = 0;
      p.active = true;
    }
    p.targetStrength = 1;
  }

  function releasePointer() {
    state.pointer.targetStrength = 0;
  }

  hero.addEventListener('pointermove', setPointer, { passive: true });
  hero.addEventListener('pointerdown', setPointer, { passive: true });
  hero.addEventListener('pointerleave', releasePointer);
  hero.addEventListener('pointercancel', releasePointer);

  let resizeFrame = 0;
  if ('ResizeObserver' in window) {
    new ResizeObserver(() => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(layout);
    }).observe(hero);
  } else {
    window.addEventListener('resize', layout, { passive: true });
  }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      state.visible = entries[0].isIntersecting;
      syncPlayback();
    }, { threshold: 0.02 }).observe(hero);
  }

  document.addEventListener('visibilitychange', syncPlayback);

  if (motionQuery.addEventListener) {
    motionQuery.addEventListener('change', (event) => {
      reducedMotion = event.matches;
      if (reducedMotion) {
        cancelAnimationFrame(state.raf);
        state.raf = 0;
        const p = state.pointer;
        p.targetStrength = 0;
        p.strength = 0;
        p.active = false;
        state.time = 0;
        render();
      } else {
        state.lastTick = 0;
        layout();
        syncPlayback();
      }
    });
  }

  function reveal() {
    if (state.revealed) return;
    state.revealed = true;
    layout();
    if (!reducedMotion) syncPlayback();
  }

  window.ElementaHome = { reveal };

  // Initial geometry is measured immediately so both canvases are sharp behind the loader.
  layout();

  if (!document.getElementById('pageLoader') && !reducedMotion) {
    requestAnimationFrame(reveal);
  }
})();

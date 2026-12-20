/* ELEMENTA · homepage interactions
   - builds the real-element ticker
   - draws the lightweight 2D electron-cloud field
   - a small liquid-glass "spherize" lens around the pointer: the same field lines
     swell outward inside a small circle (no opaque object, no WebGL)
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

  // ── Electron field + spherical swelling ─────────────────────────────────
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('field');
  if (!hero || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cursor = document.getElementById('fieldCursor');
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

  /* Radius of the swelling. It is intentionally modest: at 1600px it is about
     70px (a 140px disk), instead of the broad pond-sized warp of version one. */
  function lensRadius() {
    return Math.max(42, Math.min(state.w * 0.044, 72));
  }

  function layout() {
    const rect = hero.getBoundingClientRect();
    const fieldRect = canvas.parentElement.getBoundingClientRect();
    state.w = Math.round(rect.width);
    state.h = Math.round(fieldRect.height);
    state.dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    canvas.width = Math.max(1, Math.round(state.w * state.dpr));
    canvas.height = Math.max(1, Math.round(state.h * state.dpr));
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    // A gentle focal point keeps the field alive before the first pointer movement.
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

  function positionCursor() {
    const p = state.pointer;
    if (!cursor) return;
    cursor.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
    cursor.style.opacity = String(Math.min(1, Math.max(0, p.strength * 1.1)));
  }

  // Radial displacement: lines gather into soft folds around the ambient wells.
  function well(x, y, cx, cy, amplitude, sigma) {
    const dx = x - cx;
    const dy = y - cy;
    const r = Math.hypot(dx, dy) || 0.0001;
    const q = r / sigma;
    return (dx / r) * amplitude * q * Math.exp(0.5 - q * q * 0.72);
  }

  function drawField(t) {
    const W = state.w, H = state.h;
    ctx.clearRect(0, 0, W, H);
    if (!W || !H) return;

    // Ambient breathing: three slow, broad wells move almost imperceptibly.
    const wells = [
      [W * (0.492 + 0.018 * Math.sin(t * 0.17)), H * (0.42 + 0.055 * Math.cos(t * 0.13)), -62, H * 0.185],
      [W * (0.855 + 0.014 * Math.cos(t * 0.11)), H * (0.58 + 0.045 * Math.sin(t * 0.16)), 70, H * 0.22],
      [W * (0.625 + 0.025 * Math.sin(t * 0.09 + 1.3)), H * (0.17 + 0.03 * Math.cos(t * 0.12)), 26, H * 0.155],
    ];
    const p = state.pointer;
    const swell = p.active ? Math.min(1, p.strength) : 0;
    const R = lensRadius();
    const R2 = R * R;
    const K = 0.60 * swell;

    const count = Math.max(58, Math.round(W / 11.5));
    const step = Math.max(4.2, H / 96);
    const softBlue = 'rgba(32, 108, 255,';
    const deepBlue = 'rgba(14, 66, 198,';

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < count; i++) {
      const baseX = (i + 0.5) / count * W;
      const normalized = i / (count - 1);

      // Gossamer lines + a few "carbon" lines that carry the drawing's ridges.
      const major = i % 9 === 4;
      const secondary = i % 3 === 0;
      const alpha = major ? 0.82 : secondary ? 0.55 : 0.36;
      ctx.strokeStyle = (major || secondary ? deepBlue : softBlue) + alpha.toFixed(3) + ')';
      ctx.lineWidth = major ? 1.35 : secondary ? 1.03 : 0.84;

      ctx.beginPath();
      for (let y = -10; y <= H + 10; y += step) {
        const yn = Math.max(0, Math.min(1, y / H));
        let dx = 11.5 * Math.sin(yn * 5.3 + i * 0.068 + t * 0.32)
               + 5.2 * Math.sin(yn * 11.2 - i * 0.108 - t * 0.45)
               + 10.5 * Math.sin(yn * 2.42 + i * 0.041 + t * 0.21 + 0.7)
               + 3.3 * Math.sin(yn * 20.4 + i * 0.39 - t * 0.28);
        dx += (normalized - 0.5) * 13 * Math.sin(yn * 3.3 - 0.4 + t * 0.1);
        for (const [cx, cy, amp, sigma] of wells) dx += well(baseX, y, cx, cy, amp, sigma);

        let x = baseX + dx;
        let py = y;

        // The ONLY pointer effect: a small transparent convex bulge.
        // Inside its circle points move radially outward (strongest at the
        // centre, fading smoothly to zero at the rim), so vertical strokes bow
        // into rounded shoulders instead of a wide, flat dent.
        if (K > 0.002) {
          const ox = x - p.x, oy = y - p.y;
          const rr = ox * ox + oy * oy;
          if (rr < R2) {
            const f = 1 + K * Math.pow(1 - rr / R2, 2);
            x = p.x + ox * f;
            py = p.y + oy * f;
          }
        }

        if (y === -10) ctx.moveTo(x, py);
        else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }

    if (swell > 0.02) {
      // Directional, translucent lighting: it reads as a sphere without
      // covering the lines or introducing a separate object.
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, R, 0, TAU);
      ctx.clip();

      const light = ctx.createRadialGradient(p.x - R * 0.31, p.y - R * 0.35, 0, p.x - R * 0.08, p.y - R * 0.08, R * 1.08);
      light.addColorStop(0, `rgba(255, 255, 255, ${0.70 * swell})`);
      light.addColorStop(0.28, `rgba(229, 245, 255, ${0.36 * swell})`);
      light.addColorStop(0.62, `rgba(164, 214, 255, ${0.08 * swell})`);
      light.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = light;
      ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);

      const shade = ctx.createLinearGradient(p.x - R, p.y - R, p.x + R, p.y + R);
      shade.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shade.addColorStop(0.50, 'rgba(255, 255, 255, 0)');
      shade.addColorStop(0.82, `rgba(17, 94, 222, ${0.080 * swell})`);
      shade.addColorStop(1, `rgba(12, 80, 202, ${0.19 * swell})`);
      ctx.fillStyle = shade;
      ctx.fillRect(p.x - R, p.y - R, R * 2, R * 2);
      ctx.restore();

      const rim = ctx.createLinearGradient(p.x - R, p.y - R, p.x + R, p.y + R);
      rim.addColorStop(0, 'rgba(255, 255, 255, 0)');
      rim.addColorStop(0.30, `rgba(255, 255, 255, ${0.42 * swell})`);
      rim.addColorStop(0.64, `rgba(104, 182, 255, ${0.11 * swell})`);
      rim.addColorStop(1, `rgba(20, 100, 236, ${0.34 * swell})`);
      ctx.strokeStyle = rim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, R - 0.5, 0, TAU);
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

  function render() {
    drawField(state.time);
    if (state.pointer.active) positionCursor();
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
      if (cursor) cursor.style.opacity = '0';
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
    // The swelling follows the pointer across the WHOLE width, including the text side.
    p.tx = clamp(x, 4, Math.max(4, rect.width - 4));
    p.ty = clamp(y, 4, Math.max(4, rect.height - 4));
    if (!p.active) {
      p.x = p.tx;
      p.y = p.ty;
      p.strength = 0;
      p.active = true;
      positionCursor();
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
        if (cursor) cursor.style.opacity = '0';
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

  // Initial geometry is measured immediately so the canvas is sharp behind the loader.
  layout();

  if (!document.getElementById('pageLoader') && !reducedMotion) {
    requestAnimationFrame(reveal);
  }
})();

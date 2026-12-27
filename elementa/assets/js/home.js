/* ELEMENTA · homepage interactions
   - builds the real-element ticker
   - draws a dense Perlin-flow contour field: vertical lines bent by a slowly
     evolving noise field, with local spring momentum under a moving pointer
   - reveals the page when the loader hands over
   No dependencies. Works from file:// and any static host. */
(() => {
  'use strict';

  const data = window.ELEMENTA || {};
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

  // ── About / attribution dialog ──────────────────────────────────────────
  const aboutDialog = document.getElementById('aboutDialog');
  const aboutTrigger = document.getElementById('aboutTrigger');
  if (aboutDialog && aboutTrigger) {
    aboutTrigger.addEventListener('click', () => {
      if (typeof aboutDialog.showModal === 'function') aboutDialog.showModal();
      else aboutDialog.setAttribute('open', '');
    });
    aboutDialog.querySelectorAll('[data-about-close]').forEach((button) => {
      button.addEventListener('click', () => {
        if (typeof aboutDialog.close === 'function') aboutDialog.close();
        else aboutDialog.removeAttribute('open');
      });
    });
    aboutDialog.addEventListener('click', (event) => {
      if (event.target === aboutDialog && typeof aboutDialog.close === 'function') aboutDialog.close();
    });
  }

  // ── Electron-cloud contour field ────────────────────────────────────────
  const hero = document.querySelector('.hero');
  const canvas = document.getElementById('field');
  if (!hero || !canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const motionQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = motionQuery.matches;

  // Small seeded 2D gradient-noise field. The permutation is shuffled once,
  // so the page has a stable signature and every frame stays allocation-free.
  function makeNoise(seed) {
    const p = new Uint8Array(512);
    const base = Array.from({ length: 256 }, (_, index) => index);
    let value = seed >>> 0;
    for (let i = 255; i > 0; i--) {
      value = (Math.imul(value, 1664525) + 1013904223) >>> 0;
      const j = value % (i + 1);
      [base[i], base[j]] = [base[j], base[i]];
    }
    for (let i = 0; i < 512; i++) p[i] = base[i & 255];

    const grads = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const mix = (a, b, t) => a + (b - a) * t;
    const dot = (hash, x, y) => {
      const gradient = grads[hash & 7];
      return gradient[0] * x + gradient[1] * y;
    };

    return function noise2(x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const xf = x - xi;
      const yf = y - yi;
      const X = xi & 255;
      const Y = yi & 255;
      const u = fade(xf);
      const v = fade(yf);
      const aa = p[p[X] + Y];
      const ab = p[p[X] + Y + 1];
      const ba = p[p[X + 1] + Y];
      const bb = p[p[X + 1] + Y + 1];
      return mix(
        mix(dot(aa, xf, yf), dot(ba, xf - 1, yf), u),
        mix(dot(ab, xf, yf - 1), dot(bb, xf - 1, yf - 1), u),
        v
      );
    };
  }

  const state = {
    w: 0,
    h: 0,
    bleed: 0,
    dpr: 1,
    time: 0,
    raf: 0,
    lastTick: 0,
    visible: true,
    revealed: false,
    noise: makeNoise(0x45c1a7),
    lines: [],
    lineGap: 10,
    pointGap: 30,
    ampX: 32,
    ampY: 16,
    pointerReach: 175,
    limit: 100,
    pointer: { x: 0, y: 0, sx: 0, sy: 0, lx: 0, ly: 0, v: 0, vs: 0, a: 0, set: false },
  };

  function shouldRun() {
    return state.revealed && state.visible && !document.hidden && !reducedMotion;
  }

  function buildLines() {
    const { w, h } = state;
    const { lineGap, pointGap } = state;
    const columns = Math.ceil((w + 200) / lineGap);
    const rows = Math.ceil((h + 40) / pointGap);
    const startX = (w - lineGap * columns) / 2;
    const startY = (h - pointGap * rows) / 2;
    state.lines = [];
    for (let column = 0; column < columns; column++) {
      const points = [];
      const x = startX + column * lineGap;
      for (let row = 0; row <= rows; row++) {
        points.push({ x, y: startY + row * pointGap, ox: 0, oy: 0, vx: 0, vy: 0 });
      }
      state.lines.push(points);
    }
  }

  function restField() {
    for (const points of state.lines) {
      for (const point of points) {
        point.ox = point.oy = point.vx = point.vy = 0;
      }
    }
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
    // The phone canvas is only ~226 px tall. Finer, proportionally smaller
    // offsets keep the same contour language there instead of coarse zigzags.
    const compact = state.w <= 760;
    state.bleed = compact ? 0 : parseFloat(getComputedStyle(canvas.parentElement).getPropertyValue('--field-bleed')) || 0;
    state.lineGap = compact ? 9 : 10;
    state.pointGap = compact ? 24 : 30;
    state.ampX = compact ? clamp(state.w * 0.04, 16, 24) : 32;
    state.ampY = state.ampX * 0.5;
    state.pointerReach = compact ? clamp(state.w * 0.25, 90, 150) : 175;
    state.limit = compact ? 72 : 100;
    buildLines();
    render();
  }

  // Each sample follows a slowly drifting angle from 2D gradient noise. The
  // lateral reach is wider than the vertical reach, so neighbouring strands
  // fold, bunch and open like contour lines on a moving surface.
  function waveAt(point, time) {
    const angle = state.noise(
      (point.x + time * 26) * 0.002,
      (point.y + time * 14) * 0.0015
    ) * 12;
    return { x: Math.cos(angle) * state.ampX, y: Math.sin(angle) * state.ampY };
  }

  function drawField(time) {
    const W = state.w;
    const H = state.h;
    ctx.clearRect(0, 0, W, H);
    if (!W || !H) return;

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.95;
    ctx.strokeStyle = 'rgba(17, 75, 190, 0.56)';

    for (const points of state.lines) {
      ctx.beginPath();
      for (let index = 0; index < points.length; index++) {
        const point = points[index];
        const wave = waveAt(point, time);
        const x = point.x + wave.x + point.ox;
        const y = point.y + wave.y + point.oy;
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    // On desktop the container starts a little above the ticker rail and ends
    // a little behind the headline. Feather only inside that bleed so the
    // original field keeps essentially the same visible extent as before.
    ctx.globalCompositeOperation = 'destination-in';
    const fade = ctx.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    if (state.bleed > 0) {
      const topEnd = Math.min(0.22, state.bleed / H);
      const bottomStart = 1 - Math.min(0.28, (state.bleed * 1.35) / H);
      fade.addColorStop(topEnd, 'rgba(0,0,0,1)');
      fade.addColorStop(bottomStart, 'rgba(0,0,0,1)');
    } else {
      fade.addColorStop(0.12, 'rgba(0,0,0,1)');
      fade.addColorStop(0.70, 'rgba(0,0,0,1)');
    }
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }

  function render() {
    drawField(state.time);
  }

  // Move one spring-integrated frame. Pointer speed sets the impulse; each
  // sample point absorbs it as local momentum, springs back to rest, and never
  // keeps a trail after the energy has damped out.
  function stepField(dt) {
    const pointer = state.pointer;
    const frames = clamp(dt * 60, 0.25, 2.5);
    // Snappier pointer tracking: 22% of the remaining distance per 60 Hz frame
    // (was 10%). The force peak now lands under the hand instead of trailing it;
    // the spring damping and rebound below stay unchanged.
    const follow = 1 - Math.pow(0.78, frames);
    if (pointer.set) {
      pointer.sx += (pointer.x - pointer.sx) * follow;
      pointer.sy += (pointer.y - pointer.sy) * follow;
      const dx = pointer.x - pointer.lx;
      const dy = pointer.y - pointer.ly;
      // Measure pointer speed in a refresh-rate-independent unit: CSS pixels
      // travelled per 60 Hz frame, not raw pixels per this device's frame.
      // A 120/144 Hz screen divides the same hand motion into more frames;
      // without this normalization each frame looked slower and the summed
      // impulse per second dropped roughly in inverse proportion to refresh.
      const rawFrames = Math.max(dt * 60, 0.1);
      pointer.v = Math.hypot(dx, dy) / rawFrames;
      pointer.vs += (pointer.v - pointer.vs) * follow;
      pointer.vs = Math.min(100, pointer.vs);
      pointer.lx = pointer.x;
      pointer.ly = pointer.y;
      pointer.a = Math.atan2(dy, dx);
    } else {
      pointer.v = 0;
      pointer.vs += (0 - pointer.vs) * follow;
    }

    const push = pointer.set && pointer.vs > 0.03
      ? state.pointerReach * pointer.vs * 0.00065 * frames
      : 0;
    const ux = Math.cos(pointer.a);
    const uy = Math.sin(pointer.a);

    if (push) {
      for (const points of state.lines) {
        for (const point of points) {
          const dx = point.x - pointer.sx;
          const dy = point.y - pointer.sy;
          const distance = Math.hypot(dx, dy);
          if (distance >= state.pointerReach) continue;
          const falloff = 1 - distance / state.pointerReach;
          const force = Math.cos(distance * 0.001) * falloff * push;
          point.vx += ux * force;
          point.vy += uy * force;
        }
      }
    }

    const damping = Math.pow(0.925, frames);
    for (const points of state.lines) {
      for (const point of points) {
        point.vx += -point.ox * 0.005 * frames;
        point.vy += -point.oy * 0.005 * frames;
        point.vx *= damping;
        point.vy *= damping;
        point.ox = clamp(point.ox + point.vx * 2 * frames, -state.limit, state.limit);
        point.oy = clamp(point.oy + point.vy * 2 * frames, -state.limit, state.limit);
      }
    }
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

    stepField(dt);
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
    const pointer = state.pointer;
    if (!pointer.set) {
      pointer.sx = pointer.lx = pointer.x = x;
      pointer.sy = pointer.ly = pointer.y = y;
      pointer.v = pointer.vs = 0;
      pointer.set = true;
      pointer.a = 0;
    } else {
      pointer.x = x;
      pointer.y = y;
    }
  }

  function releasePointer() {
    state.pointer.set = false;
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
        state.pointer.set = false;
        state.pointer.vs = 0;
        restField();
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

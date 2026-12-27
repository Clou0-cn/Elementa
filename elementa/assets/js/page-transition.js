/* ELEMENTA · inter-column loading transition
   Ordinary column links keep the rounded cards below the masthead: cobalt
   stripes lead from the right, the pale atom-loader follows, and both leave
   right on arrival.

   Links into the cloud use a full-screen slanted pair: cobalt stripes and a
   larger pure-black sheet enter from the right; the black sheet carries only
   a short blue-halftone leading edge. That edge slides off-screen before the
   handoff, so the cloud loader fades in from uninterrupted black.

   Leaving the cloud reverses the journey: the striped sheet and animated
   white-logo sheet enter from the left, the white sheet waits as a small
   loading page, then both leave to the right.

   The covered state is restored from sessionStorage on the target document.
   Reduced-motion users, new tabs, downloads and external links bypass this. */
(() => {
  'use strict';

  const root = document.documentElement;
  const KEY = 'elementa.column-transition.v1';
  const TTL = 15000;
  const ENTER_COVER = 930; // reverse of exit: stripes start at 0 for 620ms; loading runs 680ms from 240ms (+buffer)
  const MIN_TOTAL = 1720; // click -> exit may begin (loading card stays readable)
  const CLOUD_OUT_MIN_TOTAL = 2600; // cloud exit: white logo loading card stays fully opaque before retreating
  const EXIT_TOTAL = 920; // 680ms front; back starts at 300ms, runs 620ms
  const CLOUD_IN_COVER = 1110; // 780ms black sheet starts at 320ms; dotted edge fully exits with it
  const CLOUD_OUT_COVER = 1110; // same blue/companion timeline: 760ms stripe from 0; 780ms white from 320ms (+buffer)
  const CLOUD_EXIT_TOTAL = 1100; // mirrored: 780ms white from 0; 760ms stripe from 340ms
  const CLOUD_REVEAL_DELAY = 100;
  const CLOUD_REVEAL_TOTAL = 520; // black is complete before this; then the veil dissolves

  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let phase = 'idle';
  let state = null;
  let navTimer = 0;
  let exitTimer = 0;
  const inertMemory = new Map();

  function storageGet() {
    try {
      const raw = sessionStorage.getItem(KEY);
      if (!raw) return null;
      const value = JSON.parse(raw);
      if (!value || typeof value.to !== 'string' || typeof value.startedAt !== 'number' || value.expires < Date.now()) {
        sessionStorage.removeItem(KEY);
        return null;
      }
      return value;
    } catch (error) { return null; }
  }
  function storageSet(value) {
    try { sessionStorage.setItem(KEY, JSON.stringify(value)); return true; } catch (error) { return false; }
  }
  function storageClear() {
    try { sessionStorage.removeItem(KEY); } catch (error) { /* storage may be unavailable on file:// policies */ }
  }
  // Hosts may rewrite links: Netlify turns table.html into /table and
  // element.html?z=6 into /element?z=6, while GitHub Pages and file:// keep
  // the .html names. Classify by the final path segment, not by a suffix.
  function routeOf(pathname) {
    const raw = String(pathname || '').toLowerCase();
    if (raw.endsWith('/')) return 'index';
    const last = raw.split('/').pop();
    if (last === 'index' || last === 'index.html') return 'index';
    if (last === 'table' || last === 'table.html') return 'table';
    if (last === 'element' || last === 'element.html') return 'element';
    if (last === 'cloud' || last === 'cloud.html') return 'cloud';
    return '';
  }

  function targetMatches(value) {
    try {
      const target = new URL(value.to, location.href);
      const route = routeOf(target.pathname);
      return route !== '' && route === routeOf(location.pathname) && target.search === location.search;
    } catch (error) { return false; }
  }

  function pageName(url) {
    const route = routeOf(url.pathname);
    if (route === 'table') return '元素周期表';
    if (route === 'element') return '元素档案';
    if (route === 'cloud') return '电子概率云';
    if (route === 'index') return '首页';
    return '下一栏';
  }

  function statusNode() { return document.querySelector('#pageTransition .pt-status'); }
  function announce(message) {
    const node = statusNode();
    if (node) node.textContent = message;
  }

  // The loader lives in two different documents during one transition. Anchor
  // every loop to the click timestamp stored with the handoff so the new
  // document resumes the exact phase instead of restarting from zero.
  function setCssPhase(epoch) {
    root.style.setProperty('--pt-phase', Math.max(0, Date.now() - epoch) + 'ms');
  }

  // CSS keyframes only begin advancing when the browser actually starts an
  // animation frame. Wait for that moment, then pin the phase once more so
  // document-parse time is part of the elapsed time instead of being skipped.
  function pinCssPhaseWhenRunning(epoch, isActive) {
    const tick = () => {
      if (!isActive()) return;
      const running = typeof document.getAnimations === 'function' && document.getAnimations().some((animation) =>
        animation.animationName === 'pt-core-breathe' && Number(animation.currentTime) > 0
      );
      if (!running) { window.requestAnimationFrame(tick); return; }
      setCssPhase(epoch);
    };
    window.requestAnimationFrame(tick);
  }

  function setPageInert(on) {
    document.querySelectorAll('.site-header, .masthead, main, .drawer-tab, .element-drawer').forEach((node) => {
      if (on) {
        if (!inertMemory.has(node)) inertMemory.set(node, { inert: node.hasAttribute('inert'), ariaHidden: node.getAttribute('aria-hidden') });
        node.setAttribute('inert', '');
        node.setAttribute('aria-hidden', 'true');
      } else {
        const previous = inertMemory.get(node);
        if (!previous || !previous.inert) node.removeAttribute('inert');
        if (!previous || previous.ariaHidden === null) node.removeAttribute('aria-hidden');
        else node.setAttribute('aria-hidden', previous.ariaHidden);
      }
    });
    if (!on) inertMemory.clear();
  }

  function clearClasses() {
    root.classList.remove('pt-entering', 'pt-arriving', 'pt-leaving', 'pt-cloud-enter', 'pt-cloud-exit');
  }

  function kindOf(value) {
    return value && (value.kind === 'cloud-in' || value.kind === 'cloud-out') ? value.kind : 'column';
  }

  function addKindClass(kind) {
    root.classList.remove('pt-cloud-enter', 'pt-cloud-exit');
    if (kind === 'cloud-in') root.classList.add('pt-cloud-enter');
    else if (kind === 'cloud-out') root.classList.add('pt-cloud-exit');
  }

  function finishQuietly() {
    if (navTimer) { clearTimeout(navTimer); navTimer = 0; }
    if (exitTimer) { clearTimeout(exitTimer); exitTimer = 0; }
    clearClasses();
    // The cloud boot emblem stays visible after the entering veil is gone.
    // Keeping its phase anchored avoids a jump when the portal finishes.
    if (!document.body || !document.body.classList.contains('cloud-page')) root.style.removeProperty('--pt-phase');
    setPageInert(false);
    announce('');
    storageClear();
    state = null;
    phase = 'idle';
  }

  // Read the arrival marker as early as possible (this file is synchronous in
  // <head>): the first paint of the target already shows the covered loader.
  let early = storageGet();
  if (early && targetMatches(early) && !motionQuery.matches) {
    state = early;
    addKindClass(kindOf(early));
    root.classList.add('pt-arriving');
    // Set the CSS loop offset before the body/SVG is parsed or first painted.
    setCssPhase(early.startedAt);
    // A CSS animation starts on the browser's first animation frame, which can
    // be later than element insertion on a heavy page. Re-pin its negative
    // delay on that frame so the phase includes the startup wait as well.
    pinCssPhaseWhenRunning(early.startedAt, () => Boolean(state) && root.classList.contains('pt-arriving'));
  } else if (early) {
    storageClear();
    early = null;
  }

  function handleClick(event) {
    if (event.defaultPrevented) return;
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!target) return;
    if (phase !== 'idle' || root.classList.contains('pt-entering') || root.classList.contains('pt-leaving')) {
      event.preventDefault();
      return;
    }
    if (motionQuery.matches) return; // honour the OS preference; ordinary navigation
    if (target.target && target.target !== '_self') return;
    if (target.hasAttribute('download') || target.dataset.noTransition !== undefined) return;
    if (target.relList && target.relList.contains('external')) return;

    let url;
    try { url = new URL(target.href, location.href); } catch (error) { return; }
    if (!/^https?:$/.test(url.protocol) && url.protocol !== 'file:') return;
    if (url.protocol === 'file:' ? location.protocol !== 'file:' : url.origin !== location.origin) return;
    if (routeOf(url.pathname) === '') return;

    // Internal links to the home document always skip the long initial loader:
    // the column transition itself is the loading state now.
    if (routeOf(url.pathname) === 'index') url.searchParams.set('skipintro', '1');
    if (routeOf(url.pathname) === routeOf(location.pathname) && url.search === location.search) return; // same column / native reload

    const now = Date.now();
    const hereIsCloud = routeOf(location.pathname) === 'cloud';
    const targetIsCloud = routeOf(url.pathname) === 'cloud';
    const kind = hereIsCloud ? 'cloud-out' : targetIsCloud ? 'cloud-in' : 'column';
    const next = { to: url.href, label: pageName(url), kind, startedAt: now, expires: now + TTL };
    if (!storageSet(next)) return; // no persistent handoff: let the browser navigate normally
    event.preventDefault();
    if (phase !== 'idle') return;
    state = next;
    phase = 'entering';
    setPageInert(true);
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    announce('正在载入' + next.label + '…');
    root.classList.remove('pt-arriving', 'pt-leaving');
    addKindClass(kind);
    root.classList.add('pt-entering');
    setCssPhase(next.startedAt);
    pinCssPhaseWhenRunning(next.startedAt, () => phase === 'entering' && state === next);
    navTimer = window.setTimeout(() => {
      navTimer = 0;
      window.location.assign(next.to);
    }, kind === 'cloud-in' ? CLOUD_IN_COVER : kind === 'cloud-out' ? CLOUD_OUT_COVER : ENTER_COVER);
  }

  function waitForPage(callback) {
    let called = false;
    const done = () => {
      if (called) return;
      called = true;
      const fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      const cap = new Promise((resolve) => window.setTimeout(resolve, 1400));
      Promise.race([fonts, cap]).then(() => callback());
    };
    if (document.readyState === 'complete') done();
    else window.addEventListener('load', done, { once: true });
  }

  function beginExit() {
    if (phase !== 'arriving') return;
    phase = 'leaving';
    root.classList.remove('pt-arriving');
    root.classList.add('pt-leaving');
    exitTimer = window.setTimeout(() => {
      exitTimer = 0;
      finishQuietly();
    }, kindOf(state) === 'cloud-out' ? CLOUD_EXIT_TOTAL : EXIT_TOTAL);
  }

  function finishArrival() {
    if (phase !== 'arriving' && phase !== 'leaving') return;
    finishQuietly();
  }

  function ensureLogoCard(overlay) {
    const card = overlay.querySelector('.pt-card--loading');
    if (!card || card.querySelector('.pt-loader')) return;
    const source = document.querySelector('#cloudBoot .boot-logo');
    if (!source) return;
    const logo = source.cloneNode(true);
    logo.classList.remove('boot-logo');
    logo.setAttribute('aria-hidden', 'true');
    logo.setAttribute('focusable', 'false');
    card.appendChild(logo);
  }

  function init() {
    const overlay = document.getElementById('pageTransition');
    if (!overlay) { storageClear(); state = null; root.classList.remove('pt-arriving'); return; }
    // The cloud document owns one inline animated emblem inside its boot
    // screen. Reuse that exact SVG on the leaving white card instead of
    // shipping a second copy of the markup.
    ensureLogoCard(overlay);
    document.addEventListener('click', handleClick, true);
    window.addEventListener('pageshow', (event) => {
      // Back/forward cache may restore the old document with its entry classes.
      if (event.persisted) finishQuietly();
    });
    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', (event) => {
        if (!event.matches) return;
        if (phase === 'entering' && state) {
          if (navTimer) { clearTimeout(navTimer); navTimer = 0; }
          const destination = state.to;
          finishQuietly();
          window.location.assign(destination);
        } else if (phase === 'arriving' || phase === 'leaving') {
          finishArrival();
        }
      });
    }

    if (!state || !root.classList.contains('pt-arriving')) {
      clearClasses();
      root.style.removeProperty('--pt-phase');
      return;
    }
    phase = 'arriving';
    setPageInert(true);
    announce('正在载入' + (state.label || '下一栏') + '…');
    root.classList.add('pt-arriving');
    if (kindOf(state) === 'cloud-in') {
      // The black sheet is already opaque and pure black at first paint. The
      // loader has been running underneath; dissolve the veil and get out of
      // the way without adding a second loading stage.
      window.requestAnimationFrame(() => {
        if (phase !== 'arriving' || !state || kindOf(state) !== 'cloud-in') return;
        exitTimer = window.setTimeout(() => { exitTimer = 0; finishQuietly(); }, CLOUD_REVEAL_TOTAL + 80);
      });
      return;
    }
    waitForPage(() => {
      if (phase !== 'arriving') return;
      const minimum = kindOf(state) === 'cloud-out' ? CLOUD_OUT_MIN_TOTAL : MIN_TOTAL;
      const remaining = Math.max(0, minimum - (Date.now() - state.startedAt));
      exitTimer = window.setTimeout(() => { exitTimer = 0; beginExit(); }, remaining);
    });
  }

  window.ElementaTransition = {
    get phase() { return phase; },
    enterCover: ENTER_COVER,
    minTotal: MIN_TOTAL,
    cloudOutMinTotal: CLOUD_OUT_MIN_TOTAL,
    exitTotal: EXIT_TOTAL,
    cloudExitTotal: CLOUD_EXIT_TOTAL,
    cloudInCover: CLOUD_IN_COVER,
    cloudOutCover: CLOUD_OUT_COVER,
    cloudRevealTotal: CLOUD_REVEAL_TOTAL,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

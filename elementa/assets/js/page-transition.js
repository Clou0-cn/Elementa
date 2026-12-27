/* ELEMENTA · inter-column loading transition
   Click a same-origin column link: two oversized cards (cobalt stripes behind,
   pale atom-loader in front) slide in from the right, but only inside the stage
   below the masthead. The striped card starts first; when its journey is half
   done the faster loader card begins, overtakes and covers the stage. We then
   navigate. On the target document the covered state is restored from
   sessionStorage; once loaded (and after a short readable beat) both cards
   leave to the right on different curves to reveal the new column.
   Reduced-motion users, new tabs, downloads and external links bypass this. */
(() => {
  'use strict';

  const root = document.documentElement;
  const KEY = 'elementa.column-transition.v1';
  const TTL = 15000;
  const ENTER_COVER = 930; // 720ms back card; front starts at 360ms, runs 560ms (+buffer)
  const MIN_TOTAL = 1720; // click -> exit may begin (loading card stays readable)
  const EXIT_TOTAL = 920; // 680ms front; back starts at 300ms, runs 620ms

  const motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  let phase = 'idle';
  let state = null;
  let navTimer = 0;
  let exitTimer = 0;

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
  function targetMatches(value) {
    try {
      const target = new URL(value.to, location.href);
      return target.pathname === location.pathname && target.search === location.search;
    } catch (error) { return false; }
  }

  function pageName(url) {
    const path = url.pathname.toLowerCase();
    if (path.endsWith('/table.html')) return '元素周期表';
    if (path.endsWith('/element.html')) return '元素档案';
    if (path.endsWith('/index.html') || path.endsWith('/')) return '首页';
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
    document.querySelectorAll('.site-header, main').forEach((node) => {
      if (on) {
        node.setAttribute('inert', '');
        node.setAttribute('aria-hidden', 'true');
      } else {
        node.removeAttribute('inert');
        node.removeAttribute('aria-hidden');
      }
    });
  }

  function clearClasses() {
    root.classList.remove('pt-entering', 'pt-arriving', 'pt-leaving');
  }

  function finishQuietly() {
    if (navTimer) { clearTimeout(navTimer); navTimer = 0; }
    if (exitTimer) { clearTimeout(exitTimer); exitTimer = 0; }
    clearClasses();
    root.style.removeProperty('--pt-phase');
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
    if (!(/\.html$/i.test(url.pathname) || url.pathname.endsWith('/'))) return;

    // Internal links to the home document always skip the long initial loader:
    // the column transition itself is the loading state now.
    if (/(?:^|\/)index\.html$/i.test(url.pathname) || url.pathname.endsWith('/')) url.searchParams.set('skipintro', '1');
    if (url.pathname === location.pathname && url.search === location.search) return; // same column / native reload

    const now = Date.now();
    const next = { to: url.href, label: pageName(url), startedAt: now, expires: now + TTL };
    if (!storageSet(next)) return; // no persistent handoff: let the browser navigate normally
    event.preventDefault();
    if (phase !== 'idle') return;
    state = next;
    phase = 'entering';
    setPageInert(true);
    if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
    announce('正在载入' + next.label + '…');
    root.classList.remove('pt-arriving', 'pt-leaving');
    root.classList.add('pt-entering');
    setCssPhase(next.startedAt);
    pinCssPhaseWhenRunning(next.startedAt, () => phase === 'entering' && state === next);
    navTimer = window.setTimeout(() => {
      navTimer = 0;
      window.location.assign(next.to);
    }, ENTER_COVER);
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
    }, EXIT_TOTAL);
  }

  function finishArrival() {
    if (phase !== 'arriving' && phase !== 'leaving') return;
    finishQuietly();
  }

  function init() {
    const overlay = document.getElementById('pageTransition');
    if (!overlay) { storageClear(); state = null; root.classList.remove('pt-arriving'); return; }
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
    waitForPage(() => {
      if (phase !== 'arriving') return;
      const remaining = Math.max(0, MIN_TOTAL - (Date.now() - state.startedAt));
      exitTimer = window.setTimeout(() => { exitTimer = 0; beginExit(); }, remaining);
    });
  }

  window.ElementaTransition = {
    get phase() { return phase; },
    enterCover: ENTER_COVER,
    minTotal: MIN_TOTAL,
    exitTotal: EXIT_TOTAL,
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();

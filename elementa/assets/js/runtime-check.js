/* ELEMENTA · launch self-check
   Motion can disappear for reasons outside the page: Windows "Show animations"
   is off, Canvas or WebGL is blocked, a stylesheet/script failed, or the browser
   is too old for requestAnimationFrame. This script names what it finds and
   gives the user a concrete way to restore it. It never overrides the OS
   reduced-motion preference; it explains it and lets the user re-check. */
(() => {
  'use strict';

  const issues = new Set();
  let scriptFailed = false;
  let assetFailed = false;
  let dialog = null;

  const COPY = {
    reduce: {
      title: '系统开启了「减少动态效果」',
      body: '浏览器把这个偏好告诉了网页，本站因此按无障碍规则暂停了计时动效：Loading 会直接显示完成态，首页线场、滚动元素带和原子模型自转也不会持续运行。这不是网站故障。',
      fix: 'Windows 11：设置 → 辅助功能 → 视觉效果 → 打开「动画效果」。Windows 10：设置 → 轻松使用 → 显示 → 打开「在 Windows 中显示动画」。开启后回到这里点「重新检测」。',
    },
    canvas: {
      title: '线场画布无法启动',
      body: '浏览器不能创建 Canvas 2D 绘图环境，首页的等高线不会出现，也不会随指针流动。',
      fix: '请换用较新的 Edge / Chrome，并检查浏览器扩展是否拦截了 Canvas 绘制。',
    },
    motion: {
      title: '样式动画没有运行',
      body: '滚动元素带和入场过渡的 CSS 动画没有生效，可能是样式表没有完整载入，或浏览器版本过旧。',
      fix: '请按 Ctrl+F5 强制刷新整个页面；仍然无效时换用新版 Edge / Chrome。',
    },
    scripts: {
      title: '页面动效脚本没有完整启动',
      body: '页面脚本加载失败、被浏览器拦截，或在运行时出错，Loading、线场或模型可能停在初始状态。',
      fix: '请按 Ctrl+F5 强制刷新，并确认解压后的 assets 文件夹完整、浏览器没有禁用 JavaScript。',
    },
    raf: {
      title: '浏览器缺少动画帧能力',
      body: '浏览器不支持或禁用了 requestAnimationFrame，Loading 的逐格填充和首页线场无法按帧运行。',
      fix: '请升级到较新的 Edge / Chrome，然后重新打开页面。',
    },
    webgl: {
      title: '3D 原子模型无法使用 WebGL',
      body: '浏览器或这台电脑没有启用 WebGL / 图形加速，原子模型已自动切换为静态的二维电子层示意。',
      fix: '在浏览器设置里搜索「图形加速」或「硬件加速」并开启，然后完全重启浏览器。若仍然无效，请更新显卡驱动或换用新版 Edge / Chrome。',
    },
  };

  function add(code) {
    if (COPY[code]) issues.add(code);
  }

  // Resource and runtime failures are recorded as early as possible, before
  // home.js / element.js run. Capture phase catches <script>/<link> load errors.
  window.addEventListener('error', (event) => {
    const target = event.target;
    if (target && (target.tagName === 'SCRIPT' || target.tagName === 'LINK')) assetFailed = true;
    else scriptFailed = true;
  }, true);
  window.addEventListener('unhandledrejection', () => { scriptFailed = true; });

  function reduced() {
    try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (error) { return false; }
  }

  function canvasWorks() {
    try {
      const canvas = document.createElement('canvas');
      return !!(canvas.getContext && canvas.getContext('2d'));
    } catch (error) { return false; }
  }

  function webglWorks() {
    if (typeof WebGLRenderingContext === 'undefined') return false;
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return false;
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (error) { return false; }
  }

  function collect() {
    const homePage = document.body.classList.contains('home');
    const stage = document.getElementById('atomStage');
    const rAF = typeof window.requestAnimationFrame === 'function';
    const isReduced = reduced();
    if (isReduced) add('reduce');

    if (homePage) {
      if (!rAF) add('raf');
      const field = document.getElementById('field');
      if (!field || !canvasWorks()) add('canvas');
      const homeReady = !!window.ElementaHome;
      if (!homeReady && !issues.has('canvas') && !issues.has('raf')) add('scripts');
      if (!isReduced) {
        const track = document.getElementById('tickerTrack');
        const style = track ? getComputedStyle(track) : null;
        if (!style || style.animationName === 'none' || parseFloat(style.animationDuration) === 0) add('motion');
      }
      try {
        if (!getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()) add('scripts');
      } catch (error) { add('scripts'); }
    } else if (stage) {
      if (!rAF) add('raf');
      const fallbackShown = stage.classList.contains('is-fallback');
      if (!webglWorks() || fallbackShown) add('webgl');
    }

    if (scriptFailed || assetFailed) {
      if (!(issues.has('canvas') || issues.has('raf') || issues.has('webgl'))) add('scripts');
    }
    // A page without the fields above still benefits from generic script errors.
    if ((scriptFailed || assetFailed) && !homePage && !stage) add('scripts');
  }

  function markup(codes) {
    const order = ['reduce', 'canvas', 'webgl', 'motion', 'raf', 'scripts'];
    const items = order.filter((code) => codes.includes(code)).map((code) => {
      const item = COPY[code];
      return `<li class="runtime-issue" data-issue="${code}"><strong>${item.title}</strong><p>${item.body}</p><p class="runtime-fix"><span>处理</span>${item.fix}</p></li>`;
    }).join('');
    return [
      '<div class="runtime-sheet">',
      '  <div class="runtime-head">',
      '    <span class="runtime-mark" aria-hidden="true">!</span>',
      '    <div><p class="runtime-kicker">启动自检 · 动效状态</p><h2 id="runtimeCheckTitle">动效没有按预期启动</h2></div>',
      '  </div>',
      '  <p class="runtime-lead" id="runtimeCheckLead">页面仍可阅读和操作。检测到以下情况，因此部分动画会保持静止：</p>',
      `  <ul class="runtime-issues">${items}</ul>`,
      '  <p class="runtime-foot">按上面的方法处理后，点「重新检测」刷新并再查一次。你也可以先关闭本提示，继续使用静态页面。</p>',
      '  <div class="runtime-actions">',
      '    <button class="runtime-close runtime-primary" type="button">知道了，继续使用</button>',
      '    <button class="runtime-retry" type="button">重新检测</button>',
      '  </div>',
      '</div>',
    ].join('');
  }

  function closeDialog() {
    if (!dialog) return;
    if (typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
  }

  function show() {
    if (dialog) return;
    dialog = document.createElement('dialog');
    dialog.className = 'runtime-dialog';
    dialog.id = 'runtimeCheckDialog';
    dialog.setAttribute('aria-labelledby', 'runtimeCheckTitle');
    dialog.setAttribute('aria-describedby', 'runtimeCheckLead');
    dialog.innerHTML = markup([...issues]);
    document.body.appendChild(dialog);
    dialog.querySelector('.runtime-close').addEventListener('click', closeDialog);
    dialog.querySelector('.runtime-retry').addEventListener('click', () => {
      closeDialog();
      window.location.reload();
    });
    if (typeof dialog.showModal === 'function') {
      try { dialog.showModal(); } catch (error) { dialog.setAttribute('open', ''); }
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function init() {
    if (dialog) return;
    collect();
    if (issues.size) show();
  }

  window.ElementaRuntimeCheck = {
    init,
    get issues() { return [...issues]; },
    get open() { return !!(dialog && dialog.open); },
  };

  function schedule() {
    // Let the first animation frame paint (or the atom fallback settle) first.
    window.setTimeout(init, 180);
  }
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
})();

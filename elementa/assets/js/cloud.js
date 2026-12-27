/* ELEMENTA · electron probability cloud — interface + WebGL point renderer */
(() => {
  'use strict';

  const data = window.ELEMENTA || {};
  const elements = Array.isArray(data.elements) ? data.elements : [];
  const families = data.families || {};
  const model = window.ElementaCloudModel;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const body = document.body;
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let reduce = reduceQuery.matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const signed = (n) => n > 0 ? '+' + n : String(n).replace('-', '−');
  const raf = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
  const settleFrame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

  if (!elements.length || !model) {
    const status = $('bootStatus'); if (status) status.textContent = '元素数据或概率模型未能加载。';
    return;
  }

  const L_STYLE = [
    { plus: [0.72, 0.95, 1.0], minus: [0.55, 0.85, 1.0], dot: '#c9f5ff', size: 0.94 },
    { plus: [0.46, 0.89, 1.0], minus: [0.25, 0.64, 1.0], dot: '#7fe6ff', size: 1.0 },
    { plus: [0.46, 0.878, 1.0], minus: [0.314, 0.592, 1.0], dot: '#7edbff', size: 1.03 },
    { plus: [0.64, 0.74, 1.0], minus: [0.43, 0.56, 1.0], dot: '#a7b4ff', size: 1.0 },
  ];

  const params = new URLSearchParams(location.search);
  let initialZ = parseInt(params.get('z'), 10);
  if (!Number.isInteger(initialZ) || initialZ < 1 || initialZ > 118) initialZ = 6;
  const requestedMode = params.get('mode');
  const initialMode = requestedMode === 'all' ? 'all' : requestedMode === 'density' ? 'density' : 'single';
  const initialSub = params.get('sub');
  const initialM = params.has('m') ? Number(params.get('m')) : null;

  const state = {
    z: initialZ, mode: initialMode, subshell: initialSub, m: initialM,
    el: elements[initialZ - 1], conf: [], tasks: [],
  };
  let payload = null;
  let renderer = null;
  let activeToken = 0;
  let ready = false;
  let bootStart = performance.now();
  let bootMin = reduce ? 0 : 2800;
  const cache = new Map();

  /* ── renderer capability + budgets ─────────────────────────────────── */
  const coarse = matchMedia('(pointer: coarse)').matches || innerWidth <= 800;
  const lowPower = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
  const budgets = {
    single: coarse ? (lowPower ? 65000 : 86000) : (lowPower ? 100000 : 150000),
    all: coarse ? (lowPower ? 125000 : 170000) : (lowPower ? 240000 : 420000),
  };
  function effectiveBudget(mode, z) {
    if (mode === 'single') return budgets.single;
    const perElectron = coarse ? 9000 : 18000;
    return Math.min(budgets.all, Math.max(budgets.single, z * perElectron));
  }

  function superscriptConfig(raw) {
    return String(raw).split(' ').map((part) => part.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>')).join(' ');
  }

  function resolveChoices(wantedSub, wantedM) {
    const conf = model.buildConfiguration(state.z, state.el.config);
    state.conf = conf;
    let sub = wantedSub ? conf.find((s) => s.label === wantedSub) : null;
    if (!sub) sub = model.preferredSubshell(conf);
    state.subshell = sub.label;
    const occupied = sub.orientations.filter((o) => o.mult > 0);
    let orient = wantedM !== null && Number.isFinite(wantedM) ? occupied.find((o) => o.m === wantedM) : null;
    if (!orient) orient = occupied.find((o) => o.m === model.preferredOrientation(sub)) || occupied[0];
    state.m = orient.m;
    state.tasks = model.planTasks(conf, state.mode, { subshell: state.subshell, m: state.m }, effectiveBudget(state.mode, state.z));
  }

  function currentSubshell() {
    return state.conf.find((s) => s.label === state.subshell) || state.conf[0];
  }
  function currentOrientation() {
    const sub = currentSubshell();
    return sub.orientations.find((o) => o.m === state.m && o.mult > 0) || sub.orientations.find((o) => o.mult > 0) || sub.orientations[0];
  }

  function syncUrl() {
    const url = new URL(location.href);
    url.searchParams.set('z', state.z);
    if (state.mode === 'single') {
      url.searchParams.set('mode', 'single'); url.searchParams.set('sub', state.subshell); url.searchParams.set('m', state.m);
    } else {
      url.searchParams.set('mode', state.mode); url.searchParams.delete('sub'); url.searchParams.delete('m');
    }
    history.replaceState(null, '', url.href);
  }

  /* ── static UI ─────────────────────────────────────────────────────── */
  const grid = $('elementGrid');
  const drawer = $('elementDrawer');
  const tab = $('drawerTab');
  const search = $('elementSearch');
  let selectedButton = null;

  function buildElementGrid() {
    const frag = document.createDocumentFragment();
    for (const el of elements) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'element-option'; button.dataset.z = String(el.z);
      button.setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-label', `${el.nameZh} ${el.symbol}，原子序数 ${el.z}`);
      button.innerHTML = `<span class="el-z">${el.z}</span><span class="el-sym">${el.symbol}</span><span class="el-name">${el.nameZh}</span>`;
      button.addEventListener('click', () => selectElement(el.z));
      frag.appendChild(button);
    }
    grid.appendChild(frag);
  }

  function filterElements() {
    const q = search.value.trim().toLowerCase();
    let visible = 0;
    for (const button of grid.children) {
      const el = elements[Number(button.dataset.z) - 1];
      const haystack = `${el.z} ${el.symbol.toLowerCase()} ${el.nameZh} ${el.nameEn.toLowerCase()}`;
      const show = !q || haystack.includes(q);
      button.hidden = !show;
      if (show) visible++;
    }
    $('drawerCount').textContent = q ? `找到 ${visible} 种元素` : '118 种元素';
    $('drawerEmpty').hidden = visible !== 0;
  }

  function updateSelectedButton() {
    if (selectedButton) selectedButton.setAttribute('aria-pressed', 'false');
    selectedButton = grid.querySelector(`.element-option[data-z="${state.z}"]`);
    if (selectedButton) selectedButton.setAttribute('aria-pressed', 'true');
  }

  function updateStaticUI() {
    const el = state.el;
    document.title = `${el.nameZh} ${el.symbol} 的电子概率云 — 元素志 ELEMENTA`;
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', `${el.nameZh}（${el.symbol}）的电子概率云：从氢样波函数的概率密度中采样，旋转、深度缩放，并切换单个轨道、全部已占轨道或总电子密度。`);
    $('backToAtom').href = `element.html?z=${el.z}`;
    $('backName').textContent = el.nameZh;
    $('infoZ').textContent = String(el.z);
    $('infoFamily').textContent = families[el.family] || '元素';
    $('infoSymbol').textContent = el.symbol;
    $('infoName').textContent = el.nameZh;
    $('infoEn').textContent = el.nameEn;
    $('infoPredicted').hidden = !el.predicted;
    $('infoCopy').textContent = `${el.nameZh}原子有 ${el.z} 个电子。光点越密的地方，越可能发现一颗电子。`;
    $('infoConfig').innerHTML = superscriptConfig(el.config);
    $('bootSymbol').textContent = el.symbol;
    $('bootZ').textContent = `Z = ${el.z}`;
    $('bootEn').textContent = el.nameEn.toUpperCase();
    updateSelectedButton();
  }

  function renderSubshellChips() {
    const box = $('subshellChips');
    box.textContent = '';
    for (const sub of state.conf) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'sub-chip'; b.dataset.sub = sub.label;
      b.setAttribute('aria-pressed', state.mode === 'single' && sub.label === state.subshell ? 'true' : 'false');
      b.setAttribute('aria-label', `${sub.label} 亚层，${sub.count} 个电子${state.mode === 'single' && sub.label === state.subshell ? '，正在单独观察' : '，点击单独观察'}`);
      b.style.setProperty('--dot', L_STYLE[sub.l].dot);
      b.innerHTML = `${sub.label}<sup>${sub.count}</sup>`;
      b.addEventListener('click', () => chooseSubshell(sub.label));
      box.appendChild(b);
    }
  }

  function renderOrientationChips() {
    const box = $('orientationChips');
    box.textContent = '';
    const sub = currentSubshell();
    const occupied = sub.orientations.filter((o) => o.mult > 0);
    if (sub.l === 0) { $('orientationWrap').hidden = true; return; }
    $('orientationWrap').hidden = state.mode !== 'single';
    for (const orient of occupied) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'orientation-chip'; b.dataset.m = String(orient.m);
      b.setAttribute('aria-pressed', orient.m === state.m ? 'true' : 'false');
      const shortName = orient.label.replace(/^[spdf]_/, '');
      b.textContent = shortName;
      b.setAttribute('aria-label', `${sub.label} 的 ${shortName} 取向，${orient.mult} 个电子`);
      b.addEventListener('click', () => chooseOrientation(orient.m));
      box.appendChild(b);
    }
  }

  function updateOrbitalUI(plannedCount) {
    const sub = currentSubshell();
    const orient = currentOrientation();
    const style = L_STYLE[sub.l];
    for (const b of document.querySelectorAll('.scope-switch button')) b.setAttribute('aria-pressed', b.dataset.mode === state.mode ? 'true' : 'false');
    renderSubshellChips();
    renderOrientationChips();
    const mini = $('miniOrbital');
    mini.classList.toggle('is-s', state.mode === 'single' && sub.l === 0);
    mini.classList.toggle('is-p', state.mode === 'single' && sub.l === 1);
    mini.style.setProperty('--l-accent', style.dot);
    const phase = $('phaseLegend');
    if (state.mode === 'single') {
      const radialNodes = sub.n - sub.l - 1;
      $('modeReadout').textContent = `${sub.label} · ${orient.label}`;
      $('occupiedHint').textContent = '点击切换要观察的亚层';
      $('orbitalLabel').innerHTML = `${sub.label}${sub.l > 0 ? ` <sub>${orient.label.replace(/^[spdf]_/, '')}</sub>` : ''}`;
      $('orbitalNote').textContent = sub.l === 0
        ? `${orient.mult} 个电子 · 径向节点 ${radialNodes} · 球形对称 · Z_eff ≈ ${sub.zeff.toFixed(2)}`
        : `${orient.mult} 个电子 · 径向节点 ${radialNodes} · ${sub.label} 取向 · Z_eff ≈ ${sub.zeff.toFixed(2)}`;
      phase.hidden = sub.l === 0;
      $('densityFormula').innerHTML = sub.l === 0
        ? `点密度 ∝ |ψ<sub>${sub.n}s</sub>|²`
        : `点密度 ∝ |ψ<sub>${sub.n}${sub.letter}, ${orient.label.replace(/^[spdf]_/, '')}</sub>|²`;
      $('densityCaption').textContent = radialNodes > 0
        ? `单个实轨道 · 径向节点 ${radialNodes} 个 → 同一取向有内外 ${radialNodes + 1} 层亮瓣`
        : '单个实轨道 · 无径向节点 · 越亮，越可能在这里发现电子';
      $('numbersReadout').innerHTML = `<div><span>主量子数</span><b><i>n</i> = ${sub.n}</b></div><div><span>角量子数</span><b><i>ℓ</i> = ${sub.l}</b></div><div><span>空间取向</span><b>${sub.letter}<sub>${orient.label.replace(/^[spdf]_/, '')}</sub></b></div>`;
    } else if (state.mode === 'all') {
      $('modeReadout').textContent = '全部轨道 · 各自呈现';
      $('occupiedHint').textContent = '点一个亚层，单独看它的形状';
      $('orbitalLabel').textContent = '全部已占轨道';
      $('orbitalNote').textContent = `${state.tasks.length} 个空间轨道 · 每个单独呈现 · 亮度按尺度作展示补偿`;
      phase.hidden = false;
      $('densityFormula').textContent = '每个已占空间轨道分别显示 · 非总密度叠加';
      $('densityCaption').textContent = '外价层更醒目，便于看清形状；亮度不代表轨道之间的真实相对强度';
      $('numbersReadout').innerHTML = `<div><span>电子总数</span><b><i>N</i> = ${state.z}</b></div><div><span>空间轨道</span><b><i>${state.tasks.length}</i></b></div><div><span>概率采样点</span><b><i>${Number(plannedCount || 0).toLocaleString('en-US')}</i></b></div>`;
    } else {
      $('modeReadout').textContent = '总电子密度';
      $('occupiedHint').textContent = '点一个亚层，单独看它的形状';
      $('orbitalLabel').textContent = '总电子密度';
      $('orbitalNote').textContent = `${state.conf.length} 个亚层 · ${state.z} 个电子 · 所有轨道按占据数加权求和`;
      phase.hidden = true;
      $('densityFormula').innerHTML = '点密度 ∝ Σ<sub>i</sub> |ψ<sub>i</sub>|²';
      $('densityCaption').textContent = '真实相对权重：越亮越可能找到电子。闭合内壳近似球对称，所以重元素的整体密度近似球形。';
      $('numbersReadout').innerHTML = `<div><span>电子总数</span><b><i>N</i> = ${state.z}</b></div><div><span>占据亚层</span><b><i>${state.conf.length}</i></b></div><div><span>概率采样点</span><b><i>${Number(plannedCount || 0).toLocaleString('en-US')}</i></b></div>`;
    }
  }

  /* ── element / mode selection ──────────────────────────────────────── */
  function resumeSpinForNewView() {
    if (!reduce) setSpin(true);
  }
  function chooseSubshell(label) {
    state.mode = 'single';
    state.subshell = label;
    const sub = currentSubshell();
    state.m = model.preferredOrientation(sub);
    state.tasks = model.planTasks(state.conf, state.mode, { subshell: state.subshell, m: state.m }, effectiveBudget(state.mode, state.z));
    resumeSpinForNewView();
    syncUrl(); updateOrbitalUI(state.tasks.reduce((s, t) => s + t.count, 0)); requestRebuild();
  }
  function chooseOrientation(m) {
    state.mode = 'single'; state.m = m;
    state.tasks = model.planTasks(state.conf, state.mode, { subshell: state.subshell, m: state.m }, effectiveBudget(state.mode, state.z));
    resumeSpinForNewView();
    syncUrl(); updateOrbitalUI(state.tasks.reduce((s, t) => s + t.count, 0)); requestRebuild();
  }
  function setMode(mode) {
    if (mode === state.mode) return;
    state.mode = mode;
    state.tasks = model.planTasks(state.conf, state.mode, { subshell: state.subshell, m: state.m }, effectiveBudget(state.mode, state.z));
    resumeSpinForNewView();
    syncUrl(); updateOrbitalUI(state.tasks.reduce((s, t) => s + t.count, 0)); requestRebuild();
  }
  function selectElement(z) {
    if (z === state.z) return;
    state.z = z; state.el = elements[z - 1];
    state.subshell = null; state.m = null;
    resolveChoices(null, null);
    resumeSpinForNewView();
    syncUrl(); updateStaticUI(); updateOrbitalUI(state.tasks.reduce((s, t) => s + t.count, 0)); requestRebuild();
  }

  function setDrawer(open, focus = true) {
    body.classList.toggle('drawer-open', open);
    tab.setAttribute('aria-expanded', open ? 'true' : 'false');
    tab.setAttribute('aria-label', open ? '收起元素选择栏' : '展开元素选择栏');
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    targetDrawer = open ? 1 : 0;
    if (reduce) drawerT = targetDrawer;
    root.style.setProperty('--cloud-x', open ? '50%' : `${(collapsedRatio() * 100).toFixed(3)}%`);
    if (open && focus) {
      if (selectedButton) selectedButton.scrollIntoView({ block: 'nearest' });
      setTimeout(() => search.focus({ preventScroll: true }), reduce ? 0 : 380);
    }
    if (!open && focus) tab.focus({ preventScroll: true });
  }

  /* ── data generation ───────────────────────────────────────────────── */
  async function generatePayload(token, initial, onProgress) {
    const tasks = state.tasks;
    const total = tasks.reduce((sum, t) => sum + t.count, 0);
    const out = new Float32Array(total * 8);
    const seed = ((state.z * 2654435761) ^ (state.mode === 'single' ? 0x9e3779b9 : 0x85ebca6b) ^ (state.subshell.charCodeAt(0) << 12) ^ (state.m * 9173)) >>> 0;
    const random = model.rng(seed);
    let index = 0, weightedMean = 0, weights = 0;
    for (let ti = 0; ti < tasks.length; ti++) {
      const task = tasks[ti];
      const sample = model.sampleOrbital(task, task.count, random);
      const style = L_STYLE[task.l];
      const single = task.kind === 'single';
      const baseSize = single ? style.size : style.size * (task.l === 3 ? .94 : task.l === 0 ? .94 : 1);
      for (let i = 0; i < task.count; i++) {
        const b = index * 8;
        const x = sample.positions[i * 3], y = sample.positions[i * 3 + 1], z = sample.positions[i * 3 + 2];
        const color = task.spherical || sample.signs[i] > 0 ? style.plus : style.minus;
        const r1 = random(), r2 = random();
        out[b] = x; out[b + 1] = y; out[b + 2] = z;
        out[b + 3] = color[0]; out[b + 4] = color[1]; out[b + 5] = color[2];
        out[b + 6] = baseSize * (single ? .62 + r1 * .76 : .58 + r1 * .68);
        out[b + 7] = (single ? .82 + r2 * .42 : .78 + r2 * .54) * (task.kind === 'full' ? .84 : 1) * (task.boost || 1);
        index++;
      }
      const mean = model.radialTable(task.n, task.l).meanRho * task.n / (2 * task.zeff);
      weightedMean += mean * task.weight; weights += task.weight;
      if (onProgress) await onProgress(index, total, task);
      if (token !== activeToken) return null;
    }
    let fitMean = weightedMean / weights;
    if (state.mode === 'all') {
      const pref = model.preferredSubshell(state.conf);
      fitMean = model.radialTable(pref.n, pref.l).meanRho * pref.n / (2 * pref.zeff);
    }
    return { array: out, count: index, tasks, budget: total, meanRadiusA0: fitMean, seed };
  }

  /* ── WebGL renderer ────────────────────────────────────────────────── */
  function createGLRenderer(canvas) {
    let gl = null;
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true, powerPreference: 'high-performance' }) ||
        canvas.getContext('experimental-webgl', { alpha: true, antialias: false, depth: false });
    } catch (error) { gl = null; }
    if (!gl) return null;
    function shader(type, source) {
      const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
      return s;
    }
    const vertex = `
      attribute vec3 aPos;
      attribute vec3 aColor;
      attribute vec2 aStyle;
      uniform vec2 uRes;
      uniform vec2 uCenter;
      uniform float uScale;
      uniform float uZoom;
      uniform float uDpr;
      uniform float uDot;
      uniform float uAlpha;
      uniform float uMaxPoint;
      uniform float uAtten;
      uniform float uSizeMult;
      uniform mat3 uRot;
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        vec3 p = uRot * aPos;
        vec2 screen = uCenter + p.xy * uScale * uZoom;
        gl_Position = vec4(screen.x / uRes.x * 2.0 - 1.0, 1.0 - screen.y / uRes.y * 2.0, 0.0, 1.0);
        float depth = clamp(0.72 + p.z * 0.058, 0.55, 1.0);
        float sz = uDot * aStyle.x * uDpr * pow(uZoom, 0.72) * depth * uSizeMult;
        gl_PointSize = clamp(sz, 1.0 * uDpr, min(uMaxPoint, 420.0 * uDpr));
        vColor = aColor;
        vAlpha = uAlpha * aStyle.y * depth * pow(uZoom, uAtten);
      }`;
    const fragment = `
      precision mediump float;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uPass;
      void main() {
        vec2 pc = gl_PointCoord - vec2(0.5);
        float u = dot(pc, pc) * 4.0;
        if (u > 1.0) discard;
        float shape;
        if (uPass < 0.5) {
          // Tiny hard star core.
          shape = exp(-u * 9.0);
        } else {
          // Broad, low-energy bloom drawn in a second additive pass.
          shape = exp(-u * 2.8) * (1.0 - u);
        }
        float a = shape * vAlpha;
        if (a < 0.0005) discard;
        gl_FragColor = vec4(vColor * a, a);
      }`;
    let program, buffer, count = 0;
    try {
      const v = shader(gl.VERTEX_SHADER, vertex), f = shader(gl.FRAGMENT_SHADER, fragment);
      program = gl.createProgram(); gl.attachShader(program, v); gl.attachShader(program, f); gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'link failed');
    } catch (error) { console.error(error); return null; }
    const loc = {};
    for (const n of ['aPos', 'aColor', 'aStyle']) loc[n] = gl.getAttribLocation(program, n);
    for (const n of ['uRes', 'uCenter', 'uScale', 'uZoom', 'uDpr', 'uDot', 'uAlpha', 'uMaxPoint', 'uAtten', 'uSizeMult', 'uPass', 'uRot']) loc[n] = gl.getUniformLocation(program, n);
    buffer = gl.createBuffer();
    let maxPoint = 256;
    try { maxPoint = Math.min(1024, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] || 256); } catch (error) {}
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    return {
      kind: 'webgl', maxPoint,
      setData(array, n) {
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, array.subarray(0, n * 8), gl.STATIC_DRAW);
        count = n;
      },
      render(v) {
        if (!count) return;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        const stride = 32;
        gl.enableVertexAttribArray(loc.aPos); gl.vertexAttribPointer(loc.aPos, 3, gl.FLOAT, false, stride, 0);
        gl.enableVertexAttribArray(loc.aColor); gl.vertexAttribPointer(loc.aColor, 3, gl.FLOAT, false, stride, 12);
        gl.enableVertexAttribArray(loc.aStyle); gl.vertexAttribPointer(loc.aStyle, 2, gl.FLOAT, false, stride, 24);
        gl.uniform2f(loc.uRes, v.width, v.height);
        gl.uniform2f(loc.uCenter, v.centerX, v.centerY);
        gl.uniform1f(loc.uScale, v.baseScale);
        gl.uniform1f(loc.uZoom, v.zoom);
        gl.uniform1f(loc.uDpr, v.dpr);
        gl.uniform1f(loc.uDot, v.dot);
        gl.uniform1f(loc.uAlpha, v.alpha);
        gl.uniform1f(loc.uMaxPoint, maxPoint);
        gl.uniform1f(loc.uAtten, v.atten);
        gl.uniformMatrix3fv(loc.uRot, false, v.matrix);
        gl.uniform1f(loc.uSizeMult, 1); gl.uniform1f(loc.uPass, 0); gl.uniform1f(loc.uAlpha, v.alpha);
        gl.drawArrays(gl.POINTS, 0, count);
        gl.uniform1f(loc.uSizeMult, 4.1); gl.uniform1f(loc.uPass, 1); gl.uniform1f(loc.uAlpha, v.glow);
        gl.drawArrays(gl.POINTS, 0, count);
      },
    };
  }

  function create2DRenderer(canvas) {
    const ctx = canvas.getContext('2d'); if (!ctx) return null;
    let array = null, total = 0, cutoff = 0;
    return {
      kind: '2d', maxPoint: 0,
      setData(arr, n) { array = arr; total = n; cutoff = Math.min(n, 32000); },
      render(v) {
        if (!array) return;
        ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
        ctx.clearRect(0, 0, v.width, v.height);
        ctx.globalCompositeOperation = 'lighter';
        const m = v.matrix;
        const step = Math.max(1, Math.floor(total / cutoff));
        for (let i = 0; i < total; i += step) {
          const b = i * 8; const x = array[b], y = array[b + 1], z = array[b + 2];
          const x2 = m[0] * x + m[3] * y + m[6] * z, y2 = m[1] * x + m[4] * y + m[7] * z;
          const sxp = v.centerX + x2 * v.baseScale * v.zoom, syp = v.centerY + y2 * v.baseScale * v.zoom;
          if (sxp < -4 || sxp > v.width + 4 || syp < -4 || syp > v.height + 4) continue;
          const a = (v.alpha / 0.052) * array[b + 7] * 0.48;
          ctx.fillStyle = `rgba(${Math.round(array[b + 3] * 255)},${Math.round(array[b + 4] * 255)},${Math.round(array[b + 5] * 255)},${Math.min(.5, a).toFixed(3)})`;
          const r = Math.max(.25, .48 * array[b + 6] * Math.pow(v.zoom, .55));
          ctx.beginPath(); ctx.arc(sxp, syp, r, 0, Math.PI * 2); ctx.fill();
        }
      },
    };
  }

  /* ── camera & interaction ──────────────────────────────────────────── */
  const canvas = $('cloudCanvas');
  const reticle = $('reticle');
  const nucleus = $('nucleus');
  const radiusNote = $('radiusNote');
  const INITIAL_RX = 40 * Math.PI / 180, INITIAL_RY = -26 * Math.PI / 180;
  const MIN_ZOOM = 0.32, MAX_ZOOM = 160;
  // Screen-space quaternion orbit. Deltas are always applied about the
  // camera's right/up axes, so the visible surface follows the pointer even
  // after the atom has been turned around to its back side.
  function qAxis(x, y, z, angle) {
    const s = Math.sin(angle / 2);
    return { x: x * s, y: y * s, z: z * s, w: Math.cos(angle / 2) };
  }
  function qMul(a, b) {
    return {
      x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
      y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
      z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
      w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
    };
  }
  function qNorm(q) { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; }
  function qSlerp(a, b, t) {
    let cos = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
    let bx = b.x, by = b.y, bz = b.z, bw = b.w;
    if (cos < 0) { cos = -cos; bx = -bx; by = -by; bz = -bz; bw = -bw; }
    if (cos > .9994) return qNorm({ x: a.x + (bx - a.x) * t, y: a.y + (by - a.y) * t, z: a.z + (bz - a.z) * t, w: a.w + (bw - a.w) * t });
    const theta = Math.acos(Math.min(1, cos)), sa = Math.sin(theta), wa = Math.sin((1 - t) * theta) / sa, wb = Math.sin(t * theta) / sa;
    return { x: a.x * wa + bx * wb, y: a.y * wa + by * wb, z: a.z * wa + bz * wb, w: a.w * wa + bw * wb };
  }
  function qMatrix(q) {
    const x = q.x, y = q.y, z = q.z, w = q.w;
    return new Float32Array([
      1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y),
      2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x),
      2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y),
    ]);
  }
  const INITIAL_Q = qNorm(qMul(qAxis(0, 1, 0, INITIAL_RY), qAxis(1, 0, 0, INITIAL_RX)));
  let currentQ = { ...INITIAL_Q }, targetQ = { ...INITIAL_Q };
  let zoom = 1, targetZoom = 1;
  let drawerT = 0, targetDrawer = 0;
  let autoSpin = !reduce;
  let dragging = false;
  let dragMoved = false, dragTravel = 0;
  let cssW = 1, cssH = 1, dpr = 1, collapsedX = .391;
  let niceR = 3, ringBase = 300, baseScale = 100;
  const pointers = new Map();
  let pinchDist = 0;

  function targetMeanPx() {
    if (cssW <= 800) return state.mode === 'single' ? Math.min(cssW * .268, cssH * .27) : Math.min(cssW * .236, cssH * .235);
    return state.mode === 'single' ? Math.min(cssW * .108, cssH * .176) : Math.min(cssW * .092, cssH * .152);
  }
  const NICE = [.25, .4, .5, .75, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 25, 30, 40];
  function refit() {
    if (!payload || !cssW) return;
    baseScale = targetMeanPx() / payload.meanRadiusA0;
    const desiredRing = cssW <= 800 ? Math.min(cssW, cssH) * .38 : Math.min(cssW, cssH) * .32;
    const raw = desiredRing / baseScale;
    niceR = NICE.reduce((best, n) => Math.abs(Math.log(n / raw)) < Math.abs(Math.log(best / raw)) ? n : best, NICE[0]);
    ringBase = baseScale * niceR;
    reticle.style.width = `${ringBase * 720 / 310}px`;
    reticle.style.height = `${ringBase * 720 / 310}px`;
    radiusNote.textContent = `r ≈ ${Number(niceR.toFixed(2))} a₀`;
  }
  function resizeRenderer() {
    cssW = canvas.clientWidth || innerWidth; cssH = canvas.clientHeight || innerHeight;
    dpr = Math.min(2, Math.round((devicePixelRatio || 1) * 100) / 100);
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    collapsedX = collapsedRatio();
    if (!body.classList.contains('drawer-open')) root.style.setProperty('--cloud-x', `${(collapsedX * 100).toFixed(3)}%`);
    refit();
  }
  function collapsedRatio() {
    if (cssW <= 800) return .44;
    const panel = $('infoPanel');
    if (panel) {
      const left = panel.getBoundingClientRect().left;
      if (left > 120 && left < cssW) return clamp((left * .5) / cssW, .33, .47);
    }
    return .391;
  }
  function baseCenter() {
    const t = drawerT * drawerT * (3 - 2 * drawerT);
    const collapsed = cssW <= 800 ? .44 : collapsedX;
    const ratio = collapsed + (.5 - collapsed) * t;
    return { x: cssW * ratio, y: cssH * .483 };
  }
  function snapIfReduce() {
    if (!reduce) return;
    zoom = targetZoom; currentQ = { ...targetQ }; drawerT = targetDrawer;
  }
  function zoomTo(newZoom) {
    newZoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
    if (newZoom === targetZoom) return;
    targetZoom = newZoom;
    snapIfReduce();
  }
  function zoomFromControls(factor) {
    zoomTo(targetZoom * factor);
  }
  function resetView(instant = false) {
    targetQ = { ...INITIAL_Q };
    targetZoom = 1;
    if (instant || reduce) { currentQ = { ...targetQ }; zoom = 1; }
  }
  function setSpin(on) {
    autoSpin = on;
    const b = $('spinToggle'); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.title = on ? '暂停自动旋转' : '继续自动旋转';
  }

  function applyAndRender() {
    const c = baseCenter();
    const centerX = c.x, centerY = c.y;
    const allAlpha = Math.min(coarse ? .49 : .55, .24 + .009 * (state.tasks.length - 1));
    const view = {
      width: cssW, height: cssH, dpr, centerX, centerY, baseScale, zoom, matrix: qMatrix(currentQ),
      dot: 4.1,
      alpha: state.mode === 'single' ? 0.24 : state.mode === 'all' ? allAlpha : (coarse ? 0.145 : 0.14),
      glow: state.mode === 'single' ? 0.0055 : state.mode === 'all' ? Math.min(.007, .0055 + (allAlpha - .24) * .006) : 0.003,
      atten: -0.55,
    };
    if (renderer) renderer.render(view);
    nucleus.style.left = `${centerX}px`; nucleus.style.top = `${centerY}px`; nucleus.style.transform = 'translate(-50%, -50%)';
    reticle.style.left = `${centerX}px`; reticle.style.top = `${centerY}px`; reticle.style.transform = `translate(-50%, -50%) scale(${zoom})`;
    const ringAlpha = clamp(1 - (zoom - 1.15) / 1.1, 0, 1);
    reticle.style.opacity = String(ringAlpha);
    radiusNote.style.opacity = String(clamp(1 - (zoom - 1.05) / .55, 0, 1));
    radiusNote.style.left = `${centerX + ringBase * zoom * .705}px`;
    radiusNote.style.top = `${centerY + ringBase * zoom * .705}px`;
    $('zoomReadout').textContent = `×${zoom < 10 ? zoom.toFixed(1) : zoom < 100 ? zoom.toFixed(1) : Math.round(zoom)}`;
  }

  let lastFrame = 0;
  function frame(now) {
    const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : 0; lastFrame = now;
    const k = reduce ? 1 : 1 - Math.exp(-dt * 11.5);
    const rotK = reduce ? 1 : 1 - Math.exp(-dt * 12.5);
    zoom += (targetZoom - zoom) * k;
    currentQ = qSlerp(currentQ, targetQ, rotK);
    drawerT += (targetDrawer - drawerT) * k;
    if (Math.abs(targetZoom - zoom) < 1e-4) zoom = targetZoom;
    if (Math.abs(targetDrawer - drawerT) < 1e-4) drawerT = targetDrawer;
    if (autoSpin && !dragging && !reduce && !document.hidden) targetQ = qNorm(qMul(qAxis(0, 1, 0, dt * .052), targetQ));
    applyAndRender();
    requestAnimationFrame(frame);
  }

  function pointerPos(e) { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  canvas.addEventListener('pointerdown', (e) => {
    if (body.classList.contains('drawer-open')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    pointers.set(e.pointerId, { ...pointerPos(e) });
    try { canvas.setPointerCapture(e.pointerId); } catch (error) {}
    if (pointers.size === 1) {
      dragging = true; dragMoved = false; dragTravel = 0; canvas.classList.add('is-dragging');
      // Like a direct-manipulation orbit: grabbing the atom takes it out of
      // its idle spin. The visible toggle (or double-click) can resume it.
      if (autoSpin) setSpin(false);
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]; pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      dragging = true; canvas.classList.add('is-dragging');
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId); if (!p) return;
    const next = pointerPos(e);
    const dx = next.x - p.x, dy = next.y - p.y;
    p.x = next.x; p.y = next.y;
    if (pointers.size === 1) {
      if (!dragMoved) {
        dragTravel += Math.hypot(dx, dy);
        if (dragTravel <= 4) return;
        dragMoved = true;
      }
      // Pre-multiply by rotations around the camera's own axes. This keeps
      // "drag right = visible surface moves right" and "drag down = visible
      // surface moves down" on every side of the atom, including its back.
      const turn = qMul(qAxis(0, 1, 0, dx * .006), qAxis(1, 0, 0, -dy * .006));
      targetQ = qNorm(qMul(turn, targetQ));
    }
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()]; const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0 && dist > 0) zoomTo(targetZoom * dist / pinchDist);
      pinchDist = dist;
    }
  });
  function endPointer(e) {
    pointers.delete(e.pointerId);
    if (pointers.size === 0) { dragging = false; canvas.classList.remove('is-dragging'); }
    else if (pointers.size === 1) { pinchDist = 0; dragging = true; dragMoved = false; dragTravel = 0; canvas.classList.add('is-dragging'); }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('lostpointercapture', endPointer);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaMode === 1 ? e.deltaY * 28 : e.deltaY;
    zoomTo(targetZoom * Math.exp(-clamp(delta, -220, 220) * .0017));
  }, { passive: false });
  canvas.addEventListener('dblclick', (e) => { e.preventDefault(); resetView(); if (!reduce) setSpin(true); });
  canvas.addEventListener('keydown', (e) => {
    let handled = true;
    if (e.key === 'ArrowLeft') targetQ = qNorm(qMul(qAxis(0, 1, 0, -.13), targetQ));
    else if (e.key === 'ArrowRight') targetQ = qNorm(qMul(qAxis(0, 1, 0, .13), targetQ));
    else if (e.key === 'ArrowUp') targetQ = qNorm(qMul(qAxis(1, 0, 0, .09), targetQ));
    else if (e.key === 'ArrowDown') targetQ = qNorm(qMul(qAxis(1, 0, 0, -.09), targetQ));
    else if (e.key === '+' || e.key === '=') zoomFromControls(1.5);
    else if (e.key === '-') zoomFromControls(1 / 1.5);
    else if (e.key === '0' || e.key === 'Home') resetView();
    else if (e.key === ' ') { setSpin(!autoSpin); }
    else handled = false;
    if (handled) e.preventDefault();
  });

  $('zoomIn').addEventListener('click', () => zoomFromControls(1.65));
  $('zoomOut').addEventListener('click', () => zoomFromControls(1 / 1.65));
  $('resetView').addEventListener('click', () => resetView());
  $('spinToggle').addEventListener('click', () => setSpin(!autoSpin));
  for (const b of document.querySelectorAll('.scope-switch button')) b.addEventListener('click', () => setMode(b.dataset.mode));
  $('drawerClose').addEventListener('click', () => setDrawer(false));
  tab.addEventListener('click', () => setDrawer(true));
  search.addEventListener('input', filterElements);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && body.classList.contains('drawer-open')) { e.preventDefault(); setDrawer(false); }
  });
  document.addEventListener('pointerdown', (e) => {
    if (body.classList.contains('drawer-open') && !drawer.contains(e.target) && !tab.contains(e.target)) setDrawer(false, false);
  }, true);
  // Small read-only introspection hook for interaction checks.
  window.ElementaCloud = {
    get orientation() { return { x: currentQ.x, y: currentQ.y, z: currentQ.z, w: currentQ.w }; },
    project(x, y, z) {
      const m = qMatrix(currentQ);
      return [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z];
    },
  };
  window.addEventListener('resize', () => { resizeRenderer(); snapIfReduce(); });
  reduceQuery.addEventListener && reduceQuery.addEventListener('change', (event) => {
    reduce = event.matches;
    if (reduce) { setSpin(false); snapIfReduce(); resetView(true); } else { setSpin(true); }
  });

  /* ── cache + rebuild orchestration ─────────────────────────────────── */
  function busy(show, text) { const n = $('cloudBusy'); n.hidden = !show; if (text) n.textContent = text; }
  function requestRebuild(initial = false) { return rebuild(initial); }
  async function rebuild(initial = false) {
    const token = ++activeToken;
    if (!initial) { busy(true, '正在重算概率云…'); await settleFrame(); }
    const key = [state.z, state.mode, state.subshell, state.m, effectiveBudget(state.mode, state.z)].join('|');
    let item = cache.get(key);
    if (item) { cache.delete(key); cache.set(key, item); }
    else {
      item = await generatePayload(token, initial, async (done, total, task) => {
        if (token !== activeToken) return;
        if (initial) {
          const frac = done / total;
          setBoot(23 + frac * 67, initial ? '正在点亮概率云…' : '', `${done.toLocaleString('en-US')} / ${total.toLocaleString('en-US')} 点 · ${task.label}`);
        } else {
          busy(true, `正在采样 ${task.label} · ${Math.round(done / total * 100)}%`);
        }
        await raf();
      });
      if (!item) return;
      cache.set(key, item);
      while (cache.size > 3) cache.delete(cache.keys().next().value);
    }
    if (token !== activeToken) return;
    payload = item;
    if (renderer) renderer.setData(payload.array, payload.count);
    resizeRenderer();
    // Each newly sampled field starts as a complete overview, still respecting
    // the drawer's current position.
    resetView(true);
    updateOrbitalUI(payload.count);
    updateFooterCounts(payload);
    busy(false);
    if (initial) await finishBoot(payload);
  }

  function updateFooterCounts(item) {
    if (state.mode === 'single') {
      const s = state.tasks[0];
      const orient = currentOrientation();
      $('numbersReadout').innerHTML = `<div><span>主量子数</span><b><i>n</i> = ${s.n}</b></div><div><span>角量子数</span><b><i>ℓ</i> = ${s.l}</b></div><div><span>${s.l === 0 ? '轨道形状' : '空间取向'}</span><b>${s.l === 0 ? '球形对称' : `${s.label[1]}<sub>${orient.label.replace(/^[spdf]_/, '')}</sub>`}</b></div>`;
    } else {
      const second = state.mode === 'all'
        ? `<div><span>空间轨道</span><b><i>${state.tasks.length}</i></b></div>`
        : `<div><span>占据亚层</span><b><i>${state.conf.length}</i></b></div>`;
      $('numbersReadout').innerHTML = `<div><span>电子总数</span><b><i>N</i> = ${state.z}</b></div>${second}<div><span>概率采样点</span><b><i>${item.count.toLocaleString('en-US')}</i></b></div>`;
    }
  }

  /* ── boot prelude ──────────────────────────────────────────────────── */
  let bootFinishTimer = 0;
  function setBoot(percent, status, detail) {
    percent = Math.round(clamp(percent, 0, 100));
    $('bootBar').style.width = percent + '%';
    $('bootPercent').textContent = percent + '%';
    $('bootProgress').setAttribute('aria-valuenow', String(percent));
    if (status) $('bootStatus').textContent = status;
    if (detail !== undefined) $('bootDetail').textContent = detail;
  }
  async function finishBoot(item) {
    const elapsed = performance.now() - bootStart;
    const remain = Math.max(0, bootMin - elapsed);
    if (remain > 0) {
      setBoot(96, '正在稳定概率云…', `${item.count.toLocaleString('en-US')} 个采样点已写入 GPU`);
      await new Promise((resolve) => setTimeout(resolve, remain));
    }
    setBoot(100, '电子云就绪。', `${item.count.toLocaleString('en-US')} 个采样点已写入 GPU`);
    await raf();
    body.classList.remove('cloud-loading'); body.classList.add('cloud-ready');
    ready = true;
    lastFrame = 0;
    applyAndRender();
    requestAnimationFrame(frame);
    bootFinishTimer = setTimeout(() => { $('cloudBoot').hidden = true; bootFinishTimer = 0; }, reduce ? 20 : 760);
  }

  async function startBoot() {
    bootStart = performance.now();
    if (reduce) bootMin = 0;
    setSpin(autoSpin);
    setBoot(4, '读取电子排布…', `${state.el.config} · ${state.conf.length} 个占据亚层`);
    await raf();
    setBoot(11, '应用 Slater 屏蔽规则…', `有效核电荷 Z_eff · ${state.mode === 'single' ? state.subshell + ' 单轨道' : state.mode === 'all' ? '全部已占空间轨道' : '总电子密度'}`);
    await raf();
    setBoot(18, '构造径向概率分布 r²|Rₙₗ|²…', '氢样波函数 · 实球谐函数');
    await raf();
    try { renderer = createGLRenderer(canvas) || create2DRenderer(canvas); } catch (error) { renderer = null; }
    if (!renderer) {
      body.dataset.renderer = 'none'; $('cloudUnavailable').hidden = false; radiusNote.style.display = 'none'; reticle.style.display = 'none'; nucleus.style.display = 'none';
      $('bootStatus').textContent = '这台设备无法启用 WebGL 点云。';
      const remain = Math.max(0, 500 - (performance.now() - bootStart)); if (remain) await new Promise((r) => setTimeout(r, remain));
      const planned = state.tasks.reduce((s, t) => s + t.count, 0);
      payload = { count: 0, meanRadiusA0: 1, array: null };
      updateFooterCounts({ count: planned }); busy(false);
      body.classList.remove('cloud-loading'); body.classList.add('cloud-ready', 'cloud-unavailable-mode'); ready = true;
      requestAnimationFrame(frame); setTimeout(() => { $('cloudBoot').hidden = true; }, 30);
      return;
    }
    body.dataset.renderer = renderer.kind;
    resizeRenderer();
    await raf();
    setBoot(23, '采样 |ψ|² 概率密度…', '按电子占据数加权');
    await raf();
    await rebuild(true);
  }

  /* ── boot sequence start ───────────────────────────────────────────── */
  if (initialSub) state.subshell = initialSub;
  if (initialM !== null && Number.isFinite(initialM)) state.m = initialM;
  state.mode = initialMode;
  resolveChoices(state.subshell, state.m);
  // In all-orbits mode the stored subshell/m still remember a sensible default
  // for the single-orbits switch.
  state.subshell = state.subshell || state.conf[0].label;
  state.m = state.m === null ? model.preferredOrientation(currentSubshell()) : state.m;
  buildElementGrid();
  updateStaticUI();
  updateOrbitalUI(state.tasks.reduce((s, t) => s + t.count, 0));
  const openFromUrl = params.get('drawer') === '1';
  if (openFromUrl) setDrawer(true, false);
  requestAnimationFrame(() => requestAnimationFrame(() => { startBoot().catch((error) => { console.error(error); $('bootStatus').textContent = '初始化失败：' + error.message; }); }));
})();

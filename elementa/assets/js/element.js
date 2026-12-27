/* ELEMENTA · 元素档案
   One data-driven 3D atom for all 118 elements.
   - Three.js r159 (MIT) is vendored locally and only loaded on this page.
   - Nucleus: instanced protons / neutrons; shells: tilted orbit rings and
     moving electrons generated from the element's principal-shell counts.
   - Drag / wheel / pinch / keyboard; auto rotation; reduced-motion aware;
     pauses off-screen; graceful SVG fallback when WebGL is unavailable. */
(() => {
  'use strict';

  const data = window.ELEMENTA || {};
  const elements = Array.isArray(data.elements) ? data.elements : [];
  const families = data.families || {};
  if (!elements.length) return;

  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let z = parseInt(params.get('z'), 10);
  if (!Number.isInteger(z) || z < 1 || z > 118) z = 6;
  const el = elements[z - 1];
  const familyLabel = families[el.family] || '';
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');

  document.body.dataset.family = el.family;
  document.title = `${el.nameZh} ${el.symbol} · ${el.nameEn} — 元素志 ELEMENTA`;
  const metaDescription = document.querySelector('meta[name="description"]');
  if (metaDescription) metaDescription.setAttribute('content', `${el.nameZh}（${el.symbol}，${el.nameEn}）的元素档案：三维电子层示意模型、相对原子质量 ${el.mass}、电子排布 ${el.config}。`);

  // ── Fill the editorial column from the shared dataset ────────────────────
  function superscriptConfig(raw) {
    return raw.split(' ').map((part) => part.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>')).join(' ');
  }

  $('crumbNumber').textContent = String(el.z).padStart(2, '0');
  $('elementFamily').textContent = familyLabel;
  $('heroSymbol').textContent = el.symbol;
  if (/[gjpqy]/.test(el.symbol)) document.body.classList.add('has-symbol-descender');
  $('elementName').textContent = el.nameZh;
  $('elementNameEn').textContent = el.nameEn;
  $('identityPredicted').hidden = !el.predicted;
  $('configPredicted').hidden = !el.predicted;
  $('predictedNote').hidden = !el.predicted;
  if (el.group === null) {
    $('factGroupLabel').textContent = '分区';
    $('factGroup').textContent = el.family === 'lanthanide' ? '镧系' : '锕系';
    $('elementPosition').textContent = `第 ${el.period} 周期 · ${el.family === 'lanthanide' ? '镧系' : '锕系'}`;
  } else {
    $('factGroupLabel').textContent = '族';
    $('factGroup').textContent = String(el.group);
    $('elementPosition').textContent = `第 ${el.period} 周期 · 第 ${el.group} 族`;
  }
  $('factNumber').textContent = String(el.z);
  $('factMass').textContent = el.mass;
  $('factPeriod').textContent = String(el.period);
  $('protonCount').textContent = String(el.z);
  $('neutronCount').textContent = String(el.neutrons);
  $('electronCount').textContent = String(el.z);
  $('configMain').innerHTML = superscriptConfig(el.config);
  $('shellText').textContent = el.shells.map((count, index) =>
    `${'KLMNOPQ'[index] || index + 1} ${count}`
  ).join(' · ');
  $('shellChips').innerHTML = el.shells.map((count, index) => {
    const name = 'KLMNOPQ'[index] || index + 1;
    return `<button class="shell-chip" type="button" data-shell="${index}" aria-pressed="false" aria-label="${name} 层，${count} 个电子"><i>${name}</i><b>${count}</b></button>`;
  }).join('');
  $('stageZ').textContent = `Z = ${String(el.z).padStart(2, '0')}`;
  const cloudEntry = $('cloudEntry');
  if (cloudEntry) {
    cloudEntry.href = `cloud.html?z=${el.z}`;
    cloudEntry.setAttribute('aria-label', `打开${el.nameZh}的电子概率云模拟`);
  }

  const stage = $('atomStage');
  const canvas = $('atomCanvas');
  const fallback = $('atomFallback');
  const toggleSpin = $('toggleSpin');
  const zoomIn = $('zoomIn');
  const zoomOut = $('zoomOut');
  const resetView = $('resetView');
  const shells = el.shells.slice();
  const outerRadius = 1.25 + (shells.length - 1) * 0.53;
  const electronRadius = outerRadius * 0.020;
  const protonCount = el.z;
  const neutronCount = el.neutrons;
  const shellChipNodes = Array.from(document.querySelectorAll('#shellChips .shell-chip'));
  let selectedShell = -1;
  let applyShellView = () => {};

  function syncShellSelection() {
    shellChipNodes.forEach((chip, index) => {
      const active = index === selectedShell;
      chip.setAttribute('aria-pressed', String(active));
      chip.title = active ? '再次点击显示全部电子层' : `只突出显示 ${'KLMNOPQ'[index] || index + 1} 层`;
    });
    applyShellView();
  }

  shellChipNodes.forEach((chip, index) => {
    chip.addEventListener('click', () => {
      selectedShell = selectedShell === index ? -1 : index;
      syncShellSelection();
    });
  });

  canvas.setAttribute('aria-label',
    `${el.nameZh}原子的三维电子层示意模型：${protonCount} 个质子、${neutronCount} 个中子、${el.z} 个电子，分布在 ${shells.length} 个电子层。拖动或使用方向键旋转，滚轮、加减键或双指缩放。`);

  function showFallback(message) {
    stage.classList.add('is-fallback');
    stage.classList.remove('is-ready');
    const caption = $('atomCaption');
    if (caption) caption.innerHTML = '<span class="stage-dot" aria-hidden="true"></span>二维电子层示意';
    canvas.style.display = 'none';
    fallback.hidden = false;
    const center = 220;
    const radii = shells.map((_, index) => shells.length === 1 ? 150 : 72 + (index * 100) / (shells.length - 1));
    const ringMarkup = radii.map((r, index) => {
      const electrons = Array.from({ length: shells[index] }, (_, j) => {
        const angle = (j / shells[index]) * Math.PI * 2 + index * 0.55;
        return `<circle cx="${(center + Math.cos(angle) * r).toFixed(1)}" cy="${(center + Math.sin(angle) * r).toFixed(1)}" r="4.4" fill="#175cff" stroke="#fff" stroke-width="1.4"/>`;
      }).join('');
      return `<g data-shell="${index}"><circle cx="${center}" cy="${center}" r="${r.toFixed(1)}" fill="none" stroke="#418ff5" stroke-opacity="${(0.42 - index * 0.025).toFixed(2)}" stroke-width="1.4"/>${electrons}</g>`;
    }).join('');
    const label = message || '当前设备未启用 WebGL，已显示二维电子层示意。';
    fallback.innerHTML =
      `<svg viewBox="0 0 440 440" role="img" aria-label="${el.nameZh}的二维电子层示意模型">` +
      `<defs><radialGradient id="atomCore" cx="36%" cy="32%" r="75%"><stop offset="0" stop-color="#9ed8ff"/><stop offset="0.55" stop-color="#2b7dff"/><stop offset="1" stop-color="#0b3fb8"/></radialGradient></defs>` +
      `<circle cx="${center}" cy="${center}" r="23" fill="#8fd4ff" opacity="0.22"/>` +
      `<circle cx="${center}" cy="${center}" r="15" fill="url(#atomCore)"/>` +
      ringMarkup + '</svg>' +
      `<p>${label}</p>`;
    applyShellView = () => {
      fallback.querySelectorAll('[data-shell]').forEach((group, index) => {
        group.style.opacity = selectedShell < 0 || selectedShell === index ? '1' : '0.14';
      });
    };
    syncShellSelection();
  }

  if (!window.THREE) {
    showFallback('3D 引擎未能加载，已显示二维电子层示意。');
    return;
  }

  // ── Three.js scene ───────────────────────────────────────────────────────
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (error) {
    showFallback();
    return;
  }
  if (!renderer || !renderer.getContext()) {
    showFallback();
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const FOV = 36;
  const FIT = 0.70;
  const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const HOME_X = -0.18;
  const HOME_Y = 0.46;
  const Z_AXIS = new THREE.Vector3(0, 0, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 120);
  const atom = new THREE.Group();
  atom.position.y = outerRadius * 0.045;
  scene.add(atom);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x74b6ff, 1.55));
  const keyLight = new THREE.DirectionalLight(0xffffff, 2.35);
  keyLight.position.set(-4.5, 7, 9);
  scene.add(keyLight);
  const rimLight = new THREE.DirectionalLight(0x79beff, 1.15);
  rimLight.position.set(6, -3.5, 5);
  scene.add(rimLight);

  // A soft blue halo behind the nucleus, painted onto a small canvas texture.
  function makeGlowTexture() {
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 256;
    const g = glowCanvas.getContext('2d');
    const gradient = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(75, 158, 255, 0.58)');
    gradient.addColorStop(0.28, 'rgba(112, 189, 255, 0.27)');
    gradient.addColorStop(0.62, 'rgba(160, 215, 255, 0.09)');
    gradient.addColorStop(1, 'rgba(220, 242, 255, 0)');
    g.fillStyle = gradient;
    g.fillRect(0, 0, 256, 256);
    const texture = new THREE.CanvasTexture(glowCanvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), transparent: true, opacity: 0.86, depthWrite: false, toneMapped: false,
  }));
  glow.scale.setScalar(outerRadius * 1.25);
  glow.renderOrder = 0;
  atom.add(glow);

  // Deterministic pseudo-random sequence so every reload shows the same nucleus.
  function makeRandom(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  // ── Nucleus: real proton / neutron counts, drawn as two instanced meshes ─
  const totalNucleons = protonCount + neutronCount;
  const nucleonRadius = Math.max(0.022, Math.min(0.075, 0.105 / Math.cbrt(Math.max(1, totalNucleons))));
  const packRadius = totalNucleons === 1 ? 0 : 0.080 * Math.cbrt(totalNucleons);
  const rng = makeRandom(el.z * 7919 + 97);
  const positions = [];
  for (let index = 0; index < totalNucleons; index++) {
    if (totalNucleons === 1) {
      positions.push(new THREE.Vector3(0, 0, 0));
      continue;
    }
    let x, y, wz, lengthSquared;
    do {
      x = rng() * 2 - 1;
      y = rng() * 2 - 1;
      wz = rng() * 2 - 1;
      lengthSquared = x * x + y * y + wz * wz;
    } while (lengthSquared > 1 || lengthSquared < 0.0001);
    positions.push(new THREE.Vector3(x, y, wz).multiplyScalar(packRadius));
  }
  const kinds = Array.from({ length: totalNucleons }, (_, index) => index < protonCount ? 'p' : 'n');
  for (let index = kinds.length - 1; index > 0; index--) {
    const swap = Math.floor(rng() * (index + 1));
    [kinds[index], kinds[swap]] = [kinds[swap], kinds[index]];
  }

  const sphereGeometry = new THREE.SphereGeometry(1, 14, 11);
  const protonMaterial = new THREE.MeshStandardMaterial({
    color: 0x1a5cff, roughness: 0.3, metalness: 0.04, emissive: 0x0b3fb8, emissiveIntensity: 0.28,
  });
  const neutronMaterial = new THREE.MeshStandardMaterial({
    color: 0xa9dcff, roughness: 0.4, metalness: 0.02, emissive: 0x3f90d8, emissiveIntensity: 0.18,
  });
  const protons = new THREE.InstancedMesh(sphereGeometry, protonMaterial, protonCount);
  const neutrons = new THREE.InstancedMesh(sphereGeometry, neutronMaterial, Math.max(0, neutronCount));
  if (neutronCount === 0) neutrons.count = 0;
  const dummy = new THREE.Object3D();
  let protonIndex = 0;
  let neutronIndex = 0;
  for (let index = 0; index < totalNucleons; index++) {
    dummy.position.copy(positions[index]);
    dummy.scale.setScalar(nucleonRadius);
    dummy.updateMatrix();
    if (kinds[index] === 'p') protons.setMatrixAt(protonIndex++, dummy.matrix);
    else neutrons.setMatrixAt(neutronIndex++, dummy.matrix);
  }
  protons.instanceMatrix.needsUpdate = true;
  neutrons.instanceMatrix.needsUpdate = true;
  atom.add(protons, neutrons);

  // ── Electron shells: tilted orbit rings with orbiting electrons ──────────
  const ORBIT_NORMALS = [
    [0.24, 0.52, 0.82],
    [-0.55, 0.48, 0.72],
    [0.62, -0.42, 0.68],
    [-0.36, -0.74, 0.57],
    [0.78, 0.38, -0.49],
    [-0.38, 0.76, -0.54],
    [0.28, -0.64, -0.72],
  ];
  const electronMaterial = new THREE.MeshStandardMaterial({
    color: 0x0f5cff, roughness: 0.23, metalness: 0.08, emissive: 0x217dff, emissiveIntensity: 0.72,
  });
  const electronGeometry = new THREE.SphereGeometry(1, 14, 12);
  const orbitMaterials = [];
  const orbitGeometries = [];
  const electrons = [];
  const shellElectronNodes = [];

  shells.forEach((count, shellIndex) => {
    const radius = 1.25 + shellIndex * 0.53;
    const shellGroup = new THREE.Group();
    const normal = new THREE.Vector3(...(ORBIT_NORMALS[shellIndex] || [0.3, 0.5, 0.8])).normalize();
    shellGroup.quaternion.setFromUnitVectors(Z_AXIS, normal);
    atom.add(shellGroup);

    const tube = Math.max(0.0045, outerRadius * 0.0047);
    const ringGeometry = new THREE.TorusGeometry(radius, tube, 5, 160);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color: 0x3e90ff, transparent: true, opacity: 0.30 - shellIndex * 0.012, depthWrite: false,
    });
    orbitGeometries.push(ringGeometry);
    orbitMaterials.push(ringMaterial);
    const ring = new THREE.Mesh(ringGeometry, ringMaterial);
    ring.renderOrder = 1;
    shellGroup.add(ring);

    const direction = shellIndex % 2 === 0 ? 1 : -1;
    const speed = direction * (0.62 / Math.sqrt(shellIndex + 1));
    const shellMeshes = [];
    shellElectronNodes.push(shellMeshes);
    for (let electronIndex = 0; electronIndex < count; electronIndex++) {
      const mesh = new THREE.Mesh(electronGeometry, electronMaterial);
      mesh.scale.setScalar(electronRadius);
      const angle = (electronIndex / count) * Math.PI * 2 + shellIndex * 0.67;
      mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      shellGroup.add(mesh);
      electrons.push({ mesh, radius, angle, speed });
      shellMeshes.push(mesh);
    }
  });

  const ringBaseOpacity = orbitMaterials.map((material) => material.opacity);
  applyShellView = () => {
    orbitMaterials.forEach((material, index) => {
      material.opacity = selectedShell < 0
        ? ringBaseOpacity[index]
        : index === selectedShell ? 0.68 : 0.055;
    });
    shellElectronNodes.forEach((meshes, index) => {
      const active = selectedShell < 0 || index === selectedShell;
      meshes.forEach((mesh) => {
        mesh.visible = active;
        mesh.scale.setScalar(electronRadius * (index === selectedShell ? 1.28 : 1));
      });
    });
  };
  syncShellSelection();

  // ── Camera / responsive sizing ───────────────────────────────────────────
  let currentRotX = HOME_X;
  let currentRotY = HOME_Y;
  let targetRotX = HOME_X;
  let targetRotY = HOME_Y;
  let currentZoom = 1;
  let targetZoom = 1;
  let baseDistance = 12;
  let width = 1;
  let height = 1;

  function resizeRenderer() {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const extent = outerRadius + electronRadius + 0.08;
    baseDistance = (extent * height) / (FIT * Math.min(width, height) * TAN_HALF_FOV);
    camera.position.set(0, 0, baseDistance / currentZoom);
    camera.lookAt(0, 0, 0);
  }

  function applyRotation() {
    atom.rotation.x = currentRotX;
    atom.rotation.y = currentRotY;
  }
  applyRotation();
  resizeRenderer();

  // ── State: rotation, zoom, visibility, pointer input ─────────────────────
  let autoSpin = !reduceQuery.matches;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function syncSpinButton() {
    toggleSpin.setAttribute('aria-pressed', String(autoSpin));
    toggleSpin.title = autoSpin ? '暂停自动旋转' : '继续自动旋转';
  }
  syncSpinButton();
  reduceQuery.addEventListener('change', (event) => {
    if (event.matches) { autoSpin = false; syncSpinButton(); }
  });

  function setZoom(next) {
    targetZoom = clamp(next, 0.62, 1.9);
  }
  function resetScene() {
    targetRotX = HOME_X;
    targetRotY = HOME_Y;
    targetZoom = 1;
  }

  toggleSpin.addEventListener('click', () => {
    autoSpin = !autoSpin;
    syncSpinButton();
  });
  zoomIn.addEventListener('click', () => setZoom(targetZoom * 1.16));
  zoomOut.addEventListener('click', () => setZoom(targetZoom / 1.16));
  resetView.addEventListener('click', resetScene);

  canvas.addEventListener('keydown', (event) => {
    let handled = true;
    switch (event.key) {
      case 'ArrowLeft': targetRotY -= 0.16; break;
      case 'ArrowRight': targetRotY += 0.16; break;
      case 'ArrowUp': targetRotX = clamp(targetRotX - 0.13, -1.28, 1.28); break;
      case 'ArrowDown': targetRotX = clamp(targetRotX + 0.13, -1.28, 1.28); break;
      case '+': case '=': setZoom(targetZoom * 1.14); break;
      case '-': case '_': setZoom(targetZoom / 1.14); break;
      case 'Home': case 'r': case 'R': resetScene(); break;
      case ' ': autoSpin = !autoSpin; syncSpinButton(); break;
      default: handled = false;
    }
    if (handled) event.preventDefault();
  });

  const pointers = new Map();
  let dragging = false;
  let pinchStartDistance = 0;
  let pinchStartZoom = 1;
  function pointerDistance() {
    const list = Array.from(pointers.values());
    if (list.length < 2) return 0;
    return Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    try { canvas.setPointerCapture(event.pointerId); } catch {}
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    stage.classList.add('is-dragging');
    if (pointers.size === 1) {
      dragging = true;
    } else if (pointers.size === 2) {
      dragging = false;
      pinchStartDistance = pointerDistance();
      pinchStartZoom = targetZoom;
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1 && dragging) {
      const dx = event.clientX - previous.x;
      const dy = event.clientY - previous.y;
      targetRotY += dx * 0.0074;
      targetRotX = clamp(targetRotX + dy * 0.0062, -1.28, 1.28);
    } else if (pointers.size === 2) {
      const distance = pointerDistance();
      if (pinchStartDistance > 0) setZoom(pinchStartZoom * (distance / pinchStartDistance));
    }
  });

  function endPointer(event) {
    if (!pointers.has(event.pointerId)) return;
    pointers.delete(event.pointerId);
    try { canvas.releasePointerCapture(event.pointerId); } catch {}
    if (pointers.size === 0) {
      dragging = false;
      stage.classList.remove('is-dragging');
    } else if (pointers.size === 1) {
      dragging = true;
      pinchStartDistance = 0;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    const delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
    setZoom(targetZoom * Math.exp(-delta * 0.0011));
  }, { passive: false });

  // ── Render loop: only while visible; smooth eased interaction ────────────
  let visible = true;
  let rafId = 0;
  let lastTime = 0;
  let firstFrame = true;

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const delta = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;

    if (autoSpin && !dragging) targetRotY += delta * 0.16;
    const ease = 1 - Math.exp(-delta * 7.2);
    currentRotX += (targetRotX - currentRotX) * ease;
    currentRotY += (targetRotY - currentRotY) * ease;
    currentZoom += (targetZoom - currentZoom) * ease;
    applyRotation();
    camera.position.z = baseDistance / currentZoom;

    if (autoSpin) {
      for (const electron of electrons) {
        electron.angle += electron.speed * delta;
        electron.mesh.position.set(Math.cos(electron.angle) * electron.radius, Math.sin(electron.angle) * electron.radius, 0);
      }
    }
    renderer.render(scene, camera);
    if (firstFrame) {
      firstFrame = false;
      stage.classList.add('is-ready');
    }
  }

  function startLoop() {
    if (!rafId) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }
  function stopLoop() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  const observer = new ResizeObserver(resizeRenderer);
  observer.observe(stage);
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !document.hidden) startLoop(); else stopLoop();
  }, { threshold: 0.02 }).observe(stage);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop();
    else if (visible) startLoop();
  });
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    stopLoop();
    showFallback('图形上下文暂时不可用，已切换为二维电子层示意。');
  });

  startLoop();
})();

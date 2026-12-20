/* ELEMENTA · 元素周期表页
   - renders the real 18-column table from the shared 118-element dataset
   - family filters + live search, with the table shape kept intact
   - roving keyboard focus with arrow navigation
   - an accessible native <dialog> element file drawer
   Classic script, no dependencies, works from file:// and static hosts. */
(() => {
  'use strict';

  const data = window.ELEMENTA || {};
  const elements = Array.isArray(data.elements) ? data.elements : [];
  const families = data.families || {};
  if (!elements.length) return;

  const $ = (id) => document.getElementById(id);
  const grid = $('periodicGrid');
  const filters = $('familyFilters');
  const search = $('elementSearch');
  const clearSearch = $('searchClear');
  const status = $('resultStatus');
  const dialog = $('elementDialog');

  const tiles = new Map();
  let activeFamily = 'all';
  let query = '';
  let selectedTile = null;
  let closeTimer = 0;

  // ── Small shared toast (for the next-phase nav item) ────────────────────
  const toast = $('siteToast');
  const toastText = $('toastText');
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

  // ── Family chips ────────────────────────────────────────────────────────
  filters.innerHTML = Object.entries(families).map(([key, label]) =>
    `<button type="button" class="family-chip" data-family="${key}" aria-pressed="${key === 'all'}"><span class="chip-swatch" aria-hidden="true"></span>${label}</button>`
  ).join('');
  const chips = Array.from(filters.querySelectorAll('.family-chip'));
  chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      activeFamily = chip.dataset.family;
      chips.forEach((item) => item.setAttribute('aria-pressed', String(item === chip)));
      applyFilters();
    });
  });

  // ── Group numbers ───────────────────────────────────────────────────────
  $('groupNumbers').innerHTML = Array.from({ length: 18 }, (_, index) => `<span>${index + 1}</span>`).join('');

  // ── Tiles ───────────────────────────────────────────────────────────────
  const fragment = document.createDocumentFragment();
  elements.forEach((el) => {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'element-tile';
    tile.dataset.z = String(el.z);
    tile.dataset.family = el.family;
    tile.style.gridColumn = String(el.col);
    tile.style.gridRow = String(el.row);
    tile.tabIndex = -1;
    tile.setAttribute('aria-label', `${el.nameZh}，${el.symbol}，原子序数 ${el.z}，${families[el.family] || ''}`);
    tile.innerHTML =
      `<span class="tile-number" aria-hidden="true">${el.z}</span>` +
      `<span class="tile-mass" aria-hidden="true">${el.mass}</span>` +
      `<span class="tile-symbol" aria-hidden="true">${el.symbol}</span>` +
      `<span class="tile-name" aria-hidden="true">${el.nameZh}</span>`;
    tile.addEventListener('click', () => openElement(el, tile));
    fragment.appendChild(tile);
    tiles.set(el.z, tile);
  });
  for (const [row, text] of [[6, '57–71'], [7, '89–103']]) {
    const note = document.createElement('span');
    note.className = 'tile-placeholder';
    note.style.gridColumn = '3';
    note.style.gridRow = String(row);
    note.textContent = text;
    note.setAttribute('aria-hidden', 'true');
    fragment.appendChild(note);
  }
  grid.appendChild(fragment);

  const searchText = new Map(elements.map((el) => [el.z, `${el.symbol} ${el.nameZh} ${el.nameEn}`.toLowerCase()]));

  // ── Filter + search ─────────────────────────────────────────────────────
  function applyFilters() {
    const q = query.trim().toLowerCase();
    const numeric = /^\d+$/.test(q);
    const filtering = activeFamily !== 'all' || q !== '';
    let count = 0;
    let firstEnabled = null;

    for (const el of elements) {
      const tile = tiles.get(el.z);
      const familyOK = activeFamily === 'all' || el.family === activeFamily;
      const queryOK = !q || (numeric ? el.z === Number(q) : searchText.get(el.z).includes(q));
      const match = familyOK && queryOK;

      tile.disabled = !match;
      tile.classList.toggle('is-match', filtering && match);
      tile.tabIndex = -1;
      if (match) {
        count++;
        if (!firstEnabled) firstEnabled = tile;
      }
    }
    if (firstEnabled) firstEnabled.tabIndex = 0;
    grid.classList.toggle('has-filter', filtering);
    grid.classList.toggle('has-query', q !== '');

    clearSearch.hidden = query.length === 0;
    if (q) {
      status.textContent = count
        ? `搜索「${query.trim()}」 · 找到 ${count} 种元素`
        : '没有找到匹配的元素，试试名称、符号或原子序数';
    } else if (activeFamily !== 'all') {
      status.textContent = `${families[activeFamily]} · ${count} 种元素`;
    } else {
      status.textContent = '118 种元素，全部呈现';
    }

    if (document.activeElement && grid.contains(document.activeElement) && document.activeElement.disabled) {
      if (firstEnabled) firstEnabled.focus({ preventScroll: true });
    }
  }

  let composing = false;
  search.addEventListener('compositionstart', () => { composing = true; });
  search.addEventListener('compositionend', () => { composing = false; query = search.value; applyFilters(); });
  search.addEventListener('input', () => {
    if (composing) return;
    query = search.value;
    applyFilters();
  });
  clearSearch.addEventListener('click', () => {
    search.value = '';
    query = '';
    applyFilters();
    search.focus();
  });
  search.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && search.value) {
      event.preventDefault();
      search.value = '';
      query = '';
      applyFilters();
    }
    if (event.key === 'Enter') {
      const first = grid.querySelector('.element-tile:not(:disabled)');
      if (first) {
        event.preventDefault();
        first.click();
      }
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    const typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
    if (typing || dialog.open) return;
    event.preventDefault();
    search.focus();
  });

  // ── Roving arrow-key focus on the periodic grid ─────────────────────────
  grid.addEventListener('focusin', (event) => {
    const tile = event.target.closest && event.target.closest('.element-tile');
    if (!tile || tile.disabled) return;
    for (const item of tiles.values()) item.tabIndex = -1;
    tile.tabIndex = 0;
  });

  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  grid.addEventListener('keydown', (event) => {
    const dir = directions[event.key];
    if (!dir) return;
    const current = event.target.closest && event.target.closest('.element-tile');
    if (!current) return;
    event.preventDefault();

    const currentRect = current.getBoundingClientRect();
    const cx = currentRect.left + currentRect.width / 2;
    const cy = currentRect.top + currentRect.height / 2;
    let best = null;
    let bestScore = Infinity;
    let bestAligned = null;
    let bestAlignedScore = Infinity;

    for (const candidate of grid.querySelectorAll('.element-tile:not(:disabled)')) {
      if (candidate === current) continue;
      const rect = candidate.getBoundingClientRect();
      const dx = rect.left + rect.width / 2 - cx;
      const dy = rect.top + rect.height / 2 - cy;
      let primary, secondary;
      if (dir[0] < 0) { if (dx >= -1) continue; primary = -dx; secondary = Math.abs(dy); }
      else if (dir[0] > 0) { if (dx <= 1) continue; primary = dx; secondary = Math.abs(dy); }
      else if (dir[1] < 0) { if (dy >= -1) continue; primary = -dy; secondary = Math.abs(dx); }
      else { if (dy <= 1) continue; primary = dy; secondary = Math.abs(dx); }
      const score = primary + secondary * 2.2;
      if (score < bestScore) { bestScore = score; best = candidate; }

      // Prefer real rows for ←/→ and real columns for ↑/↓; e.g. H → He, not Be.
      const horizontal = dir[0] !== 0;
      const aligned = horizontal
        ? Math.abs(dy) <= currentRect.height * 0.38
        : Math.abs(dx) <= currentRect.width * 0.38;
      if (aligned) {
        const alignedScore = primary + secondary * 0.02;
        if (alignedScore < bestAlignedScore) { bestAlignedScore = alignedScore; bestAligned = candidate; }
      }
    }
    const target = bestAligned || best;
    if (target) {
      target.focus();
      target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  });

  // ── Element file drawer ─────────────────────────────────────────────────
  function configHtml(raw) {
    return raw.split(' ').map((part) => part.replace(/([spdf])(\d+)/g, '$1<sup>$2</sup>')).join(' ');
  }

  function openElement(el, tile) {
    clearTimeout(closeTimer);
    dialog.dataset.family = el.family;
    $('dialogHeroNumber').textContent = String(el.z).padStart(3, '0');
    $('dialogSymbol').textContent = el.symbol;
    $('dialogHeroMass').textContent = el.mass;
    $('dialogName').textContent = el.nameZh;
    $('dialogNameEn').textContent = el.nameEn;
    $('dialogFamily').textContent = families[el.family] || '';
    $('dialogNumber').textContent = String(el.z);
    $('dialogMass').textContent = el.mass;
    $('dialogPeriod').textContent = String(el.period);
    if (el.group === null) {
      $('dialogGroupLabel').textContent = '分区';
      $('dialogGroup').textContent = el.family === 'lanthanide' ? '镧系' : '锕系';
    } else {
      $('dialogGroupLabel').textContent = '族';
      $('dialogGroup').textContent = String(el.group);
    }
    $('dialogConfig').innerHTML = configHtml(el.config);
    $('dialogPredicted').hidden = !el.predicted;

    if (selectedTile) selectedTile.classList.remove('is-selected');
    selectedTile = tile;
    tile.classList.add('is-selected');

    document.documentElement.classList.add('dialog-open');
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    requestAnimationFrame(() => { if (dialog.open) dialog.classList.add('is-open'); });
  }

  function finishClose() {
    clearTimeout(closeTimer);
    if (dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
    document.documentElement.classList.remove('dialog-open');
    if (selectedTile) {
      const tile = selectedTile;
      tile.classList.remove('is-selected');
      selectedTile = null;
      tile.focus({ preventScroll: true });
    }
  }

  function closeDialog() {
    if (!dialog.open || !dialog.classList.contains('is-open')) return;
    dialog.classList.remove('is-open');
    document.documentElement.classList.remove('dialog-open');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) finishClose();
    else closeTimer = setTimeout(finishClose, 360);
  }

  $('dialogClose').addEventListener('click', closeDialog);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeDialog();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      closeDialog();
    }
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) closeDialog();
  });
  dialog.addEventListener('close', () => {
    clearTimeout(closeTimer);
    document.documentElement.classList.remove('dialog-open');
    if (selectedTile) selectedTile.classList.remove('is-selected');
  });

  // ── Boot ────────────────────────────────────────────────────────────────
  applyFilters();
})();

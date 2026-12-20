/* ELEMENTA · 元素周期表页
   - renders the real 18-column table from the shared 118-element dataset
   - every tile is a real link to element.html?z=…
   - family filters + live search keep the table shape intact
   - roving keyboard focus with row-first / column-first arrow navigation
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

  const tiles = new Map();
  let activeFamily = 'all';
  let query = '';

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

  // ── Tiles (anchors: open in the same tab, or a new tab via the browser) ──
  const fragment = document.createDocumentFragment();
  elements.forEach((el) => {
    const tile = document.createElement('a');
    tile.className = 'element-tile';
    tile.href = `element.html?z=${el.z}`;
    tile.dataset.z = String(el.z);
    tile.dataset.family = el.family;
    tile.style.gridColumn = String(el.col);
    tile.style.gridRow = String(el.row);
    tile.tabIndex = -1;
    tile.setAttribute('aria-label', `${el.nameZh}，${el.symbol}，原子序数 ${el.z}，${families[el.family] || ''}。打开元素档案`);
    tile.innerHTML =
      `<span class="tile-number" aria-hidden="true">${el.z}</span>` +
      `<span class="tile-mass" aria-hidden="true">${el.mass}</span>` +
      `<span class="tile-symbol" aria-hidden="true">${el.symbol}</span>` +
      `<span class="tile-name" aria-hidden="true">${el.nameZh}</span>`;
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

      tile.classList.toggle('is-match', filtering && match);
      tile.classList.toggle('is-dimmed', !match);
      tile.tabIndex = -1;
      if (match) {
        count++;
        tile.removeAttribute('aria-hidden');
        if (!firstEnabled) firstEnabled = tile;
      } else {
        tile.setAttribute('aria-hidden', 'true');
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

    if (document.activeElement && grid.contains(document.activeElement) && document.activeElement.classList.contains('is-dimmed')) {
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
      const first = grid.querySelector('.element-tile:not(.is-dimmed)');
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
    if (typing) return;
    event.preventDefault();
    search.focus();
  });

  // ── Roving arrow-key focus on the periodic grid ─────────────────────────
  grid.addEventListener('focusin', (event) => {
    const tile = event.target.closest && event.target.closest('.element-tile');
    if (!tile || tile.classList.contains('is-dimmed')) return;
    for (const item of tiles.values()) item.tabIndex = -1;
    tile.tabIndex = 0;
  });

  const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  grid.addEventListener('keydown', (event) => {
    const current = event.target.closest && event.target.closest('.element-tile');
    if (!current) return;
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      current.click();
      return;
    }
    const dir = directions[event.key];
    if (!dir) return;
    event.preventDefault();

    const currentRect = current.getBoundingClientRect();
    const cx = currentRect.left + currentRect.width / 2;
    const cy = currentRect.top + currentRect.height / 2;
    let best = null;
    let bestScore = Infinity;
    let bestAligned = null;
    let bestAlignedScore = Infinity;

    for (const candidate of grid.querySelectorAll('.element-tile:not(.is-dimmed)')) {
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

  // ── Boot ────────────────────────────────────────────────────────────────
  applyFilters();
})();

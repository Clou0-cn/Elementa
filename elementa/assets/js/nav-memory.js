/* ELEMENTA · “原子模型”导航记忆
   Remembers the last element archive opened in this browser and points the nav
   there. localStorage carries it across tabs on a hosted site; window.name is a
   same-tab fallback for offline file:// pages where storage may not be shared. */
(() => {
  'use strict';

  const KEY = 'elementa:lastElement';
  const PREFIX = 'elementa:last-element:';
  const valid = (value) => {
    const number = Number(value);
    return Number.isInteger(number) && number >= 1 && number <= 118 ? number : null;
  };

  function remembered() {
    try {
      const stored = valid(localStorage.getItem(KEY));
      if (stored) return stored;
    } catch (error) { /* file:// or privacy mode can deny storage */ }
    try {
      const match = new RegExp('^' + PREFIX + '(\\d+)$').exec(window.name || '');
      if (match) return valid(match[1]);
    } catch (error) { /* window.name is a best-effort same-tab fallback */ }
    return null;
  }

  function remember(number) {
    try { localStorage.setItem(KEY, String(number)); } catch (error) { /* optional */ }
    try { window.name = PREFIX + number; } catch (error) { /* optional */ }
  }

  const isElementPage = document.body.classList.contains('element-page');
  const requested = valid(new URLSearchParams(location.search).get('z'));
  const current = isElementPage ? (requested || 6) : null;
  if (current) remember(current);

  const target = current || remembered() || 6;
  document.querySelectorAll('a[data-atom-link]').forEach((link) => {
    link.href = `element.html?z=${target}`;
  });
})();

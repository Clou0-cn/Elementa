/* ELEMENTA · electron probability model
   Independent, dependency-free implementation for the cloud view.
   The shapes are hydrogen-like orbitals: real spherical harmonics × the
   radial probability distribution r²|R_nl|², with Slater effective charges.
   They are an illustrative independent-electron model, not a many-electron
   ab-initio solution. No external project code or assets are used here. */
(function (root) {
  'use strict';

  const TAU = Math.PI * 2;
  const LETTERS = ['s', 'p', 'd', 'f'];
  const CORE = {
    He: '1s2',
    Ne: '1s2 2s2 2p6',
    Ar: '1s2 2s2 2p6 3s2 3p6',
    Kr: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6',
    Xe: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 5s2 5p6',
    Rn: '1s2 2s2 2p6 3s2 3p6 3d10 4s2 4p6 4d10 4f14 5s2 5p6 5d10 6s2 6p6',
  };

  // Real spherical-harmonic basis, in the order that Hund's rule fills it.
  const BASIS = [
    { l: 0, items: [{ m: 0, label: 's', name: 's' }] },
    { l: 1, items: [
      { m: 0, label: 'p_z', name: 'pz' }, { m: 1, label: 'p_x', name: 'px' }, { m: -1, label: 'p_y', name: 'py' },
    ] },
    { l: 2, items: [
      { m: 0, label: 'd_z²', name: 'dz2' }, { m: 1, label: 'd_xz', name: 'dxz' }, { m: -1, label: 'd_yz', name: 'dyz' },
      { m: 2, label: 'd_x²−y²', name: 'dx2y2' }, { m: -2, label: 'd_xy', name: 'dxy' },
    ] },
    { l: 3, items: [
      { m: 0, label: 'f_z³', name: 'fz3' }, { m: 1, label: 'f_xz²', name: 'fxz2' }, { m: -1, label: 'f_yz²', name: 'fyz2' },
      { m: 2, label: 'f_z(x²−y²)', name: 'fzx2y2' }, { m: -2, label: 'f_xyz', name: 'fxyz' },
      { m: 3, label: 'f_x(x²−3y²)', name: 'fx3' }, { m: -3, label: 'f_y(3x²−y²)', name: 'fy3' },
    ] },
  ];

  function rng(seed) {
    let state = seed >>> 0;
    return function random() {
      state = state + 0x6D2B79F5 | 0;
      let t = Math.imul(state ^ state >>> 15, 1 | state);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function expandConfig(raw) {
    let text = String(raw || '');
    text = text.replace(/\[([A-Z][a-z]?)\]/g, (_, symbol) => CORE[symbol] || '');
    const list = [];
    const pattern = /(\d+)([spdf])(\d+)/g;
    let match;
    while ((match = pattern.exec(text))) {
      const n = +match[1], l = LETTERS.indexOf(match[2]), count = +match[3];
      if (n < 1 || n > 7 || l < 0 || l > 3 || count < 1 || count > 2 * (2 * l + 1)) continue;
      list.push({ n, l, letter: match[2], count, label: match[1] + match[2] });
    }
    return list.sort((a, b) => a.n - b.n || a.l - b.l);
  }

  function slaterZeff(z, target, all) {
    let shield = 0;
    if (target.l <= 1) {
      let same = 0;
      for (const s of all) if (s.n === target.n && s.l <= 1) same += s.count;
      shield += Math.max(0, same - 1) * (target.n === 1 ? 0.30 : 0.35);
      for (const s of all) {
        if (s.n === target.n - 1) shield += s.count * 0.85;
        else if (s.n <= target.n - 2) shield += s.count;
      }
    } else {
      shield += Math.max(0, target.count - 1) * 0.35;
      for (const s of all) {
        if (s === target) continue;
        if (s.n < target.n || (s.n === target.n && s.l < target.l)) shield += s.count;
      }
    }
    return Math.max(1, z - shield);
  }

  function buildConfiguration(z, raw) {
    const subshells = expandConfig(raw).map((s) => {
      const zeff = slaterZeff(z, s, expandConfig(raw));
      return { ...s, zeff, rmsA0: radialRms(s.n, s.l, zeff), orientations: subshellOrientations(s.count, s.l) };
    });
    return subshells;
  }

  function subshellOrientations(count, l) {
    const order = BASIS[l].items;
    const occ = order.map((item) => ({ ...item, mult: 0 }));
    for (let i = 0; i < count; i++) occ[i % order.length].mult++;
    return occ;
  }

  // Generalized Laguerre polynomial L_k^alpha(x).
  function laguerre(k, alpha, x) {
    if (k === 0) return 1;
    let a = 1, b = alpha + 1 - x;
    for (let i = 1; i < k; i++) {
      const c = ((2 * i + alpha + 1 - x) * b - (i + alpha) * a) / (i + 1);
      a = b; b = c;
    }
    return b;
  }

  function radialShape(n, l, rho) {
    return Math.pow(rho, l) * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
  }

  const radialCache = new Map();
  function radialTable(n, l) {
    const key = n + ':' + l;
    if (radialCache.has(key)) return radialCache.get(key);
    const SAMPLES = 4096;
    const rhoMax = Math.max(36, 4 * n * (n + 2));
    const step = rhoMax / SAMPLES;
    const pdf = new Float64Array(SAMPLES + 1);
    for (let i = 0; i <= SAMPLES; i++) {
      const rho = i * step;
      const R = radialShape(n, l, rho);
      pdf[i] = rho * rho * R * R;
    }
    const cdf = new Float64Array(SAMPLES + 1);
    for (let i = 1; i <= SAMPLES; i++) cdf[i] = cdf[i - 1] + (pdf[i] + pdf[i - 1]) * 0.5 * step;
    const total = cdf[SAMPLES];
    for (let i = 0; i <= SAMPLES; i++) cdf[i] /= total;
    let m1 = 0, m2 = 0;
    for (let i = 1; i <= SAMPLES; i++) {
      const w = cdf[i] - cdf[i - 1];
      const mid = (i - 0.5) * step;
      m1 += w * mid; m2 += w * mid * mid;
    }
    const table = { n, l, rhoMax, step, samples: SAMPLES, cdf, meanRho: m1, rmsRho: Math.sqrt(m2) };
    radialCache.set(key, table);
    return table;
  }

  function radialRms(n, l, zeff) {
    return radialTable(n, l).rmsRho * n / (2 * zeff);
  }

  function sampleRho(table, u) {
    const cdf = table.cdf;
    let lo = 0, hi = table.samples;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] <= u) lo = mid; else hi = mid;
    }
    const span = cdf[hi] - cdf[lo];
    const f = span > 0 ? (u - cdf[lo]) / span : 0;
    return (lo + f) * table.step;
  }

  function realAngular(l, m, ct, st, phi) {
    if (l === 0) return 1;
    if (l === 1) {
      if (m === 0) return ct;
      return st * (m > 0 ? Math.cos(phi) : Math.sin(phi));
    }
    if (l === 2) {
      if (m === 0) return 3 * ct * ct - 1;
      if (Math.abs(m) === 1) return st * ct * (m > 0 ? Math.cos(phi) : Math.sin(phi));
      return st * st * (m > 0 ? Math.cos(2 * phi) : Math.sin(2 * phi));
    }
    if (m === 0) return ct * (5 * ct * ct - 3);
    if (Math.abs(m) === 1) return st * (5 * ct * ct - 1) * (m > 0 ? Math.cos(phi) : Math.sin(phi));
    if (Math.abs(m) === 2) return st * st * ct * (m > 0 ? Math.cos(2 * phi) : Math.sin(2 * phi));
    return st * st * st * (m > 0 ? Math.cos(3 * phi) : Math.sin(3 * phi));
  }

  const angularPeak = new Map();
  function peak(l, m) {
    const key = l + ':' + m;
    if (angularPeak.has(key)) return angularPeak.get(key);
    let max = 0;
    for (let i = 0; i <= 180; i++) {
      const ct = -1 + i * 2 / 180, st = Math.sqrt(Math.max(0, 1 - ct * ct));
      for (let j = 0; j < 360; j += 2) {
        max = Math.max(max, Math.abs(realAngular(l, m, ct, st, j * Math.PI / 180)));
      }
    }
    max = max || 1;
    angularPeak.set(key, max);
    return max;
  }

  /* Sample a normalised one-electron spatial orbital.
     spherical=true is used for a closed subshell: the sum of its complete
     real-harmonic set is rotationally invariant, so sampling it directly is
     both faster and closer to the many-electron ensemble density. */
  function sampleOrbital(task, count, random) {
    const { n, l, m, zeff, spherical } = task;
    const table = radialTable(n, l);
    const positions = new Float32Array(count * 3);
    const signs = new Int8Array(count);
    const max = spherical ? 1 : peak(l, m);
    let p = 0;
    while (p < count) {
      let ct = 2 * random() - 1;
      const st = Math.sqrt(Math.max(0, 1 - ct * ct));
      const phi = TAU * random();
      let sign = 1;
      if (!spherical) {
        const v = realAngular(l, m, ct, st, phi);
        if (random() > (v * v) / (max * max)) continue;
        sign = v >= 0 ? 1 : -1;
      }
      const rho = sampleRho(table, random());
      const r = rho * n / (2 * zeff);
      positions[p * 3] = r * st * Math.cos(phi);
      positions[p * 3 + 1] = r * st * Math.sin(phi);
      positions[p * 3 + 2] = r * ct;
      signs[p] = sign;
      p++;
    }
    return { positions, signs };
  }

  function preferredOrientation(subshell) {
    const occupied = subshell.orientations.filter((o) => o.mult > 0);
    const positive = occupied.filter((o) => o.m > 0).sort((a, b) => Math.abs(b.m) - Math.abs(a.m));
    return (positive[0] || occupied[0]).m;
  }

  function preferredSubshell(subshells) {
    return subshells.slice().sort((a, b) => b.l - a.l || b.n - a.n)[0];
  }

  /* A plan keeps the particle budget explicit and per-task. Each entry is an
     electron-weighted contribution; a doubly occupied spatial orbital gets
     twice the points (and therefore twice the integrated brightness). */
  function planTasks(subshells, mode, chosen, budget) {
    if (mode === 'single') {
      const sub = subshells.find((s) => s.label === chosen.subshell) || preferredSubshell(subshells);
      const orient = sub.orientations.find((o) => o.m === chosen.m && o.mult > 0) || sub.orientations.find((o) => o.mult > 0);
      return [{ n: sub.n, l: sub.l, m: orient.m, zeff: sub.zeff, spherical: false, count: budget, weight: 1, label: sub.label, kind: 'single', subshell: sub, orient }];
    }
    if (mode === 'all') {
      // "All orbitals" presents every occupied spatial orbital once. Each is
      // sampled from its own |ψ|², then given a modest display brightness
      // compensation by radial scale so outer valence lobes and compact inner
      // shells can be read together. This is a display choice, not a claim
      // about relative photoionisation cross-sections or peak densities.
      const reference = preferredSubshell(subshells).rmsA0;
      const list = [];
      for (const sub of subshells) {
        const mean = radialTable(sub.n, sub.l).meanRho * sub.n / (2 * sub.zeff);
        for (const orient of sub.orientations) if (orient.mult > 0) {
          list.push({
            n: sub.n, l: sub.l, m: orient.m, zeff: sub.zeff, spherical: false,
            weight: 1, label: sub.label, kind: 'orbital', subshell: sub, orient, mult: orient.mult,
            meanRadiusA0: mean, boost: mean <= reference ? Math.pow(mean / reference, 1.5) : .22,
          });
        }
      }
      const each = Math.floor(budget / list.length), remainder = budget - each * list.length;
      list.forEach((task, index) => { task.count = each + (index < remainder ? 1 : 0); });
      return list;
    }
    const tasks = [];
    for (const sub of subshells) {
      const capacity = sub.count === 2 * (2 * sub.l + 1);
      if (capacity) {
        tasks.push({ n: sub.n, l: sub.l, m: 0, zeff: sub.zeff, spherical: true, weight: sub.count, label: sub.label, kind: 'full', subshell: sub });
      } else {
        for (const orient of sub.orientations) if (orient.mult > 0) {
          tasks.push({ n: sub.n, l: sub.l, m: orient.m, zeff: sub.zeff, spherical: false, weight: orient.mult, label: sub.label, kind: 'partial', subshell: sub, orient });
        }
      }
    }
    const totalWeight = tasks.reduce((sum, t) => sum + t.weight, 0);
    let allocated = 0;
    for (const task of tasks) {
      task.count = Math.max(64, Math.round(budget * task.weight / totalWeight));
      allocated += task.count;
    }
    // Keep the overall budget exact (the tiny rounding excess is removed from
    // the most populated task).
    const largest = tasks.slice().sort((a, b) => b.count - a.count)[0];
    largest.count -= allocated - budget;
    return tasks;
  }

  const api = {
    BASIS, CORE, expandConfig, buildConfiguration, slaterZeff, subshellOrientations,
    radialTable, radialRms, sampleOrbital, preferredOrientation, preferredSubshell,
    planTasks, rng, realAngular, peak,
  };
  root.ElementaCloudModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);

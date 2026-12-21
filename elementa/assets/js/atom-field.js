/* ELEMENTA · atom archive — a quiet field specimen backdrop for the atom stage.
   The contours are decorative: the real electron shells stay in the 3D model. */
(() => {
  'use strict';
  const stage = document.getElementById('atomStage');
  if (!stage) return;

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'atom-contours');
  svg.setAttribute('viewBox', '0 0 900 760');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('aria-hidden', 'true');
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('fill', 'none');
  g.setAttribute('stroke', 'currentColor');
  g.setAttribute('stroke-width', '0.8');
  svg.appendChild(g);

  const cx = 450;
  const cy = 376;
  const segments = 132;
  for (let ring = 0; ring < 34; ring++) {
    const base = 82 + ring * 20 + Math.sin(ring * 0.62) * 5;
    const points = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      const wobble =
        Math.sin(a * 2 + ring * 0.17 + 0.8) * (5 + ring * 0.15) +
        Math.sin(a * 3 - ring * 0.12 + 0.3) * (8 + ring * 0.10) +
        Math.sin(a * 5 + ring * 0.21 - 1.1) * (3 + ring * 0.04);
      const r = base + wobble;
      const x = cx + Math.cos(a) * r * 1.08;
      const y = cy + Math.sin(a) * r * 0.80;
      points.push(`${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`);
    }
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', points.join(' ') + ' Z');
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    g.appendChild(path);
  }
  stage.insertBefore(svg, stage.firstChild);
})();

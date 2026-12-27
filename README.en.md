# ELEMENTA

[简体中文](README.md) · **English**

> **Everything, in its element.**

A purely static, interactive periodic-table website built as a school project: **118 elements**, an explorable periodic table, a room of 3D atomic archives, and an electron probability cloud you can rotate yourself.

**[🌐 Live site](https://clou0-cn.github.io/Elementa/)** · You can also open [`elementa/index.html`](elementa/index.html) locally and run it offline.

## Previews

| Home | Periodic table |
| --- | --- |
| ![Home](elementa/preview/14-home-contour-desktop.png) | ![Periodic table](elementa/preview/07-table-desktop.png) |
| **3D atomic archive** | **Electron probability cloud** |
| ![Atomic archive](elementa/preview/09-element-detail.png) | ![Electron probability cloud](elementa/preview/31-electron-cloud-fe.png) |

More screenshots are in [`elementa/preview/`](elementa/preview/).

## What you can explore

- **Loading → Home**: all 118 element tiles light up in their real periodic-table positions. The home-page electron-cloud field is drawn in Canvas 2D and reacts to the pointer—no WebGL or Three.js on the home page.
- **Periodic table**: all 118 elements in their real groups and periods, with family filters, search by Chinese/English name, symbol, or atomic number, and arrow-key navigation.
- **Element archive**: 118 individual pages with a rotatable, zoomable Three.js 3D atom illustration, including electron-shell focus and a 2D fallback when WebGL is unavailable.
- **Electron probability cloud**: a separate dark page rendering hydrogen-like wave-function probability distributions as WebGL point clouds, with single-orbital, all-orbitals, and total-density modes.
- **Transitions and accessibility**: two-card loading transitions between internal pages, visible keyboard focus, `prefers-reduced-motion` support, no-script notices, and a startup self-check.

## Run locally

No build step, no backend, and no third-party CDN.

```bash
git clone https://github.com/Clou0-cn/Elementa.git
cd Elementa/elementa
```

Just double-click `index.html`, or serve the `elementa/` directory with any static server. Add `?skipintro=1` to skip the home-page loading intro.

## Tech

- Vanilla HTML / CSS / JavaScript; Canvas 2D and WebGL
- Locally bundled Three.js r159 (loaded on demand only on element pages)
- Locally bundled font subsets (Noto Serif SC / Noto Sans SC)
- No npm, no build tools, no external requests at runtime

```text
elementa/                      the site itself, and the GitHub Pages publish directory
├─ index.html                  Loading + Home
├─ table.html                  Periodic table
├─ element.html                3D atomic archive (?z=1…118)
├─ cloud.html                  Electron probability cloud (?z=1…118)
├─ assets/                     styles, scripts, fonts, local Three.js
└─ preview/                    real-browser screenshots
.github/workflows/deploy-pages.yml   automatic GitHub Pages deployment
.dsh/skills/frontend-design/   project frontend-design skill notes (not a runtime dependency)
```

For detailed implementation notes, verification records, and the limits of the scientific models, see **[elementa/README.md](elementa/README.md)** (Chinese).

## Deployment

Every push to `main` runs the GitHub Actions workflow in [`deploy-pages.yml`](.github/workflows/deploy-pages.yml), which publishes the `elementa/` directory to GitHub Pages:

<https://clou0-cn.github.io/Elementa/>

## Notes and acknowledgements

- This is a **student assignment**, built collaboratively with DeepSeek from the student's requirements and sketches. It is not an official DeepSeek site or an official release by any organization.
- The home-page field drew on the flow-field and pointer-interaction ideas of [Antoine Wodniack's personal website](https://wodniack.dev/); it was independently rewritten for this site in Canvas 2D without copying source code or assets.
- Element data references PubChem. The 3D atom models are Bohr-style teaching illustrations. The electron probability cloud uses hydrogen-like wave functions with Slater effective nuclear charges—**not an ab-initio exact many-electron quantum calculation**.
- Third-party components and their licenses remain in their respective folders; see the [NOTICE](.dsh/skills/frontend-design/NOTICE.md) for the provenance and license of the `frontend-design` skill.
- The visual direction and interaction study for the electron probability cloud page learned from [Nazat02/Quantum-Atom-2.0](https://github.com/Nazat02/Quantum-Atom-2.0). No source code, shaders, data tables, images, or UI were copied; this page is an independent implementation, and that project's custom license should not be described as open source.

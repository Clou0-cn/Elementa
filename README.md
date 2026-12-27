# ELEMENTA · 元素志

**简体中文** · [English](README.en.md)

> **万物，各归其位。**　*Everything, in its element.*

一个纯静态的元素可视化作业网站：从氢到气奥的 **118 种元素**，一张可交互的元素周期表、一间 3D 原子档案室，以及可以亲手旋转的电子概率云。

**[🌐 在线访问](https://clou0-cn.github.io/Elementa/)** · 双击 [`elementa/index.html`](elementa/index.html) 也可离线运行

## 页面预览

| 主页 | 元素周期表 |
| --- | --- |
| ![主页](elementa/preview/14-home-contour-desktop.png) | ![元素周期表](elementa/preview/07-table-desktop.png) |
| **3D 原子档案** | **电子概率云** |
| ![原子档案](elementa/preview/09-element-detail.png) | ![电子概率云](elementa/preview/31-electron-cloud-fe.png) |

更多截图在 [`elementa/preview/`](elementa/preview/)。

## 可以体验什么

- **Loading → 主页**：118 个元素格按真实周期表排布逐格点亮；主页的电子云线场由 Canvas 2D 绘制，会随指针扰动，不使用 WebGL 或 Three.js。
- **元素周期表**：完整 118 个元素，按真实族与周期排布；支持家族筛选、按中英文名 / 符号 / 原子序数搜索、方向键导航。
- **元素档案**：118 个独立页面。用 Three.js 绘制可旋转、缩放、聚焦电子层的 3D 原子示意模型，WebGL 不可用时降级为 2D 轨道图。
- **电子概率云**：独立的深色页面，用 WebGL 点云展示氢样波函数概率分布，可切换单个轨道、全部轨道与总密度。
- **转场与无障碍**：站内页面之间的双卡片 loading 转场、可见键盘焦点、`prefers-reduced-motion` 支持、无脚本提示与运行自检。

## 本地运行

没有构建步骤、没有后端、没有第三方 CDN。

```bash
git clone https://github.com/Clou0-cn/Elementa.git
cd Elementa/elementa
```

直接双击 `index.html` 即可；也可以用任意静态服务器打开整个 `elementa/` 目录。加上 `?skipintro=1` 可跳过首页 Loading。

## 技术

- 原生 HTML / CSS / JavaScript；Canvas 2D、WebGL
- 本地打包的 Three.js r159（仅元素档案页按需加载）
- 本地字体子集（Noto Serif SC / Noto Sans SC）
- 无 npm、无构建工具、无运行时外部请求

```text
elementa/                      网站本体，也是 GitHub Pages 的发布目录
├─ index.html                  Loading + 主页
├─ table.html                  元素周期表
├─ element.html                3D 原子档案（?z=1…118）
├─ cloud.html                  电子概率云（?z=1…118）
├─ assets/                     样式、脚本、字体、本地 Three.js
└─ preview/                    实机截图
.github/workflows/deploy-pages.yml   GitHub Pages 自动部署
.dsh/skills/frontend-design/   本项目使用的前端设计技能说明（非网站运行依赖）
```

更详细的实现说明、验证记录与科学模型边界见 **[elementa/README.md](elementa/README.md)**。

## 部署

每次推送到 `main` 后，GitHub Actions 自动运行 [`deploy-pages.yml`](.github/workflows/deploy-pages.yml)，把 `elementa/` 目录发布到 GitHub Pages：

<https://clou0-cn.github.io/Elementa/>

## 说明与致谢

- 这是**学生作业**，由 DeepSeek 根据学生需求与草图协作生成；不代表 DeepSeek 官方，也不是任何机构的正式发布。
- 主页线场参考了 [Antoine Wodniack 的个人网站](https://wodniack.dev/) 的流场与指针交互思路，为本站用 Canvas 2D 独立重写，未复制其源码或素材。
- 元素数据参考 PubChem；3D 原子模型是玻尔式教学示意；电子概率云采用氢样波函数 + Slater 有效核电荷近似，**不是从头计算的精确多电子量子模型**。
- Three.js 等第三方组件及其许可证保留在对应目录中；`frontend-design` 技能的来源与许可见其 [NOTICE](.dsh/skills/frontend-design/NOTICE.md)。
- 电子概率云页的视觉方向与交互研究学习了 [Nazat02/Quantum-Atom-2.0](https://github.com/Nazat02/Quantum-Atom-2.0)；未复制其源码、着色器、数据表、图片或 UI，本站页面为独立实现；其自定义许可证也不应被描述为开源。

# 无截图工具时的可测降级清单

首选是用 `scripts/visual-audit.mjs` 截图并 `read_image` 真正看图。没有浏览器或看图工具时，用下面这些可计算、可枚举的检查兜底——交付时明确说明这是“无法截图时的降级检查”，不要声称已做截图验收。

## 1. 对比度

WCAG 相对亮度（sRGB 线性化）：

```
L = 0.2126·R + 0.7152·G + 0.0722·B
ratio = (L_light + 0.05) / (L_dark + 0.05)
```

- 普通正文要求 ≥ 4.5:1；大字（≥ 24px，或 ≥ 18.66px 且加粗）要求 ≥ 3:1。
- 中文笔画细，4.5:1 只是下限；正文尽量到 7:1 左右。
- 半透明遮罩、渐变背景、图片上的文字，这个公式算不准。此类地方改纯色底、加实心遮罩，或实际截图确认，不要赌。

在浏览器控制台运行下面的代码，可以列出叶子文本节点中对比度低于其字号阈值的元素：

```js
(() => {
  const parse = (c) => (c.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
  const L = (c) => {
    const v = parse(c).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  for (const el of document.querySelectorAll('body *')) {
    if (!el.textContent.trim() || el.children.length) continue;
    const s = getComputedStyle(el);
    let n = el, bg = 'rgb(255,255,255)';
    while (n) {
      const c = getComputedStyle(n).backgroundColor;
      if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { bg = c; break; }
      n = n.parentElement;
    }
    const fs = parseFloat(s.fontSize), fw = parseInt(s.fontWeight, 10) || 400;
    const large = fs >= 24 || (fs >= 18.66 && fw >= 700);
    const need = large ? 3 : 4.5;
    const r = ratio(s.color, bg);
    if (r < need) console.warn(r.toFixed(2), el, s.color, bg);
  }
})();
```

脚本只按纯色背景近似，不处理渐变、图片背景、背景叠加透明度和元素 opacity；这些要回看截图或改用纯色。

## 2. 版式

- 字号集合去重后形成约 4 级清楚阶梯（例：14 / 16 / 20 / 32 / 56），不要满是随机值。
- 间距成体系：以 4 或 8 为基准的尺度；组件内不给每个元素随手不同 padding。对比度、字号、间距这些量要真实量，不靠感觉。
- 正文容器宽度与字号算出的每行字数：中文 28–40 字，英文约 45–75 字符。
- 圆角与阴影只有清楚的层级尺度（通常一、两档），不要全站出现六种圆角。

## 3. 响应式

在 375 / 768 / 1280 三个宽度检查：

- `document.documentElement.scrollWidth > window.innerWidth` 为 false，即无整页横向滚动。
- 长英文单词、URL、表格不截断：`overflow-wrap: anywhere` 或横向滚动容器；表格不把页面撑破。
- 触控目标尽量 ≥ 44×44px；小图标按钮也要有足够热区。
- 图片有宽高或 `aspect-ratio`，避免加载时跳版。

## 4. 无障碍

- 每个可交互元素 Tab 可达，`:focus-visible` 有约 2px 以上可见轮廓，不被 `outline: none` 抹掉。
- 表单控件有 `<label>`；纯图标按钮有 `aria-label`；图片 alt 有效。
- 标题层级不跳级（h1 → h2 → h3）。
- 用语义结构 `header / nav / main / footer`，列表用列表元素。
- `prefers-reduced-motion: reduce` 时，无障碍上重要的动画应关闭或瞬时化。常见兜底：

```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: .01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: .01ms !important;
  }
}
```

## 5. 反模板复核

对照 SKILL.md 第 4 节逐条过一遍。有意的保留要写清理由（例如“品牌规范指定紫色”），不要沉默放过。

再问三个问题：

1. 把 logo 和文案换成另一个同类产品，这页还成立吗？成立 → 设计还没落地到题材。
2. 页面上最让人记住的一个东西是什么？说不出来 → 记忆点缺失；说出来有两个 → 删掉一个。
3. 有没有一层装饰可以整层删掉而不损失信息？有 → 删。

## 6. 代码层

- CSS 变量覆盖颜色、字体、间距等 token；组件里不散落裸 hex。
- 没有未使用的选择器，不靠 `!important` 补丁糊洞；内联样式只用于动态值。
- 单文件交付时，外部请求为 0，或只剩明确声明的字体；否则给离线降级方案。
- 键盘焦点、标题层级、表单标签这类结构检查应直接测 DOM 或手工 Tab，不只停在浏览代码。

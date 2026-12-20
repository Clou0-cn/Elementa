#!/usr/bin/env node
// Screenshot self-check for the frontend-design skill (Chinese / DSH enhanced edition):
// real-viewport screenshots + basic layout audit.
// Zero npm dependencies. Needs Node >= 22 (global WebSocket) and a local Chromium browser.

import { spawn, spawnSync } from 'node:child_process'
import { createServer } from 'node:http'
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve, sep } from 'node:path'

const HELP = `
用法:
  node visual-audit.mjs <html文件|目录|http(s) URL> [选项]

选项:
  --name <name>         输出文件前缀，默认取页面名（index/home 之类）
  --out <dir>           截图和报告输出目录，默认 .visual-review
  --sizes <list>        逗号分隔的 宽x高，默认 375x812,768x1024,1280x900
  --settle <ms>         加载后等待多久再截图，默认 700
  --max-full-height <px> 整页截图的高度上限，默认 16000
  -h, --help            显示帮助

环境变量:
  VISUAL_AUDIT_BROWSER  指定 msedge.exe / chrome.exe 的完整路径（可选）
`.trim()

function parseArgs(argv) {
  const opts = {
    target: null,
    name: null,
    out: '.visual-review',
    sizes: '375x812,768x1024,1280x900',
    settle: 700,
    maxFullHeight: 16000,
  }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '-h' || a === '--help') {
      console.log(HELP)
      process.exit(0)
    } else if (a === '--name') opts.name = argv[++i]
    else if (a === '--out') opts.out = argv[++i]
    else if (a === '--sizes') opts.sizes = argv[++i]
    else if (a === '--settle') opts.settle = Number(argv[++i])
    else if (a === '--max-full-height') opts.maxFullHeight = Number(argv[++i])
    else if (a === '--url') opts.target = argv[++i]
    else if (!a.startsWith('--') && opts.target === null) opts.target = a
    else throw new Error('未知参数: ' + a)
  }
  if (!opts.target) {
    console.error(HELP)
    process.exit(2)
  }
  if (!Number.isFinite(opts.settle) || opts.settle < 0) throw new Error('--settle 必须是非负数字')
  if (!Number.isFinite(opts.maxFullHeight) || opts.maxFullHeight < 100) throw new Error('--max-full-height 必须 >= 100')
  return opts
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function parseSizes(text) {
  const sizes = text.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = /^(\d+)x(\d+)$/.exec(s)
    if (!m) throw new Error('尺寸格式应为 宽x高: ' + s)
    return { width: Number(m[1]), height: Number(m[2]) }
  })
  if (!sizes.length) throw new Error('至少需要一个尺寸')
  return sizes
}

function findBrowser() {
  const env = process.env
  const pf = env.ProgramFiles || ''
  const pf86 = env['ProgramFiles(x86)'] || ''
  const local = env.LOCALAPPDATA || ''
  const candidates = [
    env.VISUAL_AUDIT_BROWSER,
    env.BROWSER_PATH,
    pf86 && join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    pf && join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    local && join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    pf && join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    pf86 && join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    local && join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    '/usr/bin/microsoft-edge',
    '/usr/bin/google-chrome',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean)
  const found = candidates.find((p) => existsSync(p))
  if (!found) throw new Error('找不到 Edge/Chrome，可用 VISUAL_AUDIT_BROWSER 指定浏览器 exe 的完整路径')
  return found
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.txt': 'text/plain; charset=utf-8',
}

function startStaticServer(root) {
  return new Promise((resolvePromise, reject) => {
    const server = createServer((req, res) => {
      try {
        const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname)
        const rel = pathname === '/' ? '/index.html' : pathname
        const abs = resolve(root, '.' + rel)
        const prefix = root.endsWith(sep) ? root : root + sep
        if (abs !== root && !abs.startsWith(prefix)) {
          res.writeHead(403)
          res.end('forbidden')
          return
        }
        if (!existsSync(abs) || statSync(abs).isDirectory()) {
          res.writeHead(404)
          res.end('not found')
          return
        }
        res.writeHead(200, {
          'Content-Type': MIME[extname(abs).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        })
        res.end(readFileSync(abs))
      } catch (error) {
        res.writeHead(500)
        res.end(String(error))
      }
    })
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address()
      resolvePromise({ server, url: `http://127.0.0.1:${port}/` })
    })
  })
}

async function prepareTarget(target) {
  if (/^https?:\/\//i.test(target)) return { url: target, server: null, name: 'page' }
  let abs = resolve(target)
  if (!existsSync(abs)) throw new Error('目标不存在: ' + abs)
  if (statSync(abs).isDirectory()) abs = join(abs, 'index.html')
  if (!existsSync(abs)) throw new Error('目录里没有 index.html: ' + abs)
  const root = dirname(abs)
  const { server, url } = await startStaticServer(root)
  const entry = encodeURIComponent(basename(abs)).replace(/%2F/gi, '/')
  return { url: url + entry, server, name: basename(abs, extname(abs)) || 'page', root }
}

class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.nextId = 0
    this.pending = new Map()
    this.events = new Map()
  }

  async open() {
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((resolveOpen, rejectOpen) => {
      const timer = setTimeout(() => rejectOpen(new Error('WebSocket 连接浏览器超时')), 15000)
      this.ws.addEventListener('open', () => { clearTimeout(timer); resolveOpen() }, { once: true })
      this.ws.addEventListener('error', () => { clearTimeout(timer); rejectOpen(new Error('WebSocket 连接浏览器失败')) }, { once: true })
    })
    this.ws.addEventListener('message', (event) => {
      let msg
      try { msg = JSON.parse(event.data) } catch { return }
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id)
        if (!p) return
        this.pending.delete(msg.id)
        if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message || JSON.stringify(msg.error)}`))
        else p.resolve(msg.result)
      } else if (msg.method) {
        const list = this.events.get(msg.method)
        if (list) for (const fn of [...list]) fn(msg.params)
      }
    })
  }

  send(method, params = {}) {
    return new Promise((resolveSend, rejectSend) => {
      const id = ++this.nextId
      this.pending.set(id, { resolve: resolveSend, reject: rejectSend, method })
      try { this.ws.send(JSON.stringify({ id, method, params })) }
      catch (error) { this.pending.delete(id); rejectSend(error) }
    })
  }

  once(method, timeoutMs = 30000) {
    return new Promise((resolveOnce, rejectOnce) => {
      const list = this.events.get(method) || []
      const timer = setTimeout(() => {
        const i = list.indexOf(wrapper)
        if (i >= 0) list.splice(i, 1)
        rejectOnce(new Error('等待浏览器事件超时: ' + method))
      }, timeoutMs)
      const wrapper = (params) => {
        clearTimeout(timer)
        const i = list.indexOf(wrapper)
        if (i >= 0) list.splice(i, 1)
        resolveOnce(params)
      }
      list.push(wrapper)
      this.events.set(method, list)
    })
  }

  close() {
    try { this.ws.close() } catch {}
  }
}

async function waitForDevToolsPort(file, child, getStderr) {
  const started = Date.now()
  while (Date.now() - started < 20000) {
    if (existsSync(file)) {
      const lines = readFileSync(file, 'utf8').trim().split(/\r?\n/)
      if (lines[0]) return { port: Number(lines[0]), browserWsPath: lines[1] || null }
    }
    if (child.exitCode !== null) throw new Error('浏览器提前退出。' + getStderr())
    await sleep(100)
  }
  throw new Error('等待浏览器调试端口超时。' + getStderr())
}

async function fetchPageTarget(port) {
  const deadline = Date.now() + 10000
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`)
      const list = await res.json()
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl)
      if (page) return page
    } catch (error) { lastError = error }
    await sleep(150)
  }
  throw new Error('没有找到可用的浏览器页面目标' + (lastError ? ': ' + lastError.message : ''))
}

const METRICS_EXPR = `(() => {
  const doc = document.documentElement;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const body = document.body;
  const all = body ? Array.from(body.querySelectorAll('*')) : [];
  const nameOf = (el) => {
    if (!el || el.nodeType !== 1) return String(el);
    let s = el.tagName.toLowerCase();
    if (el.id) s += '#' + el.id;
    if (el.classList && el.classList.length) s += '.' + Array.from(el.classList).slice(0, 3).join('.');
    return s;
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0 && r.width > 0 && r.height > 0;
  };
  const insideScroller = (el) => {
    let p = el.parentElement;
    while (p && p !== doc) {
      const cs = getComputedStyle(p);
      if (['auto', 'scroll', 'hidden', 'clip'].includes(cs.overflowX)) return true;
      p = p.parentElement;
    }
    return false;
  };
  const offenders = [];
  for (const el of all) {
    if (!visible(el) || insideScroller(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) {
      offenders.push({
        el: nameOf(el),
        left: Math.round(r.left * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60),
      });
      if (offenders.length >= 20) break;
    }
  }
  const imgs = Array.from(document.images || []);
  const broken = imgs.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.currentSrc || img.src);
  const missingAlt = imgs.filter((img) => !img.hasAttribute('alt') && !(img.getAttribute('aria-label') || '').trim() && img.getAttribute('role') !== 'presentation').length;
  const interactive = Array.from(document.querySelectorAll('a[href], button, input:not([type="hidden"]), select, textarea, [role="button"]')).filter(visible);
  const smallTargets = interactive.map((el) => ({ el: nameOf(el), r: el.getBoundingClientRect() }))
    .filter(({ el, r }) => r.width < 44 || r.height < 44)
    .map(({ el, r }) => ({ el, w: Math.round(r.width), h: Math.round(r.height) }));
  const hiddenOverflow = all.filter((el) => visible(el) && el.scrollWidth > el.clientWidth + 1 && ['hidden', 'clip'].includes(getComputedStyle(el).overflowX)).slice(0, 10).map(nameOf);
  return {
    title: document.title,
    lang: doc.lang || null,
    viewportWidth: vw,
    viewportHeight: vh,
    scrollWidth: doc.scrollWidth,
    scrollHeight: Math.max(doc.scrollHeight, body ? body.scrollHeight : 0),
    horizontalOverflow: doc.scrollWidth > vw + 1,
    offenders,
    images: imgs.length,
    brokenImages: broken.slice(0, 10),
    missingAlt,
    interactiveCount: interactive.length,
    smallTargets: smallTargets.slice(0, 12),
    clippedOverflowElements: hiddenOverflow,
    h1: Array.from(document.querySelectorAll('h1')).map((h) => (h.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 120)),
  };
})()`

const AUTO_SCROLL_EXPR = `(async () => {
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const vh = Math.max(240, window.innerHeight);
  let max = document.documentElement.scrollHeight;
  for (let y = 0; y <= max; y += Math.floor(vh * 0.8)) {
    window.scrollTo(0, y);
    await pause(100);
    max = document.documentElement.scrollHeight;
  }
  window.scrollTo(0, max);
  await pause(250);
  window.scrollTo(0, 0);
  await pause(200);
})()`

async function main() {
  const opts = parseArgs(process.argv.slice(2))
  const sizes = parseSizes(opts.sizes)
  const outDir = resolve(opts.out)
  mkdirSync(outDir, { recursive: true })
  const target = await prepareTarget(opts.target)
  const name = (opts.name || target.name || 'page').replace(/[\\/:*?"<>|\s]+/g, '-')
  const browserPath = findBrowser()
  const userDataDir = mkdtempSync(join(tmpdir(), 'dsh-visual-audit-'))
  let stderr = ''
  const browser = spawn(browserPath, [
    '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-component-update',
    '--disable-background-networking', '--disable-sync', '--metrics-recording-only',
    '--mute-audio', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true })
  browser.stderr.on('data', (d) => { stderr = (stderr + d.toString()).slice(-3000) })
  let cdp = null
  let exitInfo = 'not-started'
  try {
    const { port } = await waitForDevToolsPort(join(userDataDir, 'DevToolsActivePort'), browser, () => stderr)
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json()
    const pageTarget = await fetchPageTarget(port)
    cdp = new CDP(pageTarget.webSocketDebuggerUrl)
    await cdp.open()
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')

    const report = {
      tool: 'frontend-design/visual-audit.mjs',
      capturedAt: new Date().toISOString(),
      target: target.url,
      browser: version.Browser || browserPath,
      outputDir: outDir,
      captures: [],
    }

    for (const { width, height } of sizes) {
      // Keep the CSS layout viewport exactly at the requested width. With
      // mobile:true, Chromium may zoom out / widen the layout viewport to fit
      // overflowing content, which hides the very horizontal overflow we want
      // the screenshots and metrics to expose.
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width, height, deviceScaleFactor: 1, mobile: false,
        screenWidth: width, screenHeight: height,
      })
      const loaded = cdp.once('Page.loadEventFired', 30000)
      const nav = await cdp.send('Page.navigate', { url: target.url })
      if (nav.errorText) throw new Error('导航失败: ' + nav.errorText)
      await loaded
      const settled = await cdp.send('Runtime.evaluate', {
        expression: `(async () => { if (document.fonts && document.fonts.ready) await document.fonts.ready; await new Promise((r) => setTimeout(r, ${opts.settle})); })()`,
        awaitPromise: true, returnByValue: true,
      })
      if (settled.exceptionDetails) throw new Error('等待页面稳定时出错: ' + JSON.stringify(settled.exceptionDetails))
      await cdp.send('Runtime.evaluate', { expression: AUTO_SCROLL_EXPR, awaitPromise: true, returnByValue: true })
      const measured = await cdp.send('Runtime.evaluate', { expression: METRICS_EXPR, returnByValue: true })
      if (measured.exceptionDetails) throw new Error('读取页面指标失败: ' + JSON.stringify(measured.exceptionDetails))
      const m = measured.result.value
      await cdp.send('Runtime.evaluate', { expression: 'window.scrollTo(0, 0)' })
      await sleep(150)
      const top = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })
      const topPath = join(outDir, `${name}-${width}-top.png`)
      writeFileSync(topPath, Buffer.from(top.data, 'base64'))
      const fullHeight = Math.min(Math.ceil(m.scrollHeight), opts.maxFullHeight)
      const full = await cdp.send('Page.captureScreenshot', {
        format: 'png', fromSurface: true, captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height: fullHeight, scale: 1 },
      })
      const fullPath = join(outDir, `${name}-${width}-full.png`)
      writeFileSync(fullPath, Buffer.from(full.data, 'base64'))
      report.captures.push({
        width, height, topPath, fullPath,
        fullHeightCaptured: fullHeight,
        fullScreenshotClipped: Math.ceil(m.scrollHeight) > fullHeight,
        metrics: m,
      })
    }
    const reportPath = join(outDir, `${name}-report.json`)
    writeFileSync(reportPath, JSON.stringify(report, null, 2))
    console.log(`report: ${reportPath}`)
    for (const c of report.captures) {
      const m = c.metrics
      console.log(`\n[${c.width}x${c.height}] ${m.title || '(无标题)'}  viewport=${m.viewportWidth} scrollWidth=${m.scrollWidth} scrollHeight=${m.scrollHeight}`)
      if (m.horizontalOverflow) console.log(`  ⚠ 横向溢出：文档比视口宽 ${m.scrollWidth - m.viewportWidth}px`)
      for (const o of m.offenders.slice(0, 5)) console.log(`    越界元素: ${o.el} left=${o.left} right=${o.right}  "${o.text}"`)
      if (m.brokenImages.length) console.log(`  ⚠ 破图: ${m.brokenImages.join(' | ')}`)
      if (m.missingAlt) console.log(`  ⚠ ${m.missingAlt} 张图片没有有效 alt`)
      if (m.smallTargets.length) console.log(`  小触控目标(可能): ${m.smallTargets.map((t) => `${t.el}(${t.w}x${t.h})`).join(', ')}`)
      if (m.clippedOverflowElements.length) console.log(`  被 overflow:hidden/clip 裁切的内容: ${m.clippedOverflowElements.join(', ')}`)
      if (c.fullScreenshotClipped) console.log(`  ! 整页截图已截到 ${c.fullHeightCaptured}px，页面实际更高`)
      console.log(`  top:  ${c.topPath}`)
      console.log(`  full: ${c.fullPath}`)
    }
    console.log('\n现在必须用 read_image 真正查看这些截图，再做判断。')
  } finally {
    if (cdp) {
      try { await Promise.race([cdp.send('Browser.close'), sleep(1200)]) } catch {}
      cdp.close()
    }
    if (browser.exitCode === null) {
      await Promise.race([new Promise((r) => browser.once('exit', r)), sleep(1200)])
    }
    if (browser.exitCode === null) {
      try { spawnSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }) } catch {}
    }
    try { rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 }) } catch {}
    if (target.server) target.server.close()
  }
}

main().catch((error) => {
  console.error('visual-audit failed: ' + (error && error.stack ? error.stack : String(error)))
  process.exit(1)
})

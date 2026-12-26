import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export class CdpBrowser {
  constructor(chromePath = process.env.CHROME_PATH || '/usr/bin/google-chrome') {
    this.chromePath = chromePath;
    this.proc = null;
    this.userDataDir = null;
    this.port = 0;
  }

  async launch() {
    this.userDataDir = mkdtempSync(join(tmpdir(), 'unslop-chrome-'));
    this.proc = spawn(this.chromePath, [
      '--headless=new',
      '--no-sandbox',
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--disable-background-networking',
      '--disable-default-apps',
      '--disable-extensions',
      '--disable-sync',
      '--metrics-recording-only',
      '--no-first-run',
      '--mute-audio',
      '--remote-debugging-port=0',
      `--user-data-dir=${this.userDataDir}`,
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });

    const wsUrl = await new Promise((resolve, reject) => {
      let stderr = '';
      const timer = setTimeout(() => reject(new Error(`Chrome startup timeout: ${stderr.slice(-400)}`)), 15000);
      const onData = (chunk) => {
        stderr += chunk.toString();
        const m = stderr.match(/DevTools listening on (ws:\/\/127\.0\.0\.1:(\d+)\/devtools\/browser\/[^\s]+)/);
        if (m) {
          clearTimeout(timer);
          this.port = Number(m[2]);
          resolve(m[1]);
        }
      };
      this.proc.stderr.on('data', onData);
      this.proc.on('exit', (code) => {
        clearTimeout(timer);
        reject(new Error(`Chrome exited early (${code}): ${stderr.slice(-400)}`));
      });
    });
    this.browserWsUrl = wsUrl;
    return this;
  }

  async newPage({ width = 1440, height = 900, colorScheme = 'light' } = {}) {
    const res = await fetch(`http://127.0.0.1:${this.port}/json/new?about:blank`, { method: 'PUT' });
    if (!res.ok) throw new Error(`CDP /json/new failed: ${res.status}`);
    const target = await res.json();
    const page = new CdpPage(this.port, target.id, target.webSocketDebuggerUrl);
    await page.connect();
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    await page.send('DOM.enable');
    await page.send('Network.enable');
    await page.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width <= 480,
    });
    await page.send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: colorScheme }],
    });
    // Install CLS observer before any page script executes
    await page.send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.__unslopCLS = { total: 0, entries: [] };
        try {
          const obs = new PerformanceObserver((list) => {
            for (const e of list.getEntries()) {
              if (!e.hadRecentInput) {
                window.__unslopCLS.total += e.value;
                window.__unslopCLS.entries.push({
                  value: Number(e.value.toFixed(5)),
                  startTime: Math.round(e.startTime),
                  sources: (e.sources || []).slice(0, 3).map((s) => {
                    const n = s.node;
                    if (!n) return 'unknown';
                    const id = n.id ? '#' + n.id : '';
                    const cls = typeof n.className === 'string' && n.className.trim()
                      ? '.' + n.className.trim().split(/\\s+/).slice(0, 2).join('.')
                      : '';
                    return (n.tagName || 'node').toLowerCase() + id + cls;
                  })
                });
              }
            }
          });
          obs.observe({ type: 'layout-shift', buffered: true });
        } catch {}
      `,
    });
    return page;
  }

  async close() {
    if (this.proc) {
      this.proc.kill('SIGTERM');
      await new Promise((r) => setTimeout(r, 150));
      try { this.proc.kill('SIGKILL'); } catch {}
      this.proc = null;
    }
    if (this.userDataDir) {
      try { rmSync(this.userDataDir, { recursive: true, force: true }); } catch {}
      this.userDataDir = null;
    }
  }
}

class CdpPage {
  constructor(port, targetId, wsUrl) {
    this.port = port;
    this.targetId = targetId;
    this.wsUrl = wsUrl;
    this.ws = null;
    this.seq = 0;
    this.pending = new Map();
    this.events = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
    this.failedRequests = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      const t = setTimeout(() => reject(new Error('WS connect timeout')), 8000);
      this.ws.addEventListener('open', () => { clearTimeout(t); resolve(); });
      this.ws.addEventListener('error', (err) => { clearTimeout(t); reject(err); });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.code}: ${msg.error.message}`));
        else resolve(msg.result);
      } else if (msg.method) {
        if (msg.method === 'Runtime.exceptionThrown') {
          const d = msg.params?.exceptionDetails;
          this.pageErrors.push(d?.exception?.description || d?.text || 'Runtime exception');
        } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params?.type === 'error') {
          this.consoleErrors.push((msg.params.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
        } else if (msg.method === 'Network.responseReceived' && msg.params?.response?.status >= 400) {
          this.failedRequests.push(`${msg.params.response.status} ${msg.params.response.url}`);
        }
        const handlers = this.events.get(msg.method);
        if (handlers) for (const h of [...handlers]) h(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.events.has(method)) this.events.set(method, new Set());
    this.events.get(method).add(fn);
    return () => this.events.get(method)?.delete(fn);
  }

  send(method, params = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout on ${method}`));
      }, 20000);
      this.pending.set(id, {
        resolve: (v) => { clearTimeout(timer); resolve(v); },
        reject: (e) => { clearTimeout(timer); reject(e); },
      });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async goto(url, { waitMs = 900 } = {}) {
    const loaded = new Promise((resolve) => {
      const off = this.on('Page.loadEventFired', () => { off(); resolve(); });
      setTimeout(() => { off(); resolve(); }, 15000);
    });
    await this.send('Page.navigate', { url });
    await loaded;
    await this.evaluate(`document.fonts ? document.fonts.ready.then(() => true) : true`);
    await new Promise((r) => setTimeout(r, waitMs));
  }

  async evaluate(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression: `(async () => { return (${expression}); })()`,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || 'evaluate error');
    }
    return res.result?.value;
  }

  async screenshot(path, { fullPage = false } = {}) {
    const params = { format: 'png' };
    if (fullPage) {
      const metrics = await this.send('Page.getLayoutMetrics');
      const rect = metrics.cssContentSize || metrics.contentSize;
      params.clip = { x: 0, y: 0, width: rect.width, height: Math.min(rect.height, 9000), scale: 1 };
      params.captureBeyondViewport = true;
    }
    const { data } = await this.send('Page.captureScreenshot', params);
    writeFileSync(path, Buffer.from(data, 'base64'));
  }

  async close() {
    try { this.ws?.close(); } catch {}
    try { await fetch(`http://127.0.0.1:${this.port}/json/close/${this.targetId}`); } catch {}
  }
}

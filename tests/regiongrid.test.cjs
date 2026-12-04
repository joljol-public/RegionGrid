'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, mkdtempSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawn } = require('node:child_process');
test('RegionGrid real-browser unit and sample integration tests', { timeout: 45000 }, async () => {
  const browser = [
    process.env.REGIONGRID_BROWSER,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/opt/google/chrome/chrome',
    '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ].find(candidate => candidate && existsSync(candidate));
  assert.ok(browser, 'Chrome/Edge was not found. Set REGIONGRID_BROWSER to its executable path.');
  console.log(`Browser: ${browser}`);
  const profile = mkdtempSync(path.join(tmpdir(), 'regiongrid-test-'));
  let child, socket, closeBrowser;
  try {
    const endpoint = await new Promise((resolve, reject) => {
      child = spawn(browser, [
        '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--allow-file-access-from-files', '--disable-background-networking', '--disable-extensions',
        `--user-data-dir=${profile}`, '--remote-debugging-port=0', 'about:blank'
      ], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let stderr = '';
      child.stderr.on('data', chunk => {
        stderr += chunk;
        const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
        if (match) { clearTimeout(timer); resolve(match[1]); }
      });
      const timer = setTimeout(() => reject(new Error(`Browser startup timed out: ${stderr}`)), 10000);
      child.once('error', error => { clearTimeout(timer); reject(error); });
      child.once('close', code => { clearTimeout(timer); reject(new Error(`Browser exited (${code}): ${stderr}`)); });
    });
    socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    let nextId = 0;
    const pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      const handler = pending.get(message.id);
      if (!handler) return;
      pending.delete(message.id);
      if (message.error) handler.reject(new Error(message.error.message));
      else handler.resolve(message.result);
    });
    /** CDP要求を送り、応答IDに対応したPromiseを返します。 */
    const command = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
      const id = ++nextId; pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
    closeBrowser = () => command('Browser.close');
    const { targetId } = await command('Target.createTarget', { url: pathToFileURL(path.join(__dirname, 'browser.test.html')).href });
    const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
    const deadline = Date.now() + 35000;
    let report;
    // sandbox iframeを実時間で待つ。仮想時間による別プロセスの読み込み競合を避ける。
    do {
      const result = await command('Runtime.evaluate', {
        expression: '(() => { const r = document.getElementById("results"); return r ? {status: r.dataset.status, text: r.textContent} : null; })()', returnByValue: true
      }, sessionId);
      report = result.result?.value;
      if (report && report.status !== 'running') break;
      await new Promise(resolve => setTimeout(resolve, 50));
    } while (Date.now() < deadline);
    assert.ok(report, 'Missing browser report.');
    console.log(report.text);
    assert.equal(report.status, 'passed', report.text);
  } finally {
    if (closeBrowser && socket?.readyState === WebSocket.OPEN) {
      let timer;
      try { await Promise.race([closeBrowser(), new Promise(resolve => { timer = setTimeout(resolve, 1500); })]); }
      catch (_) { /* The browser may already have exited. */ }
      finally { clearTimeout(timer); }
    }
    socket?.close();
    if (child && child.exitCode === null) {
      await new Promise(resolve => {
        const timer = setTimeout(() => { child.kill(); resolve(); }, 2000);
        child.once('close', () => { clearTimeout(timer); resolve(); });
      });
    }
    // Only delete the unique test profile created under the system temp directory.
    const parent = path.resolve(tmpdir());
    if (path.dirname(path.resolve(profile)) === parent && path.basename(profile).startsWith('regiongrid-test-')) {
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

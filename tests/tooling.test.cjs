'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const outputs = ['src/regiongrid.js', 'regiongrid.js', 'regiongrid.mjs', 'guide.html', 'guide-demos.html', 'guide-demos.js'];
const builders = ['sync-api-comments.cjs', 'build-library.cjs', 'build-guide.cjs'];

test('a clean checkout rebuilds deterministically and check mode detects stale artifacts without writing', async () => {
  const fixture = mkdtempSync(path.join(tmpdir(), 'regiongrid-build-'));
  try {
    for (const entry of ['src', 'scripts', 'assets', 'regiongrid.css']) {
      cpSync(path.join(root, entry), path.join(fixture, entry), { recursive: true });
    }
    const run = (script, ...args) => spawnSync(process.execPath, [path.join(fixture, 'scripts', script), ...args], {
      cwd: fixture, encoding: 'utf8', timeout: 10000, windowsHide: true
    });
    for (const script of builders) {
      const result = run(script);
      assert.equal(result.status, 0, result.stderr);
    }
    for (const entry of outputs) {
      assert.equal(readFileSync(path.join(fixture, entry), 'utf8'), readFileSync(path.join(root, entry), 'utf8'), entry);
    }
    for (const script of builders) {
      const result = run(script, '--check');
      assert.equal(result.status, 0, result.stderr);
    }
    // Both packaging entry points must expose the same API without a browser.
    const CommonGrid = require(path.join(fixture, 'regiongrid.js'));
    const module = await import(pathToFileURL(path.join(fixture, 'regiongrid.mjs')).href);
    assert.equal(module.default, module.RegionGrid);
    assert.deepEqual(Object.getOwnPropertyNames(CommonGrid.prototype), Object.getOwnPropertyNames(module.default.prototype));
    assert.deepEqual(Object.getOwnPropertyNames(CommonGrid), Object.getOwnPropertyNames(module.default));

    for (const [script, entry] of [
      ['sync-api-comments.cjs', 'src/regiongrid.js'],
      ['build-library.cjs', 'regiongrid.js'],
      ['build-library.cjs', 'regiongrid.mjs'],
      ['build-guide.cjs', 'guide.html'],
      ['build-guide.cjs', 'guide-demos.html'],
      ['build-guide.cjs', 'guide-demos.js']
    ]) {
      const target = path.join(fixture, entry);
      const original = readFileSync(target, 'utf8');
      const stale = entry.startsWith('src/') ? original.replace('ドット区切り', '古い説明') : original + '\n// stale\n';
      assert.notEqual(stale, original);
      writeFileSync(target, stale);
      const checked = run(script, '--check');
      assert.notEqual(checked.status, 0, `${entry} must fail check mode`);
      assert.match(checked.stderr, /out of date/);
      assert.equal(readFileSync(target, 'utf8'), stale, 'Check mode must not change files');
      const rebuilt = run(script);
      assert.equal(rebuilt.status, 0, rebuilt.stderr);
      assert.equal(readFileSync(target, 'utf8'), original, entry);
    }
    // A missing generated file is also an error, and is recoverable by rebuilding.
    rmSync(path.join(fixture, 'regiongrid.mjs'));
    assert.notEqual(run('build-library.cjs', '--check').status, 0);
    assert.equal(existsSync(path.join(fixture, 'regiongrid.mjs')), false);
    assert.equal(run('build-library.cjs').status, 0);
  } finally {
    if (path.dirname(path.resolve(fixture)) === path.resolve(tmpdir()) && path.basename(fixture).startsWith('regiongrid-build-')) {
      rmSync(fixture, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  }
});

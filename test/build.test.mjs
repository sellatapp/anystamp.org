import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const read = (path) => readFileSync(new URL(path, dist), 'utf8');

test('the page carries anystamp from npm unchanged, without the command line', () => {
  const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8')).packages['node_modules/anystamp'];
  const build = JSON.parse(read('build.json'));
  assert.equal(build.anystamp.version, lock.version);
  assert.equal(build.anystamp.integrity, lock.integrity);

  const source = new URL('../node_modules/anystamp/src/', import.meta.url);
  const files = readdirSync(source, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  for (const entry of files) {
    const name = relative(fileURLToPath(source), join(entry.parentPath, entry.name));
    const copied = new URL(`anystamp/${name}`, dist);
    if (name === 'cli.mjs') {
      assert.equal(existsSync(copied), false, 'the command line is not part of the page');
      continue;
    }
    const hash = (url) => createHash('sha256').update(readFileSync(url)).digest('hex');
    assert.equal(hash(copied), hash(new URL(name, source)), name);
  }
});

test('the page carries the Mozilla root store and names its source', () => {
  const roots = JSON.parse(read('roots.json'));
  assert.ok(roots.certificates.length > 100);
  assert.match(roots.source, /^the Mozilla root store as shipped with Node\.js \d+\.\d+\.\d+$/);
});

test('the page loads nothing from elsewhere and talks only to the Bitcoin sources', () => {
  const html = read('index.html');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /default-src 'none'/);
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /connect-src 'self' https:\/\/mempool\.space https:\/\/blockstream\.info;/);
  assert.doesNotMatch(html, /<script[^>]+src="https?:/);
  assert.doesNotMatch(html, /<link[^>]+href="https?:/);
});

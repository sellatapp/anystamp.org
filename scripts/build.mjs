/**
 * Builds the site into dist/: the page, anystamp's core from the installed
 * npm package (the version package-lock.json pins), and the trust data the
 * browser cannot reach on its own.
 */

import { cp, readFile, rm, writeFile } from 'node:fs/promises';
import { sep } from 'node:path';
import { rootCertificates } from 'node:tls';

const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
const pkg = new URL('node_modules/anystamp/', root);

const lock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'));
const locked = lock.packages['node_modules/anystamp'];
const installed = JSON.parse(await readFile(new URL('package.json', pkg), 'utf8'));
if (!locked || installed.version !== locked.version) {
  throw new Error('node_modules/anystamp does not match package-lock.json: run "npm ci" first');
}

await rm(dist, { recursive: true, force: true });
await cp(new URL('site/', root), dist, { recursive: true });

// The core only: the command line needs Node.js and is not part of the page.
await cp(new URL('src/', pkg), new URL('anystamp/', dist), {
  recursive: true,
  filter: (path) => !path.endsWith(`${sep}cli.mjs`),
});
await cp(new URL('LICENSE', pkg), new URL('anystamp/LICENSE', dist));

// A browser offers no root store to pages, so the page carries the one the
// command line uses: Mozilla's, as Node.js ships it.
const roots = {
  source: `the Mozilla root store as shipped with Node.js ${process.versions.node}`,
  certificates: rootCertificates.map((pem) => pem.replace(/-----(BEGIN|END) CERTIFICATE-----|\s/g, '')),
};
await writeFile(new URL('roots.json', dist), `${JSON.stringify(roots)}\n`);

const build = {
  anystamp: { version: locked.version, integrity: locked.integrity, tarball: locked.resolved },
  node: process.versions.node,
  commit: process.env.GITHUB_SHA ?? null,
};
await writeFile(new URL('build.json', dist), `${JSON.stringify(build, null, 2)}\n`);

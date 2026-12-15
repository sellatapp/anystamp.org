import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  addedRoots,
  arrange,
  bundledRoots,
  check,
  conclusion,
  jsonReport,
  RootError,
  textReport,
  UnknownProofError,
  waitingForBitcoin,
} from '../dist/check.mjs';

const read = (path) => new Uint8Array(readFileSync(new URL(path, import.meta.url)));
const readJson = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

const roots = bundledRoots(readJson('../dist/roots.json'));
const euSnapshot = readJson('../dist/anystamp/trust/eu-qtst.json');
const sample = read('fixtures/rfc3161/sample.txt');
const otsSample = read('fixtures/ots/sample.txt');

const BLOCK_HASH = '00000000000000000000157f523a4c09c9a2d73f0f58b559e520e0f1bd43c656';
const HEADER = readFileSync(new URL('fixtures/ots/block-980278.header', import.meta.url), 'utf8').trim();

/** Both default Bitcoin sources, answering with the real block 980278. */
function bitcoinStub(asked = []) {
  return async (url) => {
    asked.push(new URL(url).host);
    return { ok: true, text: async () => (url.endsWith('/block-height/980278') ? BLOCK_HASH : HEADER) };
  };
}

test('a DigiCert time-stamp verifies with the roots the page carries', async () => {
  const result = await check({ file: sample, proof: read('fixtures/rfc3161/digicert.tsr'), roots, euSnapshot, fetchImpl: null });
  assert.equal(result.verdict, 'verified');
  assert.match(conclusion(result), /^VERIFIED — these exact bytes existed no later than 2026-12-15T12:25:02Z/);
  const path = result.checks.find((item) => item.id === 'path');
  assert.match(path.detail, /trusted from the Mozilla root store as shipped with Node\.js /);
});

test('a changed file fails', async () => {
  const changed = sample.slice();
  changed[0] ^= 1;
  const result = await check({ file: changed, proof: read('fixtures/rfc3161/digicert.tsr'), roots, euSnapshot, fetchImpl: null });
  assert.equal(result.verdict, 'failed');
  assert.match(conclusion(result), /^FAILED — /);
});

test('an issuer outside the carried roots is untrusted until its root is added on the page', async () => {
  const proof = read('fixtures/rfc3161/freetsa.tsr');
  const untrusted = await check({ file: sample, proof, roots, euSnapshot, fetchImpl: null });
  assert.equal(untrusted.verdict, 'untrusted');
  assert.match(conclusion(untrusted), /add its root certificate under "Options"/);
  assert.doesNotMatch(conclusion(untrusted), /--trust-root/);

  const extra = addedRoots(read('fixtures/rfc3161/freetsa-root.pem'), 'freetsa-root.pem');
  const trusted = await check({ file: sample, proof, roots: [...roots, ...extra], euSnapshot, fetchImpl: null });
  assert.equal(trusted.verdict, 'verified');
  assert.match(trusted.checks.find((item) => item.id === 'path').detail, /freetsa-root\.pem, added on this page/);
});

test('an added root must be a certificate', () => {
  assert.throws(() => addedRoots(new TextEncoder().encode('not a certificate'), 'notes.txt'), RootError);
  assert.throws(
    () => addedRoots(new TextEncoder().encode('-----BEGIN PUBLIC KEY-----\nAAAA\n-----END PUBLIC KEY-----\n'), 'key.pem'),
    /key\.pem/,
  );
});

test('a confirmed OpenTimestamps proof verifies, with headers from both sources', async () => {
  const asked = [];
  const result = await check({ file: otsSample, proof: read('fixtures/ots/sample.ots'), roots, euSnapshot, fetchImpl: bitcoinStub(asked) });
  assert.equal(result.verdict, 'verified');
  assert.match(conclusion(result), /Bitcoin block 980278, whose time is 2026-12-15T12:48:44\.000Z/);
  assert.deepEqual([...new Set(asked)].sort(), ['blockstream.info', 'mempool.space']);
});

test('without the network an OpenTimestamps proof is incomplete, never verified', async () => {
  const result = await check({ file: otsSample, proof: read('fixtures/ots/sample.ots'), roots, euSnapshot, fetchImpl: null });
  assert.equal(result.verdict, 'incomplete');
  const pending = await check({ file: otsSample, proof: read('fixtures/ots/sample-pending.ots'), roots, euSnapshot, fetchImpl: bitcoinStub() });
  assert.equal(pending.verdict, 'incomplete');
});

test('a proof still waiting for Bitcoin is explained in plain words', async () => {
  const result = await check({ file: otsSample, proof: read('fixtures/ots/sample-pending.ots'), roots, euSnapshot, fetchImpl: null });
  assert.equal(result.verdict, 'incomplete');
  assert.equal(waitingForBitcoin(result), true);
  assert.match(conclusion(result), /^NOT VERIFIED YET — the proof matches the file, but it is still waiting for Bitcoin\./);
  assert.match(conclusion(result), /Nothing failed\.$/);
});

test('a confirmed proof checked offline is not described as waiting', async () => {
  const result = await check({ file: otsSample, proof: read('fixtures/ots/sample.ots'), roots, euSnapshot, fetchImpl: null });
  assert.equal(result.verdict, 'incomplete');
  assert.equal(waitingForBitcoin(result), false);
});

test('files given the other way round are put back in their places', () => {
  const proof = read('fixtures/ots/sample.ots');
  assert.deepEqual(arrange(proof, otsSample), { file: otsSample, proof, swapped: true });
  assert.deepEqual(arrange(otsSample, proof), { file: otsSample, proof, swapped: false });
  assert.equal(arrange(sample, sample).swapped, false);
  const token = read('fixtures/rfc3161/digicert.tsr');
  assert.equal(arrange(token, token).swapped, false);
});

test('a file that is not a proof is refused', async () => {
  await assert.rejects(check({ file: sample, proof: sample, roots, euSnapshot, fetchImpl: null }), UnknownProofError);
});

test('the reports carry the page conclusion, the limit and the version', async () => {
  const result = await check({ file: sample, proof: read('fixtures/rfc3161/freetsa.tsr'), roots, euSnapshot, fetchImpl: null });
  const names = { file: 'sample.txt', proof: 'freetsa.tsr', version: '0.1.1' };
  const text = textReport(result, names);
  assert.match(text, /^file {3}sample\.txt\nproof {2}freetsa\.tsr\n\n/);
  assert.match(text, / ✓ file hash +the token's /);
  assert.match(text, /INTACT, NOT TRUSTED — .*"Options"/);
  assert.match(text, /A proof of time does not show who made the file/);
  const json = jsonReport(result, names);
  assert.equal(json.anystamp, '0.1.1');
  assert.equal(json.verdict, 'untrusted');
  assert.equal(json.exitCode, 4);
});

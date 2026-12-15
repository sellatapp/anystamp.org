/**
 * The page's verification, apart from the page itself. It runs the same in
 * a browser and in Node.js, so the tests exercise what visitors run.
 */

import { bitcoinHeaders, detectType, euLookup, STATUS, VERDICT, verify } from './anystamp/index.mjs';
import { fromBase64, pemCertificates } from './anystamp/bytes.mjs';
import { digest } from './anystamp/digest.mjs';
import { jsonReport, statement } from './anystamp/report.mjs';
import { parseCertificate } from './anystamp/x509.mjs';

export { UnknownProofError } from './anystamp/index.mjs';

export class RootError extends Error {}

export const MARK = {
  [STATUS.PASS]: '✓',
  [STATUS.FAIL]: '✗',
  [STATUS.UNTRUSTED]: '!',
  [STATUS.UNAVAILABLE]: '?',
  [STATUS.UNSUPPORTED]: '?',
  [STATUS.INFO]: 'i',
  [STATUS.NOT_CHECKED]: '–',
};

const LABEL = {
  imprint: 'file hash',
  path: 'trust path',
  'eu-lists': 'EU lists',
};

export function label(check) {
  return LABEL[check.id] ?? check.id;
}

/** The root store the page carries, from roots.json. */
export function bundledRoots(data) {
  return data.certificates.map((base64) => ({ der: fromBase64(base64), source: data.source }));
}

/** Root certificates a visitor adds, in PEM or DER form. */
export function addedRoots(bytes, name) {
  const text = new TextDecoder('latin1').decode(bytes);
  const certificates = text.includes('-----BEGIN CERTIFICATE-----') ? pemCertificates(text) : [bytes];
  if (certificates.length === 0) throw new RootError(`${name} holds no certificate`);
  return certificates.map((der) => {
    try {
      parseCertificate(der);
    } catch {
      throw new RootError(`${name} is not a certificate in PEM or DER form`);
    }
    return { der, source: `${name}, added on this page` };
  });
}

function digestsOf(bytes) {
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) cache.set(name, digest(name, bytes));
    return cache.get(name);
  };
}

/**
 * @param {object} input
 * @param {Uint8Array} input.file  the file's bytes
 * @param {Uint8Array} input.proof  the proof's bytes
 * @param {Array<{ der: Uint8Array, source: string }>} input.roots
 * @param {object} input.euSnapshot  anystamp's bundled EU trusted-list snapshot
 * @param {typeof fetch|null} input.fetchImpl  for Bitcoin headers; null for no network
 */
export function check({ file, proof, roots, euSnapshot, fetchImpl }) {
  return verify({
    proof,
    digestOf: digestsOf(file),
    roots,
    eu: euLookup(euSnapshot, 'snapshot'),
    bitcoin: fetchImpl ? bitcoinHeaders({ fetchImpl }) : null,
  });
}

/** Puts the two files in their places when they were given the other way round. */
export function arrange(file, proof) {
  if (detectType(proof) === null && detectType(file) !== null) {
    return { file: proof, proof: file, swapped: true };
  }
  return { file, proof, swapped: false };
}

/** True when the only thing missing is the Bitcoin part of an OpenTimestamps proof that is still being made. */
export function waitingForBitcoin(result) {
  const open = result.checks.filter((item) => item.status === STATUS.UNAVAILABLE || item.status === STATUS.UNSUPPORTED);
  return result.verdict === VERDICT.INCOMPLETE && open.length > 0 && open.every((item) => item.id === 'pending');
}

/** What the result allows anyone to say, in this page's terms. */
export function conclusion(result) {
  if (waitingForBitcoin(result)) {
    return 'NOT VERIFIED YET — the proof matches the file, but it is still waiting for Bitcoin. An OpenTimestamps proof is completed a few hours after it is made: upgrade it then (with the OpenTimestamps client, or where you made it) and check it again. Nothing failed.';
  }
  if (result.verdict === VERDICT.UNTRUSTED) {
    return 'INTACT, NOT TRUSTED — the time-stamp is intact and matches the file, but its issuer does not lead to a root this page trusts. If you trust that issuer, add its root certificate under "Options" and check again.';
  }
  return statement(result);
}

export const LIMIT = 'A proof of time does not show who made the file, who owns it, or that its content is true.';

/** The report as text, laid out like the command line's. */
export function textReport(result, names) {
  const width = Math.max(...result.checks.map((item) => label(item).length));
  return [
    `file   ${names.file}`,
    `proof  ${names.proof}`,
    '',
    ...result.checks.map((item) => ` ${MARK[item.status]} ${label(item).padEnd(width)}  ${item.detail}`),
    '',
    conclusion(result),
    LIMIT,
    '',
  ].join('\n');
}

export { jsonReport };

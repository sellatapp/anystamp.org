/** The page: file pickers, the check, and the report. */

import {
  addedRoots,
  arrange,
  bundledRoots,
  check,
  conclusion,
  jsonReport,
  label,
  LIMIT,
  MARK,
  RootError,
  textReport,
  UnknownProofError,
  waitingForBitcoin,
} from './check.mjs';

const $ = (id) => document.getElementById(id);

const STATUS_WORD = {
  pass: 'passed',
  fail: 'failed',
  untrusted: 'not trusted',
  unavailable: 'could not be checked',
  unsupported: 'not supported',
  info: 'information',
  'not-checked': 'not checked',
};

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} could not be loaded (${response.status})`);
  return response.json();
}

let trust;
function loadTrust() {
  trust ??= Promise.all([fetchJson('roots.json'), fetchJson('anystamp/trust/eu-qtst.json'), fetchJson('build.json')]).then(
    ([roots, eu, build]) => ({ roots: bundledRoots(roots), rootsData: roots, eu, build }),
  );
  return trust;
}

function describeTrust({ rootsData, eu, build }) {
  $('roots-info').textContent = `${rootsData.certificates.length} root certificates from ${rootsData.source}`;
  $('eu-info').textContent = `a snapshot of ${eu.generatedAt.slice(0, 10)}`;
  const info = $('build-info');
  info.textContent = `This page runs anystamp ${build.anystamp.version} from npm, unchanged (integrity ${build.anystamp.integrity})`;
  if (build.commit) {
    const link = document.createElement('a');
    link.href = `https://github.com/sellatapp/anystamp.org/commit/${build.commit}`;
    link.textContent = build.commit.slice(0, 7);
    info.append(', built from commit ', link);
  }
  info.append('.');
}

function size(bytes) {
  const units = ['bytes', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < units.length - 1) {
    value /= 1000;
    unit += 1;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
}

/** One message under the button; its kind sets its colour: info, ok, warn or error. */
function say(text, kind = 'info') {
  const status = $('status');
  status.textContent = text;
  status.dataset.kind = kind;
}

const KIND = { verified: 'ok', failed: 'error', untrusted: 'warn', incomplete: 'info' };

function showChosen(input, chosen, empty) {
  const file = input.files[0];
  chosen.textContent = file ? `${file.name} · ${size(file.size)}` : empty;
  input.closest('.drop').classList.toggle('filled', Boolean(file));
  $('result').hidden = true;
}

function picker(inputId, dropId, chosenId) {
  const input = $(inputId);
  const drop = $(dropId);
  const chosen = $(chosenId);
  const empty = chosen.textContent;
  const refresh = () => showChosen(input, chosen, empty);
  input.addEventListener('change', refresh);
  drop.addEventListener('dragover', (event) => {
    event.preventDefault();
    drop.classList.add('over');
  });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', (event) => {
    event.preventDefault();
    drop.classList.remove('over');
    if (event.dataTransfer.files.length === 0) return;
    input.files = event.dataTransfer.files;
    refresh();
  });
  return { input, refresh };
}

const filePicker = picker('file', 'file-drop', 'file-chosen');
const proofPicker = picker('proof', 'proof-drop', 'proof-chosen');
let last = null;

function show(result, names) {
  const [title, ...rest] = conclusion(result).split(' — ');
  $('verdict').className = `verdict ${waitingForBitcoin(result) ? 'waiting' : result.verdict}`;
  $('verdict-title').textContent = title;
  $('verdict-text').textContent = rest.join(' — ');
  const list = $('checks');
  list.replaceChildren(
    ...result.checks.map((item) => {
      const row = document.createElement('li');
      row.className = item.status;
      const mark = document.createElement('span');
      mark.className = 'mark';
      mark.textContent = MARK[item.status];
      mark.setAttribute('aria-label', STATUS_WORD[item.status]);
      mark.setAttribute('role', 'img');
      const name = document.createElement('span');
      name.className = 'name';
      name.textContent = label(item);
      const detail = document.createElement('span');
      detail.className = 'detail';
      detail.textContent = item.detail;
      row.append(mark, name, detail);
      return row;
    }),
  );
  $('limit').textContent = LIMIT;
  $('result').hidden = false;
  $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  return title;
}

async function bytesOf(file, what) {
  try {
    return new Uint8Array(await file.arrayBuffer());
  } catch (error) {
    throw new Error(`your browser could not read ${what} (${error.message}). For very large files, use the command line.`);
  }
}

$('verifier').addEventListener('submit', async (event) => {
  event.preventDefault();
  let file = filePicker.input.files[0];
  let proof = proofPicker.input.files[0];
  if (!file || !proof) {
    say(file ? 'Now put the proof in box 2.' : proof ? 'Now put your file in box 1.' : 'Put your file in box 1 and its proof in box 2.', 'warn');
    return;
  }
  const button = $('check');
  button.disabled = true;
  $('result').hidden = true;
  say('Checking…');
  try {
    const loaded = await loadTrust();
    const extra = [];
    for (const root of $('roots').files) extra.push(...addedRoots(await bytesOf(root, root.name), root.name));
    const placed = arrange(await bytesOf(file, 'the file'), await bytesOf(proof, 'the proof'));
    if (placed.swapped) {
      const files = filePicker.input.files;
      filePicker.input.files = proofPicker.input.files;
      proofPicker.input.files = files;
      filePicker.refresh();
      proofPicker.refresh();
      [file, proof] = [proof, file];
    }
    const result = await check({
      file: placed.file,
      proof: placed.proof,
      roots: [...loaded.roots, ...extra],
      euSnapshot: loaded.eu,
      fetchImpl: $('network').checked ? (url, init) => fetch(url, init) : null,
    });
    const names = { file: file.name, proof: proof.name, version: loaded.build.anystamp.version };
    last = { result, names };
    const title = show(result, names);
    const kind = waitingForBitcoin(result) ? 'info' : KIND[result.verdict];
    say(`${placed.swapped ? 'The two files were the other way round, so they have been swapped. ' : ''}Result: ${title}.`, kind);
  } catch (error) {
    last = null;
    if (error instanceof UnknownProofError) {
      say('Neither file is a proof. Box 2 takes the proof: a file ending in .ots, .tsr or .tst.', 'error');
    } else if (error instanceof RootError) {
      say(`${error.message}.`, 'error');
    } else {
      say(`Could not check: ${error.message}`, 'error');
    }
  } finally {
    button.disabled = false;
  }
});

$('copy').addEventListener('click', async () => {
  if (!last) return;
  try {
    await navigator.clipboard.writeText(textReport(last.result, last.names));
    say('Report copied.', 'ok');
  } catch {
    say('Your browser did not allow copying.', 'error');
  }
});

$('download').addEventListener('click', () => {
  if (!last) return;
  const json = `${JSON.stringify(jsonReport(last.result, last.names), null, 2)}\n`;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  link.download = `${last.names.proof}.anystamp.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

loadTrust().then(describeTrust, () => say('The trust data could not be loaded; reload the page to try again.', 'error'));

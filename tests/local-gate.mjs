// Exercise the Codex Stop protocol in a disposable project, without installing a hook.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const fixture = fileURLToPath(new URL('./fixtures/bakery/', import.meta.url));
const kit = fileURLToPath(new URL('../skills/taste-skill/assets/', import.meta.url));
const gate = fileURLToPath(new URL('../skills/taste-skill/scripts/gate.mjs', import.meta.url));
const site = mkdtempSync(join(tmpdir(), 'Проверка вёрстки '));
const page = join(site, 'index.html');
const hookInput = JSON.stringify({ cwd: site, session_id: 'local-gate-test' });
function run(args, input = '') {
  const r = spawnSync(process.execPath, [gate, ...args], { cwd: site, input, encoding: 'utf8', windowsHide: true });
  if (r.error) throw r.error;
  if (r.stderr) process.stderr.write(r.stderr);
  if (r.stdout) console.log(r.stdout.trim());
  assert.equal(r.status, 0);
  return r.stdout.trim();
}
try {
  cpSync(fixture, site, { recursive: true });
  for (const name of [
    'system.css', 'system.js', 'layout/layout.css', 'layout/layout.js', 'ui/ui.js',
    'motion/motion.css', 'motion/motion.js', 'moments/lib.js', 'moments/moments.js',
    'moments/picture-develops/moment.js', 'moments/picture-develops/moment.css',
  ]) {
    const dest = join(site, 'assets', name);
    mkdirSync(dirname(dest), { recursive: true });
    copyFileSync(join(kit, name), dest);
  }
  mkdirSync(join(site, 'assets/img'), { recursive: true });
  for (const id of ['m33603672-1200', 'm33603672-1800', 'm33603672-2400', 'm37164269-1200']) {
    copyFileSync(join(kit, 'photos/img', id + '.webp'), join(site, 'assets/img', 'photo-' + id + '.webp'));
  }
  run(['--start', 'index.html', '--kind', 'place', '--category', 'Пекарня', '--primary', 'Выбрать хлеб']);
  const good = readFileSync(page, 'utf8');
  const defects = [
    ['hero-enter', 'class="hero hero--place" data-enter', 'class="hero hero--place"'],
    ['copy-headline', '>Пекарня в Академгородке</h1>', '>Место в Академгородке</h1>'],
    ['copy-buttons', '>Выбрать хлеб</a>', '>Подробнее</a>'],
  ];
  const bad = defects.reduce((html, [, before, after]) => html.replaceAll(before, after), good);
  writeFileSync(page, bad);
  const reply = JSON.parse(run(['--hook', 'codex'], hookInput));
  assert.equal(reply.decision, 'block');
  const report = JSON.parse(readFileSync(join(site, '.taste-skill/gate.json'), 'utf8'));
  assert.deepEqual(report.found.crashed, []);
  assert.equal(report.history.at(-1).decision, 'block');
  // Only fix the exact failures reported on this temporary fixture. The gate never edits the page.
  let fixed = readFileSync(page, 'utf8');
  for (const [id, before, after] of defects) {
    assert.ok(report.open.some(f => f.check === id), 'missing finding: ' + id);
    assert.ok(fixed.includes(after));
    fixed = fixed.replaceAll(after, before);
  }
  assert.equal(fixed, good);
  writeFileSync(page, fixed);
  assert.match(run(['index.html']), /GATE: PASS$/);
  assert.equal(run(['--hook', 'codex'], hookInput), '');
  const state = JSON.parse(readFileSync(join(site, '.taste-skill/gate.json'), 'utf8'));
  assert.equal(state.status, 'pass');
  assert.equal(state.history.at(-1).decision, 'allow');
  console.log('OK: block (hero-enter, copy-headline, copy-buttons) -> fixture repaired -> PASS -> allow');
} finally {
  rmSync(site, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
}

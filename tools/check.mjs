// Run from the site project, after gate.mjs --start. No dependencies or global registration.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const skill = fileURLToPath(new URL('../skills/taste-skill/', import.meta.url));
const stages = ['copy', 'consistency', 'layout', 'shots', 'perf', 'gate'];
const selected = process.argv.slice(2);
const marker = '.taste-skill/build.json';
function stop(message) {
  console.error(message);
  process.exit(2);
}
if (Number(process.versions.node.split('.')[0]) < 22) stop('Node 22+ required');
if (selected.some(s => !stages.includes(s))) stop('Usage: node tools/check.mjs [' + stages.join(' ') + ']');
if (!existsSync(marker)) stop('Run gate.mjs --start <page.html> --kind <kind> in the project first.');
const { page, kind, category, primary, root, url } = JSON.parse(readFileSync(marker, 'utf8'));
if (url || !page || !kind || !/\.html?$/i.test(page) || !existsSync(page) || !statSync(page).isFile()) {
  stop('Expected a built local HTML file and kind in build.json. For a dev server use the individual scripts.');
}
function inside(base, path) {
  const rel = relative(realpathSync(base), realpathSync(path));
  return !isAbsolute(rel) && rel.split(sep)[0] !== '..';
}
const webRoot = root || dirname(page);
if (!inside('.', webRoot) || !inside(webRoot, page) || !inside('.', '.taste-skill')) {
  stop('Keep the output folder, web root and page inside the site project.');
}
const sizes = ['1440x900', '1024x768', '820x1180', '768x1024', '390x844'];
const flags = ['--root', webRoot];
const copyFlags = [...(category ? ['--category', category] : []), ...(primary ? ['--primary', primary] : [])];
const failed = [];
function run(name, script, args, browser = true) {
  console.log('\n--- ' + name + ' ---');
  const profile = browser ? mkdtempSync(join(tmpdir(), 'taste-qa-')) : null;
  try {
    const r = spawnSync(process.execPath, [join(skill, script), ...args, ...(profile ? ['--profile', profile] : [])],
      { stdio: 'inherit', windowsHide: true });
    if (r.error) throw r.error;
    if (r.status !== 0) failed.push(name);
  } finally {
    if (profile) rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 });
  }
}
const tasks = {
  copy: () => run('copy', 'scripts/copy-lint.mjs', [page, '--kind', kind], false),
  consistency: () => run('consistency', 'scripts/consistency.mjs', [page, ...flags, '--page', kind, ...copyFlags,
    '--widths', sizes.map(s => s.split('x')[0]).join(','), '--rhythm-widths', '1440,820,768,390',
    '--out', '.taste-skill/consistency']),
  layout: () => run('layout', 'assets/layout/check.mjs', ['--url', page, ...flags, '--sizes', sizes.join(','),
    '--shots', '.taste-skill/layout']),
  shots: () => {
    mkdirSync('.taste-skill/shots', { recursive: true });
    for (const size of sizes) {
      const [w, h] = size.split('x');
      run('shoot ' + size, 'scripts/shoot.mjs', ['--url', page, ...flags, '--w', w, '--h', h,
        '--out', '.taste-skill/shots/' + w + '.png', '--tiles', '.taste-skill/shots/tiles-' + w]);
    }
  },
  perf: () => run('perf', 'scripts/perf.mjs', [page, ...flags, '--json', '.taste-skill/perf.json']),
  gate: () => run('gate', 'scripts/gate.mjs', [page, ...flags], false),
};
for (const stage of stages) {
  if (selected.length && !selected.includes(stage)) continue;
  // A quick gate can close a build even when the full checks fail at intermediate widths.
  if (stage === 'gate' && failed.length) {
    console.error('Gate deferred until the failing checks are fixed.');
    break;
  }
  tasks[stage]();
}
if (failed.length) {
  console.error('Failed: ' + failed.join(', '));
  process.exitCode = 1;
}

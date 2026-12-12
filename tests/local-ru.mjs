// Run with Node 22+, no npm packages or browser. Each CLI call runs with fetch disabled.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeCopy, russianTrade } from '../skills/taste-skill/scripts/language.mjs';

const here = fileURLToPath(new URL('../skills/taste-skill/scripts/', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'Тест оформления '));
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
function cli(script, args, success = true) {
  const r = spawnSync(process.execPath, ['--import', 'data:text/javascript,globalThis.fetch%3Dundefined', join(here, script + '.mjs'), ...args],
    { cwd: dir, encoding: 'utf8', windowsHide: true, env: { ...process.env, TASTE_SKILL_RECENT: '', TASTE_SKILL_OFFLINE: '' } });
  if (r.error) throw r.error;
  assert.equal(r.status === 0, success, r.stderr + r.stdout.slice(0, 500));
  assert.doesNotMatch(r.stderr + r.stdout, /fetch is not defined|TypeError|ReferenceError|SyntaxError/);
  return r.stdout;
}
function lint(text, ok = true, file = 'Пример страницы.html') {
  writeFileSync(join(dir, file), text);
  return JSON.parse(cli('copy-lint', [file, '--json'], ok)).files[0].findings;
}

test('Cyrillic stays distinct, decomposed letters, Latin accents and mixed scripts', () => {
  assert.equal(normalizeCopy('Съёмка, МАЙ! café • CRM‑система'), 'съемка май cafe crm система');
  assert.equal(normalizeCopy('и\u0306'), 'й');
  assert.notEqual(normalizeCopy('май'), normalizeCopy('маи'));
  assert.equal(normalizeCopy('Київ, Ў Мінску'), 'київ ў мінску');
  assert.equal(normalizeCopy('Straße, Þór'), 'strasse thor');
});
test('Product variants keep unique Cyrillic filenames', async () => {
  const { variantKey } = await import('../skills/taste-skill/assets/objects/product-render/build.js');
  assert.equal(variantKey({ view: 'Вид сбоку', color: 'Тёмный' }), 'вид-сбоку-тёмный');
  assert.notEqual(variantKey({ color: 'Белый' }), variantKey({ color: 'Синий' }));
  assert.equal(variantKey({ view: 'Side', scene: 'Loaded', off: true }), 'side-loaded-off');
});
test('A real menu in rubles and a Russian draft pass', () => {
  assert.deepEqual(lint('<h1>Кофейня на Арбате</h1><p>Фильтр 210 ₽</p><p>Какао 180 руб.</p>'), []);
  assert.deepEqual(lint('Голос: широкий спектр услуг\n# Хлеб к завтраку\nС 8 утра в пекарне.', true, 'Текст.md'), []);
});
test('Residual tokens, stock phrases and Russian punctuation carry the right sentence', () => {
  const list = lint('<p>Первая фраза. Широкий спектр услуг! Другая фраза.</p><p>{{название}}</p><p>[Вставить адрес]</p>', false);
  assert.equal(list.find(f => f.id === 'copy-residue').count, 2);
  assert.equal(list.find(f => f.id === 'copy-stock-phrase').hits[0].sentence, 'Широкий спектр услуг!');
  assert.ok(list.some(f => f.id === 'copy-exclaim'));
  assert.ok(lint('<p>Синергия команд</p>', false).some(f => f.id === 'copy-slop-word'));
  assert.deepEqual(lint('<p>Биосинергия</p>'), []);
});
test('Brand exception and English rules still work', () => {
  const list = lint('<title>Синергия — школа</title><h1>Синергия</h1>');
  assert.ok(list.some(f => f.id === 'copy-brand-word' && f.sev === 'WARN'));
  assert.ok(lint('<p>Elevate your workflow.</p>', false).some(f => f.id === 'copy-slop-word'));
  assert.deepEqual(lint('<h1>Bakery in Leith</h1><p>The oven is hot at 8.</p>'), []);
});
test('Repeated Cyrillic headings survive a multi-file comparison', () => {
  const names = ['Левая.html', 'Правая.html'];
  for (const name of names) writeFileSync(join(dir, name), '<h1>Хлеб на каждый день</h1>');
  assert.match(JSON.parse(cli('copy-lint', [...names, '--json'])).cross.shared.join(' '), /хлеб на каждый/);
});
test('Russian trade, offline font stack and upstream English default', () => {
  assert.equal(russianTrade('студия йоги'), 'wellness');
  assert.equal(russianTrade('юридическая фирма'), 'law');
  assert.match(cli('start', ['deal', '--trade', 'Пекарня']), /PALETTES for a bakery/);
  const args = ['css', '--type', 'vollkorn', '--page', 'place', '--palette', 'plaster-rose'];
  const ru = cli('start', [...args, '--lang', 'ru-RU']);
  assert.match(ru, /lang="ru-RU"/);
  assert.match(ru, /Georgia, serif/);
  assert.doesNotMatch(ru, /https?:/);
  assert.doesNotMatch(cli('start', [...args, '--offline']), /https?:/);
  assert.match(cli('start', args), /fonts\.googleapis\.com/);
});
test('Only bundled photos can be dealt or copied offline', () => {
  const list = JSON.parse(cli('photos', ['list', '--trade', 'пекарня', '--offline', '--json']));
  assert.ok(list.length && list.every(p => p.files?.length));
  const pick = JSON.parse(cli('photos', ['pick', '--trade', 'пекарня', '--offline', '--draft-lead',
    '--sections', 'обложка,тесто', '--seed', 'локально', '--json']));
  assert.equal(pick.trade, 'bakery');
  assert.ok(pick.ids.includes('m33603672'));
  cli('photos', ['fetch', 'm37164269', '--offline', '--out', 'Сайт']);
  assert.equal(readFileSync(join(dir, 'Сайт/assets/img/photo-m37164269-1200.webp'), 'ascii').slice(0, 4), 'RIFF');
  writeFileSync(join(dir, 'Сайт/index.html'), '<html lang="ru"><title>Кафе</title><main><img src="assets/img/photo-m37164269-1200.webp"></main></html>');
  assert.match(cli('photos', ['credits', '--out', 'Сайт', '--write', '--lang', 'ru']), /Фотографии с Wikimedia/);
  assert.match(readFileSync(join(dir, 'Сайт/credits.html'), 'utf8'), /<html lang="ru">.*Авторы фотографий.*Wald1siedel/s);
  cli('photos', ['search', 'coffee', '--offline'], false);
  cli('photos', ['fetch', '326', '--out', 'Сайт', '--offline'], false);
});
test('All bundled SVGs and WebP variants exist and work offline', async () => {
  const previous = process.env.TASTE_SKILL_OFFLINE;
  const fetch = globalThis.fetch;
  try {
    process.env.TASTE_SKILL_OFFLINE = '1';
    globalThis.fetch = undefined;
    const { resolveIcon } = await import('../skills/taste-skill/scripts/icons.mjs');
    const file = name => readFileSync(join(here, '..', 'assets', name));
    const credits = JSON.parse(file('icons/demo/icons-credits.json'));
    assert.ok(credits.length);
    for (const c of credits) {
      const icon = await resolveIcon(c.icon);
      assert.match(icon.svg, /<svg\b/, c.icon);
      assert.doesNotMatch(icon.svg, /NaN/, c.icon);
    }
    const bundled = JSON.parse(file('photos/photos.json')).photos.filter(p => p.files?.length);
    assert.ok(bundled.length);
    for (const p of bundled) for (const f of p.files) {
      assert.match(file('photos/' + f.file).toString('ascii', 0, 12), /^RIFF....WEBP$/s, f.file);
    }
  } finally {
    globalThis.fetch = fetch;
    if (previous === undefined) delete process.env.TASTE_SKILL_OFFLINE;
    else process.env.TASTE_SKILL_OFFLINE = previous;
  }
});
test('Map generation refuses external lookups offline', () => {
  cli('../assets/components/fx-map/bake', ['--lat', '55', '--lon', '83', '--offline'], false);
});
test('Bundled icon resolution, attribution, scan and missing files', () => {
  writeFileSync(join(dir, 'Сайт.html'), '<img data-icon="github"><span data-icon="ui:arrow-right"></span>');
  cli('icons', ['scan', 'Сайт.html', '--offline', '--out', 'Значки']);
  const credits = JSON.parse(readFileSync(join(dir, 'Значки/icons-credits.json'), 'utf8'));
  assert.deepEqual(credits.map(c => c.icon).sort(), ['logos:github-icon', 'ui:arrow-right']);
  assert.match(cli('icons', ['find', 'github', '--offline']), /github-icon/);
  cli('icons', ['get', 'logos:no-such-bundled-icon', '--offline', '--out', 'Значки'], false);
});

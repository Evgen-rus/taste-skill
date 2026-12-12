// Isolated Chrome smoke test for the Russian UI. Only the test form posts, to loopback.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const chrome = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium']
  .find(p => p && existsSync(p));
assert.ok(chrome, 'Set CHROME_PATH to your Chrome executable');
const js = readFileSync(new URL('../skills/taste-skill/assets/system.js', import.meta.url));
const html = `<!doctype html><html lang="ru-RU"><meta charset="utf-8">
<body><nav class="nav"><button class="nav__toggle">Меню</button><div class="nav__item">
<a class="nav__link" href="#часы">Часы</a><div class="nav__menu"></div></div></nav>
<dl class="hours" id="часы" data-tz="UTC"><dt>С понедельника по воскресенье</dt><dd>00:00 — 24:00</dd></dl>
<p data-open-now></p>
<form class="form" data-endpoint="/fail"><input name="почта" type="email" required>
<button type="submit">Записаться</button><p data-form-status></p></form>
<output></output>
<script type="module">
import './system.js';
const q = s => document.querySelector(s);
const log = [];
const toggle = q('.nav__toggle');
toggle.click();
log.push(toggle.ariaExpanded, q('.nav__expand').ariaLabel);
q('.nav__link').click();
log.push(toggle.ariaExpanded, decodeURIComponent(location.hash));
log.push(q('dt.is-today')?.textContent, q('[data-open-now]').textContent);
const form = q('form'), input = q('input'), status = q('[data-form-status]');
form.requestSubmit();
log.push(q('.field__error').textContent, document.activeElement === input);
input.value = 'wrong';
form.requestSubmit();
log.push(q('.field__error').textContent);
input.value = 'test@example.invalid';
for (const endpoint of ['/fail', '/ok']) {
  form.dataset.endpoint = endpoint;
  form.requestSubmit();
  while (q('[type=submit]').disabled) await new Promise(r => setTimeout(r, 20));
  log.push(status.textContent, input.value);
}
q('output').textContent = JSON.stringify(log);
</script></body></html>`;
const requests = [];
const server = createServer((req, res) => {
  if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html);
  if (req.url === '/system.js') return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(js);
  if (req.method === 'POST' && ['/fail', '/ok'].includes(req.url)) {
    requests.push(req.url);
    req.resume();
    return res.writeHead(req.url === '/ok' ? 204 : 503).end();
  }
  res.writeHead(404).end();
});
const profile = mkdtempSync(join(tmpdir(), 'taste-browser-'));
try {
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  const { stdout } = await promisify(execFile)(chrome, [
    '--headless=new', '--disable-background-networking', '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--user-data-dir=' + profile, '--dump-dom', '--virtual-time-budget=5000',
    'http://127.0.0.1:' + server.address().port + '/',
  ], { windowsHide: true, timeout: 45000, encoding: 'utf8' });
  assert.deepEqual(requests, ['/fail', '/ok']);
  const result = stdout.match(/<output>(.*?)<\/output>/s)?.[1];
  assert.ok(result, 'Browser probe did not finish');
  assert.deepEqual(JSON.parse(result), [
    'true', 'Ссылки раздела «Часы»', 'false', '#часы', 'С понедельника по воскресенье', 'Открыто до 24:00',
    'Заполните поле.', true, 'Укажите адрес электронной почты.',
    'Не удалось отправить. Данные остались в форме. Попробуйте ещё раз.', 'test@example.invalid', 'Отправлено.', '',
  ]);
  console.log('OK: menu, Cyrillic anchor, hours, form focus, validation, HTTP 503 -> preserved, HTTP 204 -> reset');
} finally {
  server.close();
  rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 250 });
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('the screen links to the CSV export', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /<a id="csv-download" href="\/api\/orders\.csv"[^>]*>Download CSV<\/a>/);
});

test('the customer filter is populated from the API and persisted in the URL', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /<select id="customer-filter"/);
  assert.match(html, /<option value="">All customers<\/option>/);
  assert.match(html, /\/api\/orders\$\{location\.search\}/);
  assert.match(html, /history\.pushState/);
  assert.match(html, /customer-filter/);
});

test('the order search input persists q in the URL', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /<input id="order-search" type="search"/);
  assert.match(html, /URLSearchParams\(location\.search\)\.get\('q'\)/);
  assert.match(html, /searchParams\.set\('q'/);
  assert.match(html, /order-search/);
  assert.match(html, /function updateSearch\(event\)[\s\S]*?history\.replaceState/);
  assert.match(html, /history\.pushState[\s\S]*?function updateSearch/);
  assert.match(
    html,
    /if \(\$search\.value !== selectedQuery && document\.activeElement !== \$search\) \$search\.value = selectedQuery;/,
  );
});

test('the CSV link follows the selected customer, including the initial URL filter', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /id="csv-download"/);
  assert.match(html, /\/api\/orders\.csv\$\{location\.search\}/);
  assert.match(html, /csv-download[\s\S]*?searchParams\.set\('customer'/);
});

test('the sync warning uses the shared health result', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /health, orders, summary, erp/);
  assert.match(html, /const late = !health\.ok;/);
  assert.doesNotMatch(html, /age > 2 \* intervalMinutes/);
});

test('sync age uses the response Date header with a local clock fallback', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

  assert.match(html, /response\.headers\.get\('date'\)/);
  assert.match(html, /responseDate \? Date\.parse\(responseDate\) : Date\.now\(\)/);
  assert.match(html, /serverTime - Date\.parse\(lastSync\)/);
});

test('order document numbers are escaped in rendered cards', async () => {
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'expected the page script');
  const pageScript = script.replace(/\n  document\.getElementById\('customer-filter'\)\.addEventListener[\s\S]*?\n  load\(\); setInterval\(load, 15000\);/, '');
  const order = {
    docNum: '<img src=x onerror=alert(1)>',
    part: 'Part A',
    done: 0,
    total: 1,
    ready: true,
    dueDate: '2026-12-20',
    customer: 'Customer A',
    quantity: 1,
    missing: [],
    overdue: false,
    history: [],
  };
  const output = vm.runInNewContext(`${pageScript}\ncard(${JSON.stringify(order)})`, {});

  assert.match(output, /#&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.doesNotMatch(output, /#<img/);
});

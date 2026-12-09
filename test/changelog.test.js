import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('top changelog version matches package.json', async () => {
  const [changelog, packageJson] = await Promise.all([
    readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8'),
    readFile(new URL('../package.json', import.meta.url), 'utf8'),
  ]);
  const topVersion = changelog.match(/^## (?!Unreleased)(\S+)/m)?.[1];
  const { version } = JSON.parse(packageJson);

  assert.equal(topVersion, version);
});

test('unreleased changelog is empty', async () => {
  const changelog = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8');

  assert.match(changelog, /^## Unreleased\n\n## 0\.3\.0 - 2026-12-09/m);
});

test('0.3.0 changelog groups released user-visible changes', async () => {
  const changelog = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8');

  assert.match(changelog, /^## 0\.3\.0 - 2026-12-09\n\n### Added\n(?:.*\n)*- Add customer filtering to the screen and orders API \(#32\)/m);
  assert.match(changelog, /^### Fixed\n(?:.*\n)*- Sync re-reads a 5-second overlap so changes at the lastSync boundary are not missed \(#42\)$/m);
  assert.match(changelog, /^### Changed\n- Remove the `now` field from `\/api\/orders`; clients should use the response `Date` header \(#38\)$/m);
});

test('README documents the overdue date time zone configuration', async () => {
  const readme = await readFile(new URL('../README.md', import.meta.url), 'utf8');

  assert.match(readme, /^- `TZ_NAME` sets the time zone used to determine the overdue date \(default `Asia\/Jerusalem`\)\.$/m);
});

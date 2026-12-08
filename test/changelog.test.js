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

test('unreleased changelog notes the health endpoint and real-server smoke test', async () => {
  const changelog = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8');

  assert.match(changelog, /^## Unreleased\n\n- Add a health endpoint for sync monitoring \(#27\)\n- Add a real-server smoke test for all ERP adapters \(#29\)$/m);
});

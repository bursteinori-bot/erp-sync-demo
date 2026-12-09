import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Copilot instructions keep the lessons concise and avoid long dashes', async () => {
  const instructions = await readFile(new URL('../.github/copilot-instructions.md', import.meta.url), 'utf8');
  const lines = instructions.trimEnd().split('\n');

  assert.ok(lines.length < 25, `expected fewer than 25 lines, got ${lines.length}`);
  assert.doesNotMatch(instructions, /[\u2013\u2014]/);
  assert.match(instructions, /cached or hashed response bodies.*different clocks/i);
  assert.match(instructions, /replaceState.*typing.*pushState.*explicit choices/i);
  assert.match(instructions, /ERP strings.*exports.*csvField/i);
});

test('change review prompt checks real HTTP response headers across requests', async () => {
  const prompt = await readFile(new URL('../.github/prompts/review-changes.prompt.md', import.meta.url), 'utf8');

  assert.match(prompt, /HTTP changes.*real server.*headers.*two requests.*few seconds apart/i);
});

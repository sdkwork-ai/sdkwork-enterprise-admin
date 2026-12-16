import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createStoredZipArchive,
  findSkillMarkdownEntry,
  listZipEntryNames,
  parseSkillMarkdownFrontmatter,
} from '../src/skillZipArchive.ts';

const encoder = new TextEncoder();

test('stored zip writer round-trips entry names through the central directory reader', async () => {
  const blob = createStoredZipArchive([
    { name: 'SKILL.md', data: encoder.encode('# Skill\n').buffer, modifiedAt: Date.UTC(2026, 0, 2, 3, 4, 5) },
    { name: 'scripts/run.py', data: encoder.encode('print(1)\n').buffer, modifiedAt: Date.UTC(2026, 0, 2, 3, 4, 5) },
  ]);
  assert.equal(blob.type, 'application/zip');
  const names = listZipEntryNames(await blob.arrayBuffer());
  assert.deepEqual(names, ['SKILL.md', 'scripts/run.py']);
  assert.equal(findSkillMarkdownEntry(names), 'SKILL.md');
});

test('findSkillMarkdownEntry accepts a single top-level folder and rejects deeper or missing entries', () => {
  assert.equal(findSkillMarkdownEntry(['my-skill/SKILL.md', 'my-skill/run.py']), 'my-skill/SKILL.md');
  assert.equal(findSkillMarkdownEntry(['docs/guide/SKILL.md']), null);
  assert.equal(findSkillMarkdownEntry(['README.md']), null);
});

test('listZipEntryNames rejects non-zip bytes', () => {
  assert.throws(() => listZipEntryNames(new ArrayBuffer(64)));
});

test('frontmatter parser reads name and description scalars', () => {
  const parsed = parseSkillMarkdownFrontmatter([
    '---',
    'name: "weather-skill"',
    "description: 'Fetches weather'",
    'license: MIT',
    '---',
    '# Weather',
  ].join('\n'));
  assert.deepEqual(parsed, { name: 'weather-skill', description: 'Fetches weather' });
});

test('frontmatter parser requires a complete leading block', () => {
  assert.deepEqual(parseSkillMarkdownFrontmatter('# No frontmatter\nname: x\n'), {});
  assert.deepEqual(parseSkillMarkdownFrontmatter('---\nname: x\nno closing fence\n'), {});
  assert.deepEqual(parseSkillMarkdownFrontmatter('---\nname:\ndescription: \n---\n'), {});
});

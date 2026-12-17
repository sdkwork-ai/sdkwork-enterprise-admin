import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { sha256HexOfBytes } from '@sdkwork/enterprise-admin-pc-core';

import {
  createStoredZipArchive,
  findSkillMarkdownEntry,
  inspectSkillArchive,
  listZipEntryNames,
  parseSkillMarkdownFrontmatter,
  readZipEntryBytes,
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

function createDeflatedZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const { name, text } of entries) {
    const nameBytes = Buffer.from(name, 'utf8');
    const data = Buffer.from(text, 'utf8');
    const compressed = deflateRawSync(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBytes.length, 26);
    localParts.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralSize = centralParts.reduce((total, part) => total + part.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...localParts, ...centralParts, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.byteLength);
}

test('inspectSkillArchive reads the stored SKILL.md frontmatter from a ZIP', async () => {
  const markdown = '---\nname: stored-skill\ndescription: Stored archive skill.\n---\n# Skill\n';
  const blob = createStoredZipArchive([
    { name: 'SKILL.md', data: encoder.encode(markdown).buffer },
    { name: 'scripts/run.py', data: encoder.encode('print(1)\n').buffer },
  ]);
  const inspection = await inspectSkillArchive(await blob.arrayBuffer());
  assert.deepEqual(inspection, {
    skillFilePath: 'SKILL.md',
    name: 'stored-skill',
    description: 'Stored archive skill.',
  });
});

test('inspectSkillArchive inflates a deflated SKILL.md inside one top-level folder', async () => {
  const markdown = '---\nname: deflated-skill\ndescription: Deflated archive skill.\n---\n# Skill\n';
  const data = createDeflatedZip([{ name: 'my-skill/SKILL.md', text: markdown }]);
  assert.deepEqual(listZipEntryNames(data), ['my-skill/SKILL.md']);
  assert.equal(new TextDecoder().decode(await readZipEntryBytes(data, 'my-skill/SKILL.md')), markdown);
  const inspection = await inspectSkillArchive(data);
  assert.deepEqual(inspection, {
    skillFilePath: 'my-skill/SKILL.md',
    name: 'deflated-skill',
    description: 'Deflated archive skill.',
  });
});

test('inspectSkillArchive returns null without SKILL.md and readZipEntryBytes rejects unknown entries', async () => {
  const blob = createStoredZipArchive([{ name: 'README.md', data: encoder.encode('# hi\n').buffer }]);
  const data = await blob.arrayBuffer();
  assert.equal(await inspectSkillArchive(data), null);
  await assert.rejects(() => readZipEntryBytes(data, 'SKILL.md'), /ZIP entry not found/);
});

test('sha256HexOfBytes matches the canonical SHA-256 of the same bytes', () => {
  const bytes = encoder.encode('skill-archive-checksum');
  assert.equal(
    sha256HexOfBytes(bytes),
    createHash('sha256').update(bytes).digest('hex'),
  );
});

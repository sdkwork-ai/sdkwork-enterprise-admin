import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';

import {
  compareEnterpriseExpertPackageVersions,
  EnterpriseExpertPackageValidationError,
  mergeEnterpriseExpertPackageIntoConfig,
  parseEnterpriseExpertPackage,
} from '../src/services/enterpriseExpertPackage.ts';

function buildZip(entries, { compress = false } = {}) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of Object.entries(entries)) {
    const nameBytes = encoder.encode(name);
    const raw = typeof content === 'string' ? encoder.encode(content) : content;
    const body = compress ? deflateRawSync(raw) : raw;
    const method = compress ? 8 : 0;
    const local = new Uint8Array(30 + nameBytes.length + body.length);
    const localView = new DataView(local.buffer);
    localView.setUint32(0, 0x04034b50, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(6, 0x0800, true);
    localView.setUint16(8, method, true);
    localView.setUint32(18, body.length, true);
    localView.setUint32(22, raw.length, true);
    localView.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(body, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const centralView = new DataView(central.buffer);
    centralView.setUint32(0, 0x02014b50, true);
    centralView.setUint16(4, 20, true);
    centralView.setUint16(6, 20, true);
    centralView.setUint16(8, 0x0800, true);
    centralView.setUint16(10, method, true);
    centralView.setUint32(20, body.length, true);
    centralView.setUint32(24, raw.length, true);
    centralView.setUint16(28, nameBytes.length, true);
    centralView.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);
    offset += local.length;
  }
  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, 0x06054b50, true);
  eocdView.setUint16(8, centralParts.length, true);
  eocdView.setUint16(10, centralParts.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);
  const total = offset + centralSize + eocd.length;
  const output = new Uint8Array(total);
  let cursor = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    output.set(part, cursor);
    cursor += part.length;
  }
  return new Blob([output], { type: 'application/zip' });
}

const baseConfig = {
  name: 'Local expert',
  description: 'Base description',
  avatar: '',
  divisionCode: 'design',
  model: 'base-model',
  systemPrompt: 'base prompt',
  temperature: 0.7,
  memoryEnabled: false,
  memorySpaceId: '',
  knowledgeBaseIds: [],
  knowledgeTopK: null,
  knowledgeMinScore: null,
  toolIds: [],
  skillIds: [],
  mcpServerKeys: [],
  voiceIds: [],
  welcomeMessage: '',
  suggestedPrompts: [],
  debugMode: false,
  jsonMode: false,
  executionRoute: 'host',
  allowedRoleCodes: [],
  advanced: {
    webSearch: false,
    vectorMemory: true,
    longTermMemory: false,
    showSuggestedPrompts: true,
    maxTokens: 4096,
  },
};

test('parses a local expert package manifest, instructions and every agent attribute', async () => {
  const manifest = {
    schemaVersion: 'sdkwork.expert-package.v1',
    version: '2.3.0',
    name: '合同审查专家',
    description: '审查合同风险',
    emoji: '⚖️',
    division: 'expert-legal',
    model: 'deepseek-v4',
    temperature: 0.3,
    memory: { enabled: true, spaceId: 'space-contract' },
    knowledgeBaseIds: ['kb.contract', { id: 'kb.law' }],
    knowledgeTopK: 8,
    knowledgeMinScore: 0.4,
    tools: ['tool.search'],
    skills: ['skill.review'],
    mcpServers: ['legal-mcp'],
    voiceIds: ['voice.pro'],
    welcomeMessage: '请上传合同',
    suggestedPrompts: ['审查保密条款'],
    debugMode: true,
    jsonMode: true,
    executionRoute: 'host',
    allowedRoleCodes: ['org_admin'],
    advanced: {
      webSearch: true,
      vectorMemory: false,
      longTermMemory: true,
      showSuggestedPrompts: false,
      maxTokens: 8192,
    },
    instructionsFile: 'PROMPT.md',
  };
  const file = buildZip({
    'openclaw/manifest.json': JSON.stringify(manifest),
    'openclaw/PROMPT.md': '你是合同审查专家。',
    'openclaw/readme.txt': 'unused',
  });
  const parsed = await parseEnterpriseExpertPackage(file, 'openclaw/manifest.json');
  assert.equal(parsed.format, 'sdkwork.expert-package.v1');
  assert.equal(parsed.version, '2.3.0');
  assert.equal(parsed.entrypoint, 'openclaw/manifest.json');
  assert.equal(parsed.entrypointFound, true);
  assert.equal(parsed.instructionsFile, 'openclaw/PROMPT.md');
  assert.equal(parsed.attributes.systemPrompt, '你是合同审查专家。');
  assert.equal(parsed.attributes.divisionCode, 'legal');
  assert.equal(parsed.attributes.model, 'deepseek-v4');
  assert.equal(parsed.attributes.memoryEnabled, true);
  assert.equal(parsed.attributes.memorySpaceId, 'space-contract');
  assert.deepEqual(parsed.attributes.knowledgeBaseIds, ['kb.contract', 'kb.law']);
  assert.deepEqual(parsed.attributes.voiceIds, ['voice.pro']);
  assert.deepEqual(parsed.attributes.mcpServerKeys, ['legal-mcp']);
  assert.equal(parsed.attributes.advanced?.webSearch, true);
  assert.equal(parsed.attributes.advanced?.vectorMemory, false);
  assert.equal(parsed.attributes.advanced?.longTermMemory, true);
  assert.equal(parsed.attributes.advanced?.maxTokens, 8192);
});

test('inflates deflated entries and finds a wrapped archive entrypoint', async () => {
  const file = buildZip({
    'expert-package/openclaw/manifest.json': JSON.stringify({ version: '1.4.0', prompt: 'Use wrapped entrypoint.' }),
  }, { compress: true });
  const parsed = await parseEnterpriseExpertPackage(file, 'openclaw/manifest.json');
  assert.equal(parsed.entrypoint, 'expert-package/openclaw/manifest.json');
  assert.equal(parsed.version, '1.4.0');
  assert.equal(parsed.attributes.systemPrompt, 'Use wrapped entrypoint.');
});

test('reads markdown instructions when the manifest only declares the version', async () => {
  const file = buildZip({
    'manifest.json': JSON.stringify({ version: '1.0.1' }),
    'INSTRUCTIONS.md': 'Always answer in concise bullet points.',
  });
  const parsed = await parseEnterpriseExpertPackage(file, 'manifest.json');
  assert.equal(parsed.instructionsFile, 'INSTRUCTIONS.md');
  assert.equal(parsed.attributes.systemPrompt, 'Always answer in concise bullet points.');
});

test('merges parsed attributes into the editor config and clamps bounded fields', async () => {
  const file = buildZip({
    'manifest.json': JSON.stringify({
      version: '3.0.0',
      temperature: 9,
      model: 'new-model',
      knowledgeTopK: 99,
      knowledgeMinScore: -1,
      advanced: { maxTokens: 999999 },
      knowledgeBaseIds: ['kb.one'],
      voiceIds: ['voice.one'],
    }),
  });
  const parsed = await parseEnterpriseExpertPackage(file, 'manifest.json');
  const merged = mergeEnterpriseExpertPackageIntoConfig(baseConfig, parsed);
  assert.equal(merged.model, 'new-model');
  assert.equal(merged.temperature, 2);
  assert.equal(merged.knowledgeTopK, 32);
  assert.equal(merged.knowledgeMinScore, 0);
  assert.equal(merged.advanced.maxTokens, 32768);
  assert.deepEqual(merged.knowledgeBaseIds, ['kb.one']);
  assert.deepEqual(merged.voiceIds, ['voice.one']);
  assert.equal(merged.divisionCode, 'design');
});

test('rejects invalid archives and path traversal entries', async () => {
  await assert.rejects(
    () => parseEnterpriseExpertPackage(new Blob(['not-a-zip'], { type: 'application/zip' }), 'manifest.json'),
    (error) => error instanceof EnterpriseExpertPackageValidationError,
  );
  await assert.rejects(
    () => parseEnterpriseExpertPackage(buildZip({ '../escape.txt': 'x', 'manifest.json': '{}' }), 'manifest.json'),
    (error) => error instanceof EnterpriseExpertPackageValidationError,
  );
});

test('compares semantic package versions', () => {
  assert.ok(compareEnterpriseExpertPackageVersions('1.2.0', '1.1.9') > 0);
  assert.ok(compareEnterpriseExpertPackageVersions('1.2.0', '1.2.0') === 0);
  assert.ok(compareEnterpriseExpertPackageVersions('2.0.0-beta.1', '2.0.0') < 0);
});

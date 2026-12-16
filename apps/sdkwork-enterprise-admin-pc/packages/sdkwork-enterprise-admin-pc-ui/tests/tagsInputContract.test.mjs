import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const component = readFileSync(new URL('../src/TagsInput.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/tagsInput.css', import.meta.url), 'utf8');
const index = readFileSync(new URL('../src/index.ts', import.meta.url), 'utf8');

test('TagsInput is the exported per-tag row field with Enter-create and ×-remove behavior', () => {
  assert.match(index, /export \{ TagsInput \} from '\.\/TagsInput\.tsx';/u);
  assert.match(index, /export type \{ TagsInputProps \} from '\.\/TagsInput\.tsx';/u);
  assert.match(component, /event\.key === 'Enter'/u);
  assert.match(component, /event\.key === 'Backspace'/u);
  assert.match(component, /ea-tags-remove/u);
  assert.match(component, /isComposing/u);
  assert.match(styles, /\.ea-tags-remove/u);
  assert.match(styles, /\.ea-tags-row/u);
});

test('TagsInput source carries no transport, persistence, or hard-coded locale copy', () => {
  for (const source of [component, styles]) {
    assert.doesNotMatch(source, /fetch\(|XMLHttpRequest|axios|localStorage|sessionStorage|indexedDB/u);
    assert.doesNotMatch(source, /[\p{Script=Han}]/u);
  }
});

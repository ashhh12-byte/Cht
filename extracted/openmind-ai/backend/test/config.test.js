import test from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, publicConfig, validateMessages } from '../src/config.js';

test('reads safe defaults and exposes no secrets', () => {
  const c = readConfig({}); assert.equal(c.provider, 'ollama'); assert.equal(c.model, 'qwen2.5:7b');
  assert.equal('apiKey' in publicConfig(c), false);
});
test('rejects unknown providers', () => assert.throws(() => readConfig({ AI_PROVIDER: 'fake' })));
test('validates and normalizes conversation messages', () => {
  const m = validateMessages([{ role: 'user', content: 'hello' }]); assert.deepEqual(m, [{ role: 'user', content: 'hello' }]);
});
test('rejects malformed and oversized conversations', () => {
  assert.throws(() => validateMessages([]));
  assert.throws(() => validateMessages([{ role: 'tool', content: 'x' }]));
  assert.throws(() => validateMessages([{ role: 'user', content: 'x'.repeat(30001) }]));
});

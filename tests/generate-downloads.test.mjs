import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { evidenceFor, upstreamFrom, UPSTREAM } from '../scripts/generate-downloads.mjs';

const urls = links => links.map(link => link.url);
const VENDOR_RECORD = new URL('../data/vendor/real-api-pricing-5262576/research-files.json', import.meta.url);
const upstream = upstreamFrom(JSON.parse(fs.readFileSync(VENDOR_RECORD, 'utf8')));

test('scheme-less documentation citations become https links', () => {
  assert.deepEqual(urls(evidenceFor('platform.claude.com/docs/en/about-claude/pricing', [])),
    ['https://platform.claude.com/docs/en/about-claude/pricing']);
  assert.deepEqual(urls(evidenceFor('api-docs.deepseek.com', [])),
    ['https://api-docs.deepseek.com']);
  assert.deepEqual(urls(evidenceFor('官方：Ultra $100 = 5× Pro token worth（antigravity.google/blog 2026-05-19）', [])),
    ['https://antigravity.google/blog']);
});

test('a schemed URL is not duplicated by the scheme-less pass', () => {
  assert.deepEqual(urls(evidenceFor('https://docs.x.ai；see docs.x.ai.', [])),
    ['https://docs.x.ai']);
  assert.deepEqual(urls(evidenceFor('https://platform.claude.com/docs/en/about-claude/pricing', [])),
    ['https://platform.claude.com/docs/en/about-claude/pricing']);
});

test('trailing sentence punctuation is not part of a scheme-less host', () => {
  assert.deepEqual(urls(evidenceFor('See docs.x.ai. Then docs.factory.ai/docs/models;', [])),
    ['https://docs.x.ai', 'https://docs.factory.ai/docs/models']);
});

test('version identifiers and research filenames are not mistyped as domains', () => {
  assert.deepEqual(evidenceFor('cached 0.014/in 0.44/out 1.32；qwen3.8-max and gpt-6.1-sol; audit-round4-2026-09-05.json', []), []);
});

test('a public suffix followed by another label is not truncated to a wrong host', () => {
  assert.deepEqual(evidenceFor('see acme.co.uk for details', []), []);
});

test('a bare host is not repeated when a deeper page on that host is already linked', () => {
  assert.deepEqual(urls(evidenceFor('https://api-docs.deepseek.com/quick_start/pricing/; api-docs.deepseek.com', [])),
    ['https://api-docs.deepseek.com/quick_start/pricing/']);
});

test('research-file references still resolve against the pinned upstream revision', () => {
  const [link] = evidenceFor('see chatgpt-quotas-round5', ['chatgpt-quotas-round5.json']);
  assert.equal(link.label, 'data/research/chatgpt-quotas-round5.json');
  assert.equal(link.url, `${upstream.repo}/blob/${upstream.commit}/data/research/chatgpt-quotas-round5.json`);
  assert.match(upstream.commit, /^[0-9a-f]{40}$/,'the vendored record pins a 40-hex revision');
});

test('the pack cites the upstream revision recorded in the vendored snapshot', () => {
  // The generated pack is byte-pinned by the release receipt, so its upstream
  // links keep the owner and revision the vendored record states. The runtime
  // owner is canonical (Fei2411); GitHub redirects the retired path.
  assert.deepEqual(UPSTREAM, upstream);
});

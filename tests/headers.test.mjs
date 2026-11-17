// Security-header contract (scripts/lib/headers.mjs, vercel.json): the deploy
// config, the production verifier and the header assertions must agree. The
// bootstrap hash is pinned to index.html, so editing the inline theme script
// without updating the CSP fails preflight instead of shipping a stale policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bootstrapHash, contentSecurityPolicy, executableInlineScripts, expectedHeaders, headerFailures, scriptHash } from '../scripts/lib/headers.mjs';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const BOOTSTRAP_HASH = 'sha256-eFyimH6vHjdDPeDuyKdsuMq/JrEDWIbp3+sheyCgJbg=';
const CSP = [
  "default-src 'none'",
  `script-src 'self' '${BOOTSTRAP_HASH}'`,
  "style-src 'self' 'unsafe-inline'",
  "connect-src 'self' https://api.github.com https://raw.githubusercontent.com",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "worker-src 'self'",
  // The page links /manifest.webmanifest; without an explicit manifest-src the
  // fetch falls back to default-src 'none' and the browser blocks it (two
  // report-only violations landed in the 2026-10-23 production capture).
  "manifest-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

function vercelRootHeaders() {
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const rootBlock = config.headers.find(block => block.source === '/(.*)');
  assert.ok(rootBlock, 'vercel.json must keep the catch-all header block');
  return Object.fromEntries(rootBlock.headers.map(header => [header.key.toLowerCase(), header.value]));
}

function headersWith(name, value) {
  const headers = new Headers(vercelRootHeaders());
  if (value === null) headers.delete(name);
  else headers.set(name, value);
  return headers;
}

test('bootstrapHash hashes only the executable inline script, not the JSON-LD data block', () => {
  const scripts = executableInlineScripts(html);
  assert.equal(scripts.length, 1);
  assert.ok(scripts[0].startsWith('try{'), 'the theme bootstrap must be the only executable inline script');
  assert.ok(!scripts[0].includes('@context'), 'JSON-LD is a data block and must not be hashed');
  assert.equal(scriptHash(scripts[0]), BOOTSTRAP_HASH);
  assert.equal(bootstrapHash(html), BOOTSTRAP_HASH);
});

test('the Report-Only policy carries exactly the approved directives', () => {
  assert.equal(contentSecurityPolicy(BOOTSTRAP_HASH), CSP);
  assert.deepEqual(expectedHeaders(BOOTSTRAP_HASH), {
    'content-security-policy-report-only': CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'strict-transport-security': 'max-age=63072000; includeSubDomains',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  });
});

test('headerFailures accepts the full shipped header set', () => {
  assert.deepEqual(headerFailures(new Headers(expectedHeaders(BOOTSTRAP_HASH)), expectedHeaders(BOOTSTRAP_HASH)), []);
});

test('headerFailures names every missing header', () => {
  const expected = expectedHeaders(BOOTSTRAP_HASH);
  for (const name of Object.keys(expected)) {
    assert.deepEqual(headerFailures(headersWith(name, null), expected), [`missing ${name}`]);
  }
});

test('headerFailures rejects a weakened or stale value', () => {
  const expected = expectedHeaders(BOOTSTRAP_HASH);
  assert.deepEqual(headerFailures(headersWith('x-frame-options', 'SAMEORIGIN'), expected), [
    'x-frame-options differs: expected "DENY", got "SAMEORIGIN"',
  ]);
  assert.deepEqual(headerFailures(headersWith('permissions-policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()'), expected), [
    'permissions-policy differs: expected "camera=(), microphone=(), geolocation=()", got "camera=(), microphone=(), geolocation=(), interest-cohort=()"',
  ]);
});

test('headerFailures rejects a stale bootstrap hash', () => {
  const staleHash = 'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=';
  const failures = headerFailures(headersWith('content-security-policy-report-only', contentSecurityPolicy(staleHash)), expectedHeaders(BOOTSTRAP_HASH));
  assert.equal(failures.length, 1);
  assert.match(failures[0], /^content-security-policy-report-only differs:/);
});

test('headerFailures rejects an enforcing CSP (Report-Only is the approved state)', () => {
  const expected = expectedHeaders(BOOTSTRAP_HASH);
  const headers = new Headers(expected);
  headers.set('content-security-policy', CSP);
  assert.deepEqual(headerFailures(headers, expected), [
    'enforcing Content-Security-Policy is present; ADR-0006 keeps CSP Report-Only until a superseding decision',
  ]);
});

test('vercel.json ships the expected header set and drops interest-cohort', () => {
  const shipped = vercelRootHeaders();
  assert.deepEqual(shipped, expectedHeaders(BOOTSTRAP_HASH));
  assert.equal(Object.hasOwn(shipped, 'content-security-policy'), false, 'no enforcing CSP may ship before a superseding ADR');
  assert.ok(!JSON.stringify(shipped).includes('interest-cohort'), 'interest-cohort is obsolete and must not ship');
});

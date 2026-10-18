// The committed pre-push hook is a gate, not documentation: it must exist, be
// executable and actually invoke preflight. Installing it is a per-clone
// choice (`npm run hooks`), so the repository proves the script is runnable
// even when the local Git config has not enabled it yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const hook = path.join(root, '.githooks', 'pre-push');

test('pre-push hook exists, is executable and runs preflight', () => {
  assert.ok(fs.existsSync(hook), 'missing .githooks/pre-push');
  assert.ok(fs.statSync(hook).mode & 0o111, '.githooks/pre-push must be executable');
  const text = fs.readFileSync(hook, 'utf8');
  assert.match(text, /npm run preflight/);
  assert.match(text, /SKIP_PREFLIGHT/);
});

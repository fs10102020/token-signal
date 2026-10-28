// Owner-slug guard. The upstream owner was renamed FeiZhuLulu -> Fei2411 and
// GitHub redirects the retired path, so both spellings resolve; the canonical
// one is Fei2411 and every URL this repo *builds* must use it. The retired
// spelling now survives only in git history: a pricing re-vendor re-copied the
// records and regenerated the pack under the canonical owner.
//
// A live code path that still builds a legacy URL is a regression: the site
// would keep pointing readers at a redirect instead of the canonical repo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOURCE_REPO } from '../model.js';

const root = path.dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
const CANONICAL_OWNER = 'Fei2411';
const RETIRED_OWNER = 'FeiZhuLulu';
const LEGACY_URL = new RegExp(`github\\.com/${RETIRED_OWNER}/`, 'g');

// Every file that runs in the browser or the CLI and can therefore build a
// user-facing upstream URL. The vendored records and the generated pack are
// deliberately excluded: they are frozen snapshots, not code paths.
const LIVE_SOURCES = [
  'model.js', 'app.js', 'app-core.js', 'chart.js', 'views.js', 'providers.js',
  'i18n.js', 'index.html', 'sw.js', 'cli/token-signal.mjs',
  'scripts/generate-downloads.mjs', 'scripts/update-pricing.mjs',
  'scripts/build-board-configs.mjs', 'scripts/check-browser.mjs',
  'scripts/check-evidence.mjs', 'scripts/check-redesign.mjs',
];

test('the runtime upstream owner is the canonical one', () => {
  assert.equal(SOURCE_REPO, `https://github.com/${CANONICAL_OWNER}/real-api-pricing`);
  assert.ok(!SOURCE_REPO.includes(RETIRED_OWNER),'SOURCE_REPO must not cite the retired owner');
});

test('no live code path builds a URL under the retired owner', () => {
  for (const file of LIVE_SOURCES) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    const hits = source.match(LEGACY_URL) || [];
    assert.deepEqual(hits, [], `${file} still builds a ${RETIRED_OWNER} URL: ${hits.length} hit(s)`);
  }
});

test('the retired owner appears in live sources only as a named explanation', () => {
  // A comment may name the retired owner to explain the redirect; a URL may
  // not. This keeps the explanation without letting it back into a link.
  for (const file of LIVE_SOURCES) {
    const source = fs.readFileSync(path.join(root, file), 'utf8');
    for (const line of source.split('\n')) {
      if (!line.includes(RETIRED_OWNER)) continue;
      const isComment = /^\s*(\/\/|\*|\/\*)/.test(line);
      assert.ok(isComment, `${file} names ${RETIRED_OWNER} outside a comment: ${line.trim()}`);
    }
  }
});

test('the vendored record and the generated pack cite the same canonical revision', () => {
  // A pricing revision re-vendors both records from the new pinned commit and
  // regenerates the pack, so the pack, the vendor record and the adopted
  // snapshot must name one owner and one revision. The retired spelling is no
  // longer referenced by any shipped artifact; it survives only in git history.
  const record = JSON.parse(fs.readFileSync(path.join(root, 'data/vendor/real-api-pricing-63e8bee/research-files.json'), 'utf8'));
  const meta = JSON.parse(fs.readFileSync(path.join(root, 'data/meta.json'), 'utf8'));
  assert.equal(record.repo, SOURCE_REPO);
  assert.equal(record.commit, meta.commit, 'the vendored records must be pinned to the adopted pricing revision');
  const pack = JSON.parse(fs.readFileSync(path.join(root, 'data/downloads/adopted.json'), 'utf8'));
  assert.equal(pack.upstream.commit, record.commit);
  assert.equal(pack.upstream.repo, record.repo);
  assert.equal(pack.pricingCommit, meta.commit);
  const owners = new Set([...JSON.stringify(pack).matchAll(/github\.com\/([^/"]+)\/real-api-pricing/g)].map(match => match[1]));
  assert.deepEqual([...owners], [CANONICAL_OWNER], 'every pack link cites the canonical owner');
});

// The release gate's worktree classifier: untracked-only is allowed (this repo
// carries plan inputs and local evidence by design), tracked modifications are
// refused unless --allow-dirty is passed deliberately.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyWorktreeStatus } from '../scripts/lib/worktree.mjs';

test('an empty status is clean on both lists', () => {
  assert.deepEqual(classifyWorktreeStatus(''), { tracked: [], untracked: [] });
  assert.deepEqual(classifyWorktreeStatus('  \n'), { tracked: [], untracked: [] });
  assert.deepEqual(classifyWorktreeStatus(null), { tracked: [], untracked: [] });
});

test('untracked files are reported separately from tracked changes', () => {
  const status = ['?? FINAL_plan.md', '?? review/rea-2026-10-23/reports/p0-m.md'].join('\n');
  assert.deepEqual(classifyWorktreeStatus(status), {
    tracked: [],
    untracked: ['FINAL_plan.md', 'review/rea-2026-10-23/reports/p0-m.md'],
  });
});

test('modified, staged, deleted and renamed tracked entries are tracked changes', () => {
  const status = [
    ' M app.js',
    'M  model.js',
    'MM styles.css',
    ' D sw.js',
    'A  scripts/lib/worktree.mjs',
    'R  old.js -> new.js',
  ].join('\n');
  const { tracked, untracked } = classifyWorktreeStatus(status);
  assert.deepEqual(untracked, []);
  assert.deepEqual(tracked, ['app.js', 'model.js', 'styles.css', 'sw.js', 'scripts/lib/worktree.mjs', 'old.js -> new.js']);
});

test('a mixed tree keeps the two lists apart', () => {
  const { tracked, untracked } = classifyWorktreeStatus(' M app.js\n?? notes.md\n');
  assert.deepEqual(tracked, ['app.js']);
  assert.deepEqual(untracked, ['notes.md']);
});

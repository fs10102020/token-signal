// Print stylesheet contract: a dark theme must not leak into paper output, and
// paper width (under the 760px phone breakpoint) must not collapse the ranking
// into cards. The computed-style and page.pdf() proof lives in
// scripts/check-browser.mjs; this fast guard keeps the rules from disappearing.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
const printStart = css.indexOf('@media print');
const print = css.slice(printStart);

test('print stylesheet declares top-level @page margins before the print block', () => {
  const page = css.match(/@page\s*\{([^}]*)\}/);
  assert.ok(page, 'styles.css has no @page rule');
  assert.ok(css.indexOf('@page') < printStart, '@page must stay outside @media print');
  assert.match(page[1], /margin:\s*[^;]*\d+mm/);
});

test('print block resets theme tokens to ink-safe paper values', () => {
  assert.ok(printStart > 0, 'styles.css has no @media print block');
  assert.match(print, /color-scheme:\s*light\s*!important/);
  assert.match(print, /-webkit-print-color-adjust:\s*exact\s*!important/);
  assert.match(print, /print-color-adjust:\s*exact\s*!important/);
  for (const token of ['--ground', '--surface', '--surface-2', '--rule', '--ink', '--ink-muted', '--ok', '--warn', '--bad', '--tint']) {
    assert.match(
      print,
      new RegExp(`${token}:\\s*#[0-9a-f]{3,6}\\s*!important`, 'i'),
      `${token} must be pinned to a light-paper value in print`,
    );
  }
});

test('print block restores table semantics and drops interactive chrome', () => {
  assert.match(print, /\.ranking-table\s*\{[^}]*display:\s*table\s*!important/);
  assert.match(print, /\.ranking-table thead\s*\{[^}]*display:\s*table-header-group\s*!important/);
  assert.match(print, /\.ranking-table tbody\s*\{[^}]*display:\s*table-row-group\s*!important/);
  assert.match(print, /\.ranking-table tr\s*\{[^}]*display:\s*table-row\s*!important/);
  assert.match(print, /\.ranking-table td::before[^{]*\{[^}]*content:\s*none\s*!important/);
  assert.match(print, /\.explorer-layout\s*\{[^}]*grid-template-columns:\s*1fr/);
  assert.match(print, /\.toolbar[^{]*\{[^}]*display:\s*none\s*!important/);
  assert.match(print, /\.filters[^{]*\{[^}]*display:\s*none\s*!important/);
  assert.match(print, /\.stats-shell[^{]*\{[^}]*display:\s*none\s*!important/);
});

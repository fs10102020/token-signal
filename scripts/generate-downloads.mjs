// Generate the pinned downloads pack from the frozen pricing bundle.
//
// Reads only data/points.json, data/meta.json, data/board-configurations.json
// and the vendored upstream records under data/vendor/ (never a live fetch);
// writes data/downloads/{points,benchmark-points,benchmark-configurations}.csv
// plus data/downloads/adopted.json. The bundle itself is never modified, so a
// regeneration is a pure, deterministic function of the bundle plus the
// vendored translation records.
//
// Usage:
//   node scripts/generate-downloads.mjs           write the pack
//   node scripts/generate-downloads.mjs --check   exit 1 when the pack is stale
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/qa.mjs';
import { BOARD_BENCHMARKS, csvCell } from '../model.js';

export const DOWNLOAD_FILES = [
  'data/downloads/points.csv',
  'data/downloads/benchmark-points.csv',
  'data/downloads/benchmark-configurations.csv',
  'data/downloads/adopted.json',
];

const VENDOR_DIR = 'data/vendor/real-api-pricing-e525d84';
const VENDOR_RECORD = `${VENDOR_DIR}/research-files.json`;

// The upstream repo and revision the vendored records were copied from. Both
// come from the vendored record itself instead of a second literal here, so
// the links this generator emits and the records they cite cannot drift
// apart. The record states the owner as upstream published it at that
// revision; GitHub redirects the renamed owner, so both spellings resolve.
export function upstreamFrom(record) {
  return { repo: record.repo, commit: record.commit };
}

function readUpstream(root) {
  return upstreamFrom(JSON.parse(fs.readFileSync(path.join(root, VENDOR_RECORD), 'utf8')));
}

export const UPSTREAM = readUpstream(repoRoot());
// The pinned upstream adoption record, on the canonical owner. Every bundle
// row is one line of this file at this revision, so it is the honest fallback
// for a row whose own notes name no vendor page: the record it was adopted
// from, not a guessed per-vendor URL.
const CANONICAL_UPSTREAM_REPO = 'https://github.com/Fei2411/real-api-pricing';
export const UPSTREAM_ADOPTED_CSV = `${CANONICAL_UPSTREAM_REPO}/blob/${UPSTREAM.commit}/data/adopted.csv`;
const CJK = /[\u3400-\u9fff]/;
const URL_RE = /https?:\/\/[^\s<>"'\u3000-\u9fff\uff00-\uffef]+/g;
// Upstream notes often cite a documentation site without a scheme
// ("docs.x.ai", "platform.claude.com/docs/en/about-claude/pricing"). Link
// those too, but only when the host ends in a known public suffix and the
// token is not the tail of a schemed URL or a version identifier.
const DOMAIN_RE = /(?<![\w./-])((?:[a-z0-9-]+\.)+(?:com|ai|io|org|net|dev|app|google|co|cn)(?![\w-]|\.[a-z0-9])(?:\/[^\s<>"'\u3000-\u9fff\uff00-\uffef]*)?)/gi;
const TRAILING_PUNCT = /[;,。；]+$/;
const DOMAIN_TRAILING_PUNCT = /[.,;:!?。；，]+$/;

// Upstream's English pass: strings without CJK already read as English (with
// fullwidth punctuation normalized); strings with CJK must have a translation
// or the pack would silently ship Chinese into the English edition.
function translationLookup(entries, label) {
  const map = new Map(entries.map(entry => [entry.zh, entry.en]));
  return zh => {
    if (zh == null || zh === '') return zh;
    if (!CJK.test(zh)) return zh.replaceAll('；', '; ').replaceAll('，', ', ').replaceAll('（', '(').replaceAll('）', ')');
    const en = map.get(zh);
    if (!en) throw new Error(`No English translation in ${label} for: ${zh.slice(0, 80)}`);
    return en;
  };
}

// CSV mirroring the repository's own export hardening (BOM for spreadsheets,
// quoted cells, the shared model.js formula-injection guard with plain-number
// exemption) and upstream's derived CSV conventions for booleans (true/false)
// and empty unset values. Records use LF endings to match the repository's
// .gitattributes normalization, so a fresh checkout stays byte-identical to a
// fresh generation.
export function toCSV(rows) {
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\n') + '\n';
}

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

// Evidence: external URLs from the note text plus references to upstream's
// archived research records, linked to the pinned revision. Scheme-less
// documentation citations are promoted to https:// links.
export function evidenceFor(text, researchFiles, upstream = UPSTREAM) {
  const found = [];
  for (const url of text.match(URL_RE) || []) {
    const clean = url.replace(TRAILING_PUNCT, '');
    if (!found.some(item => item.url === clean)) found.push({ label: clean, url: clean });
  }
  for (const match of text.match(DOMAIN_RE) || []) {
    const host = match.replace(DOMAIN_TRAILING_PUNCT, '');
    const url = `https://${host}`;
    if (found.some(item => item.url === url)) continue;
    // A bare host adds nothing when a deeper page on the same host is already
    // linked (e.g. "api-docs.deepseek.com" beside .../quick_start/pricing/).
    const bare = !host.replace(/\/$/, '').includes('/');
    if (bare && found.some(item => {
      try { return new URL(item.url).hostname === new URL(url).hostname; } catch { return false; }
    })) continue;
    found.push({ label: url, url });
  }
  const fileHits = [];
  for (const name of researchFiles) {
    const stem = name.replace(/\.json$/, '');
    const re = new RegExp(`(?<![0-9A-Za-z-])${escapeRe(stem)}(?:\\.json)?(?![0-9A-Za-z-])`);
    const index = text.search(re);
    if (index >= 0) fileHits.push({ index, label: `data/research/${name}`, url: `${upstream.repo}/blob/${upstream.commit}/data/research/${name}` });
  }
  fileHits.sort((a, b) => a.index - b.index || a.label.localeCompare(b.label));
  for (const hit of fileHits) if (!found.some(item => item.url === hit.url)) found.push({ label: hit.label, url: hit.url });
  return found;
}

// Evidence for one adopted row. A row whose source and decision note name a
// vendor page, a documentation site or an upstream research record keeps
// exactly those links: they are the more specific provenance and are never
// replaced. A row that names none still has one upstream record - the line it
// was adopted from in the pinned adoption table - so the fold shows that
// record instead of nothing. No per-vendor URL is ever guessed for it.
export function evidenceForRow(text, researchFiles) {
  const found = evidenceFor(text, researchFiles);
  if (found.length) return found;
  return [{ label: 'data/adopted.csv', url: UPSTREAM_ADOPTED_CSV }];
}

export function buildDownloads(root = repoRoot()) {
  const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
  const points = read('data/points.json');
  const meta = read('data/meta.json');
  const configurations = read('data/board-configurations.json');
  const i18n = read(`${VENDOR_DIR}/adopted.en.json`);
  const research = read(VENDOR_RECORD);
  const upstream = upstreamFrom(research);
  const enOf = translationLookup(i18n.entries, `${VENDOR_DIR}/adopted.en.json`);

  const boards = Object.entries(BOARD_BENCHMARKS);
  const bool = v => v === true ? 'true' : v === false ? 'false' : '';

  // 1. points.csv — one row per pricing point, bundle-faithful raw values.
  const pointHeaders = ['id', 'plan', 'plan_en', 'plan_gen', 'billing', 'model', 'model_display', 'vendor', 'label', 'workload', 'price_usd', 'monthly_yi', 'real_usd_per_mtok', 'list_price', 'list_blended_usd_per_mtok', 'confidence', 'tier', 'unmetered', 'promo_until', 'source', 'note', 'data_date', 'data_date_kind', 'data_date_from'];
  const pointRows = points.points.map(p => pointHeaders.map(key => {
    const value = p[key];
    if (key === 'list_price') return value == null ? '' : JSON.stringify(value);
    if (key === 'unmetered') return bool(value);
    return value == null ? '' : value;
  }));

  // 2. benchmark-points.csv — every reviewed mapping reference, one row per
  // (point, board), in upstream's derived column order.
  const mappingHeaders = ['point_id', 'board', 'configuration_id', 'variant', 'score', 'score_is_estimated', 'score_is_self_reported', 'agent_harness', 'reasoning_effort', 'service_mode', 'score_low', 'score_high', 'mean_cost_usd_per_task', 'median_cost_usd_per_task', 'source', 'mapping_kind', 'mapping_confidence', 'mapping_note', 'quota_effort_matched'];
  const mappingRows = [];
  for (const p of points.points) {
    for (const [, cfg] of boards) {
      const b = cfg.board;
      if (!p[`${b}__mapping_kind`]) continue;
      mappingRows.push([
        p.id, b, p[`${b}__configuration_id`], p[`${b}__variant`], p[`${b}__score`],
        bool(p[`${b}__score_is_estimated`]), bool(p[`${b}__score_is_self_reported`]),
        p[`${b}__agent_harness`], p[`${b}__reasoning_effort`], p[`${b}__service_mode`],
        p[`${b}__score_low`], p[`${b}__score_high`], p[`${b}__mean_cost_usd_per_task`],
        p[`${b}__median_cost_usd_per_task`], p[`${b}__source`], p[`${b}__mapping_kind`],
        p[`${b}__mapping_confidence`], p[`${b}__mapping_note`], p[`${b}__quota_effort_matched`],
      ]);
    }
  }

  // 3. benchmark-configurations.csv — every scored configuration row.
  const configHeaders = ['configuration_id', 'board', 'model', 'variant', 'score_is_estimated', 'score_is_self_reported', 'agent_harness', 'reasoning_effort', 'service_mode', 'score', 'score_low', 'score_high', 'mean_cost_usd_per_task', 'median_cost_usd_per_task', 'source', 'checked_at', 'archive'];
  const configRows = [];
  for (const [, cfg] of boards) {
    const table = configurations.boards?.[cfg.board];
    if (!table) throw new Error(`board-configurations.json is missing the ${cfg.board} board`);
    for (const model of Object.keys(table).sort()) {
      for (const c of table[model]) {
        configRows.push([c.configuration_id, cfg.board, model, c.variant, bool(c.estimated), bool(c.self_reported), c.agent_harness, c.reasoning_effort, c.service_mode, c.score, c.score_low, c.score_high, c.mean_cost_usd_per_task, c.median_cost_usd_per_task, c.source, c.checked_at, c.archive]);
      }
    }
  }
  configRows.sort((a, b) => a[0].localeCompare(b[0]));

  // 4. adopted.json — per-point adoption records with English decision notes
  // and evidence links. Doubles as the detail modal's evidence bundle.
  const entries = {};
  let evidenceLinks = 0;
  for (const p of points.points) {
    const text = `${p.source || ''} ${p.note || ''}`;
    const evidence = evidenceForRow(text, research.files);
    evidenceLinks += evidence.length;
    entries[p.id] = {
      plan_id: String(p.id).split('::')[0],
      model: p.model,
      plan: p.plan,
      source: p.source || '',
      source_en: enOf(p.source || ''),
      decision_note: p.note || '',
      decision_note_en: enOf(p.note || ''),
      promo_until: p.promo_until || null,
      unmetered: p.unmetered === true,
      evidence,
    };
  }
  const adopted = {
    generatedAt: points.generatedAt,
    pricingCommit: meta.commit,
    upstream,
    counts: {
      points: points.points.length,
      benchmarkPoints: mappingRows.length,
      configurations: configRows.length,
      evidenceLinks,
    },
    entries,
  };

  return {
    files: new Map([
      ['data/downloads/points.csv', toCSV([pointHeaders, ...pointRows])],
      ['data/downloads/benchmark-points.csv', toCSV([mappingHeaders, ...mappingRows])],
      ['data/downloads/benchmark-configurations.csv', toCSV([configHeaders, ...configRows])],
      ['data/downloads/adopted.json', JSON.stringify(adopted) + '\n'],
    ]),
    stats: { points: points.points.length, benchmarkPoints: mappingRows.length, configurations: configRows.length, evidenceLinks },
  };
}

export function writeDownloads(root = repoRoot()) {
  const { files, stats } = buildDownloads(root);
  fs.mkdirSync(path.join(root, 'data/downloads'), { recursive: true });
  for (const [file, content] of files) fs.writeFileSync(path.join(root, file), content);
  return { files: [...files.keys()], stats };
}

export function checkDownloads(root = repoRoot()) {
  const { files, stats } = buildDownloads(root);
  const stale = [];
  for (const [file, content] of files) {
    const target = path.join(root, file);
    let disk = null;
    try { disk = fs.readFileSync(target, 'utf8'); } catch {}
    if (disk !== content) stale.push(file);
  }
  return { stale, stats };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  const root = repoRoot();
  if (process.argv.includes('--check')) {
    const { stale, stats } = checkDownloads(root);
    const summary = `${stats.points} points, ${stats.benchmarkPoints} mappings, ${stats.configurations} configurations, ${stats.evidenceLinks} evidence links`;
    if (stale.length) {
      console.error(`downloads pack is stale (${summary}):\n  ${stale.join('\n  ')}\nRun: node scripts/generate-downloads.mjs`);
      process.exit(1);
    }
    console.log(`downloads pack is current (${summary})`);
  } else {
    const { files, stats } = writeDownloads(root);
    console.log(`downloads pack written: ${stats.points} points, ${stats.benchmarkPoints} mappings, ${stats.configurations} configurations, ${stats.evidenceLinks} evidence links`);
    for (const file of files) console.log(`  ${file} ${fs.statSync(path.join(root, file)).size} bytes`);
  }
}

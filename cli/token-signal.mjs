#!/usr/bin/env node
// Thin offline CLI over the bundled dataset in data/ — price, allowance,
// query, list, show and compare with table/JSON/CSV output.
// Read-only import of model.js: every row set, score, cost, condition and CSV
// cell comes from the same functions the app runs, so CLI output cannot drift
// from the site. No network access, no dependencies, Node >= 20.
// Docs: docs/cli.md. Full upstream CLI: https://github.com/Fei2411/real-api-pricing
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SOURCE_REPO, defaults, BENCHMARKS, BENCHMARK_ORDER, BOARD_BENCHMARKS,
  benchmarkInfo, normalize, money, precise, tokens, normalizeBenchmark,
  selectRows, scoreOf, variantOf, sourceOf, estimatedOf, selfReportedOf,
  confidenceOf, matchOf, noteOf, conditionsFor, workloadBasis, costOf,
  allowanceOf, expandConfigurations, csvFor, csvCell, planKey,
} from '../model.js';

const VERSION = '0.1.0';
const EMPTY = '—';
const DEFAULT_DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const BOARD_ALIASES = ['current', 'v42', 'v43', 'archive', 'coding'];
const FORMATS = ['table', 'json', 'csv'];
const SORTS = ['value', 'monthly', 'intelligence', 'allowance'];
const CONFIDENCES = ['high', 'medium'];
const SCENARIOS = ['midpoint', 'peak', 'offpeak', 'all'];
const LIST_KINDS = ['models', 'plans', 'companies', 'vendors', 'boards'];
const KIND_ALIASES = { model: 'models', plan: 'plans', company: 'companies', vendor: 'vendors', provider: 'vendors', providers: 'vendors', board: 'boards' };
const LIST_CSV_KEYS = {
  models: ['model', 'display', 'company', 'points', 'subscriptions', 'metered'],
  plans: ['plan', 'label', 'provider', 'points', 'subscriptions', 'metered'],
  companies: ['company', 'points', 'subscriptions', 'metered'],
  vendors: ['vendor', 'points', 'subscriptions', 'metered'],
  boards: ['id', 'label', 'kind', 'version', 'threshold', 'date', 'scored', 'catalogueCount'],
};

const HELP = `token-signal — offline CLI over the bundled pricing dataset (model.js)

Usage: token-signal <command> [options]

Commands:
  price [options]             Rank subscriptions by effective $/MTok (cheapest first)
  allowance [options]         Rank subscriptions with a known allowance (largest first)
  query [options]             Filter the dataset (sort, frontier, configuration expansion)
  list [kind]                 List models | plans | companies | vendors | boards
  show <point-id>             Detail for one point (plan::model, or an expanded plan::model::config)
  compare <id> <id> [...]     Side-by-side comparison of two or more points
  help                        This text

Options:
  --format table|json|csv     Output format (default: table). JSON/CSV go to stdout alone.
  --board <key>               Benchmark board (default: aa-intelligence-5.0.2), e.g. board-terminal-bench-4
  --q <text>                  Free-text search over model, plan, provider and company
  --provider <name>           Provider/vendor filter (repeatable, OR)
  --company <name>            Model developer/company filter (repeatable, OR)
  --model <id>                Model id or display-name filter (repeatable, OR, case-insensitive)
  --plan <id>                 Plan id or label filter (repeatable, OR, case-insensitive)
  --min-score / --max-score   Benchmark score bounds
  --min-price / --max-price   Monthly fee bounds in USD (aliases: --min-fee / --max-fee)
  --fee-band <band>           0-30 | 30-100 | 100-300 | all  ([0,30], (30,100], (100,300] USD)
  --confidence high|medium    Allowance confidence floor (medium keeps high + medium)
  --scored                    Hide rows without a score on the selected board
  --special                   Include special offers (existing customers, future, ended, unreviewed)
  --intro                     Only introductory offers
  --scenario <name>           peak | offpeak | midpoint | all (default: midpoint)
  --frontier                  Only Pareto-frontier rows for this selection
  --api                       Append metered API references after the subscription rows
  --configuration best|all    all expands every archived board configuration per model
  --sort value|monthly|intelligence|allowance
  --usage <1-100>             Utilization percent (default: 100)
  --limit <n>                 Keep the first n rows after filtering and sorting
  --as-of <YYYY-MM-DD>        Evaluate offers at this date (default: today)
  --data <path>               points.json (or its directory) instead of the bundled data/
  -h, --help                  This text
  -V, --version               Print the CLI version

Offline by design: reads only the bundled data/ directory next to model.js.
Exit codes: 0 ok (empty results included), 1 data/runtime error, 2 usage error.
Docs: docs/cli.md · upstream rap CLI: ${SOURCE_REPO}`;

class CliError extends Error {
  constructor(message, code = 2) { super(message); this.code = code; }
}

function parseArgv(argv) {
  const flags = new Map();
  const lists = { provider: [], company: [], model: [], plan: [] };
  const positionals = [];
  const BOOLEAN = new Set(['api', 'special', 'intro', 'frontier', 'scored', 'help', 'version']);
  const VALUE = new Set(['format', 'board', 'q', 'search', 'confidence', 'configuration', 'sort', 'as-of', 'data', 'fee-band', 'scenario', 'min-score', 'max-score', 'min-price', 'max-price', 'min-fee', 'max-fee', 'usage', 'limit']);
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '-h' || token === '--help') { flags.set('help', true); continue; }
    if (token === '-V' || token === '--version') { flags.set('version', true); continue; }
    if (!token.startsWith('-') || token === '-') { positionals.push(token); continue; }
    if (!token.startsWith('--')) throw new CliError(`unknown option: ${token}`);
    const eq = token.indexOf('=');
    const name = (eq === -1 ? token.slice(2) : token.slice(2, eq)).toLowerCase();
    let value = eq === -1 ? undefined : token.slice(eq + 1);
    if (BOOLEAN.has(name)) {
      if (value !== undefined) throw new CliError(`option --${name} does not take a value`);
      flags.set(name, true);
      continue;
    }
    if (!VALUE.has(name) && !(name in lists)) throw new CliError(`unknown option: --${name}`);
    if (value === undefined) {
      const next = argv[i + 1];
      if (next === undefined || next.startsWith('--')) throw new CliError(`option --${name} requires a value`);
      value = next;
      i++;
    }
    if (name in lists) lists[name].push(value);
    else flags.set(name, value);
  }
  return { flags, lists, positionals };
}

const intFlag = (raw, name, min, max) => {
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min || n > max) throw new CliError(`--${name} must be an integer between ${min} and ${max}`);
  return n;
};
const numberFlag = (raw, name) => {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) throw new CliError(`--${name} must be a non-negative number`);
  return raw;
};
const scoreFlag = (raw, name) => {
  const n = Number(raw);
  if (!Number.isFinite(n)) throw new CliError(`--${name} must be a finite number`);
  return raw;
};
const parseFormat = raw => {
  if (raw === undefined) return 'table';
  if (!FORMATS.includes(raw)) throw new CliError(`--format must be one of ${FORMATS.join(', ')}`);
  return raw;
};
const parseAsOf = raw => {
  if (raw === undefined) return new Date();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw) || Number.isNaN(Date.parse(raw))) throw new CliError('--as-of must be a YYYY-MM-DD date');
  return new Date(raw);
};
const parseBoard = raw => {
  if (Object.prototype.hasOwnProperty.call(BENCHMARKS, raw) || BOARD_ALIASES.includes(raw)) return normalizeBenchmark(raw);
  throw new CliError(`unknown board: ${raw} (see "token-signal list boards")`);
};
const parseFeeBand = raw => {
  if (raw === 'all') return null;
  const m = /^(>?)(\d+(?:\.\d+)?)-(\d+(?:\.\d+)?)$/.exec(raw);
  if (!m) throw new CliError('--fee-band must be 0-30, 30-100, 100-300 or all');
  const min = Number(m[2]), max = Number(m[3]);
  if (min > max) throw new CliError(`--fee-band lower bound ${min} exceeds upper bound ${max}`);
  // Upstream bands are [0,30], (30,100], (100,300]: above zero the lower bound is exclusive.
  return { min, max, exclusiveMin: m[1] === '>' || min > 0 };
};

function buildState(flags, lists) {
  const s = { ...defaults };
  const q = flags.has('q') ? flags.get('q') : flags.get('search');
  if (q !== undefined) s.q = q;
  if (flags.has('board')) s.benchmark = parseBoard(flags.get('board'));
  if (flags.has('usage')) s.usage = intFlag(flags.get('usage'), 'usage', 1, 100);
  if (flags.has('confidence')) {
    if (!CONFIDENCES.includes(flags.get('confidence'))) throw new CliError(`--confidence must be one of ${CONFIDENCES.join(', ')}`);
    s.confidence = flags.get('confidence');
  }
  if (flags.has('sort')) {
    if (!SORTS.includes(flags.get('sort'))) throw new CliError(`--sort must be one of ${SORTS.join(', ')}`);
    s.sort = flags.get('sort');
  }
  if (flags.has('scenario')) {
    if (!SCENARIOS.includes(flags.get('scenario'))) throw new CliError(`--scenario must be one of ${SCENARIOS.join(', ')}`);
    s.scenario = flags.get('scenario');
  }
  if (flags.has('configuration')) {
    if (!['best', 'all'].includes(flags.get('configuration'))) throw new CliError('--configuration must be best or all');
    s.configuration = flags.get('configuration');
  }
  for (const [flag, key] of [['min-score', 'scoreMin'], ['max-score', 'scoreMax']]) {
    if (flags.has(flag)) s[key] = scoreFlag(flags.get(flag), flag);
  }
  for (const [flag, key] of [['min-price', 'priceMin'], ['max-price', 'priceMax'], ['min-fee', 'priceMin'], ['max-fee', 'priceMax']]) {
    if (flags.has(flag)) s[key] = numberFlag(flags.get(flag), flag);
  }
  s.api = !!flags.get('api');
  s.special = !!flags.get('special');
  s.intro = !!flags.get('intro');
  s.frontier = !!flags.get('frontier');
  if (flags.get('scored')) s.unscored = false;
  if (lists.provider.length) s.provider = lists.provider.join(',');
  return s;
}

function loadDataset(dataFlag) {
  const target = dataFlag === undefined ? DEFAULT_DATA_DIR : path.resolve(dataFlag);
  let dir = target;
  try { if (fs.existsSync(target) && fs.statSync(target).isFile()) dir = path.dirname(target); } catch { /* fall through to the read error */ }
  let points, meta;
  try {
    points = JSON.parse(fs.readFileSync(path.join(dir, 'points.json'), 'utf8'));
    meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  } catch (error) {
    throw new CliError(`cannot read the dataset in ${dir}: ${error.message}`, 1);
  }
  let all;
  try { all = normalize(points, meta); } catch (error) { throw new CliError(`dataset rejected by model.js: ${error.message}`, 1); }
  return { points, meta, all, dir };
}

const configCache = new Map();
function configTable(ds) {
  if (!configCache.has(ds.dir)) {
    const file = path.join(ds.dir, 'board-configurations.json');
    let table = null;
    if (fs.existsSync(file)) {
      try { table = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (error) { throw new CliError(`cannot read ${file}: ${error.message}`, 1); }
    }
    configCache.set(ds.dir, table);
  }
  return configCache.get(ds.dir);
}

const datasetView = ds => ({ points: ds.points.points.length, commit: ds.meta.commit, pricingDate: ds.meta.pricingDate, generatedAt: ds.points.generatedAt });
function benchmarkView(ds, s) {
  const b = benchmarkInfo(ds.meta, s.benchmark);
  return { id: b.id, label: b.label, kind: b.kind, version: b.version, metric: b.metric, threshold: b.threshold, date: b.date, count: b.count ?? null };
}

function postMatch(p, lists) {
  if (lists.company.length && !lists.company.some(c => String(p.company).toLowerCase() === c.toLowerCase())) return false;
  if (lists.model.length && !lists.model.some(m => [p.model, p.display].some(x => String(x).toLowerCase() === m.toLowerCase()))) return false;
  if (lists.plan.length && !lists.plan.some(pl => [planKey(p.id), p.plan].some(x => String(x).toLowerCase() === pl.toLowerCase()))) return false;
  return true;
}
// The base filter selectRows applies, reused for metered rows it intentionally skips.
function matchesState(p, s) {
  if (s.q && !`${p.display} ${p.plan} ${p.vendor} ${p.company}`.toLowerCase().includes(String(s.q).toLowerCase())) return false;
  if (s.provider !== 'all' && !String(s.provider).split(',').includes(p.vendor)) return false;
  if (s.priceMin !== '' && p.price_usd < Number(s.priceMin)) return false;
  if (s.priceMax !== '' && p.price_usd > Number(s.priceMax)) return false;
  const score = scoreOf(p, { benchmark: s.benchmark });
  const scoped = s.scoreMin !== '' || s.scoreMax !== '';
  if (score == null && (!s.unscored || scoped)) return false;
  if (score != null && ((s.scoreMin !== '' && score < Number(s.scoreMin)) || (s.scoreMax !== '' && score > Number(s.scoreMax)))) return false;
  return true;
}
const inBand = (fee, band) => !band || ((band.exclusiveMin ? fee > band.min : fee >= band.min) && fee <= band.max);

function collectRows(ds, s, asOf, { lists, finiteAllowance = false, band = null }) {
  const selection = selectRows(ds.all, s, asOf);
  let rows = selection.rows;
  if (s.configuration === 'all' && BOARD_BENCHMARKS[normalizeBenchmark(s.benchmark)]) {
    rows = expandConfigurations(rows, configTable(ds), s.benchmark);
  }
  rows = rows.filter(p => postMatch(p, lists));
  if (finiteAllowance) rows = rows.filter(p => p.allowance != null && !p.unmetered);
  if (band) rows = rows.filter(p => inBand(p.price_usd, band));
  if (s.api) {
    const metered = ds.all
      .filter(p => p.billing === 'metered' && matchesState(p, s) && postMatch(p, lists) && (!band || inBand(p.price_usd, band)))
      .sort((a, b) => costOf(a, s) - costOf(b, s) || a.price_usd - b.price_usd || a.id.localeCompare(b.id));
    rows = [...rows, ...metered];
  }
  return { selection, rows };
}

const gradeOf = (selection, p) => {
  const direct = selection.grades.get(p.id);
  if (direct) return direct;
  return selection.grades.get(String(p.id).split('::').slice(0, 2).join('::')) ?? null;
};

function pointView(p, s, meta, asOf, extra = {}) {
  const bench = normalizeBenchmark(s.benchmark);
  return {
    id: p.id,
    model: p.model,
    display: p.display,
    plan: p.plan,
    planId: planKey(p.id),
    provider: p.vendor,
    company: p.company,
    billing: p.billing,
    unmetered: !!p.unmetered,
    monthlyFeeUsd: p.price_usd,
    effectivePerMillionUsd: p.unmetered ? null : costOf(p, s),
    usableTokens: p.unmetered ? null : allowanceOf(p, s),
    allowanceTokens: p.unmetered ? null : p.allowance,
    allowancePeriod: p.allowancePeriod,
    usagePercent: s.usage,
    score: scoreOf(p, { benchmark: bench }),
    scoreVariant: variantOf(p, { benchmark: bench }),
    scoreEstimated: estimatedOf(p, { benchmark: bench }),
    scoreSelfReported: selfReportedOf(p, { benchmark: bench }),
    scoreMatch: matchOf(p, { benchmark: bench }),
    scoreConfidence: confidenceOf(p, { benchmark: bench }),
    allowanceConfidence: p.confidence,
    conditions: conditionsFor(p, asOf).map(c => c.label),
    workloadBasis: workloadBasis(p),
    scenario: p.scenario || null,
    evidenceDate: p.data_date || null,
    evidenceKind: p.data_date_kind || null,
    evidenceFrom: p.data_date_from || null,
    offer: {
      classification: p.offer?.classification ?? null,
      billingCycle: p.offer?.billingCycle ?? (p.billing === 'metered' ? 'metered' : 'monthly'),
      upfrontPrice: p.offer?.upfrontPrice ?? null,
      upfrontCurrency: p.offer?.upfrontCurrency ?? null,
      startsOn: p.offer?.startsOn ?? null,
      endsOn: p.offer?.endsOn ?? null,
    },
    promoUntil: p.promo_until ?? null,
    scoreSource: sourceOf(p, { benchmark: bench }, meta),
    matchNote: noteOf(p, { benchmark: bench }) || null,
    evidenceUrl: `${SOURCE_REPO}/blob/${meta.commit}/data/adopted.csv`,
    ...extra,
  };
}

const flatEntries = view => Object.entries(view).map(([key, value]) => [key, value == null ? EMPTY : Array.isArray(value) ? value.join('; ') : typeof value === 'object' ? JSON.stringify(value) : String(value)]);

function renderCells(header, rowCells, aligns = []) {
  const split = cell => String(cell ?? '').split('\n');
  const head = header.map(split);
  const rows = rowCells.map(row => row.map(split));
  const widths = head.map((lines, i) => Math.max(...[...lines, ...rows.flatMap(row => row[i])].map(l => l.length)));
  const emit = cells => {
    const height = Math.max(...cells.map(c => c.length));
    return Array.from({ length: height }, (_, h) => cells.map((c, i) => (aligns[i] === 'right' ? (c[h] ?? '').padStart(widths[i]) : (c[h] ?? '').padEnd(widths[i]))).join('  ').trimEnd());
  };
  return [...emit(head), ...rows.flatMap(emit)].join('\n');
}
const formatTable = (columns, rows) => renderCells(columns.map(c => c.header), rows.map(row => columns.map(c => String(c.value(row)))), columns.map(c => c.align));

function wrap(text, width) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ' ' + word;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines.join('\n') || EMPTY;
}

const write = text => process.stdout.write(text.endsWith('\n') ? text : text + '\n');
const writeErr = text => process.stderr.write(text.endsWith('\n') ? text : text + '\n');

function rowColumns() {
  return [
    { header: '#', align: 'right', value: r => r.rank },
    { header: 'MODEL', value: r => r.display },
    { header: 'PLAN', value: r => r.plan },
    { header: 'PROVIDER', value: r => r.provider },
    { header: 'FEE/MO', align: 'right', value: r => money(r.monthlyFeeUsd) },
    { header: '$/MTOK', align: 'right', value: r => r.unmetered ? 'Unmetered' : precise(r.effectivePerMillionUsd) },
    { header: 'SCORE', align: 'right', value: r => r.score == null ? EMPTY : (r.scoreMatch === 'alias' ? '≈' : '') + r.score },
    { header: 'TOKENS/MO', align: 'right', value: r => r.unmetered ? 'Unmetered' : r.usableTokens == null ? EMPTY : tokens(r.usableTokens) },
    { header: 'GRADE', value: r => r.grade ?? EMPTY },
  ];
}

function rowCommand(command, parsed, ds) {
  const { flags, lists, positionals } = parsed;
  if (positionals.length) throw new CliError(`${command} takes no positional arguments (got ${positionals.join(' ')})`);
  const s = buildState(flags, lists);
  if (command === 'allowance' && !flags.has('sort')) s.sort = 'allowance';
  const asOf = parseAsOf(flags.get('as-of'));
  const band = flags.has('fee-band') ? parseFeeBand(flags.get('fee-band')) : null;
  const format = parseFormat(flags.get('format'));
  const limit = flags.has('limit') ? intFlag(flags.get('limit'), 'limit', 1, 100000) : null;
  const { selection, rows } = collectRows(ds, s, asOf, { lists, finiteAllowance: command === 'allowance', band });
  const total = rows.length;
  const limited = limit === null ? rows : rows.slice(0, limit);
  const views = limited.map((p, i) => pointView(p, s, ds.meta, asOf, { rank: i + 1, grade: gradeOf(selection, p) }));
  const payload = { schemaVersion: 1, command, benchmark: benchmarkView(ds, s), usagePercent: s.usage, configuration: s.configuration, dataset: datasetView(ds), total, rows: views };
  if (format === 'json') { write(JSON.stringify(payload, null, 2)); return 0; }
  if (format === 'csv') { write(csvFor(limited, s, ds.meta, asOf) + '\n'); return 0; }
  write(views.length ? formatTable(rowColumns(), views) : 'No matching points.');
  writeErr(`# ${total} matching point(s) · ${benchmarkView(ds, s).label} · usage ${s.usage}% · snapshot ${ds.meta.pricingDate} (${String(ds.meta.commit).slice(0, 12)})`);
  return 0;
}

function listRows(kind, ds) {
  const all = ds.all;
  const counts = list => ({ points: list.length, subscriptions: list.filter(p => p.billing === 'subscription').length, metered: list.filter(p => p.billing === 'metered').length });
  const group = (keyOf, build) => {
    const groups = new Map();
    for (const p of all) { const key = keyOf(p); if (!groups.has(key)) groups.set(key, []); groups.get(key).push(p); }
    return [...groups.entries()].map(([key, list]) => build(key, list));
  };
  if (kind === 'models') return group(p => p.model, (model, list) => ({ model, display: list[0].display, company: list[0].company, ...counts(list) })).sort((a, b) => a.model.localeCompare(b.model));
  if (kind === 'plans') return group(p => planKey(p.id), (plan, list) => ({ plan, label: list[0].plan, provider: list[0].vendor, ...counts(list) })).sort((a, b) => a.plan.localeCompare(b.plan));
  if (kind === 'companies') return group(p => p.company, (company, list) => ({ company, ...counts(list) })).sort((a, b) => a.company.localeCompare(b.company));
  if (kind === 'vendors') return group(p => p.vendor, (vendor, list) => ({ vendor, ...counts(list) })).sort((a, b) => a.vendor.localeCompare(b.vendor));
  return BENCHMARK_ORDER.map(id => {
    const b = benchmarkInfo(ds.meta, id);
    return { id, label: b.label, kind: b.kind, version: b.version, threshold: b.threshold, date: b.date, scored: all.filter(p => scoreOf(p, { benchmark: id }) != null).length, catalogueCount: b.count ?? null };
  });
}

function listCommand(parsed, ds) {
  const { flags, positionals } = parsed;
  if (positionals.length > 1) throw new CliError(`list takes at most one kind (got ${positionals.join(' ')})`);
  const rawKind = positionals[0] || 'models';
  const kind = KIND_ALIASES[rawKind] || rawKind;
  if (!LIST_KINDS.includes(kind)) throw new CliError(`unknown list kind: ${rawKind} (expected ${LIST_KINDS.join(', ')})`);
  const format = parseFormat(flags.get('format'));
  const rows = listRows(kind, ds);
  if (format === 'json') { write(JSON.stringify({ schemaVersion: 1, command: 'list', kind, dataset: datasetView(ds), rows }, null, 2)); return 0; }
  if (format === 'csv') {
    const keys = LIST_CSV_KEYS[kind];
    write([keys.map(csvCell).join(','), ...rows.map(row => keys.map(key => csvCell(row[key])).join(','))].join('\r\n') + '\n');
    return 0;
  }
  const columns = LIST_COLUMNS[kind];
  write(rows.length ? formatTable(columns, rows) : 'No entries.');
  return 0;
}

const LIST_COLUMNS = {
  models: [{ header: 'MODEL', value: r => r.model }, { header: 'DISPLAY', value: r => r.display }, { header: 'COMPANY', value: r => r.company }, { header: 'POINTS', align: 'right', value: r => r.points }, { header: 'SUBS', align: 'right', value: r => r.subscriptions }, { header: 'METERED', align: 'right', value: r => r.metered }],
  plans: [{ header: 'PLAN', value: r => r.plan }, { header: 'LABEL', value: r => r.label }, { header: 'PROVIDER', value: r => r.provider }, { header: 'POINTS', align: 'right', value: r => r.points }, { header: 'SUBS', align: 'right', value: r => r.subscriptions }, { header: 'METERED', align: 'right', value: r => r.metered }],
  companies: [{ header: 'COMPANY', value: r => r.company }, { header: 'POINTS', align: 'right', value: r => r.points }, { header: 'SUBS', align: 'right', value: r => r.subscriptions }, { header: 'METERED', align: 'right', value: r => r.metered }],
  vendors: [{ header: 'VENDOR', value: r => r.vendor }, { header: 'POINTS', align: 'right', value: r => r.points }, { header: 'SUBS', align: 'right', value: r => r.subscriptions }, { header: 'METERED', align: 'right', value: r => r.metered }],
  boards: [{ header: 'BOARD', value: r => r.id }, { header: 'LABEL', value: r => r.label }, { header: 'KIND', value: r => r.kind }, { header: 'VERSION', value: r => r.version || EMPTY }, { header: 'THRESHOLD', align: 'right', value: r => r.threshold ?? EMPTY }, { header: 'DATE', value: r => r.date || EMPTY }, { header: 'SCORED', align: 'right', value: r => r.scored }, { header: 'CATALOGUE', align: 'right', value: r => r.catalogueCount ?? EMPTY }],
};

function resolvePoint(ds, id) {
  const direct = ds.all.find(p => p.id === id);
  if (direct) return direct;
  const table = configTable(ds);
  if (table) {
    for (const key of Object.keys(BOARD_BENCHMARKS)) {
      const hit = expandConfigurations(ds.all, table, key).find(p => p.id === id);
      if (hit) return hit;
    }
  }
  const candidates = ds.all.filter(p => p.id.includes(id)).slice(0, 5).map(p => p.id);
  throw new CliError(`unknown point id: ${id}${candidates.length ? ` (did you mean ${candidates.join(', ')}?)` : ''}`, 1);
}

function showCommand(parsed, ds) {
  const { flags, positionals } = parsed;
  if (positionals.length !== 1) throw new CliError('usage: token-signal show <point-id> [--format table|json|csv]');
  const s = buildState(flags, { provider: [], company: [], model: [], plan: [] });
  const asOf = parseAsOf(flags.get('as-of'));
  const format = parseFormat(flags.get('format'));
  const p = resolvePoint(ds, positionals[0]);
  const view = pointView(p, s, ds.meta, asOf);
  if (format === 'json') { write(JSON.stringify({ schemaVersion: 1, command: 'show', benchmark: benchmarkView(ds, s), dataset: datasetView(ds), point: view }, null, 2)); return 0; }
  const entries = flatEntries(view);
  if (format === 'csv') { write(['field,value', ...entries.map(([key, value]) => [csvCell(key), csvCell(value)].join(','))].join('\r\n') + '\n'); return 0; }
  const width = Math.max(...entries.map(([key]) => key.length));
  write(entries.map(([key, value]) => `${key.padEnd(width)}  ${value}`).join('\n'));
  return 0;
}

function compareCommand(parsed, ds) {
  const { flags, lists, positionals } = parsed;
  if (positionals.length < 2) throw new CliError('usage: token-signal compare <point-id> <point-id> [...] [--format table|json|csv]');
  const s = buildState(flags, lists);
  const asOf = parseAsOf(flags.get('as-of'));
  const format = parseFormat(flags.get('format'));
  const points = positionals.map(id => resolvePoint(ds, id));
  if (format === 'json') {
    write(JSON.stringify({ schemaVersion: 1, command: 'compare', benchmark: benchmarkView(ds, s), usagePercent: s.usage, dataset: datasetView(ds), points: points.map(p => pointView(p, s, ds.meta, asOf)) }, null, 2));
    return 0;
  }
  if (format === 'csv') { write(csvFor(points, s, ds.meta, asOf) + '\n'); return 0; }
  const cap = 44;
  const fields = [
    ['Point id', p => p.id],
    ['Monthly fee', p => money(p.price_usd)],
    ['Effective $ / 1M', p => p.unmetered ? 'Unmetered' : precise(costOf(p, s))],
    ['Benchmark score', p => { const v = scoreOf(p, { benchmark: s.benchmark }); return v == null ? EMPTY : (matchOf(p, { benchmark: s.benchmark }) === 'alias' ? '≈' : '') + v; }],
    ['Usable tokens', p => p.unmetered ? 'Unmetered' : tokens(allowanceOf(p, s))],
    ['Allowance period', p => p.allowancePeriod],
    ['Allowance confidence', p => p.confidence ?? EMPTY],
    ['Workload basis', p => wrap(workloadBasis(p), cap)],
    ['Evidence date', p => p.data_date || 'Not supplied'],
    ['Tested variant', p => wrap(variantOf(p, { benchmark: s.benchmark }) || EMPTY, cap)],
    ['Offer conditions', p => wrap(conditionsFor(p, asOf).map(c => c.label).join('; ') || 'Current offer', cap)],
    ['GLM scenario', p => p.scenario || EMPTY],
  ];
  const header = ['FIELD', ...points.map(p => p.display)];
  const body = fields.map(([label, fn]) => [label, ...points.map(fn)]);
  write(renderCells(header, body));
  return 0;
}

function main(argv) {
  const parsed = parseArgv(argv);
  const { flags, positionals } = parsed;
  if (flags.get('help')) { write(HELP); return 0; }
  if (flags.get('version')) { write(VERSION); return 0; }
  const command = positionals.shift() ?? 'help';
  if (command === 'help') { write(HELP); return 0; }
  const ds = loadDataset(flags.get('data'));
  if (command === 'price' || command === 'allowance' || command === 'query') return rowCommand(command, parsed, ds);
  if (command === 'list') return listCommand(parsed, ds);
  if (command === 'show') return showCommand(parsed, ds);
  if (command === 'compare') return compareCommand(parsed, ds);
  throw new CliError(`unknown command: ${command} (run "token-signal help")`);
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  writeErr(`token-signal: ${error.message}`);
  process.exitCode = error instanceof CliError ? error.code : 1;
}

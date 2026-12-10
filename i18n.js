// Runtime i18n: twelve locales (en, zh-CN, es, hi, ar, bn, pt-BR, ru, ur, id,
// de, ja), one flat key space, {name} interpolation, DOM application through
// data-i18n attributes, the CN plan-name map and the yi/wan token formatting
// zh mode uses upstream. ar/ur are right-to-left (RTL_LANGS). Pure module: no
// DOM at import time, so node, the CLI and the unit tests import it directly.
// Default locale is en, so every non-browser consumer (CLI, CSV exports,
// suites) keeps byte-identical English output.
export const LANGS = ['en', 'zh-CN', 'es', 'hi', 'ar', 'bn', 'pt-BR', 'ru', 'ur', 'id', 'de', 'ja'];
export const DEFAULT_LANG = 'en';
export const LANG_KEY = 'ts-lang';
// Locales the document must render right-to-left.
export const RTL_LANGS = ['ar', 'ur'];

const ALIASES = {
  zh: 'zh-CN', 'zh-cn': 'zh-CN', 'zh-hans': 'zh-CN', zhcn: 'zh-CN',
  es: 'es', hi: 'hi', ar: 'ar', bn: 'bn', pt: 'pt-BR', 'pt-br': 'pt-BR',
  ru: 'ru', ur: 'ur', id: 'id', de: 'de', ja: 'ja',
};

export function validLang(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (LANGS.includes(raw)) return raw;
  return ALIASES[raw.toLowerCase()] || null;
}

// Stored-language read. An earlier build persisted the value through
// JSON.stringify, so a returning visitor's `ts-lang` can still hold `"de"`
// (quotes included); validLang alone rejects that shape and the visitor's
// choice is silently dropped. Strip one JSON-quoted wrapper before validating.
export function storedLangValue(raw) {
  if (raw == null) return null;
  const text = String(raw).trim();
  if (text.length >= 2 && text.startsWith('"') && text.endsWith('"')) {
    try {
      return validLang(JSON.parse(text));
    } catch {
      return null;
    }
  }
  return validLang(text);
}

let lang = DEFAULT_LANG;
export const getLang = () => lang;
export function setLang(next) {
  const valid = validLang(next);
  lang = valid || DEFAULT_LANG;
  return lang;
}

// Compiled-template cache: interpolate runs for every rendered variable
// string (the chart resolves one label per point per render), so each
// template is split once into literal/variable segments and rebuilt with
// plain concatenation instead of a per-call regex. Semantics are unchanged:
// unknown or null variables keep their literal {key} placeholder.
const PARTS = new Map();
function compileSegments(template) {
  let seg = PARTS.get(template);
  if (!seg) {
    seg = [];
    let last = 0;
    template.replace(/\{(\w+)\}/g, (match, key, index) => { seg.push(template.slice(last, index), key); last = index + match.length; return match; });
    seg.push(template.slice(last));
    if (PARTS.size >= 4096) PARTS.clear();
    PARTS.set(template, seg);
  }
  return seg;
}
export function interpolate(template, vars) {
  const src = String(template);
  if (!src.includes('{')) return src;
  const seg = compileSegments(src);
  let out = '';
  for (let i = 0; i < seg.length; i += 2) {
    out += seg[i];
    const key = seg[i + 1];
    if (key === undefined) break;
    const value = vars ? vars[key] : undefined;
    out += value != null ? String(value) : '{' + key + '}';
  }
  return out;
}

export function t(key, vars) {
  const table = messages[lang] || messages.en;
  const value = table[key] ?? messages.en[key];
  if (value == null) return key;
  return vars ? interpolate(value, vars) : value;
}

// ---- Count-aware plurals ----
// English-style locales use the base key for one and `<key>Plural` otherwise.
// Russian needs a third form: `<key>Few` covers 2-4 and 22-24, while 0, 5-20 and
// 25-30 take `<key>Plural`. The extra Few keys live only in the ru dictionary;
// the other locales keep the identical base key set. A missing form falls back
// to the many form rather than leaking a raw key, so tCount is safe on
// one-form strings too.
export function countForm(count, locale = lang) {
  const n = Math.abs(Math.trunc(Number(count)));
  if (!Number.isFinite(n)) return '';
  if (locale === 'ru') {
    const mod10 = n % 10, mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return '';
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'Few';
    return 'Plural';
  }
  return n === 1 ? '' : 'Plural';
}

export function tCount(key, count, vars) {
  const table = messages[lang] || messages.en;
  const suffix = countForm(count);
  let value;
  if (suffix) value = table[key + suffix] ?? table[key + 'Plural'] ?? table[key] ?? messages.en[key + suffix] ?? messages.en[key + 'Plural'] ?? messages.en[key];
  else value = table[key] ?? messages.en[key] ?? table[key + 'Plural'] ?? messages.en[key + 'Plural'];
  if (value == null) return key;
  return vars ? interpolate(value, vars) : value;
}

// ---- Plan names: structural suffixes the source stores in English ----
// Plans that already carry CJK text render verbatim; Latin-only plans map
// through the suffix table so zh mode reads naturally.
const PLAN_ZH = [
  [' (Composer Fast)', '（Composer 快速）'],
  [' (Other Models)', '（其他模型）'],
  [' (CN Annual)', '（中国，年付）'],
  [' (Standard)', '（标准）'],
  [' (Fast)', '（快速）'],
  [' (CN)', '（中国）'],
  [' (Global)', '（全球）'],
  [' (9/14+)', '（9/14 起）'],
  ['Alibaba Cloud Coding Plan Pro', '阿里云百炼 Coding Plan Pro'],
];
export function planZh(plan) {
  const source = String(plan ?? '');
  if (!source) return source;
  if (/[\u4e00-\u9fff]/.test(source)) return source;
  let out = source;
  for (const [from, to] of PLAN_ZH) out = out.split(from).join(to);
  return out;
}

// ---- Token counts: en uses B/M/K, zh uses 亿/万 (upstream's convention) ----
const trimNumber = (value, digits) => {
  const rounded = Number(value.toFixed(digits));
  return String(rounded);
};

// Decimal-comma locales format display numbers with their own separator and
// grouping; every other locale keeps the canonical en-US shape byte-for-byte so
// screenshots and geometry stay stable (ADR-0007). USD stays marked with `$`
// everywhere; only the separator and grouping change.
export const DECIMAL_COMMA_LANGS = ['de', 'es', 'id', 'pt-BR', 'ru'];
const formatterCache = new Map();
const formatLocale = locale => (DECIMAL_COMMA_LANGS.includes(locale) ? locale : 'en-US');
function formatterFor(locale, options) {
  const key = locale + '|' + JSON.stringify(options);
  let formatter = formatterCache.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, options);
    formatterCache.set(key, formatter);
  }
  return formatter;
}
// Display-only number formatting. Exports (CSV, CLI, JSON) never call this.
export function displayNumber(value, options = {}, locale = lang) {
  if (value == null || value === '' || !Number.isFinite(Number(value))) return '—';
  return formatterFor(formatLocale(locale), options).format(Number(value));
}
// Chart axis ticks keep their magnitude-dependent precision per locale.
export function axisTickLabel(value, locale = lang) {
  const v = Number(value);
  if (!Number.isFinite(v)) return '—';
  const options = v >= 100 ? {} : { maximumFractionDigits: v >= 10 ? 1 : v >= 1 ? 2 : 6 };
  return '$' + (v >= 100 ? displayNumber(Math.round(v), options, locale) : displayNumber(v, options, locale));
}
export function tokensFor(n, locale = lang) {
  if (n == null) return '—';
  if (n === Infinity) return locale === 'zh-CN' ? '不限量' : 'Unmetered';
  const value = Number(n);
  if (!Number.isFinite(value)) return '—';
  if (locale === 'zh-CN') {
    if (value >= 1e8) return trimNumber(value / 1e8, 2) + '亿';
    if (value >= 1e4) return trimNumber(value / 1e4, 2) + '万';
    return Math.round(value).toLocaleString('zh-CN');
  }
  const format = (n, options) => formatterFor(formatLocale(locale), options).format(n);
  if (value >= 1e9) return format(value / 1e9, { maximumFractionDigits: 2 }) + 'B';
  if (value >= 1e6) return format(value / 1e6, { maximumFractionDigits: 1 }) + 'M';
  if (value >= 1e3) return format(value / 1e3, { maximumFractionDigits: 0 }) + 'K';
  return format(Math.round(value), {});
}

// ---- DOM application: data-i18n*(key) attributes on the static shell ----
// Display-time map for the stored allowance-period values (the stored strings
// stay canonical for CSV/CLI; only the UI reads through this).
export const periodLabel = period => ({'four weeks':t('period.fourWeeks'),'monthly pool':t('period.monthlyPool'),'unmetered promotion':t('period.unmetered'),'unmetered':t('period.unmetered')})[period]||period;

export function applyTranslations(root) {
  if (!root?.querySelectorAll) return;
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-aria-label]')) el.setAttribute('aria-label', t(el.dataset.i18nAriaLabel));
  for (const el of root.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) el.placeholder = t(el.dataset.i18nPlaceholder);
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.label = t(el.dataset.i18nLabel);
  for (const el of root.querySelectorAll('[data-i18n-content]')) el.setAttribute('content', t(el.dataset.i18nContent));
}

// ---- Locale registry ----
// English is inline in this file so the first paint never waits for a locale.
// The other eleven dictionaries live in i18n/<code>.js and register themselves
// here when the runtime imports them on demand. A locale whose chunk fails to
// load simply stays absent, so t()/tCount() fall back to the English table
// instead of rendering raw keys.
export function registerLocale(code, dict) {
  if (!dict || typeof dict !== 'object') return;
  messages[code] = dict;
}

// True once a dictionary for `code` is loaded.
export const hasLocale = code => Object.prototype.hasOwnProperty.call(messages, code);

// The locale chunks are imported with a runtime-built specifier, so they stay
// out of the static first-load graph and only the active locale is fetched.
const localeLoader = code => import(`./i18n/${code}.js`);
const localeLoads = new Map();

// Load the dictionary for `code` if it is not loaded yet. Resolves to the
// locale that is actually available: the requested one, or English when the
// chunk could not be fetched.
export async function ensureLocale(code, load = localeLoader) {
  const target = validLang(code) || DEFAULT_LANG;
  if (messages[target]) return target;
  if (!localeLoads.has(target)) {
    localeLoads.set(target, Promise.resolve()
      .then(() => load(target))
      .then(() => (messages[target] ? target : DEFAULT_LANG))
      .catch(() => DEFAULT_LANG)
      .finally(() => localeLoads.delete(target)));
  }
  return localeLoads.get(target);
}

export const messages = {
  en: {
    // Document + skip link
    'doc.title': 'Token Signal: intelligence, priced clearly.',
    'doc.description': 'Compare AI subscription fees, effective token costs, monthly allowances, and Artificial Analysis benchmark scores.',
    'skip.link': 'Skip to subscription explorer',

    // Explorer heading + toolbar
    'heading.short': 'Token Signal',
    'quick.all': 'Current offers',
    'quick.intelligence': 'High score',
    'quick.frontier': 'On the frontier',
    'quick.watching': 'Watching',
    'toolbar.filters': 'Filters',
    'toolbar.views': 'Views',
    'toolbar.share': 'Share',
    'toolbar.shareAria': 'Share view',
    'toolbar.refresh': 'Refresh',
    'toolbar.refreshAria': 'Refresh pricing data',

    // Filter panel
    'filters.heading': 'Filters',
    'filters.clear': 'Clear',
    'filters.clearField': 'Clear this filter',
    'filters.group.budget': 'Budget',
    'filters.group.models': 'Models',
    'filters.group.scores': 'Scores',
    'filters.group.more': 'More',
    'label.search': 'Search',
    'label.benchmark': 'Benchmark',
    'label.configuration': 'Configurations',
    'label.scenario': 'GLM scenario',
    'label.usage': 'Share of allowance used',
    'label.priceRangeAria': 'Monthly subscription, USD',
    'label.minScore': 'Min score',
    'label.maxScore': 'Max score',
    'label.minPrice': 'Min USD/mo',
    'label.maxPrice': 'Max USD/mo',
    'placeholder.search': 'Model or subscription…',
    'placeholder.any': 'Any',
    'placeholder.zero': '0',
    'config.best': 'Best score per model',
    'config.all': 'All configurations',
    'check.unscored': 'Include unscored models',
    'check.special': 'Include restricted / dated offers',
    'check.intro': 'Introductory offers only',
    'check.unique': 'Best option per model',
    'check.frontier': 'Frontier options only',
    'provider.all': 'All providers',
    'provider.aria': 'Subscription providers',
    'provider.clear': 'Clear providers',
    'confidence.aria': 'Allowance confidence',
    'confidence.all': 'All levels',
    'confidence.medium': 'High + medium',
    'confidence.high': 'High only',
    'confidence.level.high': 'high',
    'confidence.level.medium': 'medium',
    'confidence.level.low': 'low',
    'scenario.midpoint': 'Midpoint',
    'scenario.peak': 'Peak',
    'scenario.offpeak': 'Off-peak',
    'scenario.all': 'All scenarios',
    'budget.edit': 'Edit presets',
    'budget.preset': '≤ ${value}',
    'budget.premium': '≥ ${value}',
    'benchmark.hintSuffix': '* AA estimate, ≈ inferred alias, † vendor self-report. Tap a model for tested effort and source.',
    'benchmark.higher': 'Higher is better.',
    'benchmark.aaGroup': 'AA reviewed versions',
    'benchmark.valsGroup': 'Vals.ai benchmarks',
    'benchmark.upstreamGroup': 'Upstream leaderboards',

    // Benchmark option labels (kept short: check-polish measures them with canvas metrics)
    'bench.aa502': 'AA Intelligence v5.0.2',
    'bench.aa501': 'AA Intelligence v5.0.1',
    'bench.aa5': 'AA Intelligence v5.0',
    'bench.aa432': 'AA Intelligence v4.3.2',
    'bench.aa43': 'AA Intelligence v4.3',
    'bench.aa42': 'AA Intelligence v4.2',
    'bench.aa411': 'AA Intelligence v4.1.1',
    'bench.coding21': 'AA Coding Agent v2.1',
    'bench.coding15': 'AA Coding Agent v1.5',
    'bench.coding14': 'AA Coding Agent v1.4',
    'bench.valsIndex': 'Vals Index v2.2',
    'bench.valsVibeCode': 'Vibe Code Bench v1.1.1',
    'bench.valsTb4': 'Terminal-Bench 4.0 (Vals.ai)',
    'bench.boardAA': 'AA Intel Index v5.0.2',
    'bench.tb4': 'Terminal-Bench 4.0',
    'bench.tb4aa': 'Terminal-Bench 4.1 (AA)',
    'bench.codeArena': 'Code Arena, WebDev',
    'bench.agentArena': 'Agent Arena, Overall',
    'bench.boardCoding': 'AA Coding Index v2.1',
    'bench.openDesign': 'OpenDesign Arena',
    'bench.deepswe': 'DeepSWE v1.1',

    // Chart panel
    'chart.title': '{score} vs. cost',
    'chart.colors': 'Colors',
    'chart.colorsAria': 'Chart colors',
    'chart.color.value': 'Value',
    'chart.color.company': 'Company',
    'chart.labels': 'Labels',
    'chart.labelsAria': 'Chart labels',
    'chart.label.off': 'None',
    'chart.label.frontier': 'Frontier',
    'chart.label.floating': 'Nearest',
    'chart.expand': 'Expand chart',
    'chart.compact': 'Compact chart',
    'chart.instructions': 'Select a point to inspect it. Arrows move between points; Enter opens details, Space selects. Scroll or +/− to zoom, drag to pan, 0 or double-click to reset.',
    'chart.selectionAria': 'Selected chart option',
    'chart.selectionHint': 'Click a point for its numbers.',
    'chart.focusSelected': '{name} selected. Details below chart.',
    'chart.focusCleared': 'Chart selection cleared.',
    'chart.metricsCost': 'Cost: <strong>{cost} / 1M tokens</strong>',
    'chart.selectBtn': 'View details',
    'chart.chooseBtn': 'Choose option',
    'chart.clearBtn': 'Clear selection',
    'chart.nearTitle': '{count} option near this point',
    'chart.nearTitlePlural': '{count} options near this point',
    'chart.nearSubtitle': 'Choose an option for its score, cost and conditions.',
    'scoreLabel.intelligence': 'Intelligence',
    'scoreLabel.coding': 'Coding score',
    'scoreLabel.agentic': 'Agentic score',
    'scoreLabel.arena': 'Arena score',
    'term.benchmark': 'What is the benchmark score?',
    'term.allowanceBasis': 'What is the allowance basis?',
    'method.realApi': 'Real API Pricing',
    'method.attribution': 'Attribution & licenses',
    'method.notRecorded': 'not recorded',
    'load.integrity': 'The bundled {path} did not match its integrity manifest. Reload the page; if this persists, clear offline data or re-download the site.',
    'load.integrityRead': 'The bundled data files could not be re-read for integrity verification.',
    'chart.overlapTitle': '{count} overlapping option',
    'chart.overlapTitlePlural': '{count} overlapping options',
    'chart.overlapSubtitle': 'Select an option for details.',
    'chart.keySummary': 'Color key: left is the company, right is the plan',
    'chart.keyCompanyHead': 'Company (left half)',
    'chart.keyPlanHead': 'Subscription (right half)',
    'chart.frontierLegend': 'frontier',
    'chart.legend': 'Cheaper plans are greener.',
    'chart.apiPoints': 'API reference points',
    'chart.zoomAria': 'Chart zoom',
    'chart.zoomOut': 'Zoom out',
    'chart.zoomOutTitle': 'Zoom out (−)',
    'chart.zoomIn': 'Zoom in',
    'chart.zoomInTitle': 'Zoom in (+)',
    'chart.zoomReset': 'Reset zoom',
    'chart.zoomResetTitle': 'Reset zoom (0)',
    'chart.scatterAria': 'Interactive scatter plot: {label} vs. cost',
    'chart.axisX': 'Cost per 1M tokens (log)',
    'chart.count': '{scored} scored, {unscored} unscored',
    'point.label': '{display}, {plan}, {scoreName} {score} ({short}), {cost} per million tokens',
    'point.labelOverlap': '{display}, {plan}, {scoreName} {score} ({short}), {cost} per million tokens, {count} overlapping option; open to choose',
    'point.labelOverlapPlural': '{display}, {plan}, {scoreName} {score} ({short}), {cost} per million tokens, {count} overlapping options; open to choose',
    'chart.promoUntil': ', promo until {date}',
    'chart.promoTitle': '{names}{until}. Off the log cost scale; see the ranking.',
    'chart.empty': 'No benchmarked options to plot.',
    'chart.emptyHint': 'Widen the range or choose another benchmark.',
    'chart.unmatchedSummary': '{count} plan has no score on this benchmark. Show it.',
    'chart.unmatchedSummaryPlural': '{count} plans have no score on this benchmark. Show them.',
    'chart.sparse': '{count} of {total} options scored on {label}.',
    'chart.labelLock': 'Lock labels in place',
    'chart.labelUnlock': 'Unlock labels',

    // Allowance panel
    'allowance.title': 'Tokens',
    'allowance.tabsAria': 'Token allowance measure',
    'allowance.tab.tokens': 'Per dollar',
    'allowance.tab.allowance': 'Total',
    'feeband.aria': 'Monthly fee band',
    'bars.noteEfficiency': 'All token types per $1 at {usage}% usage',
    'bars.noteAllowance': 'Monthly tokens from source-defined pools at {usage}% usage',
    'bars.noteBand': '; monthly fee {band} only; fees above $300 belong to no band',
    'bars.noteUnmetered': '; unmetered offers omitted',
    'bars.noteInitial': 'All token types at selected usage',
    'bars.more': 'Show 5 more ({shown}/{total})',
    'bars.moreRemaining': 'Show remaining {remaining} ({shown}/{total})',
    'bars.less': 'Show 5 fewer',
    'bars.collapse': 'Collapse to 5',
    'bars.emptyBand': 'No matching subscriptions in {band}.',
    'bars.emptyUnmetered': 'Unmetered offers have no finite token allowance.',
    'bars.empty': 'No matching subscriptions.',

    // Ranking panel
    'ranking.title': 'Ranking',
    'legend.aria': 'Value grades: great, good, and poor',
    'legend.value': 'Value:',
    'legend.great': 'Great',
    'legend.okay': 'Good',
    'legend.poor': 'Poor',
    'sort.aria': 'Sort subscriptions',
    'sort.value': 'Value',
    'sort.intelligence': 'Intelligence',
    'sort.monthly': 'Monthly fee',
    'sort.allowance': 'Tokens',
    'viewmenu.title': 'Ranking view options',
    'viewmenu.columns': 'Columns',
    'viewmenu.density': 'Density',
    'viewmenu.score': 'Intelligence score',
    'viewmenu.fee': 'Monthly',
    'viewmenu.cost': '$/1M',
    'viewmenu.tokens': 'Tokens',
    'viewmenu.confidence': 'Confidence',
    'viewmenu.compact': 'Compact',
    'viewmenu.comfortable': 'Comfortable',
    'th.model': 'Model / subscription',
    'th.confidence': 'Confidence',
    'th.fee': 'Monthly',
    'th.cost': '$/1M',
    'th.tokens': 'Tokens',
    'th.compare': 'Compare',
    'th.details': 'Details',
    'th.sortScore': 'Sort by benchmark score',
    'th.sortFee': 'Sort by monthly fee',
    'th.sortCost': 'Sort by effective cost',
    'th.sortAllowance': 'Sort by monthly allowance',
    'th.scoreIntelligence': 'Intelligence',
    'th.scoreCoding': 'Coding score',
    'th.scoreAgentic': 'Agentic score',
    'th.scoreArena': 'Arena score',
    'term.scoreIntelligence': 'What is the intelligence score?',
    'term.scoreCoding': 'What is the coding score?',
    'term.scoreAgentic': 'What is the agentic score?',
    'term.scoreArena': 'What is the arena score?',
    'term.effective': 'What is the effective cost?',
    'term.allowance': 'What is the monthly allowance?',
    'empty.title': 'No subscriptions in this range.',
    'empty.cta': 'Reset filters',
    'empty.wide': 'Widen the budget or score range, or include unscored models.',
    'empty.intro': 'No verified introductory offers in this snapshot. Clear “Introductory offers only” to see current offers.',
    'page.matching': '0 matching options',
    'page.range': '{from}–{to} of {count} option',
    'page.rangePlural': '{from}–{to} of {count} options',
    'pagination.prev': 'Previous page',
    'pagination.next': 'Next page',

    // Stats + mobile summary
    'stats.options': 'Options',
    'stats.lowestCost': 'Lowest cost',
    'stats.perMillion': '/ 1M',
    'stats.highestIntelligence': 'Highest score',
    'stats.highestCoding': 'Highest coding score',
    'stats.highestAgentic': 'Highest agentic score',
    'stats.highestArena': 'Highest arena score',
    'stats.lowestFee': 'Lowest fee',
    'stats.perMonth': '/ mo',
    'stats.aria': 'Current selection overview',
    'stats.handleTitle': 'Drag to move',
    'stats.handleAria': 'Move statistics card',
    'stats.handleHint': 'Drag the handle, or use the arrow keys, to move the card. Release it with 24 pixels past a side edge to tuck it away. End docks to the nearest side, Home resets, Enter or Space on the tab restores it. While docked, drag the tab up or down to reposition it.',
    'stats.dockAria': 'Show statistics card',
    'summary.count': 'option',
    'summary.countPlural': 'options',
    'summary.from': 'from {cost} per 1M',
    'summary.loading': 'Loading…',
    'summary.filterAria': 'Open filters',

    // Compare
    'compare.clear': 'Clear',
    'compare.open': 'Compare',
    'compare.max': 'Compare up to 3 options. Remove one to add another.',
    'compare.chipRemove': 'Remove {name}',

    // Modal shell
    'modal.closeAria': 'Close dialog',

    // Footer
    'footer.navAria': 'Main navigation',
    'footer.brandAria': 'Token Signal home',
    'footer.appearanceAria': 'Appearance',
    'footer.methodology': 'Methodology',
    'footer.data': 'Data',
    'footer.device': 'Device',
    'footer.deviceAria': 'Device data',
    'footer.theme': 'Theme',
    'footer.themeAria': 'Color mode',
    'theme.system': 'System',
    'theme.dark': 'Dark',
    'theme.light': 'Light',
    'footer.accent': 'Accent',
    'footer.accentAria': 'Accent color',
    'accent.blue': 'Blue',
    'accent.lime': 'Lime',
    'accent.teal': 'Teal',
    'accent.violet': 'Violet',
    'accent.amber': 'Amber',
    'footer.language': 'Language',
    'palette.title': 'Search and run',
    'palette.placeholder': 'Jump to a model, benchmark or setting',
    'palette.empty': 'Nothing matches',
    'palette.model': 'Model',
    'palette.toggle': 'Toggle',
    'palette.dialog': 'Dialog',
    'footer.languageAria': 'Language',
    'lang.en': 'English',
    'lang.zh': '简体中文',
    'lang.es': 'Español',
    'lang.hi': 'हिन्दी',
    'lang.ar': 'العربية',
    'lang.bn': 'বাংলা',
    'lang.pt-BR': 'Português',
    'lang.ru': 'Русский',
    'lang.ur': 'اردو',
    'lang.id': 'Bahasa Indonesia',
    'lang.de': 'Deutsch',
    'lang.ja': '日本語',
    'footer.sources': 'Sources',
    'footer.openData': 'Open data',
    'footer.aa': 'Artificial Analysis',
    'footer.vals': 'Vals.ai',
    'footer.coverage': 'Score coverage',
    'footer.glossary': 'Glossary',
    'footer.offline': 'Offline data',
    'footer.providers': 'My providers',
    'footer.csv': 'Download CSV',
    'footer.csvTitle': 'Download filtered results as CSV',
    'footer.downloads': 'Downloads',
    'footer.updated': 'Updated {date}',
    'footer.updatedBare': 'Updated',

    // Toasts / status
    'toast.rowCopied': 'Row copied.',
    'toast.copyFailed': 'Copy failed. Select the text and copy it manually.',
    'toast.linkCopiedDevice': 'Link copied. Filters and usage are included; appearance and watchlist stay on this device.',
    'toast.viewLinkCopied': 'View link copied. Filters and usage are included. Appearance stays on your device.',
    'toast.exportCompareNone': 'Select at least one option to export.',
    'toast.exportCompare': '{count} compared option exported.',
    'toast.exportComparePlural': '{count} compared options exported.',
    'toast.exportCsv': '{count} matching option exported.',
    'toast.exportCsvPlural': '{count} matching options exported.',
    'toast.viewsStored': 'Saved views could not be stored on this device.',
    'toast.viewSaved': 'Saved “{name}”.',
    'toast.viewApplied': 'Applied “{name}”.',
    'toast.viewImported': 'Imported {views} views and {watching} watched offers{dropped}.',
    'toast.viewsExported': 'Exported {views} views and {watching} watched offers.',
    'toast.exportsDropped': '; {count} unreadable entry was skipped',
    'toast.exportsDroppedPlural': '; {count} unreadable entries were skipped',
    'toast.refreshDone': 'Pricing checked: {count} entry ({date}). Benchmark scores keep their listed dates.',
    'toast.refreshDonePlural': 'Pricing checked: {count} entries ({date}). Benchmark scores keep their listed dates.',
    'toast.refreshFailed': 'Could not refresh GitHub pricing. Your loaded snapshot is still available.',
    'toast.localeFailed': 'The translation could not be loaded. Showing English instead.',
    'toast.unsupportedVersion': 'This link uses view version {version}; this build reads version 1, so filters were reset.',
    'toast.providerSaved': 'Saved “{name}”.',
    'toast.providerAdded': 'Added “{name}”.',
    'toast.providerDeleted': 'Provider deleted.',
    'toast.providersExported': 'Exported {count} provider.',
    'toast.providersExportedPlural': 'Exported {count} providers.',
    'toast.providersImported': 'Imported {count} provider.',
    'toast.providersImportedPlural': 'Imported {count} providers.',

    // Provider form errors
    'provider.noName': 'Name the provider first.',
    'provider.noModels': 'Add at least one model with a name.',
    'provider.noRates': 'Enter at least one rate above $0 so the blended cost is finite.',
    'provider.storageRefused': 'This browser refused storage; the provider was not saved.',
    'provider.importRefused': 'This browser refused storage; nothing was imported.',
    'provider.deleteRefused': 'This browser refused storage; nothing was deleted.',

    // Announcements
    'announce.results': '{count} matching option. Showing {from} to {to}. Sorted by {sort}.',
    'announce.resultsPlural': '{count} matching options. Showing {from} to {to}. Sorted by {sort}.',
    'announce.none': 'No matching options.',

    'watch.note': '{count} watched offer is no longer in the pricing snapshot.',
    'watch.notePlural': '{count} watched offers are no longer in the pricing snapshot.',
    'filter.q': '“{q}”',
    'filter.scoreMin': 'score ≥ {value}',
    'filter.scoreMax': 'score ≤ {value}',
    'filter.priceMin': '≥ ${value} / mo',
    'filter.priceMax': '≤ ${value} / mo',
    'filter.providers': '{count} provider',
    'filter.providersPlural': '{count} providers',
    'filter.scenarioAll': 'All scenarios',
    'filter.confidenceHigh': 'High confidence',
    'filter.confidenceMedium': 'High + medium',
    'filter.unscored': 'Scored only',
    'filter.special': 'Restricted offers',
    'filter.intro': 'Introductory only',
    'filter.unique': 'Best per model',
    'filter.frontier': 'Frontier',
    'filter.feeBand': 'Fee {band}',
    'filter.legend': 'Only {label}',
    'filter.activeAria': 'Active filters',
    'unscored.hintRange': 'Unscored models are excluded by the score range.',
    'unscored.hintFrontier': 'Unscored models are excluded by the frontier filter.',
    'unscored.hintBoth': 'Unscored models are excluded by the score range and frontier filter.',

    // Row cells
    'row.compareAria': 'Compare {name}',
    'row.noScoreTitle': 'No verified score; open model details for explanation',
    'row.estimatedSuffix': ', AA estimated score',
    'row.confidenceDiffers': 'Score-mapping confidence {value}; the confidence filter uses allowance confidence ({allowance})',
    'row.promoUntil': 'promo until {date}',
    'row.noFiniteRate': 'No finite token rate',
    'row.promoPriceUntil': '; promotional price until {date}',
    'row.inSelection': '{grade} in this selection',
    'row.allowanceLabel': 'Tokens',
    'row.copyTitle': 'Copy row',
    'row.copyAria': 'Copy {name} row',
    'row.watchAddTitle': 'Add to watchlist',
    'row.watchRemoveTitle': 'Remove from watchlist',
    'row.watchAddAria': 'Add {name} to the watchlist',
    'row.watchRemoveAria': 'Remove {name} from the watchlist',
    'row.detailsAria': 'Details for {name}',
    'row.onPlan': '{model} on {plan}',
    'row.unmetered': 'Unmetered',
    'row.zero': '≈$0',

    // Grades
    'grade.great': 'Great value',
    'grade.okay': 'Okay value',
    'grade.poor': 'Poor value',
    'grade.unmetered': 'Unmetered offer',

    // Detail dialog
    'detail.monthlyEquivalent': 'Monthly equivalent',
    'detail.monthlyFee': 'Monthly fee',
    'detail.meteredRef': 'Metered API reference',
    'detail.usdMonthAnnual': 'USD per month; annual prepayment',
    'detail.usdMonth': 'USD per month',
    'detail.tokenRate': 'Token rate',
    'detail.effectiveCost': 'Effective cost',
    'detail.noFiniteAllowance': 'No finite allowance measured',
    'detail.usdPerMillion': 'USD per 1M tokens, ',
    'detail.metered': 'metered',
    'detail.usageSuffix': '{usage}% usage',
    'detail.inferredAliasSuffix': ', inferred alias',
    'detail.formula': '{fee} ÷ {tokens} tokens × 1M = {cost}',
    'detail.estimatedAllowance': 'Estimated allowance: <strong>{tokens} tokens / {period}</strong>. At {usage}% use: <strong>{used} tokens</strong>, including input, output and cached tokens.',
    'detail.estimatedMark': ', an AA estimate',
    'detail.benchmarkMatch': 'Benchmark match',
    'detail.allowanceBasis': 'Allowance basis',
    'detail.noVerifiedScore': 'No verified score in this benchmark snapshot.',
    'detail.scoresApply': 'Scores apply to the tested variant and benchmark version.',
    'detail.sourceAllowance': 'Source allowance estimate.',
    'detail.adoptionEvidence': 'Adoption evidence',
    'detail.evidenceLoading': 'Loading the pinned evidence…',
    'detail.alsoAt': 'Also at this chart position',
    'detail.addCompare': 'Add to comparison',
    'detail.removeCompare': 'Remove from comparison',
    'detail.viewSource': 'View source evidence',
    'detail.benchmarkSource': 'Benchmark source',
    'detail.scoreBadgeEstimated': 'AA estimated score *',
    'detail.onFrontier': 'On this selection’s frontier',
    'detail.allowanceConfidence': '{level} allowance confidence',
    'detail.scenarioSuffix': ', {scenario} scenario',

    // Evidence block
    'evidence.unavailable': 'The bundled adoption evidence is not available in this edition.',
    'evidence.source': 'Source: {source}',
    'evidence.links': 'Evidence links ({count})',
    'evidence.originalRecord': 'Original-language record',
    'evidence.pinned': 'Records pinned at upstream revision {revision}.',

    // Compare dialog
    'compare.title': 'Compare options',
    'compare.none': 'Nothing is selected yet. Use the ranking checkboxes to pick two or three options; the comparison covers fees, token costs, scores, allowances and offer terms.',
    'compare.one': 'One option selected: <strong>{name}</strong> on {plan}. Add at least one more with the ranking checkboxes; comparisons hold up to three.',
    'compare.blurb': 'Highlighted cells show the best value in each row. ≈ = inferred alias; * = AA estimate; † = vendor self-report.',
    'compare.caption': '{label}, {usage}% utilization, USD',
    'compare.yourOptions': 'Your options',
    'compare.monthlyFee': 'Monthly fee',
    'compare.effective': 'Effective $ / 1M',
    'compare.usableTokens': 'Usable tokens',
    'compare.allowancePeriod': 'Allowance period',
    'compare.workloadBasis': 'Workload basis',
    'compare.evidenceDate': 'Evidence date',
    'compare.notSupplied': 'Not supplied',
    'compare.billingTerms': 'Billing terms',
    'compare.upfrontAnnual': '{currency} {price} upfront; annual price / 12',
    'compare.monthly': 'Monthly',
    'compare.tokensPerDollar': 'Tokens per $1',
    'compare.allowanceConfidence': 'Allowance confidence',
    'compare.testedVariant': 'Tested variant',
    'compare.noScore': 'No matching score',
    'compare.offerConditions': 'Offer conditions',
    'compare.currentOffer': 'Current offer',
    'compare.glmScenario': 'GLM scenario',
    'compare.exportCsv': 'Export CSV',
    'compare.note': 'Models on one plan share an allowance pool; their totals cannot be added. Workload-normalized estimates and raw totals use different bases. Annual options require prepayment; their fees are monthly equivalents.',

    // Methodology dialog
    'method.title': 'Methodology',
    'method.intro': 'Prices from Real API Pricing; scores from reviewed Artificial Analysis matches.',
    'method.formula': 'Effective $ / 1M = monthly fee ÷ (allowance × usage %) × 1,000,000',
    'method.valueColorsTitle': 'Value colors',
    'method.valueColorsBody': 'Great, okay and poor mark the cheapest, middle and most expensive thirds.',
    'method.scoresTitle': 'Scores',
    'method.scoresBody': 'Default: AA Intelligence v{version}{datePart}. Older versions stay selectable; scores never mix across versions. * estimate, ≈ inferred alias.',
    'method.scoresDate': ' ({date})',
    'method.tokenTitle': 'Token estimates',
    'method.tokenBody': 'Token estimates assume 97% cached input, 2.5% fresh input, 0.5% output. Anthropic bills that 2.5% as five-minute cache writes; Step Plan and Google use 85/14.5/0.5. Most months are four weeks; explicit monthly pools keep the provider\'s limit.',
    'method.frontierTitle': 'Frontier',
    'method.frontierBody': 'Frontier options have no rival with an equal or higher score at an equal or lower cost.',
    'method.floorTitle': 'Saturated-use floor',
    'method.floorBody': 'Effective cost divides the monthly fee by the full usable allowance, so every plan is priced as if exhausted at the chosen usage. Kimi\'s pool runs five weeks, everyone else four. Models on one plan share a pool.',
    'method.offerTitle': 'Offer terms',
    'method.offerBody': 'Confidence and restrictions come from the pricing source. GLM prices at its midpoint scenario.',
    'method.provenanceTitle': 'Data provenance',
    'method.provenance': 'Pricing {date}: {subs} subscription combinations, {apis} API references, <a href="{commitUrl}" target="_blank" rel="noopener noreferrer">commit {commit}</a>, retrieved {retrieved}. Integrity: {integrity}. Previous revision: {previous}.<br>AA Intelligence: v5.0.2 {v502date} ({v502count} variants); v5.0.1 {v501date} ({v501count}); v5.0 {v50date} ({v50count}); v4.3.2 {v432date} ({v432count}); v4.3 {v43date} ({v43count}); v4.2 {v42date} ({v42count}). Vals.ai: {valsDate}. Older Intelligence and Coding snapshots remain selectable.',
    'method.integrityVerified': 'SHA-256 verified at load ({hash}…)',
    'method.integrityNone': 'not verified in this edition',
    'method.previousNone': 'none recorded',
    'method.refreshBody': 'Refresh reloads a validated snapshot from GitHub. AA scores keep their listed dates.',
    'method.archiveTitle': 'Archived revisions',
    'method.archiveBody': 'Older revisions stay selectable and are never mixed into the current version.',
    'method.sourcesTitle': 'Sources',
    'method.apiNote': 'API points are metered references, outside subscription rankings. They respect score limits but not fee, provider, usage or confidence filters. CNY converts at 6.7787 per USD.',

    // Glossary terms
    'term.effective.title': 'Effective cost',
    'term.effective.body': 'Monthly fee divided by usable tokens, multiplied by one million. It puts plans with different allowances and prices on one comparable per-token basis. Metered API references are shown for comparison but are not subscription rankings.',
    'term.score.title': 'Intelligence or coding score',
    'term.score.body': 'The reviewed Artificial Analysis score for the tested model variant and benchmark version. * marks an AA estimate; ≈ marks an inferred alias. Compare scores only within one benchmark version.',
    'term.allowance.title': 'Monthly allowance',
    'term.allowance.body': 'The source-defined token pool for a plan, scaled by the usage slider. Models on one plan share one pool, so their allowances cannot be added. Unmetered offers have no finite token rate.',
    'term.frontier.title': 'Frontier option',
    'term.frontier.body': 'An option with no rival that has both a higher or equal score and a lower or equal token cost, with at least one strict improvement. The frontier line on the chart connects them.',
    'term.confidence.title': 'Allowance confidence',
    'term.confidence.body': 'How the allowance evidence was reviewed. High comes from measured usage, medium from scaled or inferred pools, and unverified entries are excluded from ranked filters by default. On an upstream board the column shows score-mapping confidence; † marks a value that differs from the allowance confidence the filter uses.',
    'term.workload.title': 'Workload basis',
    'term.workload.body': 'The token mix used to convert allowances: 97% cached input, 2.5% fresh input and 0.5% output for most providers; Anthropic adds cache writes; Step Plan and Google use 85% / 14.5% / 0.5%. Raw totals that are not workload-normalized are marked as such.',

    // Coverage dialog
    'coverage.heading': '{matched} / {total} model families matched',
    'coverage.blurb': '{label}{datePart}. ≈ = inferred alias; * = AA estimate.',
    'coverage.datePart': ', {date}',
    'coverage.catalogue502': 'Download v5.0.2 catalogue',
    'coverage.catalogue501': 'Download v5.0.1 catalogue',
    'coverage.catalogue5': 'Download v5.0 catalogue',
    'coverage.catalogue432': 'Download v4.3.2 catalogue',
    'coverage.catalogue43': 'Download v4.3 catalogue',
    'coverage.catalogue42': 'Download v4.2 catalogue',
    'coverage.vals': 'Download Vals.ai catalogue',
    'coverage.mappingHosted': 'Mapping references ({count} rows) ship with the hosted edition.',
    'coverage.mapping': 'Download mapping references ({count} rows)',

    // Offline dialog
    'offline.title': 'Offline data',
    'offline.unavailable': 'Offline downloads are not available in this edition.',
    'offline.unavailableBrowser': 'Offline downloads are not available in this browser.',
    'offline.snapshot': 'Snapshot {date}',
    'offline.snapshotBare': 'Snapshot',
    'offline.downloaded': ', downloaded {date}',
    'offline.build': 'Build {commit}',
    'offline.updateReady': ', update ready',
    'offline.body': 'A complete verified release downloads before it activates; the previous copy stays if a download fails. Pricing refresh needs a connection.',
    'offline.check': 'Check for update',
    'offline.install': 'Install update',
    'offline.clear': 'Clear offline data',
    'offline.current': 'Everything downloaded is current.',
    'offline.downloading': 'Downloading the verified release…',
    'offline.cleared': 'Downloaded offline data cleared. The next visit downloads it again.',
    'offline.clearFailed': 'Offline data could not be cleared.',
    'offline.notOnline': 'You are offline; the downloaded snapshot is being used.',
    'offline.refreshTitle': 'Pricing refresh needs a connection',
    'offline.updateToast': 'An offline update is ready. Open Offline data to install it.',

    // Saved views dialog
    'views.title': 'Saved views',
    'views.intro': 'Saved views and your watchlist stay on this device. Share links include filters only.',
    'views.builtinHeading': 'Built-in views',
    'views.savedHeading': 'Saved views',
    'views.empty': 'No saved views yet. Set filters, then save the current view.',
    'views.nameLabel': 'Name this view',
    'views.namePlaceholder': 'e.g. Under $20 coding',
    'views.save': 'Save current',
    'views.export': 'Export JSON',
    'views.import': 'Import JSON',
    'views.clearAll': 'Clear all',
    'views.deleteAria': 'Delete saved view {name}',
    'views.confirm': 'Click again to confirm',
    'views.errName': 'Enter a name for this view.',
    'views.errLimit': 'Up to {max} saved views are kept. Delete one to add another.',
    'views.errDuplicate': 'A saved view already uses that name.',
    'views.errJson': 'That file is not valid JSON.',
    'views.errBadFile': 'That file is not a Token Signal view file.',
    'views.errVersion': 'Unsupported view-file version {version}; this build reads version {current}.',
    'views.errNoEntries': 'That file contains no views or watched offers.',
    'views.default': 'Default filters',
    'views.summaryFrontier': 'frontier',
    'views.summaryIntro': 'introductory',
    'views.summarySpecial': 'restricted',
    'views.summaryUnique': 'best per model',
    'views.summaryScored': 'scored only',
    'views.summaryConfidence': '{level} confidence',
    'views.summaryScenario': '{scenario} scenario',
    'views.summaryUsage': '{usage}% usage',
    'views.summaryFee': 'fee {band}',
    'views.summaryPriceMax': '≤${value}',
    'views.summaryPriceMin': '≥${value}',
    'views.summaryScoreMin': 'score ≥{value}',
    'views.summaryScoreMax': 'score ≤{value}',

    // Providers dialog
    'providers.title': 'My providers',
    'providers.intro': 'Custom relay prices stay in this browser. They never enter share links or leave your device. A model named exactly like a known model reuses its benchmark scores; anything else stays unscored.',
    'providers.empty': 'No custom providers yet. Add a relay to compare its per-token rates against subscriptions.',
    'providers.add': 'Add provider',
    'providers.export': 'Export JSON',
    'providers.import': 'Import JSON',
    'providers.edit': 'Edit',
    'providers.delete': 'Delete',
    'providers.noModels': 'No models yet',
    'providers.editTitle': 'Edit provider',
    'providers.addTitle': 'Add provider',
    'providers.formIntro': 'Rates are USD per million tokens. The blended cost uses the dataset token mix (mostly cached input). Name a model exactly like a known model to reuse its scores.',
    'providers.name': 'Provider name',
    'providers.namePlaceholder': 'e.g. My relay',
    'providers.model': 'Model',
    'providers.modelPlaceholder': 'e.g. gpt-5.6-sol',
    'providers.in': 'In $/M',
    'providers.out': 'Out $/M',
    'providers.cache': 'Cache $/M',
    'providers.inAria': 'Model {index} input dollars per million tokens',
    'providers.outAria': 'Model {index} output dollars per million tokens',
    'providers.cacheAria': 'Model {index} cached-input dollars per million tokens',
    'providers.removeRow': 'Remove model row {index}',
    'providers.addModel': 'Add model',
    'providers.save': 'Save provider',
    'providers.back': 'Back to providers',
    'providers.errJson': 'That file is not valid JSON.',
    'providers.errBadFile': 'That file is not a Token Signal provider file.',
    'providers.errVersion': 'Unsupported provider-file version {version}; this build reads version {current}.',
    'providers.errNoEntries': 'That file contains no usable providers.',
    'providers.errEntryShape': 'Entry {index} is not a provider record.',
    'providers.errEntryName': 'Provider {index} has no name.',
    'providers.errEntryModels': 'Provider {index} has no usable models.',

    // Share dialogs
    'share.tooLargeTitle': 'This view is too large for a link',
    'share.tooLarge': 'The active filters produce a {length}-character URL, beyond the 8,000-character link limit. Export a view file instead; it keeps the same filters and imports from Views.',
    'share.exportView': 'Export view file',
    'share.watchTitle': 'Share filters or export the watchlist',
    'share.watchBody': 'Your watchlist and saved views stay on this device, so a link cannot include them. The copied link carries your filters, sorting, chart options and usage only.',
    'share.copyFilters': 'Copy filters-only link',
    'share.exportWatchlist': 'Export watchlist JSON',
    'share.modalTitle': 'Share your view',
    'share.modalHeading': 'Share your view.',
    'share.modalBody': 'This link includes your current filters, sorting, chart options and usage setting. Appearance stays on your device.',
    'share.urlAria': 'Shareable view URL',
    'share.standalone': 'Shareable view links are available in the hosted edition. Use CSV export to share these results.',

    // Budget dialog
    'budget.title': 'Budget presets',
    'budget.intro': 'Set the three quick monthly-fee limits. They stay on this device and apply to Max USD/mo.',
    'budget.presetN': 'Preset {index}',
    'budget.presetAria': 'Preset {index} monthly limit in USD',
    'budget.save': 'Save presets',
    'budget.defaults': 'Use defaults',
    'budget.saved': 'Budget presets saved.',
    'budget.reset': 'Budget presets reset to defaults.',
    'budget.invalid': 'Enter three positive numbers under 1,000,000.',
    'budget.failed': 'Budget presets could not be saved.',

    // Downloads dialog
    'downloads.heading': 'Complete source data',
    'downloads.provenance': 'Generated from the pinned pricing bundle (revision {revision}, pricing {date}) and byte-verified before every release, so the downloads always match the loaded snapshot.',
    'downloads.provenanceBare': 'Generated from the pinned pricing bundle.',
    'downloads.descPoints': 'Every pricing point: plan, fee, allowance, effective cost, provenance and the adoption note.',
    'downloads.descBenchmark': 'Every reviewed benchmark mapping reference per point and board, with confidence and notes.',
    'downloads.descConfigs': 'Every scored configuration row with harness, effort, score interval, cost and source.',
    'downloads.descAdopted': 'Per-point adoption records with English decision notes and evidence links, pinned to the upstream revision.',
    'downloads.chartHeading': 'Current chart',
    'downloads.chartNote': 'Exports the plotted selection with colors and labels baked in. Hover labels are not included.',
    'downloads.chartPng': 'Chart (PNG)',
    'downloads.chartSvg': 'Chart (SVG)',
    'downloads.standaloneNote': 'This standalone edition serves no files, so the pack is not downloadable here. The same records are published by the <a href="{repo}" target="_blank" rel="noopener noreferrer">upstream repository</a> at revision {revision}.',
    'downloads.offlineNote': 'You are offline; a download needs a connection. ',
    'toast.chartSvg': 'Chart exported as SVG.',
    'toast.chartPng': 'Chart exported as PNG.',
    'toast.chartNone': 'There is no chart to export in this view.',
    'toast.chartRaster': 'The chart could not be rasterized here; export SVG instead.',

    // Pricing dialog
    'pricing.title': 'Prices & eligibility',
    'pricing.heading': 'Prices & eligibility',
    'pricing.snapshot': 'Pricing snapshot {date}; GLM eligibility reviewed {checkedAt}. Restricted and dated offers are flagged in Filters and details.',
    'pricing.glmTitle': 'GLM plans',
    'pricing.glmBody': 'Legacy China prices require existing-customer eligibility. China and global plans have separate prices and allowances. <a href="{legacy}" target="_blank" rel="noopener noreferrer">Legacy notice</a>. <a href="{global}" target="_blank" rel="noopener noreferrer">Global plans</a>',
    'pricing.glmScenarios': 'Peak, midpoint and off-peak estimate one plan at 97% caching. Midpoint is the default.',
    'pricing.billingTitle': 'Billing and estimates',
    'pricing.billingBody': 'MiniMax M Plan annual prices are monthly equivalents and require full-year prepayment. M3.1 Flash Preview allowances are provisional raw totals; no verified benchmark score is assigned. Factory model allowances share one pool and include multiplier-derived estimates.',
    'pricing.otherTitle': 'Other conditions',
    'pricing.otherBody': 'Muse Contributor requires data sharing and region eligibility. Taxes, region and billing term can change checkout prices. Refresh checks the pricing repository, not provider checkout pages.',

    // Detail notes (adoption reasoning shown in the detail dialog)
    'note.evidence': 'Source evidence: {date} ({kind}){from}. This is the evidence date, not the snapshot update date.',
    'note.evidenceFrom': '; derived from {source}',
    'note.kindDefault': 'source date',
    'note.chinaPair': 'The source pairs an international plan fee with a China-derived allowance estimate. International absolute token capacity was not measured independently; this is a comparison reference, not a verified international allowance.',
    'note.annualPrepay': 'Annual prepayment: {currency} {price} upfront. The displayed monthly fee is the annual price divided by 12; the allowance is not an annual token pool.',
    'note.meteredBlend': 'Metered API rate blended using the listed workload.',
    'note.devinPromo': 'SWE-2 usage does not consume the paid Devin allowance during this promotion. The $20 fee applies. No finite token rate was measured. The source lists an October 31 end date; check current billing terms.',
    'note.devinMax': 'Devin Max: 305 million measured tokens used 87% of a weekly allowance, implying 1.402 billion over four weeks. The workload was highly cached; no Pro allowance was measured.',
    'note.omen': 'Anomaly Co branding reflects its OpenCode distribution. The model developer is unverified.',
    'note.contributor': 'Contributor pricing requires data sharing and supported-region eligibility.',
    'note.futurePermanent': 'Permanent Claude Max allowance estimate effective September 14, 2026; excludes the temporary promotion.',
    'note.futureActive': 'Offer scheduled for September 14, 2026; now active in current views.',
    'note.existing': 'Existing-customer price; new customers may be ineligible.',
    'note.historical': 'Historical option. Current allowance uses the measured Opus 5 pool at the same price; the Opus 4.8 measurement is retained as evidence.',
    'note.astra20x': 'Astra Pro 20x: eight-source estimate of 953 million tokens weekly, or 3.812 billion over four weeks; account limits vary.',
    'note.astra5x': 'Astra Pro 5x: about 910 million tokens over four weeks, scaled from the Pro 20x estimate; not measured independently.',
    'note.plus': 'ChatGPT Plus: 10.3 million input and cached tokens used 26% of a weekly allowance, implying 159 million over four weeks. Output was excluded.',
    'note.luna': 'Luna Plus: 112.7 million measured tokens used about 6% of a weekly allowance, implying 7.511 billion over four weeks. Pro tiers scale that baseline; they were not measured independently.',
    'note.sol': 'Plus uses a measured baseline; Pro allowances use plan multipliers.',
    'note.openaiScale': 'Allowance scales from the Sol baseline using model credit costs and the source token mix; not measured independently.',
    'note.sonnet': 'Sonnet allowance scales from the measured Opus baseline using the source pricing ratio.',
    'note.anthropicMixed': 'Allowance combines usage samples and scaling assumptions; it is not a measured single-model limit.',
    'note.cursor': 'Allowance combines usage measurements and model-cost estimates. Standard and Fast are separate modes; promotional periods may affect samples.',
    'note.kimiK27': 'K2.7 Code: 11.9 million measured tokens used 0.76% of the ¥199 monthly pool, implying 1.568 billion tokens. Other tiers scale by official credit ratios.',
    'note.kimiK3': 'K3: 243.7 million tokens used about 84% of a weekly pool, mainly at 256K context. Five weekly pools give 1.451 billion monthly tokens for the ¥199 tier; other tiers scale from it.',
    'note.stepfun': 'Official monthly Credit pool. Workload: 85% cached input, 14.5% fresh input, 0.5% output. Models on one plan share the pool.',
    'note.mimoNight': 'Night estimate applies only from 00:00 to 08:00 Beijing time. Credits burn at 0.8×, yielding up to 25% more tokens. Models share the monthly pool.',
    'note.mimoDay': 'Daytime rate uses standard Credit burn. Models share the monthly pool; the night estimate appears under special conditions.',
    'note.glmScenario': 'GLM {scenario} scenario: official weekly credits × four at 97% caching (97% cached input, 2.5% fresh input, 0.5% output). New- and existing-customer prices differ.',
    'note.opencode': 'Allowance uses the smaller of the shared monthly dollar pool and per-model limit, divided by the blended token rate. DeepSeek uses off-peak pricing; peak allowance is lower.',
    'note.minimax': 'Published token-plan allowances. China and Global plans differ; M2.7 uses the M3 allowance estimate.',
    'note.xai': 'SuperGrok uses observed usage; other tiers use measured or inferred pools. Promotional double-allowance weeks are excluded.',
    'note.alibaba': 'China allowance comes from a usage report with no stated plan tier. Global assumes the same allowance and has low confidence.',
    'note.offpeak': 'Off-peak use increases allowance and lowers effective cost.',
    'note.peak': 'Peak use reduces allowance and raises effective cost.',

    // Condition labels (row flags / badges / CSV)
    'cond.existing': 'Existing customers',
    'cond.historical': 'Historical measurement',
    'cond.dataSharing': 'Data sharing required',
    'cond.china': 'International fee; China allowance estimate',
    'cond.chinaPlan': 'China plan',
    'cond.night': 'Night rate: 00:00–08:00 Beijing only',
    'cond.annual': 'Annual prepayment; fee shown as monthly equivalent',
    'cond.unmetered': 'Unmetered: no finite token allowance',
    'cond.unreviewed': 'Eligibility not yet reviewed',
    'cond.scheduled': 'Scheduled from {date}',
    'cond.active': 'Active since {date}',
    'cond.ends': 'Offer ends {date}',
    'cond.offpeak': 'Off-peak assumption',
    'cond.peak': 'Peak assumption',
    'cond.midpoint': 'Midpoint assumption',
    'cond.introductory': 'Introductory offer',

    // Workload basis + allowance periods (display-time maps)
    'basis.standard': 'Standard workload: 97% cached input, 2.5% fresh input, 0.5% output.',
    'basis.anthropic': 'Anthropic workload: 97% cache reads, 2.5% cache writes at the 5-minute rate, 0.5% output.',
    'basis.lowCache': 'Low-cache workload: 85% cached input, 14.5% fresh input, 0.5% output.',
    'basis.gemini': 'Gemini workload: 90% cache reads, 9.5% fresh input, 0.5% output.',
    'basis.measured': 'Raw token total; not workload-normalized. May be measured, an official token table, or derived from another raw allowance.',
    'basis.none': 'Source workload not specified.',
    'basis.unmetered': 'Unmetered access; no finite allowance measured.',
    'period.fourWeeks': 'four weeks',
    'period.monthlyPool': 'monthly pool',
    'period.unmetered': 'unmetered',

    // Range validation (model.js)
    'range.priceLabel': 'Monthly price',
    'range.scoreLabel': 'Benchmark score',
    'range.minmax': '{label}: minimum must not exceed maximum.',
    'range.nonNegative': '{label}: enter a non-negative number.',
    'range.invalid': '{label}: enter a valid score for this benchmark.',

    // Fee bands (display labels; ids stay canonical for links)
    'feeband.all': 'All fees',

    // Loading + failures
    'load.loading': 'Loading pricing snapshot…',
    'load.failedTitle': 'Data could not be loaded',
    'load.failed': 'The pricing snapshot could not be loaded.',
    'load.retry': 'Try again',
    'load.failedHint': 'Pricing data could not be loaded. Reload the page to try again.',

    // Fee band options as displayed in buttons (model.js feeBandLabel falls back)
    'feeband.0-30': '$0–$30',
    'feeband.30-100': '>$30–$100',
    'feeband.100-300': '>$100–$300',

    // Snapshot card (round 43)
    'snapshot.open': 'Snapshot',
    'snapshot.copy': 'Copy summary',
    'snapshot.download': 'Download PNG',
    'snapshot.copied': 'Summary copied.',
    'snapshot.textFooter': '{count} options, updated {date}',
    'snapshot.all': 'All plans',
    'snapshot.saved': 'Saved.',

    // Frontier tour (round 43)
    'tour.start': 'Tour',
    'tour.stop': 'End tour',
    'tour.progress': '{index} of {total}',

    // Usage simulator (round 43)
    'sim.title': 'Usage simulator',
    'sim.tokensLabel': 'Tokens a month, millions',
    'sim.readout': '{spend} a month at {tokens} million tokens',
    'sim.covered': 'Included: {allowance} tokens a month.',
    'sim.exceeds': 'Included: {allowance} tokens a month; this volume exceeds it.',
  },
};

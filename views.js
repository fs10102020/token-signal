// Device-local saved views and watchlist. Pure helpers: no DOM, no network.
// The stored record is {version:2, views:[{id,name,filters,createdAt}],
// watching:[offerIds], budgets:[...], updatedAt}. Version-1 records are read
// through the migration below instead of being discarded.
import {defaults,normalizeFilterValues} from './model.js';
import {t} from './i18n.js';

export const VIEWS_KEY = 'ts-views';
export const BUDGET_DEFAULTS = [20, 50, 100];
export const VIEWS_VERSION = 2;
const MAX_VIEWS = 50;
const MAX_NAME = 60;
const MAX_WATCH = 200;

// Built-in views: the fixed filter sets that used to be chips in the page
// header. They are not device records — no id is stored, none can be deleted or
// renamed, and they always list above the saved ones. `patch` is merged over the
// current state by applyBuiltinView in app.js, which keeps the view preferences
// (benchmark, usage, bars measure, chart mode, language) exactly as the chips
// did. `threshold` marks the one view whose score floor depends on the active
// benchmark, so it is resolved at call time and skipped on boards without one.
export const BUILTIN_VIEWS = [
  { id: 'watching', labelKey: 'quick.watching', watching: true },
  { id: 'all', labelKey: 'quick.all', patch: {} },
  { id: 'budget20', label: '≤$20', patch: { priceMin: '', priceMax: '20' } },
  { id: 'premium', label: '≥$100', patch: { priceMin: '100', priceMax: '' } },
  { id: 'intelligence', labelKey: 'quick.intelligence', threshold: true },
  { id: 'frontier', labelKey: 'quick.frontier', patch: { frontier: true } },
];

// Saved views carry data filters only: `lang` is a tab/device preference
// (?lang= > localStorage > en), so applying a view never switches the UI
// language (ADR-0007). Older stored or imported views keep a stale key here and
// lose it in sanitizeFilters below.
const KEYS = Object.keys(defaults).filter(key => key !== 'lang');

export function emptyStore() {
  return { version: VIEWS_VERSION, views: [], watching: [], budgets: [...BUDGET_DEFAULTS], updatedAt: new Date().toISOString() };
}

export function makeId() {
  return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Keep only known, correctly typed filter keys; drop anything else an import
// or an older build may carry, then run the shared model.js migration so
// retired enums (labels `all`/`nearby`) never enter a saved view.
export function sanitizeFilters(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const key of KEYS) {
    if (!Object.prototype.hasOwnProperty.call(raw, key)) continue;
    const def = defaults[key], val = raw[key];
    if (typeof def === 'boolean') {
      if (typeof val === 'boolean') out[key] = val;
      else if (val === 0 || val === 1 || val === '0' || val === '1') out[key] = val === 1 || val === '1';
    } else if (typeof def === 'number') {
      const n = Number(val);
      if (Number.isFinite(n)) out[key] = n;
    } else if (typeof val === 'string') {
      out[key] = val.slice(0, 200);
    } else if ((typeof val === 'number' && Number.isFinite(val)) || typeof val === 'boolean') {
      out[key] = String(val);
    }
  }
  return normalizeFilterValues(out);
}

// Version ladder. Each readable older version gets an explicit transform into
// the current shape; an unknown version is not silently coerced. v1 -> v2 is
// shape-compatible, so the bump only stamps the current version and proves the
// migration path instead of letting a future bump wipe saved views.
function migrateStore(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const version = Number(raw.version);
  if (version === 1) return { ...raw, version: VIEWS_VERSION };
  return version === VIEWS_VERSION ? raw : null;
}

export function sanitizeStore(raw) {
  const migrated = migrateStore(raw);
  if (!migrated) return emptyStore();
  const views = (Array.isArray(migrated.views) ? migrated.views : []).slice(0, MAX_VIEWS).map(view => {
    if (!view || typeof view !== 'object') return null;
    const name = typeof view.name === 'string' ? view.name.trim().slice(0, MAX_NAME) : '';
    if (!name) return null;
    return {
      id: typeof view.id === 'string' && /^[a-z0-9]{1,40}$/i.test(view.id) ? view.id : makeId(),
      name,
      filters: sanitizeFilters(view.filters),
      createdAt: typeof view.createdAt === 'string' ? view.createdAt.slice(0, 40) : new Date().toISOString(),
    };
  }).filter(Boolean);
  const watching = Array.isArray(migrated.watching)
    ? [...new Set(migrated.watching.filter(id => typeof id === 'string' && id.length <= 120))].slice(0, MAX_WATCH)
    : [];
  const budgets = Array.isArray(migrated.budgets) && migrated.budgets.length === 3 && migrated.budgets.every(v => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1000000)
    ? migrated.budgets.map(Number)
    : [...BUDGET_DEFAULTS];
  return { version: VIEWS_VERSION, views, watching, budgets, updatedAt: typeof migrated.updatedAt === 'string' ? migrated.updatedAt.slice(0, 40) : new Date().toISOString() };
}

export function loadStore(storage) {
  try {
    const raw = storage.getItem(VIEWS_KEY);
    return raw ? sanitizeStore(JSON.parse(raw)) : emptyStore();
  } catch { return emptyStore(); }
}

export function saveStore(storage, store) {
  const clean = sanitizeStore(store);
  clean.updatedAt = new Date().toISOString();
  storage.setItem(VIEWS_KEY, JSON.stringify(clean));
  return clean;
}

export function addView(store, name, filters) {
  const clean = String(name || '').trim().slice(0, MAX_NAME);
  if (!clean) throw new Error(t('views.errName'));
  if (store.views.length >= MAX_VIEWS) throw new Error(t('views.errLimit',{max:MAX_VIEWS}));
  if (store.views.some(v => v.name.toLowerCase() === clean.toLowerCase())) throw new Error(t('views.errDuplicate'));
  return { ...store, views: [...store.views, { id: makeId(), name: clean, filters: sanitizeFilters(filters), createdAt: new Date().toISOString() }] };
}

export function setBudgets(store, budgets) {
  return { ...store, budgets: sanitizeStore({ ...store, budgets }).budgets };
}

export function removeView(store, id) {
  return { ...store, views: store.views.filter(v => v.id !== id) };
}

export function toggleWatch(store, id) {
  const watching = store.watching.includes(id)
    ? store.watching.filter(x => x !== id)
    : [...store.watching, id].slice(0, MAX_WATCH);
  return { ...store, watching };
}

export function exportStore(store) {
  return JSON.stringify({ ...sanitizeStore(store), exportedAt: new Date().toISOString() }, null, 2);
}

// Validate an imported file before it is allowed to replace stored records.
// Version 1 files are migrated to the current record shape; any other version
// is rejected with the same localized doctrine views use everywhere.
export function parseImport(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error(t('views.errJson')); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(t('views.errBadFile'));
  const version = Number(raw.version);
  if (!Number.isInteger(version) || version < 1 || version > VIEWS_VERSION) throw new Error(t('views.errVersion',{version:String(raw.version),current:VIEWS_VERSION}));
  const clean = sanitizeStore(raw);
  const claimed = Array.isArray(raw.views) ? raw.views.length : 0;
  if (!clean.views.length && !clean.watching.length) throw new Error(t('views.errNoEntries'));
  return { store: clean, dropped: Math.max(0, claimed - clean.views.length), migrated: version < VIEWS_VERSION };
}

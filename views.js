// Device-local saved views and watchlist. Pure helpers: no DOM, no network.
// The stored record is {version:1, views:[{id,name,filters,createdAt}], watching:[offerIds], updatedAt}.
import {defaults} from './model.js';

export const VIEWS_KEY = 'ts-views';
export const BUDGET_DEFAULTS = [20, 50, 100];
export const VIEWS_VERSION = 1;
const MAX_VIEWS = 50;
const MAX_NAME = 60;
const MAX_WATCH = 200;
const KEYS = Object.keys(defaults);

export function emptyStore() {
  return { version: VIEWS_VERSION, views: [], watching: [], budgets: [...BUDGET_DEFAULTS], updatedAt: new Date().toISOString() };
}

export function makeId() {
  return 'v' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

// Keep only known, correctly typed filter keys; drop anything else an import
// or an older build may carry.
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
  return out;
}

export function sanitizeStore(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== VIEWS_VERSION) return emptyStore();
  const views = (Array.isArray(raw.views) ? raw.views : []).slice(0, MAX_VIEWS).map(view => {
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
  const watching = Array.isArray(raw.watching)
    ? [...new Set(raw.watching.filter(id => typeof id === 'string' && id.length <= 120))].slice(0, MAX_WATCH)
    : [];
  const budgets = Array.isArray(raw.budgets) && raw.budgets.length === 3 && raw.budgets.every(v => Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1000000)
    ? raw.budgets.map(Number)
    : [...BUDGET_DEFAULTS];
  return { version: VIEWS_VERSION, views, watching, budgets, updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt.slice(0, 40) : new Date().toISOString() };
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
  if (!clean) throw new Error('Enter a name for this view.');
  if (store.views.length >= MAX_VIEWS) throw new Error(`Up to ${MAX_VIEWS} saved views are kept. Delete one to add another.`);
  if (store.views.some(v => v.name.toLowerCase() === clean.toLowerCase())) throw new Error('A saved view already uses that name.');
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
export function parseImport(text) {
  let raw;
  try { raw = JSON.parse(text); } catch { throw new Error('That file is not valid JSON.'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('That file is not a Token Signal view file.');
  if (raw.version !== VIEWS_VERSION) throw new Error(`Unsupported view-file version ${String(raw.version)}; this build reads version ${VIEWS_VERSION}.`);
  const clean = sanitizeStore(raw);
  const claimed = Array.isArray(raw.views) ? raw.views.length : 0;
  if (!clean.views.length && !clean.watching.length) throw new Error('That file contains no views or watched offers.');
  return { store: clean, dropped: Math.max(0, claimed - clean.views.length) };
}

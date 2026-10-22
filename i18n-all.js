// Node-only aggregator: registers all twelve dictionaries so the unit tests,
// the i18n tooling and the browser suites see the full key space.
//
// The browser never loads this file. The page ships i18n.js (the runtime plus
// the inline English dictionary) and imports one locale chunk on demand
// (ADR-0010). This aggregator is the Node-side mirror of that registry, so
// every locale is registered before any consumer reads `messages`.

import './i18n/ar.js';
import './i18n/bn.js';
import './i18n/de.js';
import './i18n/es.js';
import './i18n/hi.js';
import './i18n/id.js';
import './i18n/ja.js';
import './i18n/pt-BR.js';
import './i18n/ru.js';
import './i18n/ur.js';
import './i18n/zh-CN.js';

export * from './i18n.js';

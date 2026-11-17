// Security-header contract shared by vercel.json, verify-production.mjs and
// the preflight unit tests. The policy lives here once so a header edit cannot
// drift between the deploy config, the verifier and the test fixture.
//
// CSP is Report-Only by decision (docs/decisions/0006-csp-report-only.md).
// Enforcing it is a separate, superseding decision: the inline theme bootstrap
// needs a hash, inline styles need 'unsafe-inline', and there is no violation
// history yet.
import { createHash } from 'node:crypto';

const SCRIPT_TAG = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
// JSON-LD and other data blocks are not executed, so script-src does not hash
// them. Only executable inline scripts belong in a CSP hash list.
const DATA_SCRIPT_TYPES = new Set(['application/ld+json', 'application/json', 'text/template']);

export function executableInlineScripts(html) {
  const scripts = [];
  for (const match of html.matchAll(SCRIPT_TAG)) {
    const attributes = match[1];
    if (/\bsrc\s*=/i.test(attributes)) continue;
    const type = attributes.match(/\btype\s*=\s*["']?([^"'\s>]+)/i)?.[1]?.toLowerCase() || 'text/javascript';
    if (DATA_SCRIPT_TYPES.has(type)) continue;
    scripts.push(match[2]);
  }
  return scripts;
}

export function scriptHash(source) {
  return `sha256-${createHash('sha256').update(source, 'utf8').digest('base64')}`;
}

// The theme bootstrap is the only executable inline script in index.html. A
// second one needs its own hash (and a policy review), so fail loudly instead
// of silently hashing the wrong block.
export function bootstrapHash(html) {
  const scripts = executableInlineScripts(html);
  if (scripts.length !== 1) {
    throw new Error(`expected exactly one executable inline script in index.html, found ${scripts.length}`);
  }
  return scriptHash(scripts[0]);
}

export function contentSecurityPolicy(hash) {
  if (!/^sha256-[A-Za-z0-9+/]+={0,2}$/.test(hash)) throw new Error(`invalid CSP script hash: ${hash}`);
  return [
    "default-src 'none'",
    `script-src 'self' '${hash}'`,
    "style-src 'self' 'unsafe-inline'",
    "connect-src 'self' https://api.github.com https://raw.githubusercontent.com",
    "img-src 'self' data: blob:",
    // The self-hosted Allo webfont is same-origin; without font-src the fetch
    // inherits default-src 'none' and the face never loads in a browser that
    // enforces the policy (it is Report-Only today, so this is a violation
    // report, not a break).
    "font-src 'self'",
    "worker-src 'self'",
    // The document links /manifest.webmanifest. Without an explicit
    // manifest-src the fetch inherits default-src 'none' and the browser blocks
    // the PWA manifest (two report-only violations in the 2026-10-23 capture).
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export function expectedHeaders(hash) {
  return {
    'content-security-policy-report-only': contentSecurityPolicy(hash),
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'strict-transport-security': 'max-age=63072000; includeSubDomains',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  };
}

const normalize = value => String(value).trim().replace(/\s+/g, ' ');

// Accepts a Fetch Headers object (or anything with .get). Returns human-readable
// failures, empty when the response carries exactly the agreed header set.
export function headerFailures(headers, expected) {
  const failures = [];
  for (const [name, value] of Object.entries(expected)) {
    const actual = headers.get(name);
    if (actual == null) failures.push(`missing ${name}`);
    else if (normalize(actual) !== normalize(value)) failures.push(`${name} differs: expected "${value}", got "${actual}"`);
  }
  const enforcing = headers.get('content-security-policy');
  if (enforcing != null) {
    failures.push(`enforcing Content-Security-Policy is present; ADR-0006 keeps CSP Report-Only until a superseding decision`);
  }
  return failures;
}

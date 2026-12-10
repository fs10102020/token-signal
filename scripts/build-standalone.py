"""Build a double-clickable HTML edition with embedded source snapshots."""
import json
import base64
import mimetypes
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parents[1]

# --- loud transformations -------------------------------------------------
# History: bare str.replace()/re.sub() calls in this build failed silently.
# The share() file:// guard never fired (anchor drifted: `async function
# share(){const url=...` no longer existed) and the `\bexport ` strip rewrote
# prose inside translation strings (share.watchTitle / share.standalone /
# toast.chartNone / toast.chartRaster in i18n.js). Every transformation below
# now goes through an assertion instead of a silent no-op.


def sub_once(text, old, new, what):
    """Replace exactly one occurrence, failing loudly if the anchor moved."""
    n = text.count(old)
    assert n == 1, f'sub_once[{what}]: expected exactly 1 anchor, found {n}: {old[:100]!r}'
    return text.replace(old, new)


def resub_once(text, pattern, new, what, flags=0):
    """re.sub that must match exactly once."""
    text2, n = re.subn(pattern, new, text, flags=flags)
    assert n == 1, f'resub_once[{what}]: expected exactly 1 match, found {n}: {pattern!r}'
    return text2


# `export` is module syntax only at column 0 in front of a declaration; it must
# never be matched mid-line, e.g. 'There is no chart to export in this view.'
EXPORT_STMT = re.compile(r'^export (?=default\b|const\b|let\b|var\b|function\b|class\b|async\b|[{\*])', re.M)
IMPORT_STMT = re.compile(r'^import .*?;\n', re.M)
EXPORTS_EXPECTED = {'i18n.js': 23, 'model.js': 60, 'chart.js': 14, 'views.js': 15, 'providers.js': 6, 'app-core.js': 26, 'app-pip.js': 1, 'app-detail.js': 1, 'app.js': 0}
IMPORTS_EXPECTED = {'i18n.js': 0, 'model.js': 1, 'chart.js': 0, 'views.js': 2, 'providers.js': 1, 'app-core.js': 3, 'app-pip.js': 2, 'app-detail.js': 3, 'app.js': 8}
# The locale list is read from i18n.js so the standalone bundle can assert that
# every locale it ships is actually inlined.
LANGS_RE = re.compile(r"^export const LANGS = \[(.*?)\];", re.M)
# English copy that the old mid-line `\bexport ` strip corrupted. If a future
# strip eats them again the build stops instead of shipping broken strings.
I18N_PROSE = [
    "'share.watchTitle': 'Share filters or export the watchlist'",
    'Use CSV export to share these results.',
    "'toast.chartNone': 'There is no chart to export in this view.'",
    'rasterized here; export SVG instead.',
]


def strip_module_syntax(name, js, exports_expected=None, imports_expected=None):
    """Remove top-level ESM syntax only; everything else must survive byte-for-byte."""
    assert not re.search(r'^export(?! )', js, re.M), f'{name}: unhandled export form (export{{ / export*); extend the stripper'
    js, n_exports = EXPORT_STMT.subn('', js)
    assert n_exports == (EXPORTS_EXPECTED[name] if exports_expected is None else exports_expected), f'{name}: stripped {n_exports} export statements, expected {EXPORTS_EXPECTED[name] if exports_expected is None else exports_expected}'
    js, n_imports = IMPORT_STMT.subn('', js)
    assert n_imports == (IMPORTS_EXPECTED[name] if imports_expected is None else imports_expected), f'{name}: stripped {n_imports} import lines, expected {IMPORTS_EXPECTED[name] if imports_expected is None else imports_expected}'
    for m in re.finditer(r'\bexport ', js):
        assert m.start() != js.rfind('\n', 0, m.start()) + 1, f'{name}: a top-level "export " survived the strip'
    return js


def escape_inline_text(text, tag):
    """Make text safe to inline inside <script>/<style>.

    A raw '</script' (or '</style') would close the element early and split the
    bundle; '<\\/' is byte-identical to '</' at runtime in JS strings,
    templates, regexes and comments, and resolves the same way in CSS. '<!--'
    would additionally flip the parser into script-data-escaped state.
    """
    out = re.sub(rf'</{tag}', lambda m: '<\\' + m.group(0)[1:], text, flags=re.I)
    out = re.sub(r'<!--', lambda m: '<\\!--', out)
    assert f'</{tag}' not in out.lower(), f'inline </{tag} escape failed'
    assert '<!--' not in out, 'inline <!-- escape failed'
    return out


def build():
    html = (root / 'index.html').read_text()
    css = (root / 'styles.css').read_text()
    # The single-file edition has no origin to fetch /assets/ from, and the
    # stylesheet is inlined rather than linked, so a url() reference would
    # resolve against file:// and 404 into the system fallback face. Inline the
    # one webfont as a data: URL; it is the only binary the CSS references.
    font_bytes = (root / 'assets/fonts/AlloVariable.woff2').read_bytes()
    font_data = 'data:font/woff2;base64,' + base64.b64encode(font_bytes).decode()
    css = sub_once(css, "url('/assets/fonts/AlloVariable.woff2')", f'url({font_data})', 'webfont inline')
    i18n_source = (root / 'i18n.js').read_text()
    i18n = strip_module_syntax('i18n.js', i18n_source)
    for needle in I18N_PROSE:
        assert needle in i18n, f'i18n prose corrupted by export strip: {needle!r}'
    # The standalone edition must stay usable offline in every language, so all
    # eleven locale chunks are inlined after the English core: each one
    # registers itself into the same dictionary table the runtime reads, so no
    # locale ever needs a network fetch.
    locale_modules = []
    for path in sorted((root / 'i18n').glob('*.js')):
        locale_modules.append(strip_module_syntax(f'i18n/{path.name}', path.read_text(), exports_expected=0, imports_expected=1))
    langs_match = LANGS_RE.search(i18n_source)
    assert langs_match is not None, 'i18n.js: `export const LANGS = [...]` not found'
    langs = re.findall(r"'([^']+)'", langs_match.group(1))
    assert len(locale_modules) == len(langs) - 1, f'expected {len(langs) - 1} locale modules, found {len(locale_modules)}'
    core = strip_module_syntax('model.js', (root / 'model.js').read_text())
    chart = strip_module_syntax('chart.js', (root / 'chart.js').read_text())
    views = strip_module_syntax('views.js', (root / 'views.js').read_text())
    providers = strip_module_syntax('providers.js', (root / 'providers.js').read_text())
    appcore = strip_module_syntax('app-core.js', (root / 'app-core.js').read_text())
    apppip = strip_module_syntax('app-pip.js', (root / 'app-pip.js').read_text())
    appdetail = strip_module_syntax('app-detail.js', (root / 'app-detail.js').read_text())
    app = strip_module_syntax('app.js', (root / 'app.js').read_text())
    # app.js imports `escapeHTML as esc`; after stripping the import, keep the local alias.
    app = 'const esc=escapeHTML;\n' + app
    # The M2 hosted init reads each file once, verifies those bytes against
    # /data/integrity.json, then parses them. Standalone has neither an origin
    # nor a sidecar manifest, so the whole fetch/verify/decode block collapses
    # to parsing the embedded payloads directly. There is deliberately no
    # `if(false)` wrapper left behind: the block is replaced, not disabled.
    host_init = (
        "    const manifestPending=fetch('/data/integrity.json',{cache:'no-store'}).catch(()=>null);\n"
        "    const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);\n"
        "    if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');\n"
        "    // One read per file: these same bytes are hashed for integrity and parsed\n"
        "    // for the render, so the check covers exactly what the page shows.\n"
        "    const [pointsBytes,metaBytes]=await Promise.all(responses.map(r=>r.arrayBuffer()));\n"
        "    await verifyIntegrity({'data/points.json':pointsBytes,'data/meta.json':metaBytes},manifestPending);\n"
        "    const decode=new TextDecoder();\n"
        "    data=JSON.parse(decode.decode(pointsBytes));meta=JSON.parse(decode.decode(metaBytes));"
    )
    inline_init = (
        "    // Standalone: the snapshot ships inline; there is no sidecar integrity\n"
        "    // manifest to verify, so parse the embedded payloads directly.\n"
        "    data=JSON.parse(document.getElementById('embedded-points').textContent);meta=JSON.parse(document.getElementById('embedded-meta').textContent);"
    )
    app = sub_once(app, host_init, inline_init, 'embedded data init (M2 fetch-once block)')
    # file:// share guard: target the real declaration (`function share(){` + newline + 2-space indent).
    app = sub_once(app, 'function share(){\n  const url=location.href;',
                   "function share(){\n  if(location.protocol==='file:'){toast(t('share.standalone'));return;}\n  const url=location.href;",
                   'share() file:// guard')
    app = sub_once(app, "history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);",
                   "try{history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);}catch{}",
                   'replaceState guard')
    # Appearance persistence may be unavailable on file://; model/theme code already guards localStorage.
    # Logo assets sit flat in assets/ (the webfont lives in assets/fonts and is
    # inlined into the CSS above), so only files belong in the logo map.
    NON_LOGO_ASSETS = {'og.png', 'icon-192.png', 'icon-512.png'}
    assets = {p.name: 'data:' + str(mimetypes.guess_type(p.name)[0]) + ';base64,' + base64.b64encode(p.read_bytes()).decode() for p in (root / 'assets').iterdir() if p.is_file() and p.name not in NON_LOGO_ASSETS}
    app = 'const assetMap=' + json.dumps(assets) + ';\n' + app
    app = sub_once(app, 'src="/assets/${esc(p.logo)}"', 'src="${assetMap[p.logo]}"', 'asset map swap')
    for cat_file, dl in [('data/aa-catalogue.json', 'aa-catalogue.json'), ('data/aa-catalogue-v5.0.1.json', 'aa-catalogue-v5.0.1.json'), ('data/aa-catalogue-v5.0.json', 'aa-catalogue-v5.0.json'), ('data/aa-catalogue-v4.3.2.json', 'aa-catalogue-v4.3.2.json'), ('data/aa-catalogue-v4.3.json', 'aa-catalogue-v4.3.json'), ('data/aa-catalogue-v4.2.json', 'aa-catalogue-v4.2.json'), ('data/vals-catalogue.json', 'vals-catalogue.json')]:
        p = root / cat_file
        if p.exists():
            catalogue = 'data:application/json;base64,' + base64.b64encode(p.read_bytes()).decode()
            # index.html currently links catalogues only through app.js templates.
            n = html.count(f'href="/{cat_file}" download')
            assert n <= 1, f'catalogue anchor appears {n}x in index.html'
            if n == 1:
                html = sub_once(html, f'href="/{cat_file}" download', f'href="{catalogue}" download="{dl}"', f'catalogue embed {dl} (html)')
            app = sub_once(app, f'href="/{cat_file}" download', f'href="{catalogue}" download="{dl}"', f'catalogue embed {dl} (app)')
    embedded = ''
    for name in ['points', 'meta']:
        payload = json.dumps(json.loads((root / f'data/{name}.json').read_text()), ensure_ascii=True).replace('<', '\\u003c')
        assert '<' not in payload, f'embedded {name} payload must not contain a raw <'
        embedded += f'<script type="application/json" id="embedded-{name}">{payload}</script>'
    favicon = 'data:image/svg+xml,' + __import__('urllib.parse', fromlist=['quote']).quote((root / 'favicon.svg').read_text())
    html = resub_once(html, r'<link rel="manifest"[^>]*>', '', 'manifest link removal')
    html = resub_once(html, r'<link rel="apple-touch-icon"[^>]*>', '', 'apple-touch-icon removal')
    # The font preload points at /assets/, which does not exist beside a file://
    # document; the face is inlined into the stylesheet instead.
    html = resub_once(html, r'<link rel="preload" href="/assets/fonts/AlloVariable\.woff2"[^>]*>', '', 'font preload removal')
    html, n_preloads = re.subn(r'<link rel="modulepreload"[^>]*>', '', html)
    assert n_preloads == 9, f'expected 9 modulepreload links removed, found {n_preloads}'
    html = sub_once(html, '/favicon.svg', favicon, 'favicon inline')
    html = sub_once(html, '<link rel="stylesheet" href="/styles.css">', '<style>' + escape_inline_text(css, 'style') + '</style>', 'css inline')
    # One explicit parts list: every stripped module must appear here or the
    # page loads with an undefined binding (the 2026-10-22 regression: app-pip.js
    # was stripped and counted but never concatenated, so nothing rendered).
    parts = [i18n, *locale_modules, core, chart, views, providers, appcore, apppip, appdetail, app]
    assert len(parts) == 1 + len(locale_modules) + 8, f'module list lost an entry: {len(parts)} parts'
    bundle = escape_inline_text('\n'.join(parts), 'script')
    for label, needle in [
        ('English dictionary', "'toast.rowCopied'"),
        ('PiP binder', 'ts-stats-card'),
        ('detail notes', 'function detailNotes('),
        ('explorer', 'function renderBars('),
    ]:
        assert needle in bundle, f'the inlined bundle is missing {label}'
    for needle in I18N_PROSE:
        assert needle in bundle, f'i18n prose lost during embedding: {needle!r}'
    for locale in langs:
        if locale == 'en':
            continue
        assert f"registerLocale('{locale}', {{" in bundle, f'standalone bundle is missing the {locale} dictionary'
    html = sub_once(html, '<script type="module" src="/app.js"></script>', embedded + '<script type="module">' + bundle + '</script>', 'module embedding')
    # Both the app-bar brand and the footer brand point at the site root; in a
    # file:// bundle neither has an origin to resolve, so both become "#".
    html, home_links = re.subn(r'href="/"', 'href="#"', html)
    assert home_links == 2, f'internal home links: expected 2 (app bar + footer), found {home_links}'
    opens, closes = html.lower().count('<script'), html.lower().count('</script')
    assert opens == closes == 5, f'script tag balance broken: {opens} opens / {closes} closes'
    return html


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    dest = pathlib.Path(argv[0]) if argv else root.parent / 'token-signal.html'
    dest.write_text(build())
    print(dest)


if __name__ == '__main__':
    main()

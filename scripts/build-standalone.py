"""Build a double-clickable HTML edition with embedded source snapshots."""
import json
import base64
import mimetypes
import pathlib
import re

root = pathlib.Path(__file__).resolve().parents[1]
html = (root / 'index.html').read_text()
css = (root / 'styles.css').read_text()
i18n = re.sub(r'\bexport ', '', (root / 'i18n.js').read_text())
core = re.sub(r'\bexport ', '', (root / 'model.js').read_text())
core = re.sub(r'^import .*?;\n', '', core, flags=re.M)
chart = re.sub(r'\bexport ', '', (root / 'chart.js').read_text())
views = re.sub(r'\bexport ', '', (root / 'views.js').read_text())
views = re.sub(r'^import .*?;\n', '', views, flags=re.M)
providers = re.sub(r'\bexport ', '', (root / 'providers.js').read_text())
app = (root / 'app.js').read_text()
app = re.sub(r'^import .*?;\n', '', app, flags=re.M)
# app.js imports `escapeHTML as esc`; after stripping the import, keep the local alias.
app = 'const esc=escapeHTML;\n' + app
start = "const responses=await Promise.all([fetch('/data/points.json'),fetch('/data/meta.json')]);"
assert start in app, 'init fetch block changed; update standalone embedding'
replacement = "data=JSON.parse(document.getElementById('embedded-points').textContent);meta=JSON.parse(document.getElementById('embedded-meta').textContent);if(false){"
app = app.replace(start, replacement)
# Close the disabled network block: replace the two lines following the fetch with a no-op close.
app = app.replace("if(responses.some(r=>!r.ok))throw new Error('Source files unavailable');", "if(false){}")
app = app.replace("[data,meta]=await Promise.all(responses.map(r=>r.json()));", "}")
app = app.replace("async function share(){const url=location.href;", "async function share(){if(location.protocol==='file:'){toast(t('share.standalone'));return;}const url=location.href;")
app = app.replace("history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);", "try{history.replaceState(null,'',location.pathname+(q?'?'+q:'')+location.hash);}catch{}")
# Appearance persistence may be unavailable on file://; model/theme code already guards localStorage.
assets={p.name:'data:'+str(mimetypes.guess_type(p.name)[0])+';base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').iterdir()}
app='const assetMap='+json.dumps(assets)+';\n'+app
app=app.replace('src="/assets/${esc(p.logo)}"', 'src="${assetMap[p.logo]}"')
for cat_file, dl in [('data/aa-catalogue.json','aa-catalogue.json'),('data/aa-catalogue-v4.3.json','aa-catalogue-v4.3.json'),('data/aa-catalogue-v4.2.json','aa-catalogue-v4.2.json')]:
  p=root/cat_file
  if p.exists():
    catalogue='data:application/json;base64,'+base64.b64encode(p.read_bytes()).decode()
    html=html.replace(f'href="/{cat_file}" download',f'href="{catalogue}" download="{dl}"')
    app=app.replace(f'href="/{cat_file}" download',f'href="{catalogue}" download="{dl}"')
embedded = ''
for name in ['points', 'meta']:
    payload = json.dumps(json.loads((root / f'data/{name}.json').read_text()), ensure_ascii=True).replace('<', '\\u003c')
    embedded += f'<script type="application/json" id="embedded-{name}">{payload}</script>'
favicon = 'data:image/svg+xml,' + __import__('urllib.parse', fromlist=['quote']).quote((root / 'favicon.svg').read_text())
html = re.sub(r'<link rel="manifest"[^>]*>', '', html)
html = re.sub(r'<link rel="apple-touch-icon"[^>]*>', '', html)
html = html.replace('/favicon.svg', favicon)
html = html.replace('<link rel="stylesheet" href="/styles.css">', '<style>' + css + '</style>')
html = html.replace('<script type="module" src="/app.js"></script>', embedded + '<script type="module">' + i18n + '\n' + core + '\n' + chart + '\n' + views + '\n' + providers + '\n' + app + '</script>')
html = html.replace('href="/"', 'href="#"')
dest = root.parent / 'token-signal.html'
dest.write_text(html)
print(dest)

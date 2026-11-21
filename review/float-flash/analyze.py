#!/usr/bin/env python3
"""Analyze captured full-frame shots around the hide-morph completion.

For every run dir under review/float-flash/runs/: load shots, crop the pill
region (docked tab) and the pre-hide card band, diff each shot against the
final steady frame, and report the diff timeline around morph completion
(mapped shot wall-clock -> page clock via meta date0/t0).

A text flash = a post-completion frame whose crop differs from the steady
docked state by much more than jpeg noise. Also flags any frame that differs
from BOTH neighbours (spike) in either region.
"""
import json, sys, pathlib
from PIL import Image, ImageChops

RUNS = pathlib.Path('/home/frontstreet/Desktop/token-signal/token-index/token-signal-source/token-signal-source/review/float-flash/runs')

def wall_of_page(meta, pnow):
    """Map page performance.now() -> Unix wall ms."""
    return meta['date0'] + (pnow - meta['t0'])

def load_run(d):
    meta = json.loads((d / 'meta.json').read_text())
    idx = json.loads((d / 'full-index.json').read_text())
    shots = []
    for i, ent in enumerate(idx):
        p = d / 'full' / f's{i:04d}.jpg'
        if p.exists():
            shots.append({'i': i, 't': ent['t'], 'ms': ent.get('ms'), 'img': Image.open(p).convert('RGB')})
    return meta, shots

def crop(img, box):
    x, y, w, h = box
    W, H = img.size
    x = max(0, int(x)); y = max(0, int(y))
    w = min(int(w), W - x); h = min(int(h), H - y)
    return img.crop((x, y, x + w, y + h))

def mad(a, b):
    """Mean absolute difference 0..255 between two RGB images."""
    d = ImageChops.difference(a, b)
    h = d.histogram()  # 256 bins x 3 channels
    total_px = a.size[0] * a.size[1]
    s = 0
    for ch in range(3):
        off = ch * 256
        s += sum((v - off) * c for v in range(off, off + 256) for c in [h[v]])
    return s / (3.0 * total_px)

def analyze(d, verbose=True):
    meta, shots = load_run(d)
    if not shots:
        print(f'{d.name}: NO SHOTS'); return
    cb, pr = meta['cardBefore'], meta['pillRect']
    pill_box = (pr['x'] - 12, pr['y'] - 12, pr['w'] + 24, pr['h'] + 24)
    band_box = (cb['x'] - 12, cb['y'] - 12, cb['w'] + 24, cb['h'] + 24)
    final = shots[-1]
    fpill, fband = crop(final['img'], pill_box), crop(final['img'], band_box)
    muts = json.loads((d / 'mutations.json').read_text())
    morph_removal = [m for m in muts if m.get('attr') == 'class' and 'morphing' in str(m.get('old', '')) and 'morphing' not in str(m.get('now', ''))]
    end_wall = wall_of_page(meta, morph_removal[0]['t']) if morph_removal else None

    rows = []
    for s in shots:
        p = mad(crop(s['img'], pill_box), fpill)
        b = mad(crop(s['img'], band_box), fband)
        rel = ((s['t'] - end_wall) if end_wall else 0)
        rows.append({'i': s['i'], 't': s['t'], 'rel': rel, 'pill': p, 'band': b})
    # spikes: differ from both neighbours in the pill crop by > 6
    spikes = []
    for k in range(1, len(rows) - 1):
        a, r, c = rows[k - 1], rows[k], rows[k + 1]
        if r['pill'] > 6 and abs(r['pill'] - a['pill']) > 6 and abs(r['pill'] - c['pill']) > 6:
            spikes.append((r, 'pill', a['pill'], c['pill']))
        if r['band'] > 6 and abs(r['band'] - a['band']) > 6 and abs(r['band'] - c['band']) > 6:
            spikes.append((r, 'band', a['band'], c['band']))
    if verbose:
        print(f'== {d.name}: {len(shots)} shots, morph removal wall={"?" if end_wall is None else round(end_wall)}')
        win = [r for r in rows if end_wall is not None and -350 <= r['rel'] <= 900]
        for r in win:
            bar = '#' * int(min(60, r['pill'] * 4))
            print(f"  s{r['i']:04d} rel={r['rel']:+6.0f}ms pill={r['pill']:6.2f} band={r['band']:6.2f} {bar}")
        for r, which, pa, pc in spikes:
            print(f"  SPIKE s{r['i']:04d} ({which}) rel={r['rel']:+.0f}ms val={r[which]:.1f} (prev {pa:.1f} next {pc:.1f})")
        if not spikes: print('  no spikes')
    return rows, spikes, meta, end_wall

if __name__ == '__main__':
    targets = sys.argv[1:] or None
    for d in sorted(RUNS.iterdir()):
        if not (d / 'meta.json').exists(): continue
        if targets and not any(t in d.name for t in targets): continue
        analyze(d)

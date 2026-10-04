#!/usr/bin/env python3
"""Generate the PWA icons and the Open Graph image from the brand mark.

Pure stdlib PNG writer so the assets are reproducible without design tools.
Run: python3 scripts/make-icons.py
"""
import pathlib
import struct
import zlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
ASSETS = ROOT / 'assets'
BG = (12, 16, 23)
PANEL = (20, 27, 37)
ACCENT = (139, 183, 255)
INK = (237, 242, 249)


def chunk(kind, data):
    body = kind + data
    return struct.pack('>I', len(data)) + body + struct.pack('>I', zlib.crc32(body) & 0xffffffff)


def write_png(path, width, height, rows):
    raw = b''.join(b'\x00' + bytes(row) for row in rows)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    path.write_bytes(png)


def rounded(x, y, rx, ry, w, h, r):
    if x < rx or y < ry or x >= rx + w or y >= ry + h:
        return False
    cx = min(max(x, rx + r), rx + w - r - 1)
    cy = min(max(y, ry + r), ry + h - r - 1)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def icon(size, bars_color=ACCENT, panel=False):
    pad = round(size * 0.02)
    radius = round(size * 0.22)
    rows = []
    bar_w = round(size * 0.085)
    heights = (0.25, 0.75, 0.42)
    centers = (size * 0.27, size * 0.5, size * 0.73)
    for y in range(size):
        row = []
        for x in range(size):
            if not rounded(x, y, 0, 0, size, size, radius):
                row += [0, 0, 0, 0]
                continue
            color = PANEL if panel else (12, 16, 23)
            for center, height in zip(centers, heights):
                bh = round(size * height)
                bx = round(center - bar_w / 2)
                by = round((size - bh) / 2)
                if rounded(x, y, bx, by, bar_w, bh, round(bar_w / 2)):
                    color = bars_color
                    break
            row += [*color, 255]
        rows.append(row)
    return rows


def og_image(width=1200, height=630):
    radius = round(width * 0.02)
    panel_w, panel_h = round(width * 0.42), round(width * 0.42)
    px, py = round((width - panel_w) / 2), round(height * 0.18)
    rows = []
    for y in range(height):
        row = []
        for x in range(width):
            color = BG
            if rounded(x, y, px, py, panel_w, panel_h, round(panel_w * 0.2)):
                color = PANEL
                bar_w = round(panel_w * 0.085)
                heights = (0.25, 0.75, 0.42)
                for ratio, height in zip((0.27, 0.5, 0.73), heights):
                    bh = round(panel_h * height)
                    bx = round(px + panel_w * ratio - bar_w / 2)
                    by = round(py + (panel_h - bh) / 2)
                    if rounded(x, y, bx, by, bar_w, bh, round(bar_w / 2)):
                        color = ACCENT
                        break
            row += [*color, 255]
        rows.append(row)
    return rows


def main():
    ASSETS.mkdir(exist_ok=True)
    write_png(ASSETS / 'icon-192.png', 192, 192, icon(192))
    write_png(ASSETS / 'icon-512.png', 512, 512, icon(512))
    write_png(ASSETS / 'og.png', 1200, 630, og_image())
    print('wrote assets/icon-192.png, assets/icon-512.png, assets/og.png')


if __name__ == '__main__':
    main()

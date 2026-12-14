#!/usr/bin/env python3
"""The pictures of the Altid Energi sign-up receipt (mail ed3), from Figma's receipt frames
(desktop 13097:691, phone 13097:880 on page 13081:2 of "Altid Hjem UX").

    python3 -I scripts/build-energi-signup-assets.py WHITE BLACK LAYOUT OUT MANIFEST

WHITE and BLACK: Figma exports of one sheet holding a 2x copy of every part, once on a white and
once on a black background. Figma flattens every export onto what lies behind the node, so the
two are needed to recover exact transparency: the corners come out transparent, never filled with
the page colour (Notion, "Sådan designer vi mails": no light squares in dark mode).
LAYOUT: JSON {name: [x, y, width, height]} of each copy on the sheet, in sheet pixels.

The questions block has two links, Altid Energi's mail and phone number. Its underlines are found
in the picture, and the lines holding them are cut into slices, so each link is its own picture
(as n1 cuts its numbers).
"""
import json
import os
import sys

import numpy as np
from PIL import Image

WHITE, BLACK, LAYOUT, OUT, MANIFEST = sys.argv[1:6]
layout = json.loads(open(LAYOUT).read())
os.makedirs(OUT, exist_ok=True)

w = np.asarray(Image.open(WHITE).convert('RGB')).astype(np.float64)
b = np.asarray(Image.open(BLACK).convert('RGB')).astype(np.float64)
assert w.shape == b.shape, 'the two sheets differ in size'
alpha = np.clip(1 - (w - b).mean(axis=2) / 255, 0, 1)
rgb = np.clip(b / np.where(alpha > 0, alpha, 1)[..., None], 0, 255)
sheet = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
sheet[alpha == 0] = 0

ROUNDED_BOTTOM = {'header_desk', 'header_mob'}
manifest = {}


def save(name, a):
    f = f'{OUT}/{name}.png'
    Image.fromarray(a).save(f, optimize=True)
    assert np.array_equal(np.asarray(Image.open(f).convert('RGBA')), a), f'{name}: the saved picture differs'
    return {'file': f'{name}.png', 'w': int(a.shape[1]), 'h': int(a.shape[0])}


def ink(a):
    """Text and underline pixels: dark and opaque."""
    return (a[..., :3].max(axis=2) < 140) & (a[..., 3] > 200)


def links_on_row(row):
    """The underlines on one pixel row: runs of ink, joined across the gaps a descender leaves."""
    xs = np.flatnonzero(row)
    groups, start, prev = [], None, None
    for x in xs:
        if start is None:
            start = prev = x
        elif x - prev > 40:
            groups.append((start, prev + 1))
            start = x
        prev = x
    if start is not None:
        groups.append((start, prev + 1))
    return [g for g in groups if g[1] - g[0] >= 150]


def quiet_row(dark, lo, hi):
    counts = dark[lo:hi].sum(axis=1)
    return lo + int(np.argmin(counts))


def underlines(a):
    """Rows with an underline: a row whose ink is mostly a few long runs, not glyphs."""
    dark = ink(a)
    found = []
    for y in range(a.shape[0]):
        row = dark[y]
        segs = np.diff(np.concatenate([[0], row.astype(int), [0]]))
        starts, ends = np.flatnonzero(segs == 1), np.flatnonzero(segs == -1)
        if any(e - s >= 100 for s, e in zip(starts, ends)):
            if not found or y - found[-1][0] > 3:
                found.append((y, links_on_row(row)))
    return found


for name, (x, y, cw, ch) in layout.items():
    a = sheet[y:y + ch, x:x + cw].copy()
    if name in ROUNDED_BOTTOM:
        assert a[-1, 0, 3] == 0 and a[-1, -1, 3] == 0, f'{name}: the bottom corners are not transparent'
    elif name != 'qr_desk':
        assert all(a[yy, xx, 3] == 0 for yy, xx in [(0, 0), (0, -1), (-1, 0), (-1, -1)]), f'{name}: a corner is not transparent'
    opaque = a[..., 3] > 250
    black = ((a[..., :3].max(axis=2) < 20) & opaque).sum() / max(opaque.sum(), 1)
    assert black < 0.05, f'{name}: {black:.0%} black, Figma left part of the picture out'

    if not name.startswith('ask_'):
        manifest[name] = save(name, a)
        continue

    dark = ink(a)
    lines = underlines(a)
    assert lines, f'{name}: no link underline found'
    bands = []
    for uy, links in lines:
        top = quiet_row(dark, uy - 50, uy - 30)
        bottom = quiet_row(dark, uy + 3, uy + 20)
        if bands and top < bands[-1]['bottom']:
            top = bands[-1]['bottom']
        bands.append({'top': top, 'bottom': bottom, 'links': [(max(l - 6, 0), min(r + 6, cw)) for l, r in links]})
    n_links = sum(len(bd['links']) for bd in bands)
    assert n_links == 2, f'{name}: expected the mail and the phone link, found {n_links}'

    parts = {'top': save(f'{name}_top', a[:bands[0]['top']]), 'rows': [], 'width': cw}
    link_no = 0
    for i, bd in enumerate(bands):
        if i and bd['top'] > bands[i - 1]['bottom']:
            parts['rows'].append([dict(save(f'{name}_gap{i}', a[bands[i - 1]['bottom']:bd['top']]), link=None)])
        edges = [0]
        for l, r in bd['links']:
            edges += [l, r]
        edges.append(cw)
        row = []
        for j in range(len(edges) - 1):
            l, r = edges[j], edges[j + 1]
            if r <= l:
                continue
            is_link = j % 2 == 1
            cellname = f'{name}_r{i}_{j}'
            row.append(dict(save(cellname, a[bd['top']:bd['bottom'], l:r]), link=link_no if is_link else None))
            if is_link:
                link_no += 1
        parts['rows'].append(row)
    parts['bottom'] = save(f'{name}_bottom', a[bands[-1]['bottom']:])
    # The block's colour, tiled behind each row of slices: slices of different widths scale to
    # heights a fraction of a pixel apart, and a picture is not recoloured by Gmail's dark mode.
    fill = a[bands[0]['top'], 4]
    assert fill[3] == 255
    parts['px'] = save('px_ask', np.tile(fill, (4, 4, 1)))
    manifest[name] = parts
    print(f'{name}: bands {[(bd["top"], bd["bottom"], bd["links"]) for bd in bands]}')

with open(MANIFEST, 'w') as f:
    json.dump(manifest, f, indent=2)
    f.write('\n')
for k, v in manifest.items():
    print(k, v if 'file' in v else f'{len(v["rows"])} rows')

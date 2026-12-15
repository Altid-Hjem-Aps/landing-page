"""The animated headers of the December mails: mail 1's gift tips (Figma 13560:502: 0, -4, 4, -2
degrees from its bottom, then still) and mail 9's three phones sink and slide back in, one after the
other. Frame 1 is the still Figma header, the only frame Outlook on a computer shows.

    python3 -I scripts/build-energi-header-gifs.py LAYER_DIR public/email/energi/december/v3 OUT_DIR

LAYER_DIR holds Figma exports at 2x of each header with the moving layers hidden (gift-desk-bg,
gift-mob-bg, ny-desk-bg, ny-mob-bg) and of each moving layer alone in a frame the header's size:
gift-{desk,mob}-gift and ny-{desk,mob}-{left,right,center}, each twice, without fill (Figma's
canvas grey) and on black (name-k.png), from which the layer's transparency is recovered. Headers:
13097:3 and 13097:220 (mail 1), 14419:866 and 14419:1095 (mail 9). The headers' rounded corners
come from the still PNG headers in V3_DIR. Writes header_ed1_{desk,mob}.gif, header_ed9_{desk,mob}.gif.
"""
import sys, math
import numpy as np
from PIL import Image

L, V3, OUT = sys.argv[1:4]
F_BG = 245.0  # Figma's canvas grey behind an export without fill


def unmatte(name):
    f = np.asarray(Image.open(f'{L}/{name}.png').convert('RGB'), dtype=np.float64)
    k = np.asarray(Image.open(f'{L}/{name}-k.png').convert('RGB'), dtype=np.float64)
    a = 1.0 - (f - k).mean(axis=2) / F_BG
    a = np.clip(a, 0, 1)
    # Keep only the layer itself: its frame's clipped edge leaves a faint line otherwise.
    ys, xs = np.nonzero(a > 0.5)
    m = 8
    keep = np.zeros_like(a, dtype=bool)
    keep[max(0, ys.min() - m):ys.max() + m, max(0, xs.min() - m):xs.max() + m] = True
    edge = 3
    keep[:edge, :] = keep[-edge:, :] = False
    keep[:, :edge] = keep[:, -edge:] = False
    a[~keep] = 0
    rgb = np.where(a[..., None] > 1e-3, k / np.maximum(a[..., None], 1e-3), 0)
    out = np.dstack([np.clip(rgb, 0, 255), a * 255]).astype(np.uint8)
    return Image.fromarray(out)


def mask_of(header):
    return Image.open(f'{V3}/{header}.png').split()[3]


def frame(bg, layers, mask):
    c = bg.copy()
    for im, dx, dy in layers:
        c.alpha_composite(im, (int(round(dx)), int(round(dy)))) if dx >= 0 and dy >= 0 else c.alpha_composite(shift(im, dx, dy))
    c.putalpha(mask)
    return c


def shift(im, dx, dy):
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    out.paste(im, (int(round(dx)), int(round(dy))), im)
    return out


def to_gif(frames, durations, path, loop=0):
    # One palette for every frame, from the frames together, so colours do not flicker.
    w, h = frames[0].size
    strip = Image.new('RGB', (w, h * min(len(frames), 4)))
    for i, f in enumerate(frames[:: max(1, len(frames) // 4)][:4]):
        strip.paste(f.convert('RGB'), (0, h * i))
    pal = strip.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    out = []
    for f in frames:
        q = f.convert('RGB').quantize(palette=pal, dither=Image.Dither.NONE)
        q = q.copy()
        p = q.getpalette()[: 255 * 3] + [0, 0, 0]
        q.putpalette(p)
        a = np.asarray(f.split()[3])
        arr = np.asarray(q).copy()
        arr[a < 128] = 255
        g = Image.fromarray(arr, mode='P') if False else Image.frombytes('P', (arr.shape[1], arr.shape[0]), arr.tobytes())
        g.putpalette(p)
        out.append(g)
    out[0].save(path, save_all=True, append_images=out[1:], duration=durations, loop=loop,
                transparency=255, disposal=1, optimize=False)


def ease_out(t):
    return 1 - (1 - t) ** 3


def ease_in(t):
    return t ** 3


def gift(size, pivot):
    bg = Image.open(f'{L}/gift-{size}-bg.png').convert('RGBA')
    g = unmatte(f'gift-{size}-gift')
    mask = mask_of(f'header_ed1_{size}')
    px, py = pivot
    # Figma: 0, -4, 4, -2 degrees, 90 ms each, from the bottom (positive is counter-clockwise, as in PIL).
    seq = [(0, 2200), (-2, 45), (-4, 45), (0, 45), (4, 45), (4, 45), (1, 45), (-2, 45), (-2, 45), (-1, 45)]
    frames, durs = [], []
    for angle, d in seq:
        r = g.rotate(angle, resample=Image.BICUBIC, center=(px, py))
        c = bg.copy(); c.alpha_composite(r); c.putalpha(mask)
        frames.append(c); durs.append(d)
    to_gif(frames, durs, f'{OUT}/header_ed1_{size}.gif')


def phones(size):
    bg = Image.open(f'{L}/ny-{size}-bg.png').convert('RGBA')
    mask = mask_of(f'header_ed9_{size}')
    lay = {k: unmatte(f'ny-{size}-{k}') for k in ['left', 'right', 'center']}
    h = bg.size[1]
    drop = {k: h - lay[k].split()[3].getbbox()[1] + 8 for k in lay}  # far enough to leave the header
    order = [('left', 0), ('right', 70), ('center', 140)]
    step = 40
    frames, durs = [], []

    def at(offsets):
        c = bg.copy()
        for k in ['left', 'right', 'center']:
            c.alpha_composite(shift(lay[k], 0, offsets[k]))
        c.putalpha(mask)
        return c
    frames.append(at({k: 0 for k in lay})); durs.append(2600)
    # Out: all three sink together.
    for t in [0.33, 0.66, 1.0]:
        frames.append(at({k: drop[k] * ease_in(t) for k in lay})); durs.append(step)
    durs[-1] = 200
    # In: one after the other, easing out.
    total = 140 + 520
    for ms in range(step, total + step, step):
        off = {}
        for k, delay in order:
            t = min(1, max(0, (ms - delay) / 520))
            off[k] = drop[k] * (1 - ease_out(t))
        frames.append(at(off)); durs.append(step)
    to_gif(frames, durs, f'{OUT}/header_ed9_{size}.gif')


# Pivot: the gift's bottom centre in Figma (gift bounds x 175..425, bottom 482.77 at 600 wide; mob 113..277, bottom 315.8), times 2.
gift('desk', (600, 965.5))
gift('mob', (390, 631.6))
phones('desk')
phones('mob')

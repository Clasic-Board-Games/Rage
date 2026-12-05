#!/usr/bin/env python3
"""
Builds the Tantrum logos and key art as SVG, with every letter converted to outlines,
so the files need no web fonts.

    pip install fonttools brotli
    # fonts (OFL, from Google Fonts or the @fontsource npm packages):
    #   big-shoulders-display-latin-900-normal.woff2, big-shoulders-display-latin-800-normal.woff2,
    #   nunito-latin-900-normal.woff2
    python3 docs/brand/build.py <font-dir> <out-dir>
    node docs/brand/render.js <out-dir> <png-dir> icon.svg:512x512:icon-512.png ...

Everything here is original artwork for this game: a ticked-off flame on a card that is
blowing up, and a wordmark in Big Shoulders Display Black.
"""
import os
import sys

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

FONT_DIR, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)

BSD900 = TTFont(os.path.join(FONT_DIR, 'big-shoulders-display-latin-900-normal.woff2'))
BSD800 = TTFont(os.path.join(FONT_DIR, 'big-shoulders-display-latin-800-normal.woff2'))
NUNITO = TTFont(os.path.join(FONT_DIR, 'nunito-latin-900-normal.woff2'))


def text_path(font, text, size, x=0.0, y=0.0, track=0.0, skew=0.0):
    """SVG path data for `text` with its baseline at y, starting at x. Returns (d, width)."""
    gs = font.getGlyphSet()
    cmap = font.getBestCmap()
    upm = font['head'].unitsPerEm
    s = size / upm
    pen = SVGPathPen(gs)
    cx = 0.0
    for ch in text:
        if ch == ' ':
            cx += gs[cmap[32]].width * s + track
            continue
        g = gs[cmap[ord(ch)]]
        # font units, y up -> SVG, y down; optional forward slant
        tp = TransformPen(pen, (s, 0, -s * skew, -s, x + cx, y))
        g.draw(tp)
        cx += g.width * s + track
    return pen.getCommands(), cx - track


def write(name, body, w, h, extra_defs=''):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}"><defs>{DEFS}{extra_defs}</defs>{body}</svg>\n'
    with open(os.path.join(OUT, name), 'w') as f:
        f.write(svg)


INK = '#140c0b'
DEFS = '''
<linearGradient id="fire" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe14a"/><stop offset=".45" stop-color="#ff8a1a"/><stop offset="1" stop-color="#ff2a1f"/></linearGradient>
<linearGradient id="card" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5a2e"/><stop offset="1" stop-color="#b3120a"/></linearGradient>
<linearGradient id="flame" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3a8"/><stop offset=".55" stop-color="#ffc21a"/><stop offset="1" stop-color="#ff7a12"/></linearGradient>
<radialGradient id="glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb21a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb21a" stop-opacity="0"/></radialGradient>
<clipPath id="cardclip"><rect width="110" height="156" rx="12"/></clipPath>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="6" stdDeviation="6" flood-color="#000" flood-opacity=".55"/></filter>
<radialGradient id="night" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#3a1f1c"/><stop offset=".6" stop-color="#1a1110"/><stop offset="1" stop-color="#0b0807"/></radialGradient>
'''


def burst(cx, cy, r1, r2, n=14, rot=0.0):
    import math
    pts = []
    for i in range(n * 2):
        a = rot + i * math.pi / n
        r = r1 if i % 2 == 0 else r2 * (0.86 if i % 4 == 1 else 1.0)
        pts.append(f'{cx + math.cos(a) * r:.1f},{cy + math.sin(a) * r:.1f}')
    return ' '.join(pts)


def mark(x=0, y=0, s=1.0, sparks=True):
    """The Tantrum mark in a 120x120 box: an exploding star, a tilted card, and an angry flame."""
    flame = ('M60 22c3 14 18 20 21 36 4 19-8 34-21 34s-26-12-23-29c2-11 9-15 11-26 6 5 9 12 8 20 7-10 8-23 4-35z')
    eyes = ('M47.5 63l12 4.5-1.8 4.6c-4.4.6-8.8-2.4-10.2-9.1zM72.5 63l-12 4.5 1.8 4.6c4.4.6 8.8-2.4 10.2-9.1z')
    mouth = 'M52 82c4.5-4 11.5-4 16 0l-2.4 2.6c-3.4-2.4-7.8-2.4-11.2 0z'
    sp = ''
    if sparks:
        sp = (f'<path d="M14 30l9 5-7 2zM104 22l-5 10-2-7zM109 92l-11-3 7-4zM18 96l8-8-1 8z" fill="#ffd23a"/>'
              f'<path d="M100 54l10-2-8 6zM10 62l10 1-9 4z" fill="#ff8a1a"/>')
    return (f'<g transform="translate({x} {y}) scale({s})">'
            f'<circle cx="60" cy="60" r="58" fill="url(#glow)"/>'
            f'<polygon points="{burst(60, 60, 57, 38, 12, 0.2)}" fill="#ffb21a" stroke="{INK}" stroke-width="3" stroke-linejoin="round"/>'
            f'{sp}'
            f'<g transform="rotate(-12 60 62)"><rect x="31" y="18" width="58" height="84" rx="8" fill="url(#card)" stroke="#fff" stroke-width="4.5"/>'
            f'<path d="{flame}" fill="url(#flame)" stroke="{INK}" stroke-width="2.6" stroke-linejoin="round" transform="translate(0 -2) scale(1) "/>'
            f'<path d="{eyes}" fill="{INK}"/><path d="{mouth}" fill="{INK}"/></g>'
            '</g>')


def wordmark(x, y, size, outline=True, shadow=True, crack=True, light_ink=False):
    """TANTRUM in fire, slanted, with a heavy outline, a hard shadow and a lightning crack."""
    d, w = text_path(BSD900, 'TANTRUM', size, x, y, track=size * 0.01, skew=0.18)
    sw = size * 0.075
    out = ''
    if shadow:
        out += f'<path d="{d}" transform="translate({size*0.035:.1f} {size*0.05:.1f})" fill="#7a0d07" stroke="#7a0d07" stroke-width="{sw:.1f}" stroke-linejoin="round"/>'
    if outline:
        out += f'<path d="{d}" fill="none" stroke="{"#fff" if light_ink else INK}" stroke-width="{sw:.1f}" stroke-linejoin="round"/>'
    out += f'<path d="{d}" fill="url(#fire)"/>'
    if crack:
        # a jagged crack through the letters, clipped to the letter shapes
        top, bot = y - size * 0.74, y
        cid = f'wm{int(x)}{int(y)}'
        zig = (f'M{x - 10},{top + (bot-top)*0.52} L{x + w*0.22},{top + (bot-top)*0.40} L{x + w*0.34},{top + (bot-top)*0.62} '
               f'L{x + w*0.52},{top + (bot-top)*0.46} L{x + w*0.63},{top + (bot-top)*0.66} L{x + w*0.80},{top + (bot-top)*0.44} L{x + w + 20},{top + (bot-top)*0.58} '
               f'L{x + w + 20},{top + (bot-top)*0.63} L{x + w*0.80},{top + (bot-top)*0.50} L{x + w*0.63},{top + (bot-top)*0.73} L{x + w*0.52},{top + (bot-top)*0.53} '
               f'L{x + w*0.34},{top + (bot-top)*0.69} L{x + w*0.22},{top + (bot-top)*0.47} L{x - 10},{top + (bot-top)*0.58} Z')
        out += f'<clipPath id="{cid}"><path d="{d}"/></clipPath><path d="{zig}" fill="{INK}" clip-path="url(#{cid})"/>'
    return out, w


# ---------------------------------------------------------------- mark and icons
write('logo-mark.svg', mark(), 120, 120)
write('favicon.svg', mark(sparks=False), 120, 120)
write('icon.svg', f'<rect width="120" height="120" rx="26" fill="url(#night)"/>{mark(8, 8, 104/120)}', 120, 120)
write('icon-maskable.svg', f'<rect width="120" height="120" fill="url(#night)"/>{mark(18, 18, 84/120)}', 120, 120)

# ---------------------------------------------------------------- wordmark, horizontal and stacked lockups
wm, w = wordmark(10, 118, 150)
write('wordmark.svg', wm, int(w + 34), 140)
wm, w = wordmark(150, 128, 150)
write('logo-horizontal.svg', mark(0, 6, 1.1) + wm, int(150 + w + 30), 150)

tag, tw = text_path(BSD800, 'BID IT. TAKE IT. LOSE IT.', 34, 0, 0, track=6)
wm, w = wordmark(30, 400, 170)
lock_w = int(w + 70)
write('logo-stacked.svg', mark(lock_w / 2 - 125, 0, 250 / 120) + wm +
      f'<path d="{text_path(BSD800, "BID IT. TAKE IT. LOSE IT.", 34, (lock_w - tw) / 2, 470, track=6)[0]}" fill="#ffd9b8"/>', lock_w, 500)

# ---------------------------------------------------------------- key art
def fan(cx, cy, scale=1.0):
    """A fan of five cards in Tantrum's suits, for key art."""
    suits = [('#2d7ff0', '#123f8a', '7'), ('#27a85a', '#11602f', '12'), ('#f5c21b', '#8a6a00', '15'), ('#9255e0', '#4b2287', '3'), ('#25c6d6', '#0d6b75', '9')]
    out = ''
    for i, (c, dk, r) in enumerate(suits):
        a = (i - 2) * 13
        num, nw = text_path(BSD900, r, 38, 0, 0)
        out += (f'<g transform="translate({cx} {cy}) scale({scale}) rotate({a}) translate(-55 -230)">'
                f'<rect width="110" height="156" rx="12" fill="{c}" stroke="#fff" stroke-width="5" filter="url(#sh)"/>'
                f'<path d="M0 60 L110 0 L110 156 L0 156Z" fill="{dk}" opacity=".35" clip-path="url(#cardclip)"/>'
                f'<path d="{num}" transform="translate(12 42)" fill="#fff"/></g>')
    return out


def cover(name, w, h, with_word):
    bg = f'<rect width="{w}" height="{h}" fill="url(#night)"/>'
    rays = ''.join(f'<polygon points="{w*(0.70 if with_word else 0.5)},{h*0.42} {w*(0.70 if with_word else 0.5) + 2000*__import__("math").cos(a):.0f},{h*0.42 + 2000*__import__("math").sin(a):.0f} {w*(0.70 if with_word else 0.5) + 2000*__import__("math").cos(a+0.12):.0f},{h*0.42 + 2000*__import__("math").sin(a+0.12):.0f}" fill="#ff6a1a" opacity=".07"/>' for a in [i * 0.42 for i in range(15)])
    cx = w * (0.70 if with_word else 0.5)
    art = fan(cx, h * 1.02, h / 330) + mark(cx - h * 0.30, h * 0.12, h * 0.60 / 120)
    body = bg + rays + art
    if with_word:
        wm, ww = wordmark(0, 0, h * 0.30)
        scale = min(1.0, (w * 0.46) / ww)
        body += f'<g transform="translate({w*0.05:.0f} {h*0.62:.0f}) scale({scale:.3f})">{wm}</g>'
        tg, tgw = text_path(BSD800, 'BID IT. TAKE IT. LOSE IT.', h * 0.06, 0, 0, track=h * 0.01)
        body += f'<path d="{tg}" transform="translate({w*0.055:.0f} {h*0.75:.0f})" fill="#ffd9b8"/>'
    write(name, body, w, h)


cover('cover.svg', 1600, 900, False)
cover('banner-wide.svg', 1600, 600, True)
cover('banner.svg', 1600, 900, True)
print('wrote', sorted(os.listdir(OUT)))

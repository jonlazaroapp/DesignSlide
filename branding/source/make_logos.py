"""Write the DesignSlide logo SVGs into branding/logo, with the wordmark's letters as outlines (no font needed)."""
import os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

FONT = sys.argv[1]; OUT = sys.argv[2]
os.makedirs(OUT, exist_ok=True)
GOLD, NAVY, WHITE = '#f2b33d', '#121226', '#ffffff'
BODY = 'M6 30C30 6 72 6 98 30 72 54 30 54 6 30ZM96 30 116 13V47Z'
EYE = 'M42 21 42 39 58 30Z'   # drawn the other way round, so it is a hole and the tail joins the body cleanly

f = TTFont(FONT); gs = f.getGlyphSet(); cmap = f.getBestCmap(); hmtx = f['hmtx']
upm = f['head'].unitsPerEm; cap = f['OS/2'].sCapHeight

def text_path(txt, size, x0, base, ls=-0.01):
    """the letters as one SVG path, at font size `size`, starting at x0 on baseline `base`"""
    k = size / upm; pen = SVGPathPen(gs); x = x0
    for ch in txt:
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, x, base)))
        x += hmtx[g][0] * k + ls * size
    return pen.getCommands(), x - ls * size

def mark(fill, x=0, y=0, s=1, hole=True):
    # the eye is a hole, so the mark sits on any background
    t = f' transform="translate({x:g} {y:g}) scale({s:g})"' if (x or y or s != 1) else ''
    return f'<path{t} fill="{fill}" d="{BODY} {EYE}"/>' if hole else f'<g{t}><path fill="{fill}" d="{BODY}"/></g>'

def svg(w, h, body, title):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w:g} {h:g}" width="{w:g}" height="{h:g}" role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n'

def save(name, s):
    open(os.path.join(OUT, name), 'w').write(s)

# the mark alone (the ichthys fish), 120 x 60 with a little room
for nm, col in [('gold', GOLD), ('navy', NAVY), ('white', WHITE)]:
    save(f'designslide-mark-{nm}.svg', svg(124, 64, mark(col, 2, 2), 'DesignSlide'))

# the logo: mark + wordmark, laid out as in the app (mark 44x22 beside 19px Archivo Black, 10px apart)
F = 100; mw, mh = 44 / 19 * F, 22 / 19 * F; gap = 10 / 19 * F; pad = 0.2 * F
base = pad + cap / upm * F + (mh - cap / upm * F) / 2   # letters centred on the mark
def logo(markcol, textcol):
    d, x1 = text_path('DesignSlide', F, pad + mw + gap, base)
    w, h = x1 + pad, mh + 2 * pad
    return svg(round(w, 1), round(h, 1), mark(markcol, pad, pad, mw / 120) + f'<path fill="{textcol}" d="{d}"/>', 'DesignSlide')
save('designslide-logo-for-dark-backgrounds.svg', logo(GOLD, WHITE))
save('designslide-logo-for-light-backgrounds.svg', logo(GOLD, NAVY))
save('designslide-logo-navy.svg', logo(NAVY, NAVY))
save('designslide-logo-white.svg', logo(WHITE, WHITE))

# stacked: mark above the name, for square spaces
d, x1 = text_path('DesignSlide', F, 0, 0)
tw = x1; W = max(tw, 1.5 * mw) + 2 * pad; mx = (W - 1.5 * mw) / 2
d, _ = text_path('DesignSlide', F, (W - tw) / 2, pad + 1.5 * mh + 0.15 * F + cap / upm * F)
H = pad + 1.5 * mh + 0.15 * F + cap / upm * F + abs(f['hhea'].descent) / upm * F + pad   # room for the g's tail
for nm, mc, tc in [('for-dark-backgrounds', GOLD, WHITE), ('for-light-backgrounds', GOLD, NAVY)]:
    save(f'designslide-logo-stacked-{nm}.svg', svg(round(W, 1), round(H, 1), mark(mc, mx, pad, 1.5 * mw / 120) + f'<path fill="{tc}" d="{d}"/>', 'DesignSlide'))

# the app icon: the mark on a navy rounded square, as on phones and the browser tab
save('designslide-app-icon.svg', svg(64, 64, f'<rect width="64" height="64" rx="14" fill="{NAVY}"/>' + mark(GOLD, 6, 19, .44), 'DesignSlide app icon'))
print('ok')

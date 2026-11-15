#!/usr/bin/env python3
"""Build assets/read/rd-glyphs.js: the Bravura glyphs the Read room's stave draws.

Bravura is by Steinberg, under the SIL Open Font License 1.1. The outlines come from
VexFlow's copy (src/fonts/bravura_glyphs.ts in the vexflow npm package, 4.2.5), where one
staff space is 360 outline units. We convert each to an SVG path in staff spaces, y down,
origin on the glyph's baseline, so the stave can place it with a single transform.

  npm install vexflow@4.2.5
  python3 tools/read-build-glyphs.py node_modules/vexflow/src/fonts/bravura_glyphs.ts \
      plugin/leithbass-members/assets/read/rd-glyphs.js

1.14.0 added the diamond noteheads (harmonics). The list is the whole set the stave uses.
"""
import re, sys, json
SRC, OUT = sys.argv[1], sys.argv[2]
NAMES = """gClef fClef noteheadWhole noteheadHalf noteheadBlack restWhole restHalf restQuarter
rest8th rest16th flag8thUp flag8thDown flag16thUp flag16thDown accidentalSharp accidentalFlat
accidentalNatural accidentalDoubleSharp accidentalDoubleFlat timeSig0 timeSig1 timeSig2 timeSig3
timeSig4 timeSig5 timeSig6 timeSig7 timeSig8 timeSig9 timeSigCommon timeSigCutCommon augmentationDot
segno coda dynamicPiano dynamicForte dynamicMezzo articAccentAbove articStaccatoAbove
articTenutoAbove fermataAbove noteheadXBlack noteheadXHalf noteheadXWhole repeat1Bar
noteheadDiamondBlack noteheadDiamondHalf noteheadDiamondWhole""".split()
text = open(SRC).read()
U = 360.0  # outline units per staff space
def num(v):
    s = ('%.3f' % (v / U)).rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s
out = {}
for n in NAMES:
    m = re.search(r'^    %s: \{(.*?)^    \}' % n, text, re.S | re.M)
    if not m: sys.exit('missing glyph ' + n)
    body = m.group(1)
    o = re.search(r"o: '([^']*)'", body).group(1).split()
    xmax = float(re.search(r'x_max: (-?[\d.]+)', body).group(1)) * 1.44
    d, i = [], 0
    while i < len(o):
        c = o[i]; i += 1
        if c in 'ml':
            x, y = float(o[i]), float(o[i+1]); i += 2
            d.append('%s%s %s' % (c.upper(), num(x), num(-y)))
        elif c == 'q':
            x, y, x1, y1 = map(float, o[i:i+4]); i += 4
            d.append('Q%s %s %s %s' % (num(x1), num(-y1), num(x), num(-y)))
        elif c == 'b':
            x, y, x1, y1, x2, y2 = map(float, o[i:i+6]); i += 6
            d.append('C%s %s %s %s %s %s' % (num(x1), num(-y1), num(x2), num(-y2), num(x), num(-y)))
        elif c == 'z':
            d.append('Z')
    out[n] = {'d': ''.join(d), 'w': float(num(xmax))}
js = ("/* Bravura glyphs for the Read room's stave. Bravura is by Steinberg Media Technologies,\n"
      "   under the SIL Open Font License 1.1 (see CREDITS.txt). Paths are in staff spaces, y down,\n"
      "   built by tools/read-build-glyphs.py. Do not edit by hand. */\n"
      "window.RDGlyphs = " + json.dumps(out, separators=(',', ':')) + ";\n")
open(OUT, 'w').write(js)
print(len(out), 'glyphs,', len(js), 'bytes')

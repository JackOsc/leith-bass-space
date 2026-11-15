#!/usr/bin/env python3
"""Build assets/read/rd-guide.js, the Read room's Guide, from the course text.

The course text is Markdown (claude/read-course-text.md in the Project): '#' starts a part,
'## Title {#id}' a page, '###' a heading inside a page. Paragraphs, **bold**, *italic*, lists,
tables and callouts ('> Label: text') become HTML in the house's Guide classes. A directive on a
line of its own becomes a figure the page draws:

  ::: stave {json} | caption      notation, drawn by rd-stave.js
  ::: neck {json} | caption       a fretboard, drawn by lbs-bass.js
  ::: keys {json} | caption       a piano keyboard
  ::: circle {json} | caption     the circle of fifths
  ::: dojo {json}                 a button that opens the Dojo on that drill
  ::: path {json} | caption       the player's own path through the Sight read levels (1.14.0)

In running text, [[id]] links to another page by its title and [[id|words]] with other words
(1.14.0). A link to a page that doesn't exist stops the build.

Usage: python3 tools/read-build-guide.py read-course-text.md plugin/leithbass-members/assets/read/rd-guide.js
"""
import html, json, re, sys

SRC, OUT = sys.argv[1], sys.argv[2]
text = open(SRC, encoding='utf-8').read()
text = re.sub(r'<!--.*?-->', '', text, flags=re.S)

meta = {}
m = re.match(r'^---\n(.*?)\n---\n', text, re.S)
if m:
    for line in m.group(1).splitlines():
        k, _, v = line.partition(':')
        meta[k.strip()] = v.strip()
    text = text[m.end():]


# every page's title, first, so a page can link to one that comes after it
TITLES = {}
for _m in re.finditer(r'^## (.+?)\s*\{#([a-z0-9-]+)\}\s*$', text, re.M):
    TITLES[_m.group(2)] = _m.group(1).strip()


def link(m):
    pid, words = m.group(1), m.group(2)
    if pid not in TITLES:
        sys.exit('a link to a page that does not exist: [[%s]]' % pid)
    return '<a class="rd-g-ref" href="#guide/%s" data-go="%s">%s</a>' % (pid, pid, words or html.escape(TITLES[pid], quote=False))


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r'\[\[([a-z0-9-]+)(?:\|([^\]]+))?\]\]', link, s)
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'(?<![*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)', r'<i>\1</i>', s)
    s = re.sub(r'`(.+?)`', r'<code>\1</code>', s)
    return s


parts, figs = [], []
part = page = None
block = []          # lines of the paragraph, list or table being gathered
kind = None


def flush():
    global block, kind
    if not block or page is None:
        block, kind = [], None
        return
    if kind == 'p':
        page['html'].append('<p>' + inline(' '.join(block)) + '</p>')
    elif kind == 'ul':
        page['html'].append('<ul>' + ''.join('<li>' + inline(x) + '</li>' for x in block) + '</ul>')
    elif kind == 'ol':
        page['html'].append('<ol>' + ''.join('<li>' + inline(x) + '</li>' for x in block) + '</ol>')
    elif kind == 'table':
        rows = [[c.strip() for c in r.strip().strip('|').split('|')] for r in block]
        head, body = rows[0], [r for r in rows[2:]]
        h = '<div class="he-table"><table><thead><tr>' + ''.join('<th>' + inline(c) + '</th>' for c in head) + '</tr></thead><tbody>'
        h += ''.join('<tr>' + ''.join('<td>' + inline(c) + '</td>' for c in r) + '</tr>' for r in body) + '</tbody></table></div>'
        page['html'].append(h)
    elif kind == 'dojo':
        page['html'].append('<p class="rd-g-dojo">' + ''.join(block) + '</p>')
    block, kind = [], None


for raw in text.splitlines():
    line = raw.rstrip()
    if line.startswith('# '):
        flush()
        part = {'title': line[2:].strip(), 'pages': []}
        parts.append(part)
        page = None
        continue
    mm = re.match(r'^## (.+?)\s*\{#([a-z0-9-]+)\}\s*$', line)
    if mm:
        flush()
        page = {'id': mm.group(2), 'title': mm.group(1).strip(), 'html': []}
        part['pages'].append(page)
        continue
    if line.startswith('### '):
        flush()
        page['html'].append('<h3 class="he-g-h">' + inline(line[4:]) + '</h3>')
        continue
    md = re.match(r'^::: (stave|neck|keys|circle|dojo|path) (\{.*\})\s*(?:\|\s*(.*))?$', line)
    if md:
        kindname, spec, cap = md.group(1), json.loads(md.group(2)), (md.group(3) or '').strip()
        if kindname == 'dojo':
            if kind != 'dojo':
                flush()
                kind = 'dojo'
            label = spec.pop('label', 'Try it in the Dojo')
            block.append('<button type="button" class="he-btn is-quiet rd-g-try" data-dojo="' + html.escape(json.dumps(spec, separators=(',', ':'))) + '">' + inline(label) + '</button>')
            continue
        flush()
        figs.append({'type': kindname, 'spec': spec, 'caption': inline(cap) if cap else ''})
        page['html'].append('<figure class="rd-fig" data-fig="%d"></figure>' % (len(figs) - 1))
        continue
    if line.startswith('> '):
        flush()
        body = line[2:]
        lab, sep, rest = body.partition(': ')
        if sep and len(lab) < 24:
            page['html'].append('<p class="he-note rd-g-call"><b>' + inline(lab) + '</b><span>' + inline(rest) + '</span></p>')
        else:
            page['html'].append('<p class="he-note rd-g-call"><span>' + inline(body) + '</span></p>')
        continue
    if not line.strip():
        flush()
        continue
    if line.startswith('|'):
        if kind != 'table':
            flush()
            kind = 'table'
        block.append(line)
        continue
    ml = re.match(r'^- (.*)$', line)
    mo = re.match(r'^\d+\. (.*)$', line)
    if ml:
        if kind != 'ul':
            flush()
            kind = 'ul'
        block.append(ml.group(1))
        continue
    if mo:
        if kind != 'ol':
            flush()
            kind = 'ol'
        block.append(mo.group(1))
        continue
    if kind in ('ul', 'ol') and raw.startswith('  '):
        block[-1] += ' ' + line.strip()
        continue
    if kind != 'p':
        flush()
        kind = 'p'
    block.append(line.strip())
flush()

for p in parts:
    for pg in p['pages']:
        pg['html'] = ''.join(pg['html'])

guide = {'title': meta.get('title', 'Read'), 'subtitle': meta.get('subtitle', ''), 'author': meta.get('author', ''),
         'edition': meta.get('edition', ''), 'parts': parts, 'figs': figs}
ids = [pg['id'] for p in parts for pg in p['pages']]
assert len(ids) == len(set(ids)), 'page ids must be unique'
js = ('/*\n * Leith Bass Space: Read, the Guide.\n *\n * The course text, built from claude/read-course-text.md (in the Project) by tools/read-build-guide.py.\n'
      ' * Do not edit by hand: edit the course text and build it again.\n */\n'
      '(function (root) {\n\t\'use strict\';\n\tvar RD = root.RD = root.RD || {};\n\tRD.GUIDE = '
      + json.dumps(guide, ensure_ascii=False, separators=(',', ':')) + ';\n})(typeof window !== \'undefined\' ? window : this);\n')
open(OUT, 'w', encoding='utf-8').write(js)
print('%d parts, %d pages, %d figures, %d bytes' % (len(parts), len(ids), len(figs), len(js.encode('utf-8'))))

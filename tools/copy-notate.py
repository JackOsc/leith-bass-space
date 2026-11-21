#!/usr/bin/env python3
"""Copy NOTATE into the members plugin, which serves it at /notate/.

    python3 tools/copy-notate.py path/to/LBS_Notate

NOTATE (Jack's notation editor) is built in its own repository, JackOsc/LBS_Notate, as plain files
with no build step. This copies what it runs on into plugin/leithbass-members/assets/notate/,
replacing the copy there, and notes where it came from in SOURCE.txt. Change NOTATE in its own
repository and copy it across again; don't edit the copy here.
"""
import os, shutil, subprocess, sys

src = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '../LBS_Notate')
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'plugin', 'leithbass-members', 'assets', 'notate')
dst = os.path.normpath(dst)
for need in ('index.html', 'sw.js', 'manifest.webmanifest', 'app/js/app.js'):
    if not os.path.exists(os.path.join(src, need)):
        sys.exit('Not a NOTATE folder (no %s): %s' % (need, src))

if os.path.isdir(dst):
    shutil.rmtree(dst)
os.makedirs(dst)
for f in ('index.html', 'sw.js', 'manifest.webmanifest'):
    shutil.copy2(os.path.join(src, f), dst)
for d in ('app/css', 'app/icons', 'app/js', 'app/vendor'):
    shutil.copytree(os.path.join(src, d), os.path.join(dst, d))
# The fonts are inside app/js/fonts.js; their licences come too.
os.makedirs(os.path.join(dst, 'app/fonts'))
for f in sorted(os.listdir(os.path.join(src, 'app/fonts'))):
    if f.lower().endswith(('.txt', '.md')):
        shutil.copy2(os.path.join(src, 'app/fonts', f), os.path.join(dst, 'app/fonts'))

def git(*a):
    try:
        return subprocess.check_output(('git', '-C', src) + a, stderr=subprocess.DEVNULL).decode().strip()
    except Exception:
        return '?'
version = '?'
for line in open(os.path.join(src, 'app/js/app.js'), encoding='utf-8'):
    if "var VERSION = '" in line:
        version = line.split("'")[1]
        break
with open(os.path.join(dst, 'SOURCE.txt'), 'w', encoding='utf-8') as fh:
    fh.write('NOTATE %s, copied from JackOsc/LBS_Notate (branch %s, commit %s) by tools/copy-notate.py.\n'
             'Change it there and copy it again: this folder is replaced whole.\n' % (version, git('rev-parse', '--abbrev-ref', 'HEAD'), git('rev-parse', '--short', 'HEAD')))
size = sum(os.path.getsize(os.path.join(r, f)) for r, _, fs in os.walk(dst) for f in fs)
print('NOTATE %s copied to %s (%d KB)' % (version, os.path.relpath(dst), size // 1024))

#!/usr/bin/env python3
"""Construit l'appli dans docs/ (servi par GitHub Pages) : copie src/, inscrit la version et la liste du cache hors ligne."""
import hashlib, json, pathlib, shutil

ROOT = pathlib.Path(__file__).resolve().parent
SRC, DIST = ROOT / 'src', ROOT / 'docs'
version = (ROOT / 'VERSION').read_text().strip()

if DIST.exists():
    shutil.rmtree(DIST)
DIST.mkdir()
files = []
for p in sorted(SRC.rglob('*')):
    if p.is_dir() or p.name.startswith('.'):
        continue
    rel = p.relative_to(SRC).as_posix()
    out = DIST / rel
    out.parent.mkdir(parents=True, exist_ok=True)
    if p.suffix in ('.js', '.html', '.webmanifest', '.txt'):
        t = p.read_text(encoding='utf-8').replace('__VERSION__', version)
        out.write_text(t, encoding='utf-8')
    else:
        shutil.copyfile(p, out)
    if rel != 'sw.js':
        files.append(rel)

h = hashlib.sha256()
for rel in files:
    h.update(rel.encode()); h.update((DIST / rel).read_bytes())
build = h.hexdigest()[:10]
cache = ['./'] + [f for f in files if f != 'fonts/OFL.txt']
sw = (DIST / 'sw.js').read_text(encoding='utf-8')
sw = sw.replace('__BUILD__', build).replace('__FILES__', json.dumps(cache, ensure_ascii=False))
(DIST / 'sw.js').write_text(sw, encoding='utf-8')
(DIST / '.nojekyll').write_text('')
for p in DIST.rglob('*'):
    if p.is_file() and p.suffix in ('.js', '.html', '.webmanifest'):
        t = p.read_text(encoding='utf-8')
        assert '__VERSION__' not in t and '__BUILD__' not in t and '__FILES__' not in t, p
json.loads((DIST / 'manifest.webmanifest').read_text(encoding='utf-8'))
print('version', version, '· cache', build, '·', len(files) + 1, 'fichiers')

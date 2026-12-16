#!/usr/bin/env python3
"""The licence texts of everything that is built into the app (Rust crates, npm packages) → src-tauri/licenses/third-party.txt. Reads only what is on this Mac."""
import json, pathlib, subprocess
root = pathlib.Path(__file__).resolve().parent.parent
seen, packages, top = set(), {}, None
for chip in ['aarch64-apple-darwin', 'x86_64-apple-darwin']:
    meta = json.loads(subprocess.run(['cargo', 'metadata', '--offline', '--format-version', '1', '--filter-platform', chip], cwd=root / 'src-tauri', capture_output=True, text=True, check=True).stdout)
    nodes, top = {n['id']: n for n in meta['resolve']['nodes']}, meta['resolve']['root']
    packages.update({p['id']: p for p in meta['packages']})
    done, todo = set(), [top]
    while todo:  # (what is built in, not what only builds or tests it)
        i = todo.pop()
        if i in done: continue
        done.add(i)
        todo += [d['pkg'] for d in nodes[i]['deps'] if any(k['kind'] is None for k in d['dep_kinds'])]
    seen |= done
def texts(d):
    return sorted({f.read_text(errors='replace').strip() for f in d.iterdir() if f.is_file() and f.name.lower().startswith(('license', 'licence', 'copying', 'notice', 'unlicense'))})
items = [(p['name'], p['version'], p.get('license') or '', p.get('repository') or '', texts(pathlib.Path(p['manifest_path']).parent)) for p in packages.values() if p['id'] in seen and p['id'] != top]
for n in ['@tauri-apps/api', '@tauri-apps/plugin-dialog']:
    d = root / 'node_modules' / n; j = json.loads((d / 'package.json').read_text())
    items.append((n, j['version'], str(j.get('license', '')), 'https://github.com/tauri-apps/tauri', texts(d)))
by = {}
for n, v, l, r, t in sorted(items):
    for x in t or ['']: by.setdefault(x, []).append(f'{n} {v} — {l} {r}'.strip())
out = ['TinyPet is built with the following open-source packages.\n']
for x, who in by.items(): out.append('=' * 78 + '\n' + '\n'.join(who) + '\n' + '-' * 78 + '\n' + (x or '(no licence file in the package; licence as named above)') + '\n')
(root / 'src-tauri/licenses/third-party.txt').write_text('\n'.join(out), encoding='utf-8')
print(len(items), 'packages,', sum(map(len, out)) // 1024, 'KB')

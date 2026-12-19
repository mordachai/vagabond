"""Extract Appendix C (Build Guides) from the Alpha 5 PDF into build-guides.json.

Usage: python -I scripts/build-guides/extract-from-pdf.py
Writes scripts/build-guides/build-guides.json (reviewed + committed; generate.mjs reads it).

The Alpha 5 guides still list Perks / Spells the same book removed (user ruling 2026-12-18: drop them, no
replacement). They are taken out here and kept under "removed" (per Perk level) / "removedSpells", so the
guide text can say a pick is free.
"""
import json, re, sys
from pathlib import Path
import fitz

ROOT = Path(__file__).resolve().parents[2]
PDF = ROOT / 'docs' / 'Vagabond - Core Rulebook v3 Alpha 5 [Interactive PDF].pdf'
OUT = Path(__file__).resolve().parent / 'build-guides.json'

STAT_KEYS = ['might', 'dexterity', 'awareness', 'reason', 'presence', 'luck']
LEVEL_RE = re.compile(r'^\d+(st|nd|rd|th)$')
REMOVED_PERKS = {'Check Hook', 'Chicanery', 'Guardian Angel', 'Infesting Burst', 'Interceptor', 'Mage Slayer'}
REMOVED_SPELLS = ['Control', 'Exalt', 'Morph']
# The Barbarian's Level 1 Interceptor was Wrath's grant; Alpha 5 Wrath grants Limit Break instead, so the
# book's later Limit Break pick (Level 9) is free.
CLASS_GRANT_SWAPS = {'Barbarian': ('Interceptor', 'Limit Break')}
NOISE = {'Appendices', 'd4', 'd6', 'd8', 'd10', 'd12'}

d = fitz.open(str(PDF))
start = next(i for i in range(len(d)) if 'Appendix C: BUILD GUIDES' in d[i].get_text())
lines = []
i = start
while True:
    t = d[i].get_text()
    if i > start and 'Appendix D' in t[:80]:
        break
    for ln in t.split('\n'):
        ln = ln.strip()
        if not ln or ln in NOISE or ln.startswith('Generated for') or ln.startswith('Appendix C: Build Guides //'):
            continue
        if re.fullmatch(r'\d{3}', ln):  # printed page numbers
            continue
        lines.append(ln)
    i += 1
    if i >= len(d):
        break

# Drop the intro paragraph (everything before the first guide title)
guides, cur = [], None
k = 0
while k < len(lines):
    ln = lines[k]
    nxt = lines[k + 1] if k + 1 < len(lines) else None
    # Titles are printed twice in a row ("Barbarian","Barbarian")
    if nxt == ln and k + 2 < len(lines) and lines[k + 2] == 'STATS':
        cur = {'title': ln, 'lines': []}
        guides.append(cur)
        k += 2
        continue
    if cur is not None:
        cur['lines'].append(ln)
    k += 1

def parse(g):
    L = g['lines']
    out = {'title': g['title']}
    idx = L.index('PERKS')
    head, perks = L[:idx], L[idx:]
    # stats: 6 header cells then rows of (level + 6 numbers)
    h = head.index('LUK') + 1
    rest = head[h:]
    rows = {}
    p = 0
    while p < len(rest) and LEVEL_RE.match(rest[p]):
        lvl = int(re.match(r'\d+', rest[p]).group())
        vals = [int(x) for x in rest[p + 1:p + 7]]
        rows[lvl] = dict(zip(STAT_KEYS, vals))
        p += 7
    out['stats'] = {str(k): v for k, v in rows.items()}
    text = ' '.join(rest[p:])
    m = re.match(r'Training:\s*(.*?)\s*Starting Pack:\s*(.*?)\s*Weapon:\s*(.*?)\s*Armor:\s*(.*?)\s*Spells:\s*(.*)$', text)
    if not m:
        raise SystemExit(f'cannot parse text block of {g["title"]}: {text!r}')
    out['training'] = [s.strip() for s in m.group(1).split(',') if s.strip()]
    out['startingPack'] = m.group(2).strip()
    out['weapon'] = m.group(3).strip()
    out['armor'] = m.group(4).strip()
    out['spells'] = m.group(5).strip()
    # perks: skip 'PERKS','Level Perk','Page' / 'Level','Perk','Page'
    pl = perks[1:]
    while pl and pl[0] in ('Level Perk', 'Level', 'Perk', 'Page'):
        pl.pop(0)
    groups, c = [], None
    for ln in pl:
        if LEVEL_RE.match(ln):
            c = {'level': int(re.match(r'\d+', ln).group()), 'raw': []}
            groups.append(c)
        elif c is not None:
            c['raw'].append(ln)
    plist = []
    for grp in groups:
        raw = ' '.join(grp['raw'])
        pm = re.search(r'\bp\. \d+', raw)
        names = raw[:pm.start()] if pm else raw
        names = [n.strip() for n in names.split(',') if n.strip()]
        plist.append({'level': grp['level'], 'perks': names})
    out['perks'] = plist
    return out

def drop_removed(out):
    swap = CLASS_GRANT_SWAPS.get(out['title'])
    for p in out['perks']:
        if swap and p['level'] == 1:
            p['perks'] = [swap[1] if n == swap[0] else n for n in p['perks']]
            continue
        gone = [n for n in p['perks'] if n in REMOVED_PERKS or (swap and n == swap[1])]
        if gone:
            p['perks'] = [n for n in p['perks'] if n not in gone]
            p['removed'] = gone
    gone = [s for s in REMOVED_SPELLS if re.search(rf'\b{s}\b', out['spells'])]
    if gone:
        def keep(part):
            names = [re.sub(r'^and\s+', '', n.strip()) for n in part.split(',')]
            names = [n for n in names if n and n not in gone]
            return ', '.join(names[:-1] + ['and ' + names[-1]]) if len(names) > 1 and ' and ' in part else ', '.join(names)
        start, _, later = out['spells'].partition(';')
        m = re.match(r'\s*get\s+(.*?)\s+later', later)
        out['spells'] = keep(start) + (f'; get {keep(m.group(1))} later' if m else '')
        out['removedSpells'] = gone
    return out

res = [drop_removed(parse(g)) for g in guides]
OUT.write_text(json.dumps(res, indent=2, ensure_ascii=False) + '\n', encoding='utf8')
print(f'{len(res)} guides -> {OUT}')
for r in res:
    print(' ', r['title'], '|', r['startingPack'], '|', r['weapon'], '|', r['armor'], '|', r['spells'][:40])

"""Turns a folder of pictures (Midjourney downloads, for example) into Creator Studio backgrounds.

  1. Put pictures in  art-inbox/studio/<Group>/   (art-inbox is never committed). The folder name is the group in the Studio.
     Name a file the way it should read there: "Storm Spires.png". Midjourney's own long file names work too.
  2. py tools\\add_backgrounds.py          makes the pictures and the list the Studio reads
  3. git add spellslinger/art/studio spellslinger/data/studio-backgrounds.json, then commit and push

Each picture becomes a 1920x1080 WebP (about 100-350 KB) and a small preview, and how much the Studio darkens it is
worked out from its brightness. Running it again only does new pictures. Names, groups and "dim" can be edited in the
JSON and are kept. The same clean file name again replaces that picture.
  --list            what the Studio has          --remove <id> [<id>...]   take pictures out
"""
import argparse, hashlib, json, re, sys
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
INBOX, OUT, INDEX = ROOT / 'art-inbox/studio', ROOT / 'spellslinger/art/studio', ROOT / 'spellslinger/data/studio-backgrounds.json'
GAME = ['gilded-sanctum', 'emberforge', 'tidecrown', 'grave-lantern', 'verdant-hollow', 'dawnspire', 'frostveil']
GAME_DIM = {'grave-lantern': [0.3, 0.55], 'verdant-hollow': [0.3, 0.55], 'dawnspire': [0.42, 0.65], 'frostveil': [0.42, 0.65]}
PLAIN = {'prismatic', 'obsidian', 'gold', 'crimson', 'emerald', 'clean', 'own'}  # names the Studio already uses
UUID = re.compile(r'[_ -]*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}.*$', re.I)
MAX_KB = 350

def slug(s): return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-') or 'background'
def digest(p): return hashlib.sha1(p.read_bytes()).hexdigest()[:12]
def rel(p): return p.relative_to(ROOT).as_posix()

def clean_name(stem):
    """(name, is it a Midjourney file name). Those start with the account name, which must not end up in the public repo."""
    auto = bool(UUID.search(stem))
    s = UUID.sub('', stem)
    if auto: s = s.split('_', 1)[1] if '_' in s else 'Background'
    words = re.sub(r'[_\-\s]+', ' ', s).split()
    if auto: words = [w for w in words if not w.startswith('http')][:4] or ['Background']
    name = re.sub(r'[^\w &\']', '', ' '.join(words), flags=re.A).strip()[:40] or 'Background'
    return (name.title() if auto or name.islower() else name), auto

def dim_for(im):
    """Brighter pictures are darkened more, so white text stays readable."""
    g = im.convert('L').resize((64, 36)); px = g.tobytes()
    lum = sum(px) / len(px) / 255
    a = min(0.5, max(0.18, 0.13 + lum * 0.8))
    return [round(a, 2), round(min(0.72, a + 0.25), 2)]

def save_webp(im, path, max_kb, q=82):
    path.parent.mkdir(parents=True, exist_ok=True)
    while True:
        im.save(path, 'WEBP', quality=q, method=6)
        if path.stat().st_size <= max_kb * 1024 or q <= 50: return path.stat().st_size // 1024
        q -= 6

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--list', action='store_true'); ap.add_argument('--remove', nargs='+', metavar='ID'); a = ap.parse_args()
    saved = json.loads(INDEX.read_text('utf-8')) if INDEX.exists() else {}
    items, gone = saved.get('items', []), saved.get('removed', [])  # removed: not added again while the file is still in the inbox
    if a.list:
        for x in items: print(f"{x['group']:<18} {x['id']:<32} {x['name']}")
        return print(f'{len(items)} backgrounds')
    if a.remove:
        for i in a.remove:
            x = next((x for x in items if x['id'] == i and x['id'] not in GAME), None)
            if not x: print(f'  {i}: not found, or one of the game\'s own themes'); continue
            items.remove(x); gone.append(x['from'])
            for f in (OUT / f'{i}.webp', OUT / f'thumbs/{i}.webp'): f.unlink(missing_ok=True)
            print(f'  removed {i}')
    for g in GAME:  # the game's own theme paintings stay where they are; they only get a preview
        src, th = ROOT / f'spellslinger/art/themes/{g}/bg.jpg', OUT / f'thumbs/{g}.webp'
        if not src.exists(): continue
        x = next((x for x in items if x['id'] == g), None)
        d = digest(src)
        if x and x['from'] == d and th.exists(): continue
        save_webp(ImageOps.fit(Image.open(src).convert('RGB'), (320, 180), Image.LANCZOS), th, 14)
        new = {'id': g, 'name': g.replace('-', ' ').title(), 'group': 'Game themes', 'src': f'{rel(src)}?v={d[:6]}', 'thumb': f'{rel(th)}?v={digest(th)[:6]}', 'dim': GAME_DIM.get(g, [0.22, 0.48]), 'from': d}
        if x: x.update(src=new['src'], thumb=new['thumb'], **{'from': d})
        else: items.append(new)
    INBOX.mkdir(parents=True, exist_ok=True)
    files = sorted(p for p in INBOX.rglob('*') if p.suffix.lower() in ('.png', '.jpg', '.jpeg', '.webp'))
    known, added, failed = {x['from'] for x in items} | set(gone), 0, 0
    for p in files:
        d = digest(p)
        if d in known: continue
        try: im = ImageOps.exif_transpose(Image.open(p)).convert('RGB')
        except Exception as e: print(f'  SKIPPED {p.name}: not a readable picture ({e})'); failed += 1; continue
        name, auto = clean_name(p.stem); base = i = slug(name); n = 2
        taken = {x['id'] for x in items}
        while i in PLAIN or i in GAME or (auto and i in taken): i, n = f'{base}-{n}', n + 1
        if i != base: name = f'{name} {n - 1}'
        w, h = im.size; notes = []
        if w < 1600: notes.append(f'only {w} pixels wide: upscale it for a sharp slide')
        if abs(w / h - 16 / 9) > 0.06: notes.append('not 16:9, so the edges were cropped')
        big = ImageOps.fit(im, (1920, 1080), Image.LANCZOS); f, th = OUT / f'{i}.webp', OUT / f'thumbs/{i}.webp'
        kb = save_webp(big, f, MAX_KB); save_webp(big.resize((320, 180), Image.LANCZOS), th, 14)
        group = p.parent.name.replace('_', ' ').strip() if p.parent != INBOX else 'More'
        x = next((x for x in items if x['id'] == i), None)
        new = {'id': i, 'name': name, 'group': group, 'src': f'{rel(f)}?v={digest(f)[:6]}', 'thumb': f'{rel(th)}?v={digest(th)[:6]}', 'dim': dim_for(big), 'from': d}
        if x: x.update({k: new[k] for k in ('src', 'thumb', 'dim', 'from')})
        else: items.append(new)
        known.add(d); added += 1
        print(f"  {'replaced' if x else 'added'} {group} / {name}  ({kb} KB){'  NOTE: ' + '; '.join(notes) if notes else ''}")
    INDEX.write_text(json.dumps({'items': items, 'removed': gone}, indent=1, ensure_ascii=False) + '\n', 'utf-8')
    print(f'{added} new, {len(items)} in the Studio.' + ('' if files else f' Put pictures in {rel(INBOX)}/<Group>/ and run this again.'))
    return 1 if failed else 0

if __name__ == '__main__': sys.exit(main())

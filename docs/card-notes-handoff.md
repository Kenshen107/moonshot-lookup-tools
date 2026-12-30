# Handoff: Creator Studio card notes, and a creature "body rating" to research

For an outside research pass (Antigravity). **Research and write up findings; don't edit code.** Put your write-up in a new file under `docs/`.
Repo: `Kenshen107/moonshot-lookup-tools`. Work to read is on branch `claude/sharp-dirac-uv6u00` (`git fetch origin claude/sharp-dirac-uv6u00`).

## Where things stand (2026-12-30)
- **Live on `main`:** stat lines against mana value, spell rates against well-known cards, cycling/channel notes, downside warnings, honest verdicts, talking points.
- **On the branch only, not live (`7a1a61a`):** the polish pass from `docs/card-notes-polish-spec.md`.
- Code: `Creator_Slides.html` (`cardNotes`, `rateNotes`, `pointNotes`, `drawbackNotes`, `softDownNotes`, `findBetter`, `autoAnalyzeCard`). Notes: `docs/notes/creator-studio.md`. Tests: `tests/suites/studionotes.js`.

**Owner's view (2026-12-30):** stat lines are always worth talking about, because viewers glance at them and damage is almost always what wins casual Commander. Every creature now gets one with its damage clock (newer than the counts above).

## What the card slide does now
Two boxes: left "why it's good / what it does", right "best with and watch out for" (`⚠️` lines).
- **Stat lines** for creatures that stand out, or are vanilla or keyword-only, using the middle and 95th-percentile creature at each mana value (`NOTE_PAR`); commander-damage math for big power; how a low toughness loses trades.
- **Spell rates** compared with a named card (Lightning Strike, Divination/Harmonize/Tidings, Counterspell, Wrath of God, Swords to Plowshares).
- **Downsides:** upkeep, echo, untap, skipped steps, can't attack or block, forced land or creature sacrifice, self-damage, fading, own discard, opponent gifts, enters tapped, heavy color cost, shared effects, waits for upkeep, leans on graveyard, feeds opponents' graveyards, artifact/enchantment creature, Aura and extra-cost risks.
- **Verdict ("Honest take")**, only on hard evidence: a same-cost creature does everything and more (live Scryfall search, keyword-only creatures); the text is all cost; or EDHREC shows it is rarely played (card 180+ days old, body no bigger than usual).
- **Talking points:** cost per use, cast plus equip, damage limits (share of creatures killed), limited removal, `*/*` sizes.

## Sweep numbers (32,641 Commander-legal cards, no EDHREC or deck loaded, no errors)
Cards with no talking point: 6,541 at the start, 1,882 before the polish pass, 3,279 after it. The rise is mostly 1,406 creatures that lost a "small/normal body" line judged as filler.

## Proposed next step: a creature body rating (not approved or built yet)
**Ratio = (power + toughness) / the total expected at that mana value for a creature with those abilities.** Proposed badge, not a bullet: "Body 1.77x, far above". Bands: 1.25+ above, 0.80 to 1.25 normal, under 0.80 below. Spells get no ratio.

Trial: least squares on 17,351 creatures. R² 0.58 with mana value only, 0.65 with abilities.

| Ability | Stats added to the expectation | Cards |
|---|---:|---:|
| flying | -0.46 | 2946 |
| double strike | -1.66 | 122 |
| first strike | -0.48 | 369 |
| flash | -0.35 | 412 |
| deathtouch | -0.25 | 325 |
| draws a card on arrival | -0.51 | 239 |
| other enter effect | -0.29 | 3036 |
| activated ability | -0.39 | 4332 |
| upkeep cost or echo | +1.89 | 150 |
| enters tapped | +2.21 | 69 |
| defender | +1.18 | 292 |
| trample | +1.31 | 899 |
| ward | +0.88 | 120 |
| indestructible | +1.92 | 85 |
| per colored pip | +0.36 | 16099 |
| printed 2019 or later | +0.56 | 10047 |
| rare or mythic | +0.34 | 6240 |

Ratios: Yargle and Multani 2.39, Phyrexian Soulgorger 2.69, Kalakscion 1.77, Sheoldred the Apocalypse 1.40, Grizzly Bears 1.30, Serra Angel 1.06, Snapping Drake 0.93, Mulldrifter 0.63, Chimney Imp 0.50, Birds of Paradise 0.44, Blood Artist 0.27.

Known weaknesses:
- It rates the body, not the card (Blood Artist and Mulldrifter are good cards).
- Trample, ward and indestructible look like they add stats, probably because of which creatures get them. Current idea: set them to zero.
- "Printed year" uses the printing in the card file, which may be a reprint.

## Questions for research
1. How do players, set designers or limited-format reviewers judge stats for cost ("vanilla test", "rate")? Cite sources.
2. Is power plus toughness the right measure, or should power and toughness be rated separately (a 7/2 and a 2/7 are very different)?
3. How should ability prices be derived so trample, ward and similar don't come out backwards (compare within color, rarity and era; matched pairs of cards that differ by one keyword)?
4. Should the baseline be only recent sets, and only creatures?
5. Can card text beyond keywords be valued in any checkable way? If not, say so.
6. What would a viewer understand fastest: a number, a word band, or both?
7. Any card-note mistakes you can find, each with the card name, the slide's line and why it is wrong.

## Rules for anything proposed
- A note states only what can be checked from the card, card data or a named source. No invented "power level".
- Say how current any outside number is.
- Don't commit third-party transcripts or articles to this public repo; write in your own words and link.
- US spelling; say "N mana", never "for the price".
- Test every claim against real cards (`tests/data/cards_all.json`, made by `tests/fetch_cards.py`), and check example cards' text before using them.

## Trial script (run from the repo root)
```python
import json,re,collections
d=json.load(open('tests/data/cards_all.json'))
KW=['flying','first strike','double strike','deathtouch','haste','hexproof','indestructible','lifelink','menace','reach','trample','vigilance','flash','ward','prowess','defender']
TXT={'draws a card on arrival':r'when [^\n]* enters[^\n]*draw','other enter effect':r'when [^\n]* enters(?![^\n]*draw)','death trigger':r'when [^\n]* dies','attack trigger':r'whenever [^\n]* attacks','activated ability':r'(^|\n)[^\n:"]*\{[^\n:]*:','upkeep cost or echo':r'cumulative upkeep|(^|\n)echo\b|at the beginning of your upkeep, sacrifice','cannot block':r"can't block",'enters tapped':r'enters tapped'}
rows=[]
for c in d:
    t=c.get('type_line','')
    if 'Creature' not in t or '//' in t or c.get('legalities',{}).get('commander')!='legal' or '{X}' in (c.get('mana_cost') or ''): continue
    try:p=int(c['power']);u=int(c['toughness'])
    except: continue
    mv=int(c['cmc'])
    if mv<1: continue
    o=re.sub(r'\([^)]*\)','',(c.get('oracle_text') or '').replace(c['name'],'~')).lower()
    heads=[x for l in o.split('\n') for x in re.split(r'[,;] ',l.strip())]
    f={k:1 for k in KW if any(h==k or h.startswith(k+' {') for h in heads)}
    f.update({k:1 for k,r in TXT.items() if re.search(r,o)})
    pips=len(re.findall(r'\{[WUBRG]\}',c.get('mana_cost') or ''))
    f['per coloured pip']=pips
    f['printed 2019 or later']=int(c.get('released_at','')>='2019')
    f['rare or mythic']=int(c.get('rarity') in('rare','mythic'))
    f['legendary']=int('Legendary' in t)
    f['mv%d'%min(mv,8)]=1
    if mv>8: f['each mv over 8']=mv-8
    rows.append((p+u,f,c['name'],p,u,mv))
names=sorted({k for r in rows for k in r[1]})
ix={n:i for i,n in enumerate(names)};n=len(names)
A=[[0.0]*n for _ in range(n)];b=[0.0]*n
for y,f,*_ in rows:
    it=[(ix[k],v) for k,v in f.items() if v]
    for i,v in it:
        b[i]+=v*y
        for j,w in it:A[i][j]+=v*w
for i in range(n):A[i][i]+=1e-6
for i in range(n):
    for r in range(i+1,n):
        m=A[r][i]/A[i][i]
        if m:
            for k in range(i,n):A[r][k]-=m*A[i][k]
            b[r]-=m*b[i]
x=[0]*n
for i in range(n-1,-1,-1):x[i]=(b[i]-sum(A[i][k]*x[k] for k in range(i+1,n)))/A[i][i]
W=dict(zip(names,x))
pred=lambda f:sum(W[k]*v for k,v in f.items())
res=[r[0]-pred(r[1]) for r in rows]
mean=sum(r[0] for r in rows)/len(rows)
r2=1-sum(e*e for e in res)/sum((r[0]-mean)**2 for r in rows)
base=collections.defaultdict(list)
for r in rows: base[min(r[5],8)].append(r[0])
r2b=1-sum((r[0]-sum(base[min(r[5],8)])/len(base[min(r[5],8)]))**2 for r in rows)/sum((r[0]-mean)**2 for r in rows)
print('cards',len(rows),'explained: mana value only',round(r2b,2),'with abilities',round(r2,2))
print('avg total stats by mv',{m:round(sum(v)/len(v),1) for m,v in sorted(base.items())})
for k in names:
    if not k.startswith('mv'): print(f'  {k:26s}{W[k]:+.2f}  on {sum(1 for r in rows if r[1].get(k))}')
for q in ['Kalakscion, Hunger Tyrant','Yargle, Glutton of Urborg','Yargle and Multani','Grizzly Bears','Chimney Imp','Craw Wurm','Blood Artist','Serra Angel','Tarmogoyf','Questing Beast','Sheoldred, the Apocalypse','Phyrexian Soulgorger','Snapping Drake','Mulldrifter','Birds of Paradise']:
    for r in rows:
        if r[2]==q: print(f'{q:28s}{r[3]}/{r[4]} mv{r[5]} total {r[0]} expected {pred(r[1]):.1f} ratio {r[0]/pred(r[1]):.2f}')
```

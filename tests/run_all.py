#!/usr/bin/env python3
"""Run the Spellslinger Duels tests. Suites run in parallel; each result prints as it finishes.

    python3 tests/run_all.py                the fast run (about 10 minutes on 4 cores): gameplay, screens, Ascent and the 300-game lab
    python3 tests/run_all.py --changed      USE THIS: only the tests for what you changed (see AREAS below)
    python3 tests/run_all.py --changed --dry    list what it would run, without running it
    python3 tests/run_all.py --cards        fast + card-reader work: coverage, rules snapshot, every deck and commander-round suite, and the standard check of every deck
    python3 tests/run_all.py --games        fast + whole AI games (about 40) and the card-by-card test of the verified decks
    python3 tests/run_all.py --full         everything, including the Welcome Decks, Starter Kits and ~100 games (about 40 minutes)
    python3 tests/run_all.py engine pod     only the named suites (any part of a suite's name)
    --jobs N      how many busy browser pages at once (default: the number of processor cores, at least 3; the lab counts as three)
    --list        print the groups and exit

Run `--cards` after changing the card reader or any rules pack, and `--games` after changing the AI or the engine in a big way.
Needs: node, Playwright for Node, the Chromium at /opt/pw-browsers (see tests/README.md).
GAME_ROOT=/path/to/another/checkout runs the same tests against an older copy of the game.
A suite that fails is run once more on its own, because a few fail only when several browsers share the machine; a retry that passes is
reported as "flaky" so it isn't forgotten.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SUITES = os.path.join(HERE, 'suites')

# Groups of suites (file names in tests/suites). Every suite is in exactly one group.
PLAY = ['aideckmix', 'engine', 'blocking', 'priority', 'aiblock', 'aireserve', 'pod', 'multiattack', 'attackplanner', 'tablesense', 'sequencing', 'attacklist', 'commander',
        'politics2', 'politics3', 'characters', 'botchat', 'botchat2', 'botchat3', 'botchatai', 'votes', 'banter', 'tension', 'selftarget', 'stackgroup', 'lands', 'manafixes', 'signetfee', 'replicate',
        'explore', 'partners', 'records', 'extracombat', 'aifog', 'spellscores', 'casting', 'plans', 'stackguard', 'attackme', 'elimdraw', 'podfollow', 'deckgroups', 'recdry', 'discardmany', 'jadzi_othelm', 'aerid', 'bounceland', 'arenalife', 'cosmetics', 'addmoney', 'uiicons', 'artindex', 'cosmetics2', 'rk1', 'rk2', 'rk3', 'rk4', 'rk5', 'rk6', 'ag1', 'attachvis', 'edhrecpick', 'exhaust', 'fizzle', 'infmana', 'synbadge', 'discardchoice', 'trek2a', 'trek2b', 'semantics', 'payments', 'thinkmemo', 'trek2c', 'normalize']
SCREENS = ['deckhealth', 'decktech', 'studiobg', 'studiorec', 'studiostrip', 'studiobar', 'studiothumb', 'studiovideo', 'studiofx', 'studio3d', 'studionotes', 'studiorecorder', 'studiosections', 'cardpics', 'theater', 'cardfaces', 'builds', 'openboard', 'podui', 'a11y', 'tutorial', 'storage', 'redraw', 'layout', 'modes', 'precons', 'playpicker', 'about', 'home', 'podseats', 'looks', 'packlooks', 'owner1023', 'combatpolish', 'tableperf', 'mdfc', 'replicalands', 'authlog']
ASCENT = ['ascent', 'ascentdecks', 'ascentupg', 'ascentpower', 'ascentui', 'ascentart', 'ascentart2']
LIVE = ['deckroom', 'authlive', 'authleak', 'randomdeck', 'themes', 'livedet', 'live', 'liverejoin', 'livetakeback', 'livedeals', 'livechat', 'voice', 'replayviewer', 'livepod', 'livebots', 'livebotchat', 'livebotrejoin', 'livebotai', 'livebuild', 'cloud', 'reports', 'authsay', 'decklab', 'freeplay']  # need live Scryfall: they fail when it is slow or blocked, so they run with --cards and --full
DECKS = ['olddraft', 'nb1', 'bebop', 'afc1', 'mic1', 'voc1', 'isshin', 'cmdr', 'lowrank', 'sw1', 'playerreports', 'bugs1215', 'pc0', 'pc1', 'pc2', 'pc3', 'bob1', 'tmc1', 'm3c1', 'ce1', 'tt1', 'otc1', 'mkc1', 'pip1', 'lcc1', 'moc1', 'ltc1', 'woc1', 'who1', 'who2', 'who3', 'who4', 'k401', 'scd1', 'cmm1', 'nec1', 'clb1', 'ncc1', 'onc1', 'lea1', 'lea2', 'lea3', 'lea4', 'lea5', 'lea6', 'lea7', 'lea8', 'lea9', 'arn1', 'arn2', 'arn3', 'atq1', 'atq2', 'leg1', 'leg2', 'leg3', 'm11', 'm12', 'm13', 'confluence', 'rtr', 'fdn', 'soc', 'gishath', 'jenova', 'bertha', 'othelm', 'hugh', 'hughfood', 'grizzlegom', 'sixdecks', 'sixlists', 'spiderman', 'reed', 'nephilim', 'sevendecks', 'piru', 'blc1', 'blc2', 'blc3', 'blc4', 'blc5', 'blc6', 'dsc1', 'dsc2', 'dsc3', 'dsc4', 'dsc5', 'dsc6', 'dsc7', 'dsc8', 'drc1', 'drc2', 'tdc1', 'tdc2', 'tdc3', 'tdc4', 'fic1', 'fic2', 'eoc1', 'eoc2', 'ecc1', 'ecc2', 'roxanne', 'fixes1119', 'fivedecks', 'samutdf', 'uldaros',
         'trek', 'trekdecks', 'odric', 'cmdr300', 'cmdr300b', 'cmdr300c', 'cmdr300d', 'cmdr300e', 'cmdr300f', 'cmdr300g', 'cmdr300h', 'cmdr300i', 'cmdr300j', 'cores', 'combatwindows', 'manaabilities', 'samsondeck', 'dialogue']
NEEDS_CARDS = set(PLAY) - {'engine', 'blocking', 'priority', 'aiblock', 'aireserve'} | set(DECKS)  # read tests/data/cards_all.json or live cards



def suite(n, group):
    lim = 900 if n.startswith('cmdr300') or n in ('fivedecks', 'themes') else 600
    return {'name': n, 'cmd': [n + '.js'], 'limit': lim, 'group': group}


CHECK = os.path.join(HERE, 'check.js')


def check_steps(files=None, builtin=True):
    """The standard check (tests/check.js) once per deck: every list file in tests/decks and every built-in verified deck."""
    steps = []
    if files is None:
        d = os.path.join(HERE, 'decks')
        files = sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith('.txt'))
    for f in files:
        steps.append({'name': 'standard: ' + os.path.basename(f)[:-4], 'cmd': [CHECK, f, '--quick'], 'limit': 900, 'group': 'standard'})
    if builtin:
        try:
            keys = subprocess.run(['node', CHECK, '--builtin', '--list-builtin'], capture_output=True, text=True, timeout=120).stdout.split()
        except Exception:
            keys = []
        for k in keys:
            steps.append({'name': 'standard: ' + k, 'cmd': [CHECK, '--builtin', '--key', k, '--quick'], 'limit': 900, 'group': 'standard'})
    return steps


def plan(mode, only, changed):
    have_cards = os.path.exists(os.path.join(HERE, 'data', 'cards_all.json'))
    groups = [(PLAY, 'play'), (SCREENS, 'screens'), (ASCENT, 'ascent')]
    steps = []
    # the lab goes first: it is the longest of the fast set
    steps.append({'name': 'lab (300 seeded games)', 'cmd': ['lab.js'], 'limit': 1200, 'group': 'lab'})
    for names, g in groups:
        steps += [suite(n, g) for n in names]
    if mode in ('cards', 'full'):
        steps += [suite(n, 'live') for n in LIVE]
        steps += [suite(n, 'decks') for n in DECKS]
        steps.append({'name': 'coverage', 'cmd': ['coverage.js'], 'limit': 900, 'group': 'heavy'})
        steps.append({'name': 'rules snapshot', 'cmd': ['rules-snapshot.js'], 'limit': 900, 'group': 'heavy'})
        steps.append(suite('ruleexamples', 'heavy'))  # rule pack examples + no new shadowed rule pairs (reads the whole card file)
        if have_cards:
            steps += check_steps()  # the standard check for every deck
    if mode == 'full':
        steps.append({'name': 'cards (all groups)', 'cmd': ['cards.js', 'all'], 'limit': 3600, 'group': 'heavy'})
        steps.append({'name': 'games (full)', 'cmd': ['games.js', '--full'], 'limit': 3600, 'group': 'heavy'})
    elif mode == 'games':
        steps.append({'name': 'cards (verified decks)', 'cmd': ['cards.js', '--quick'], 'limit': 2400, 'group': 'heavy'})
        steps.append({'name': 'games', 'cmd': ['games.js'], 'limit': 1800, 'group': 'heavy'})
    elif mode == 'cards':
        steps.append({'name': 'cards (Mirrodin, Magic 2010)', 'cmd': ['cards.js', 'mirrodin', 'm10'], 'limit': 600, 'group': 'heavy'})
    if mode == 'changed':
        steps = pick_changed(steps, changed)
    if not have_cards:
        steps = [s for s in steps if s['cmd'][0][:-3] not in NEEDS_CARDS and s['cmd'][0] not in ('coverage.js', 'rules-snapshot.js')] if mode != 'quick' else steps
    if only:
        every = steps + [suite(n, 'x') for n in PLAY + SCREENS + ASCENT + LIVE + DECKS if not any(s['cmd'][0] == n + '.js' for s in steps)]
        steps = [s for s in every if any(o in s['name'] or o in s['cmd'][0] for o in only)]
    return steps, have_cards


def changed_files():
    out = []
    for cmd in (['git', 'diff', '--name-only', 'origin/main...HEAD'], ['git', 'diff', '--name-only', 'HEAD'], ['git', 'ls-files', '--others', '--exclude-standard']):
        try:
            out += subprocess.run(cmd, cwd=ROOT, capture_output=True, text=True, timeout=30).stdout.split()
        except Exception:
            pass
    return sorted(set(out))


# What --changed runs, by what was touched (2026-12-30, owner: "only run tests that are relevant to what was changed").
# Each file takes the FIRST row whose pattern matches it. A suite named after the file is always added too.
# Groups: PLAY (rules and computer players), SCREENS, ASCENT, LAB (300 seeded games), CARDS (coverage, rules snapshot, every deck and
# the standard check: only for card reading), MTG (the lookup tool's tests). A game file no row knows runs the whole fast set.
STUDIO = [n for n in SCREENS if n.startswith('studio')] + ['cardpics', 'theater', 'decktech']
AREAS = [
    (r'^(docs/|\.github/|tools/|.*\.md$|.*\.(png|jpg|webp|gif|mp3|ogg)$|tests/\.|tests/(run_all\.py|data/))', []),
    (r'^MTG_Lookup_Tool\.html$', ['MTG']),
    (r'^Creator_Slides\.html$', STUDIO),
    (r'^spellslinger/studio-recorder', ['studiorecorder']),
    (r'^spellslinger/studio-sections', ['studiosections']),
    (r'^(Pokemon_Lookup_Tool|Beginner_Guides)\.html$', []),
    (r'^spellslinger/04d-about', ['about']),
    (r'^spellslinger/(04l-creator|04m-|04n-|16s-theater)', ['decktech', 'deckhealth', 'theater']),
    (r'^spellslinger/(02|rules/)', ['CARDS', 'engine']),                        # how cards are read
    (r'^spellslinger/(14|15)', ['CARDS', 'PLAY']),                              # what cards do
    (r'^spellslinger/(03|06)', ['PLAY', 'LAB']),                                # the engine
    (r'^spellslinger/07[c-h]', ['PLAY']),                                       # talk and deals
    (r'^spellslinger/07', ['PLAY', 'LAB']),                                     # computer players
    (r'^spellslinger/13', ['ASCENT']),
    (r'^spellslinger/(04|05|08|09|10|11|12|16)|^spellslinger/.*\.css$', ['SCREENS']),
    (r'^Spellslinger_Duels\.html$', ['engine', 'home', 'layout', 'redraw', 'storage']),
]


def pick_changed(steps, changed):
    every = {n: suite(n, 'x') for n in PLAY + SCREENS + ASCENT + LIVE + DECKS}
    fast = {s['cmd'][0][:-3]: s for s in steps}
    chosen = {}

    def add(token):
        if token in ('PLAY', 'SCREENS', 'ASCENT'):
            for n in {'PLAY': PLAY, 'SCREENS': SCREENS, 'ASCENT': ASCENT}[token]:
                chosen[n] = every[n]
        elif token == 'LAB':
            chosen['lab'] = fast['lab']
        elif token == 'MTG':
            for name in sorted(os.listdir(HERE)):
                if name.startswith('mtg_') and name.endswith('.js'):
                    chosen[name] = {'name': name[:-3], 'cmd': [os.path.join(HERE, name)], 'limit': 600, 'group': 'mtg'}
        elif token == 'CARDS':
            for n in DECKS:
                chosen[n] = every[n]
            chosen['coverage'] = {'name': 'coverage', 'cmd': ['coverage.js'], 'limit': 900, 'group': 'heavy'}
            chosen['rules-snapshot'] = {'name': 'rules snapshot', 'cmd': ['rules-snapshot.js'], 'limit': 900, 'group': 'heavy'}
            chosen['ruleexamples'] = suite('ruleexamples', 'heavy')
            if os.path.exists(os.path.join(HERE, 'data', 'cards_all.json')):
                for st in check_steps():
                    chosen[st['name']] = st
        else:
            chosen[token] = every[token]

    for f in changed:
        if f.startswith('tests/decks/') and f.endswith('.txt'):
            for st in check_steps([os.path.join(ROOT, f)], builtin=False):
                chosen[st['name']] = st
            continue
        if f.startswith('tests/mtg_'):
            add('MTG')
            continue
        stem = re.sub(r'^\d+[a-z]*-', '', re.sub(r'\.\w+$', '', os.path.basename(f)))
        named = next((c for c in (stem, stem.replace('-', '')) if c in every), None)
        if named and f.startswith(('spellslinger/', 'tests/suites/')):
            add(named)
        if f.startswith('tests/suites/') or (f.startswith('tests/') and not f.startswith('tests/lib/')):
            continue
        row = next((tokens for pattern, tokens in AREAS if re.search(pattern, f)), None)
        if row is None:  # tests/lib or a game file nothing above knows: run the whole fast set, to be safe
            chosen.update(fast)
        else:
            for token in row:
                add(token)
    return list(chosen.values())


def starts_server(step):
    try:
        with open(os.path.join(SUITES, step['cmd'][0]), encoding='utf8') as f:
            return "'wrangler'" in f.read()
    except OSError:
        return False


# How many busy browser pages a suite runs at once (1 when not listed): the scheduler keeps the total at the number of processor cores,
# because more than that makes every suite slower and some of them flaky.
WEIGHT = {'lab.js': 3, 'thinkmemo.js': 2, 'podui.js': 2, 'coverage.js': 1}
TIMINGS = os.path.join(HERE, '.cache', 'timings.json')  # how long each suite took last time, so the longest can start first


def load_timings():
    try:
        with open(TIMINGS, encoding='utf8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_timings(results):
    t = load_timings()
    t.update({name: round(secs, 1) for name, ok, flaky, secs in results if ok and not flaky})
    try:
        os.makedirs(os.path.dirname(TIMINGS), exist_ok=True)
        with open(TIMINGS, 'w', encoding='utf8') as f:
            json.dump(t, f, indent=0, sort_keys=True)
    except OSError:
        pass


def run_schedule(steps, slots, work):
    """Start each step as soon as its pages fit, longest first. Suites that start the room server take turns (wrangler refuses to run twice from
    one folder), and wait here without holding a slot."""
    past = load_timings()
    waiting = [{'i': i, 'step': s, 'need': min(slots, WEIGHT.get(os.path.basename(s['cmd'][0]), 1)), 'server': starts_server(s)} for i, s in enumerate(steps)]
    waiting.sort(key=lambda w: -past.get(w['step']['name'], 1000 if w['need'] > 1 else 15) * w['need'])
    cond, state = threading.Condition(), {'free': slots, 'server': False}

    def run(w):
        try:
            work((w['i'], w['step']))
        finally:
            with cond:
                state['free'] += w['need']
                if w['server']:
                    state['server'] = False
                cond.notify()

    threads = []
    while waiting:
        with cond:
            w = next((w for w in waiting if w['need'] <= state['free'] and not (w['server'] and state['server'])), None)
            if w is None:
                cond.wait()
                continue
            waiting.remove(w)
            state['free'] -= w['need']
            if w['server']:
                state['server'] = True
        t = threading.Thread(target=run, args=(w,))
        t.start()
        threads.append(t)
    for t in threads:
        t.join()


def failed_quietly(out):
    """A suite that printed failed checks but forgot to exit with an error (ten did until 2026-12-26)."""
    if re.search(r'^FAIL ', out, re.M):
        return True
    return any(int(a) < int(b) for a, b in re.findall(r'^[\w-]+: (\d+)/(\d+) passed', out, re.M))


def run_step_now(step, profile):
    # each suite has its own browser profile, by name: it keeps its card cache between runs, and settings another suite leaves behind (larger text, a look) can't reach it
    env = dict(os.environ, TEST_PROFILE=profile)
    t0 = time.time()
    try:
        p = subprocess.run(['node', step['cmd'][0] if os.path.isabs(step['cmd'][0]) else os.path.join(SUITES, step['cmd'][0])] + step['cmd'][1:], timeout=step['limit'], capture_output=True, text=True, env=env)
        ok, out = p.returncode == 0, p.stdout + p.stderr
        if ok and failed_quietly(out):
            ok, out = False, out + '\nFAIL the suite reported failed checks but exited 0: end it with process.exit(ok ? 0 : 1)'
    except subprocess.TimeoutExpired as e:
        ok, out = False, f"TIMED OUT after {step['limit']}s\n" + ((e.stdout or b'').decode('utf8', 'ignore') if isinstance(e.stdout, bytes) else (e.stdout or ''))
    return ok, out, time.time() - t0


def main():
    args = sys.argv[1:]
    jobs = max(3, os.cpu_count() or 3)
    if '--jobs' in args:
        i = args.index('--jobs')
        jobs = int(args[i + 1])
        del args[i:i + 2]
    if '--list' in args:
        for label, names in (('play', PLAY), ('screens', SCREENS), ('ascent', ASCENT), ('live (Scryfall)', LIVE), ('decks and commander rounds', DECKS)):
            print(f'{label}: {", ".join(names)}')
        return 0
    mode = 'full' if '--full' in args else 'changed' if '--changed' in args else 'cards' if '--cards' in args else 'games' if '--games' in args else 'fast'
    only = [a for a in args if not a.startswith('--')]
    if not shutil.which('node'):
        print('node is not installed.')
        return 2
    changed = changed_files() if mode == 'changed' else []
    steps, have_cards = plan(mode, only, changed)
    if not have_cards:
        print('(card-file suites skipped: run `python3 tests/fetch_cards.py` first to make tests/data/cards_all.json)\n')
    if mode == 'changed':
        print(f'Changed files: {len(changed)}. Suites chosen ({len(steps)}): {", ".join(s["name"] for s in steps) or "none: nothing that is tested changed"}\n', flush=True)
    if '--dry' in args:
        return 0
    lock = threading.Lock()
    results = []
    t_all = time.time()

    def work(item):
        i, step = item
        ok, out, secs = run_step_now(step, 'ra-' + re.sub(r'\W+', '-', step['name']))
        flaky, first = False, out
        if not ok:
            ok2, out2, secs2 = run_step_now(step, 'ra-' + re.sub(r'\W+', '-', step['name']) + '-retry')
            if ok2:
                ok, out, flaky, secs = True, out2, True, secs + secs2
            else:
                out, secs = out2, secs + secs2
        with lock:
            last = [l for l in out.strip().splitlines() if l.strip()][-1:] or ['']
            tag = 'FLAKY' if flaky else 'FAIL ' if not ok else 'SKIP ' if last[0].startswith('SKIP') else 'PASS '
            print(f'{tag} {step["name"]:34s} {secs:5.0f}s  {last[0][:90]}', flush=True)
            if not ok or flaky:  # a flaky suite shows what failed the first time
                bad = [l for l in (out if not ok else first).splitlines() if l.startswith('FAIL') or 'TIMED OUT' in l or 'Error' in l][:8]
                for l in bad:
                    print('      ' + l[:200], flush=True)
        results.append((step['name'], ok, flaky, secs))

    run_schedule(steps, max(1, jobs), work)
    save_timings(results)
    bad = [r for r in results if not r[1]]
    flaky = [r for r in results if r[2]]
    print(f'\n{len(results)} suites in {time.time() - t_all:.0f}s.', end=' ')
    if flaky:
        print('Flaky (failed once, passed on retry): ' + ', '.join(r[0] for r in flaky) + '.', end=' ')
    print('All tests passed.' if not bad else f'{len(bad)} suite(s) failed: ' + ', '.join(r[0] for r in bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())

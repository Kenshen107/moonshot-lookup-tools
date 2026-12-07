// Spellslinger Duels - rules pack ag1 (2026-11-28 Antigravity trial rules round).
// Wordings only; engine pieces live in spellslinger/15-ag1.js (CMD ids start with ag1_).
// Approximations:
//   - Learn (CR 701.45): Spellslinger Duels has no sideboard, so Learn always offers the official
//     no-sideboard rummage ("You may discard a card. If you do, draw a card.").
//   - Incubate N (CR 701.51): creates a 0/0 colorless Incubator artifact token with N +1/+1 counters
//     and "{2}: Transform ~" which turns it into a 0/0 Phyrexian artifact creature keeping its counters.
//   - Phantom damage prevention: prevents damage dealt to ~ and removes one +1/+1 counter if it has one
//     (and damage can be prevented this turn).
registerRules({
    name: 'ag1',
    effects: [
        // 1. Learn. (alone: 9)
        [/^learn$/i, () => ({ t: 'cmd', id: 'ag1_learn' })],
        // 3. Incubate N. (alone: 6)
        [/^incubate (\w+)$/i, m => ({ t: 'cmd', id: 'ag1_incubate', n: num(m[1]) || 1 })],
        // 5. Exile target artifact or creature an opponent controls until ~ leaves the battlefield. (alone: 5)
        [/^exile target artifact or creature an opponent controls until ~ leaves the battlefield$/i,
            () => ({ t: 'cmd', id: 'ag1_exileArtCreat', target: 'perm', filter: 'artifact or creature', theirs: true })]
    ],
    triggers: [],
    examples: [
        { s: 'Learn.', kind: 'effect', expect: { t: 'cmd', id: 'ag1_learn' } },
        { s: 'Incubate 3.', kind: 'effect', expect: { t: 'cmd', id: 'ag1_incubate', n: 3 } },
        { s: 'Exile target artifact or creature an opponent controls until ~ leaves the battlefield.', kind: 'effect', expect: { t: 'cmd', id: 'ag1_exileArtCreat' } }
    ],
    lines: [
        // 2. Phantom damage prevention (alone: 7)
        ctx => {
            if (!/^If damage would be dealt to ~, prevent that damage\. Remove a \+1\/\+1 counter from ~\.$/i.test(ctx.line)) return false;
            ctx.R.ag1Phantom = true;
            return true;
        },
        // 4. {M}: Put target card from your graveyard on the bottom of your library. (alone: 5)
        ctx => {
            const m = ctx.line.match(/^((?:\{[^}]+\})+): Put target card from your graveyard on the bottom of your library\.$/i);
            if (!m) return false;
            const a = parseActivated(`${m[1]}: Draw a card.`, ctx.R);
            if (!a) return false;
            a.effects = [{ t: 'cmd', id: 'ag1_gyBottom' }];
            a.text = ctx.line;
            ctx.R.acts.push(a);
            return true;
        },
        // 6. False Demise / Fool's Demise / Minion's Return aura reanimation (alone: 6)
        ctx => {
            if (!/^When enchanted creature dies, return that card to the battlefield under your control\.$/i.test(ctx.line)) return false;
            ctx.R.trig.push({ ev: 'dies', host: true, effects: [{ t: 'cmd', id: 'ag1_falseDemise' }] });
            return true;
        },
        // 7. Kaladesh Energy attackers: pay {E}{E} -> +1/+1 counter on it (alone: 6)
        ctx => {
            const m = ctx.line.match(/^Whenever ~ attacks, you may pay ((?:\{E\})+)\. If you do, put a \+1\/\+1 counter on it\.$/i);
            if (!m) return false;
            const n = (m[1].match(/\{E\}/gi) || []).length;
            ctx.R.trig.push({ ev: 'attacks', self: true, effects: [{ t: 'cmd', id: 'ag1_atkEnergyPlus', n }] });
            return true;
        },
        // 8. Kaladesh Energy attackers: pay {E}{E} -> create a 1/1 colorless Servo artifact creature token (alone: 5)
        ctx => {
            const m = ctx.line.match(/^Whenever ~ attacks, you may pay ((?:\{E\})+)\. If you do, create a 1\/1 colorless Servo artifact creature token\.$/i);
            if (!m) return false;
            const n = (m[1].match(/\{E\}/gi) || []).length;
            ctx.R.trig.push({ ev: 'attacks', self: true, effects: [{ t: 'cmd', id: 'ag1_atkEnergyServo', n }] });
            return true;
        },
        // Incubator token transform ability (used by ag1_incubate tokens)
        ctx => {
            if (!/^\{2\}: Transform ~\.$/i.test(ctx.line)) return false;
            const a = parseActivated('{2}: Draw a card.', ctx.R);
            if (!a) return false;
            a.effects = [{ t: 'cmd', id: 'ag1_transformIncubator' }];
            a.text = ctx.line;
            ctx.R.acts.push(a);
            return true;
        }
    ]
});

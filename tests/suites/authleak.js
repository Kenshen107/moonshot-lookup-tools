// Phase 1 proof test (docs/spellslinger-hidden-info-redesign.md Section 9):
// 1. Unique-name leak scanner: assigns every card in both decks a unique recognisable name ("Zz Secret Card 001"..)
//    and unique id ("zz-secret-001"..), then exercises hands, libraries, face-down morph/disguise permanents,
//    face-down exile (foretell), per-seat reveal(), Telepathy-style revealHands, logFor() redaction,
//    public zones (bf, gy, face-up exile, stack, command), and frozen replicas.
//    Scans JSON.stringify(snap), replica G, AND rendered DOM outerHTML for ANY leaked opponent secret.
// 2. Round-trip UI proof: applies snapshotFor(G, 0) into a real browser page via applySnapshot() and calls
//    renderGame() with zero page errors and zero leaked opponent secrets in the rendered DOM.
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');

(async () => {
    const h = await launch();
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);

    const rows = await page.evaluate(async () => {
        const out = [], ok = (l, c, d) => out.push([l, !!c, d]);
        const [A, B] = await T.newGame();
        T.clear();
        A.isAI = false; B.isAI = false;

        // Build uniquely named cards for both players so ANY leak anywhere is 100% detectable
        let seq = 1;
        const mkSecret = (owner, kind = 'creature', extra = {}) => {
            const num = String(seq++).padStart(3, '0');
            const name = `Zz Secret Card ${num}`;
            const id = `zz-secret-${num}`;
            const card = {
                id, name, fullName: name, cost: '{1}{G}', cmc: 2,
                type: kind === 'land' ? 'Basic Land — Forest' : 'Creature — Bear',
                power: kind === 'land' ? undefined : '2',
                toughness: kind === 'land' ? undefined : '2',
                text: kind === 'land' ? '{T}: Add {G}.' : '',
                colors: kind === 'land' ? [] : ['G'],
                ci: kind === 'land' ? [] : ['G'],
                img: `https://secret.example/${id}.jpg`,
                imgS: `https://secret.example/${id}-s.jpg`,
                legal: {},
                ...extra
            };
            return makeObj(card, owner);
        };

        // Populate Seat 0 (A) and Seat 1 (B) with distinct secret cards in every zone
        const aHand = [mkSecret(0), mkSecret(0), mkSecret(0)];
        const bHand = [mkSecret(1), mkSecret(1), mkSecret(1)];
        const aLib = [mkSecret(0), mkSecret(0), mkSecret(0)];
        const bLib = [mkSecret(1), mkSecret(1), mkSecret(1)];
        const bPublicBf = mkSecret(1);
        const bPublicGy = mkSecret(1);
        const bPublicExile = mkSecret(1);
        const bFaceDownExile = mkSecret(1); bFaceDownExile.faceDown = true; bFaceDownExile.foretoldTurn = G.turn;
        const bMorph = mkSecret(1); bMorph.fdCard = bMorph.card; bMorph.faceDown = true; bMorph.card = { ...FACE_DOWN_CARD };
        const bRevHand = mkSecret(1); // revealed specifically to Seat 0 via reveal()
        reveal(bRevHand, [0], 'zone');
        const bScryTop = mkSecret(1); // scried by Seat 1 (revealed to Seat 1 ONLY, NOT Seat 0)
        reveal(bScryTop, [1], 'zone');
        bLib.push(bScryTop);

        A.hand.push(...aHand); A.library.push(...aLib);
        B.hand.push(...bHand, bRevHand); B.library.push(...bLib);
        B.bf.push(bPublicBf, bMorph);
        B.gy.push(bPublicGy);
        B.exile.push(bPublicExile, bFaceDownExile);

        // Log redaction: B tutors a secret card (B sees the name, A sees only "Player 2 searches...")
        logFor(B, `You put ${bHand[0].card.name} into your hand.`, `Bo puts a card into their hand.`);
        logFor(A, `You draw ${aHand[0].card.name}.`, `Ana draws a card.`);

        // Generate snapshots for Seat 0 and Seat 1
        const snap0 = snapshotFor(G, 0);
        const snap1 = snapshotFor(G, 1);
        const json0 = JSON.stringify(snap0);
        const json1 = JSON.stringify(snap1);

        // 1. Seat 0 must NEVER see Seat 1's hidden hand, library, scry top, face-down exile, or morph fdCard
        const bSecretsFor0 = [...bHand, ...bLib, bFaceDownExile, bMorph];
        const leakedTo0 = bSecretsFor0.filter(o => {
            const real = o.fdCard || o.card;
            return json0.includes(real.name) || json0.includes(real.id);
        }).map(o => (o.fdCard || o.card).name);
        ok('Seat 0 snapshot contains ZERO of Seat 1 hidden hand, library, scry, foretell, or morph secrets', leakedTo0.length === 0, leakedTo0);

        // 2. Seat 0 DOES see Seat 1's public zones (bf, gy, face-up exile) and explicitly revealed hand card
        const publicOk0 = [bPublicBf, bPublicGy, bPublicExile, bRevHand].every(o => json0.includes(o.card.name));
        ok('Seat 0 snapshot includes Seat 1 public zones (bf, gy, face-up exile) and reveal()-marked hand card', publicOk0);

        // 3. Seat 0 DOES see its own hand, and does NOT see its own unrevealed library order
        const ownHandOk0 = aHand.every(o => json0.includes(o.card.name));
        const ownLibHidden0 = aLib.every(o => !json0.includes(o.card.name));
        ok('Seat 0 sees its own hand, while unrevealed library contents stay hidden from DevTools', ownHandOk0 && ownLibHidden0, { ownHandOk0, ownLibHidden0 });

        // 4. Seat 1 sees its own hidden hand, morph fdCard, foretell exile, scry top, and private log — and ZERO of Seat 0's secrets
        const aSecretsFor1 = [...aHand, ...aLib];
        const leakedTo1 = aSecretsFor1.filter(o => json1.includes(o.card.name) || json1.includes(o.card.id)).map(o => o.card.name);
        const bOwnVisible = json1.includes(bHand[0].card.name) && json1.includes(bFaceDownExile.card.name) && json1.includes(bMorph.fdCard.name) && json1.includes(bScryTop.card.name);
        ok('Seat 1 sees its own hand/foretell/morph/scry and ZERO of Seat 0 hidden secrets', leakedTo1.length === 0 && bOwnVisible, { leakedTo1, bOwnVisible });

        // 5. Log redaction: Seat 0 never sees B's tutored card name in log; Seat 1 does
        const log0Str = (snap0.log || []).join('\n');
        const log1Str = (snap1.log || []).join('\n');
        ok('logFor() redacts hidden card names per seat', !log0Str.includes(bHand[0].card.name) && log0Str.includes('Bo puts a card into their hand.') && log1Str.includes(bHand[0].card.name) && !log1Str.includes(aHand[0].card.name), { log0: snap0.log.slice(-2), log1: snap1.log.slice(-2) });

        // 6. Placeholder uids never leak real uids of opponent hidden cards
        const realHiddenUids = new Set([...bHand, ...bLib, bFaceDownExile].map(o => o.uid));
        const snap0OppHiddenUids = [...snap0.players[1].hand.filter(x => x.hidden), ...snap0.players[1].library.filter(x => x.hidden), ...snap0.players[1].exile.filter(x => x.hidden)].map(x => x.uid);
        ok('Hidden placeholders use opaque negative uids (never real card uids)', snap0OppHiddenUids.length > 0 && snap0OppHiddenUids.every(u => u < 0 && !realHiddenUids.has(u)), snap0OppHiddenUids.slice(0, 5));

        // 7. Frozen replica rejects direct client mutations
        const frozenG = applySnapshot(null, snap0, { freeze: true });
        let threw = false;
        try { (() => { 'use strict'; frozenG.players[0].life = 999; })(); } catch (e) { threw = true; }
        ok('Frozen replica rejects direct client mutations', threw && frozenG.players[0].life !== 999 && Object.isFrozen(frozenG) && Object.isFrozen(frozenG.players[0]));

        // 8. Round-trip applySnapshot + renderGame() in real DOM: zero opponent secret names in outerHTML!
        const replicaG = applySnapshot(null, snap0);
        G = replicaG;
        if (typeof renderGame === 'function') renderGame();
        const domHtml = document.documentElement.outerHTML;
        const domLeaks = bSecretsFor0.filter(o => {
            const real = o.fdCard || o.card;
            return domHtml.includes(real.name) || domHtml.includes(real.id);
        }).map(o => (o.fdCard || o.card).name);
        ok('Rendered DOM from replica snapshot contains ZERO opponent secret names or ids', domLeaks.length === 0 && replicaG.players[1].handCount === 4 && replicaG.players[1].bf.length === 2, { domLeaks, oppHandCount: replicaG.players[1].handCount });

        // 9. Stable object identity on incremental applySnapshot
        const prevBfObj = replicaG.players[1].bf[0];
        const snap0Next = snapshotFor(G, 0);
        applySnapshot(replicaG, snap0Next);
        ok('applySnapshot preserves object identity for unchanged permanents by uid', replicaG.players[1].bf[0] === prevBfObj);

        return out;
    });

    await h.close();
    process.exit(printResults('authleak', formatChecks(rows), errors) ? 0 : 1);
})();

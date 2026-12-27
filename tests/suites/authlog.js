// Online (server-held) games: the computer's steps show one at a time in the play-by-play panel (2026-12-20)
'use strict';
const { launch, openTestPage, installHelpers, formatChecks, printResults } = require('../lib/harness');
(async () => {
    const h = await launch({ profileDir: undefined });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const results = []; const check = (l, ok, d) => results.push(...formatChecks([[l, ok, d]]));
    const r = await page.evaluate(() => {
        const seen = []; const real = window.showActBanner; window.showActBanner = m => { seen.push(m); };
        LIVE.viewer = false; AUTH_CLIENT.logN = undefined;
        authFeedLog({ logN: 40, log: ['old 1', 'old 2'] });                      // joining: nothing old is replayed
        const first = seen.length;
        authFeedLog({ logN: 43, log: ['old 1', 'old 2', 'Greg plays Forest.', 'Greg casts Bear.', 'Bear enters the battlefield.'] });
        const second = seen.slice();
        authFeedLog({ logN: 43, log: ['x'] });                                    // nothing new
        authFeedLog({ logN: 44, log: [{ public: 'Greg attacks with Bear.', forSeat: {} }] });
        window.showActBanner = real;
        return { first, second, total: seen.length, last: seen[seen.length - 1] };
    });
    check('the first snapshot shows no old steps', r.first === 0, r);
    check('new log lines are shown in order, once', JSON.stringify(r.second) === JSON.stringify(['Greg plays Forest.', 'Greg casts Bear.', 'Bear enters the battlefield.']) && r.total === 4, r);
    check('a private-log entry shows its public text', r.last === 'Greg attacks with Bear.', r);
    check('page errors', errors.length === 0, errors.slice(0, 3));
    const ok = printResults('authlog', results); await h.close();
    process.exit(ok ? 0 : 1);
})();

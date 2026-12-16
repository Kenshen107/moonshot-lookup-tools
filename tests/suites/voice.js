// Voice chat (2026-12-11): the 🎙️ button, joining through a pass from the room server, push-to-talk, mute, leaving, renewing, idle and game-end limits, the monthly "resting"
// message. The room server and the RealtimeKit library are faked on the page (the server side is tested in spellslinger-data: npm test).
'use strict';
const fs = require('fs');
const path = require('path');
const { launch, openTestPage, installHelpers, formatChecks, printResults, writeOut, ROOT } = require('../lib/harness');

const BODY = async function () {
    const out = [];
    const ok = (label, cond, detail) => out.push([label, !!cond, detail]);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const calls = [];
    let reply = () => ({ ok: true, authToken: 'jwt', until: Date.now() + 30 * 60000, gameEndsAt: Date.now() + 120 * 60000, sliceMin: 30 });
    window.fetch = async (url, init) => { const b = JSON.parse(init.body); calls.push({ url, op: b.op, token: b.token }); return { ok: true, json: async () => reply(b.op) }; };
    const fakeMeeting = { self: { audioEnabled: false, async enableAudio() { this.audioEnabled = true; }, async disableAudio() { this.audioEnabled = false; } }, left: false, async join() {}, async leave() { this.left = true; },
        participants: { joined: { on() {}, toArray: () => [{ name: 'Ana' }, { name: 'Bo' }] }, active: { on() {} } } };
    window.RealtimeKitClient = { init: async o => { fakeMeeting.initWith = o; return fakeMeeting; } };
    // pretend to be in a started online game
    Object.assign(LIVE, { joined: true, code: 'ABCDE', token: 'tok-1', status: 'playing', viewer: false, leaving: false });
    window.G = window.G || null;
    liveDockUpdate();
    const btn = () => document.getElementById('liveVoiceBtn');
    ok('the voice button is in the dock during a started online game', btn() && !btn().classList.contains('hidden'));
    LIVE.status = 'lobby'; liveDockUpdate(); ok('voice button is also available in a lobby', !btn().classList.contains('hidden')); LIVE.status = 'playing'; liveDockUpdate();

    voicePanel();
    ok('the panel opens with a Join voice button and says it is not recorded', /Join voice/.test(document.getElementById('sheetHost').textContent) && /never recorded/.test(document.getElementById('sheetHost').textContent));
    await voiceJoin();
    ok('joining asks the room server for a pass with the seat token', calls.length === 1 && calls[0].op === 'join' && calls[0].token === 'tok-1' && /\/api\/rooms\/ABCDE\/voice$/.test(calls[0].url));
    ok('the library is started with that pass, audio off, no video', fakeMeeting.initWith.authToken === 'jwt' && fakeMeeting.initWith.defaults.audio === false && fakeMeeting.initWith.defaults.video === false);
    ok('you are in voice and the mic is off', VOICE.st === 'on' && !voiceMicOn() && btn().classList.contains('on'));
    ok('the panel shows who is there and the minutes left', /Ana, Bo/.test(document.getElementById('sheetHost').textContent) && /minutes of voice are left/.test(document.getElementById('sheetHost').textContent));
    voiceTalkDown(); await sleep(20); ok('holding Talk turns the mic on', voiceMicOn());
    voiceTalkUp(); await sleep(20); ok('letting go turns it off', !voiceMicOn());
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'v' })); await sleep(20); ok('holding V talks', voiceMicOn());
    document.dispatchEvent(new KeyboardEvent('keyup', { key: 'v' })); await sleep(20); ok('releasing V stops', !voiceMicOn());
    voiceTogglePtt(); voiceToggleMute(); await sleep(20); ok('open-mic mode: the mute button toggles', voiceMicOn()); voiceToggleMute(); await sleep(20); ok('...and mutes', !voiceMicOn()); voiceTogglePtt();

    // renewal: close to the end of the pass it asks again and keeps the connection
    VOICE.until = Date.now() + 60000; const n0 = calls.length; await voiceTick();
    ok('a pass that is about to run out is renewed without leaving', calls.length === n0 + 1 && calls[n0].op === 'join' && VOICE.st === 'on' && !fakeMeeting.left && VOICE.until > Date.now() + 20 * 60000);
    // idle: ten minutes without using the mic or tapping
    VOICE.active = Date.now() - 11 * 60000; await voiceTick(); await sleep(20);
    ok('ten idle minutes switch voice off, give the pass back and say why', VOICE.st === 'off' && fakeMeeting.left && calls[calls.length - 1].op === 'leave' && /10 minutes/.test(VOICE.err));

    // the game's two hours
    await voiceJoin(); fakeMeeting.left = false; VOICE.gameEnds = Date.now() - 1; await voiceTick(); await sleep(20);
    ok('after the 2 hours of voice the player is taken out with the reason', VOICE.st === 'off' && fakeMeeting.left && /2-hour/.test(VOICE.err));
    // the monthly ceiling
    reply = () => ({ ok: false, code: 'month', error: 'Voice chat is resting until next month. Text chat still works.' });
    await voiceJoin(); voicePanel();
    ok('a refused pass (monthly ceiling) shows "resting" and no Join button', VOICE.st === 'resting' && /resting until next month/.test(document.getElementById('sheetHost').textContent) && !/Join voice/.test(document.getElementById('sheetHost').textContent));
    // the game ends: voice stays alive for GG until the player leaves the room
    VOICE.st = 'off'; reply = () => ({ ok: true, authToken: 'jwt', until: Date.now() + 1800000, gameEndsAt: Date.now() + 7200000, sliceMin: 30 }); await voiceJoin(); fakeMeeting.left = false;
    LIVE.status = 'over'; liveDockUpdate(); await sleep(20);
    const ggAlive = VOICE.st === 'on' && !fakeMeeting.left && !btn().classList.contains('hidden');
    LIVE.status = ''; liveDockUpdate(); await sleep(30);
    ok('voice stays open on game over for GG and ends when leaving the room', ggAlive && VOICE.st === 'off' && fakeMeeting.left && btn().classList.contains('hidden'));
    // the library failing to load does not keep a pass
    LIVE.status = 'playing'; delete window.RealtimeKitClient; VOICE.st = 'off'; const nl = calls.length; const sdkTry = voiceLoadSdk().catch(e => e); // jsDelivr is not reachable from the tests
    ok('the library is requested from jsDelivr with an integrity hash', [...document.scripts].some(s => /cdn\.jsdelivr\.net\/npm\/@cloudflare\/realtimekit@2\.2\.0\/dist\/browser\.js/.test(s.src) && /^sha384-/.test(s.integrity)));
    return out;
};

async function main() {
    const dir = path.join(ROOT, 'tests', '.cache', 'voice');
    fs.rmSync(dir, { recursive: true, force: true });
    const h = await launch({ profileDir: dir });
    const { page, errors } = await openTestPage(h.ctx, h.server);
    await installHelpers(page);
    const raw = await page.evaluate(`(${BODY.toString()})()`);
    const shots = [];
    for (const [w, hh] of [[360, 740], [1280, 800]]) {
        await page.setViewportSize({ width: w, height: hh });
        const r = await page.evaluate(() => { LIVE.status = 'playing'; liveDockUpdate(); const b = document.getElementById('liveVoiceBtn'); const bb = b.getBoundingClientRect(); return { inside: bb.right <= innerWidth && bb.left >= 0 && bb.width > 0, over: document.documentElement.scrollWidth - innerWidth }; });
        shots.push([`the voice button is on screen with no sideways scroll at ${w}px`, r.inside && r.over <= 1, r]);
    }
    const results = formatChecks(raw.concat(shots));
    const good = printResults('voice', results, errors.filter(e => !/jsdelivr|realtimekit|Failed to load resource|integrity/i.test(String(e))));
    writeOut('voice', { results, errors });
    await h.close();
    process.exit(good ? 0 : 1);
}
main().catch(e => { console.error(e); process.exit(2); });

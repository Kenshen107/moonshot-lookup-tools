// =====================================================================
// Spellslinger Creator Studio — Cinematic Intro & Section Transition Slides
// Adds 1-click "🎬 Intro" (slide #1 title showcase) and "✨ Section" (topic
// divider / transition slides) that:
//   - Showcase your custom Studio backgrounds with clean cinematic framing
//   - Auto-fan upcoming cards from that section (or top cards for Intro)
//   - Support per-section background art overrides
//   - Mark clean YouTube chapter boundaries & "Redo Section" anchors
// Uses kind:'title' with s.pageStyle ('intro' | 'section') so existing
// save/load, teleprompter, ?stage=1 BroadcastChannel, and exports stay compatible.
// =====================================================================
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.body) return;
  const isStagePopout = /[?&]stage=1\b/.test(location.search);

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function injectStyles() {
    if (document.getElementById('ssSecStyles')) return;
    const st = document.createElement('style');
    st.id = 'ssSecStyles';
    st.textContent = `
      .ss-sec-stage { position:relative; z-index:4; width:100%; height:100%; display:flex; align-items:center; justify-content:space-between; gap:4%; padding:5.5% 6.5%; box-sizing:border-box; }
      .ss-sec-stage.is-intro { flex-direction:column; justify-content:center; text-align:center; gap:3.2%; padding:5% 7%; }
      .ss-sec-bg-ovr { position:absolute; inset:0; z-index:1; background-size:cover; background-position:center; }
      .ss-sec-vignette { position:absolute; inset:0; z-index:2; pointer-events:none; background:radial-gradient(ellipse at 72% 45%, rgba(6,9,18,0.22) 0%, rgba(6,9,18,0.72) 64%, rgba(5,7,14,0.92) 100%); }
      .ss-sec-stage.is-intro ~ .ss-sec-vignette, .ss-sec-vignette.intro-vig { background:radial-gradient(ellipse at 50% 42%, rgba(6,9,18,0.28) 0%, rgba(6,9,18,0.74) 68%, rgba(5,7,14,0.92) 100%); }
      .ss-sec-copy { flex:1 1 56%; min-width:0; display:flex; flex-direction:column; gap:14px; text-shadow:0 4px 24px rgba(0,0,0,0.85); }
      .ss-sec-stage.is-intro .ss-sec-copy { flex:0 1 auto; align-items:center; max-width:86%; }
      .ss-sec-kicker { display:inline-flex; align-items:center; gap:8px; align-self:flex-start; padding:6px 14px; border-radius:999px; font:800 13px/1 Inter,system-ui,sans-serif; letter-spacing:0.14em; text-transform:uppercase; color:#fde68a; background:rgba(12,18,34,0.74); border:1px solid rgba(230,190,108,0.55); box-shadow:0 6px 20px rgba(0,0,0,0.45); backdrop-filter:blur(8px); }
      .ss-sec-stage.is-intro .ss-sec-kicker { align-self:center; }
      .ss-sec-title { font-family:'Cinzel',Georgia,serif; font-weight:800; font-size:clamp(24px,3.4vw,54px); line-height:1.08; color:#fff; margin:0; letter-spacing:0.02em; }
      .ss-sec-stage.is-intro .ss-sec-title { font-size:clamp(26px,3.7vw,58px); }
      .ss-sec-bar { width:92px; height:4px; border-radius:999px; background:linear-gradient(90deg,#f1cb77,#e6be6c,rgba(230,190,108,0.1)); }
      .ss-sec-stage.is-intro .ss-sec-bar { width:140px; background:linear-gradient(90deg,transparent,#f1cb77,transparent); }
      .ss-sec-note { font:500 clamp(13px,1.3vw,19px)/1.45 Inter,system-ui,sans-serif; color:#e2e8f0; margin:0; max-width:640px; }
      .ss-sec-meta { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-top:4px; }
      .ss-sec-stage.is-intro .ss-sec-meta { justify-content:center; }
      .ss-sec-chip { padding:5px 12px; border-radius:999px; font:700 12px/1 Inter,system-ui,sans-serif; color:#cbd5e1; background:rgba(15,23,42,0.72); border:1px solid rgba(148,163,184,0.32); backdrop-filter:blur(6px); }

      /* Fanned Card Preview */
      .ss-fan { position:relative; flex:0 0 38%; height:62%; display:flex; align-items:center; justify-content:center; pointer-events:none; }
      .ss-sec-stage.is-intro .ss-fan { flex:0 0 auto; width:74%; height:36%; margin-top:6px; }
      .ss-fan-card { position:absolute; height:86%; aspect-ratio:488/680; border-radius:12px; overflow:hidden; border:2px solid rgba(230,190,108,0.65); box-shadow:0 18px 44px rgba(0,0,0,0.78); background:#0b1020; transition:transform .35s ease; }
      .ss-sec-stage.is-intro .ss-fan-card { height:100%; }
      .ss-fan-card img { width:100%; height:100%; object-fit:cover; display:block; }

      /* Inspector controls for Intro / Section */
      .ss-ed-box { background:rgba(230,190,108,0.07); border:1px solid rgba(230,190,108,0.32); border-radius:10px; padding:10px; margin-bottom:10px; }
      .ss-ed-box h4 { margin:0 0 8px; font-size:11px; text-transform:uppercase; letter-spacing:0.09em; color:#f1cb77; display:flex; justify-content:space-between; align-items:center; }
      .ss-ed-lbl { display:block; font-size:11px; color:#94a3b8; margin:7px 0 3px; font-weight:600; }
      .ss-ed-inp, .ss-ed-sel, .ss-ed-ta { width:100%; box-sizing:border-box; background:#0b1222; color:#f1f5f9; border:1px solid rgba(148,163,184,0.28); border-radius:7px; padding:6px 8px; font:500 12.5px/1.35 Inter,system-ui,sans-serif; }
      .ss-ed-ta { min-height:62px; resize:vertical; }
      .ss-presets { display:flex; flex-wrap:wrap; gap:4px; margin-top:6px; }
      .ss-pre-btn { padding:3px 7px; border-radius:6px; font-size:11px; font-weight:600; background:rgba(255,255,255,0.06); color:#cbd5e1; border:1px solid rgba(148,163,184,0.26); cursor:pointer; }
      .ss-pre-btn:hover { background:rgba(230,190,108,0.2); border-color:#e6be6c; color:#fff; }
      .ss-chap-tag { display:inline-block; padding:1px 6px; border-radius:999px; font-size:10px; font-weight:800; background:rgba(230,190,108,0.2); color:#fde68a; border:1px solid rgba(230,190,108,0.45); margin-left:4px; }
    `;
    document.head.appendChild(st);
  }

  function sectionIndexOf(slideId) {
    if (typeof STATE === 'undefined' || !STATE.slides) return 1;
    let n = 0;
    for (const s of STATE.slides) {
      if (s.kind === 'title' && s.pageStyle === 'section') n++;
      if (s.id === slideId) return Math.max(1, n);
    }
    return 1;
  }

  function gatherPreviewCards(s) {
    if (typeof STATE === 'undefined' || !STATE.slides) return [];
    const idx = STATE.slides.indexOf(s);
    const out = [];
    if (s.pageStyle === 'intro') {
      // Top cards across the presentation
      for (const x of STATE.slides) {
        if (x.sc && x.sc.img) { out.push(x.sc); if (out.length >= 5) break; }
      }
      return out;
    }
    // Section divider: gather upcoming cards until the next section/end slide
    for (let i = idx + 1; i < STATE.slides.length; i++) {
      const x = STATE.slides[i];
      if (x.kind === 'title' || x.kind === 'end') break;
      if (x.sc && x.sc.img) {
        out.push(x.sc);
        if (out.length >= 4) break;
      } else if (x.kind === 'images' && Array.isArray(x.cards)) {
        for (const c of x.cards) { if (c.img) { out.push(c); if (out.length >= 4) break; } }
      }
    }
    return out;
  }

  function countSectionCards(s) {
    if (typeof STATE === 'undefined' || !STATE.slides) return 0;
    const idx = STATE.slides.indexOf(s);
    if (s.pageStyle === 'intro') {
      return STATE.slides.filter(x => x.sc && x.sc.img).length;
    }
    let n = 0;
    for (let i = idx + 1; i < STATE.slides.length; i++) {
      const x = STATE.slides[i];
      if (x.kind === 'title' || x.kind === 'end') break;
      if (x.sc || x.kind === 'card' || x.kind === 'commander' || x.kind === 'swap') n++;
    }
    return n;
  }

  function fanCardsHTML(cards, isIntro) {
    if (!cards.length) return '';
    const n = cards.length;
    const mid = (n - 1) / 2;
    return `<div class="ss-fan">${cards.map((c, i) => {
      const off = i - mid;
      const rot = off * (isIntro ? 8 : 10);
      const tx = off * (isIntro ? 82 : 52);
      const ty = Math.abs(off) * (isIntro ? 10 : 12);
      const z = 10 + n - Math.round(Math.abs(off));
      return `<div class="ss-fan-card" style="transform:translate(${tx}px,${ty}px) rotate(${rot}deg);z-index:${z};"><img src="${escHtml(c.img)}" alt="${escHtml(c.name || '')}"></div>`;
    }).join('')}</div>`;
  }

  function renderRichPageHTML(s) {
    const isIntro = s.pageStyle === 'intro';
    const secNum = isIntro ? 0 : sectionIndexOf(s.id);
    const kicker = s.kicker || (isIntro ? 'COMMANDER RANKING · INTRO' : `SECTION ${String(secNum).padStart(2, '0')} · TOPIC TRANSITION`);
    const title = s.title || (isIntro ? (typeof STATE !== 'undefined' && STATE.title ? STATE.title : 'Top Commander Cards') : 'Next Category');
    const note = s.note || '';
    const showFan = !!s.showFan;
    const cards = showFan ? gatherPreviewCards(s) : [];
    const cnt = countSectionCards(s);
    const bgUrl = s.bgOverride || '';
    const bgLayer = bgUrl ? `<div class="ss-sec-bg-ovr" style="background-image:url('${escHtml(bgUrl)}');"></div>` : '';
    const vig = `<div class="ss-sec-vignette${isIntro ? ' intro-vig' : ''}"></div>`;
    const metaChips = [
      cnt ? `<span class="ss-sec-chip">🃏 ${cnt} Card${cnt === 1 ? '' : 's'}${isIntro ? ' in video' : ' in this section'}</span>` : '',
      s.isChapter !== false ? `<span class="ss-sec-chip">📍 YouTube Chapter</span>` : '',
    ].filter(Boolean).join('');

    return `${bgLayer}${vig}<div class="ss-sec-stage${isIntro ? ' is-intro' : ''}">
      <div class="ss-sec-copy">
        <div class="ss-sec-kicker">${escHtml(kicker)}</div>
        <h1 class="ss-sec-title">${escHtml(title)}</h1>
        <div class="ss-sec-bar"></div>
        ${note ? `<p class="ss-sec-note">${escHtml(note)}</p>` : ''}
        ${metaChips ? `<div class="ss-sec-meta">${metaChips}</div>` : ''}
      </div>
      ${fanCardsHTML(cards, isIntro)}
    </div>`;
  }

  function addIntroSlide() {
    if (typeof STATE === 'undefined') return;
    const slide = {
      id: Date.now() + Math.random(),
      kind: 'title',
      pageStyle: 'intro',
      isChapter: true,
      showFan: false,
      group: '🎬 Intro',
      rank: 'INTRO',
      kicker: 'COMMANDER VIDEO · INTRO',
      title: STATE.title && STATE.title !== 'Commander Deck Tech' ? STATE.title : 'Your Video Title',
      note: 'Set the hook for your video — what are you ranking, building, or breaking down today?',
      bgOverride: '',
    };
    // Place right at slide #1
    STATE.slides.unshift(slide);
    STATE.active = 0;
    if (typeof saveState === 'function') saveState();
    if (typeof renderAll === 'function') renderAll();
    if (typeof setInspectorTab === 'function') setInspectorTab('content');
    if (typeof setStatus === 'function') setStatus('🎬 Added Beginning Intro Slide at #1 — edit title, hook, or background on the right!');
  }

  function addSectionSlide() {
    if (typeof STATE === 'undefined') return;
    const nextNum = STATE.slides.filter(x => x.kind === 'title' && x.pageStyle === 'section').length + 1;
    const slide = {
      id: Date.now() + Math.random(),
      kind: 'title',
      pageStyle: 'section',
      isChapter: true,
      showFan: false,
      group: '✨ Sections',
      rank: `SEC ${nextNum}`,
      kicker: `SECTION ${String(nextNum).padStart(2, '0')} · TOPIC TRANSITION`,
      title: `Section ${nextNum} Title`,
      note: 'Introduce this category or theme and explain how these cards compare.',
      bgOverride: '',
    };
    const insertAt = STATE.slides.length ? Math.min(STATE.slides.length, STATE.active + 1) : 0;
    STATE.slides.splice(insertAt, 0, slide);
    STATE.active = insertAt;
    if (typeof saveState === 'function') saveState();
    if (typeof renderAll === 'function') renderAll();
    if (typeof setInspectorTab === 'function') setInspectorTab('content');
    if (typeof setStatus === 'function') setStatus(`✨ Added Section Transition Slide #${nextNum} — acts as a YouTube chapter & Redo-Section anchor!`);
  }

  function getAvailableBgs() {
    try {
      if (typeof STUDIO_BGS !== 'undefined' && Array.isArray(STUDIO_BGS)) return STUDIO_BGS;
    } catch (_) {}
    return [];
  }

  function renderSectionInspector() {
    const pane = document.getElementById('paneContent');
    if (!pane || typeof STATE === 'undefined') return;
    const old = document.getElementById('ssSecEditor');
    if (old) old.remove();
    const s = STATE.slides[STATE.active];
    if (!s || s.kind !== 'title' || (s.pageStyle !== 'intro' && s.pageStyle !== 'section')) return;

    const isIntro = s.pageStyle === 'intro';
    const bgs = getAvailableBgs();
    const bgOpts = `<option value="">Use Studio Theme Background</option>` +
      bgs.slice(0, 120).map(b => `<option value="${escHtml(b.src || b.url || '')}"${s.bgOverride === (b.src || b.url || '') ? ' selected' : ''}>${escHtml(b.group ? b.group + ' · ' + b.name : b.name)}</option>`).join('');

    const presets = isIntro
      ? [
          ['Ranking / Top 10', 'COMMANDER RANKING · INTRO', STATE.title || 'Top 10 Commander Cards', 'Ranked by floor, ceiling, mana efficiency, and real 4-player table impact.'],
          ['Deck Tech', 'COMMANDER DECK TECH', STATE.title || 'Commander Deck Tech', 'Core gameplan, synergy engines, key ratios, and honest weaknesses.'],
          ['Precon Upgrade', 'PRECON UPGRADE GUIDE', STATE.title || 'Precon Upgrade Guide', 'What to cut, what to add, and how to maximize every dollar of your budget.'],
          ['Tier List', 'COMMANDER TIER LIST', STATE.title || 'Commander Tier List', 'Grading every card from S-tier staples down to trap picks.'],
        ]
      : [
          ['New Category', 'SECTION · CATEGORY BREAKDOWN', 'Category Name', 'How this group of cards works, where it shines, and what to watch out for.'],
          ['Core Engine', 'SECTION · CORE ENGINE', 'Core Synergy Engine', 'The repeatable pieces that drive the gameplan turn after turn.'],
          ['Budget Picks', 'SECTION · BUDGET PICKS', 'Best Budget Alternatives', 'Strong performers that deliver 90% of the impact for a fraction of the price.'],
          ['Honorable Mentions', 'SECTION · HONORABLE MENTIONS', 'Honorable Mentions', 'Strong niche picks that shine in the right commander shell.'],
          ['Final Verdict', 'SECTION · FINAL VERDICT', 'Final Verdict & Takeaways', 'How to balance these options for your mana curve, budget, and bracket.'],
        ];

    const box = document.createElement('div');
    box.id = 'ssSecEditor';
    box.className = 'ss-ed-box';
    box.innerHTML = `
      <h4><span>${isIntro ? '🎬 Beginning Intro Slide' : '✨ Section Transition Slide'}</span><span class="ss-chap-tag">Chapter</span></h4>
      <div class="ss-presets">${presets.map((p, i) => `<button type="button" class="ss-pre-btn" data-pre="${i}">${escHtml(p[0])}</button>`).join('')}</div>
      <label class="ss-ed-lbl" for="ssKicker">Kicker / Section Badge</label>
      <input class="ss-ed-inp" id="ssKicker" value="${escHtml(s.kicker || '')}" placeholder="e.g. SECTION 01 · POWER-BASED DRAW">
      <label class="ss-ed-lbl" for="ssTitle">Big Display Title</label>
      <input class="ss-ed-inp" id="ssTitle" value="${escHtml(s.title || '')}" placeholder="Slide headline">
      <label class="ss-ed-lbl" for="ssNote">Subtitle / Comparison Thesis</label>
      <textarea class="ss-ed-ta" id="ssNote" placeholder="1-2 lines explaining how this category differs...">${escHtml(s.note || '')}</textarea>
      <div style="display:flex;gap:8px;">
        <div style="flex:1;"><label class="ss-ed-lbl" for="ssRank">Badge in slide list</label><input class="ss-ed-inp" id="ssRank" value="${escHtml(s.rank || '')}"></div>
        <div style="flex:1;"><label class="ss-ed-lbl" for="ssGroup">Group in slide list</label><input class="ss-ed-inp" id="ssGroup" value="${escHtml(s.group || '')}"></div>
      </div>
      <label class="ss-ed-lbl" for="ssBgOvr">${isIntro ? 'Intro' : 'Section'} Art Backdrop</label>
      <select class="ss-ed-sel" id="ssBgOvr">${bgOpts}</select>
      <div style="display:flex;gap:12px;margin-top:8px;flex-wrap:wrap;">
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;"><input type="checkbox" id="ssFanChk" ${s.showFan ? 'checked' : ''}> Card fan preview (optional — off avoids spoilers)</label>
        <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#e2e8f0;cursor:pointer;"><input type="checkbox" id="ssChapChk" ${s.isChapter !== false ? 'checked' : ''}> YouTube Chapter start</label>
      </div>
    `;
    // Under the "Active Slide" heading, where the fields it stands in for would be
    const head = document.querySelector('#editPanel > .sec-title');
    if (head) head.after(box); else pane.prepend(box);

    const sync = () => {
      s.kicker = document.getElementById('ssKicker').value;
      s.title = document.getElementById('ssTitle').value;
      s.note = document.getElementById('ssNote').value;
      s.rank = document.getElementById('ssRank').value;
      s.group = document.getElementById('ssGroup').value;
      s.bgOverride = document.getElementById('ssBgOvr').value;
      s.showFan = document.getElementById('ssFanChk').checked;
      s.isChapter = document.getElementById('ssChapChk').checked;
      if (typeof saveState === 'function') saveState();
      if (typeof renderSlide === 'function') renderSlide();
      if (typeof renderList === 'function') renderList();
    };
    ['ssKicker', 'ssTitle', 'ssNote', 'ssRank', 'ssGroup'].forEach(id => document.getElementById(id).oninput = sync);
    ['ssBgOvr', 'ssFanChk', 'ssChapChk'].forEach(id => document.getElementById(id).onchange = sync);
    box.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => {
      const p = presets[Number(b.dataset.pre)];
      if (!p) return;
      document.getElementById('ssKicker').value = p[1];
      document.getElementById('ssTitle').value = p[2];
      document.getElementById('ssNote').value = p[3];
      sync();
    });
  }

  function mountButtons() {
    if (isStagePopout) return;
    const vx = document.querySelector('.vx-add');
    if (!vx || document.getElementById('btnAddIntroSlide')) return;

    const introBtn = document.createElement('button');
    introBtn.type = 'button';
    introBtn.id = 'btnAddIntroSlide';
    introBtn.className = 'btn small';
    introBtn.title = 'Add a cinematic Beginning / Title Intro slide at slide #1';
    introBtn.textContent = '🎬 Intro';
    introBtn.onclick = addIntroSlide;

    const secBtn = document.createElement('button');
    secBtn.type = 'button';
    secBtn.id = 'btnAddSectionSlide';
    secBtn.className = 'btn small';
    secBtn.title = 'Add a Section / Transition divider slide (marks a YouTube chapter & Redo-Section anchor)';
    secBtn.textContent = '✨ Section';
    secBtn.onclick = addSectionSlide;

    vx.insertBefore(secBtn, vx.firstChild);
    vx.insertBefore(introBtn, vx.firstChild);
  }

  function patchStudioHooks() {
    // 1. Wrap titleSlideHTML so intro & section slides render our rich art-showcase layout
    if (typeof window.titleSlideHTML === 'function' && !window.titleSlideHTML.__ssWrapped) {
      const origTitle = window.titleSlideHTML;
      const wrapped = function (s) {
        if (s && (s.pageStyle === 'intro' || s.pageStyle === 'section')) {
          return renderRichPageHTML(s);
        }
        return origTitle.apply(this, arguments);
      };
      wrapped.__ssWrapped = true;
      window.titleSlideHTML = wrapped;
    }

    // 2. Wrap renderEditor so our Section/Intro inspector mounts automatically
    if (typeof window.renderEditor === 'function' && !window.renderEditor.__ssWrapped) {
      const origEd = window.renderEditor;
      const wrapped = function () {
        const r = origEd.apply(this, arguments);
        renderSectionInspector();
        return r;
      };
      wrapped.__ssWrapped = true;
      window.renderEditor = wrapped;
    }
  }

  // Helper for StudioRecorder: find nearest Intro/Section slide index at or before current slide
  function findCurrentSectionIndex() {
    if (typeof STATE === 'undefined' || !STATE.slides || !STATE.slides.length) return 0;
    for (let i = STATE.active; i >= 0; i--) {
      const s = STATE.slides[i];
      if (s && s.kind === 'title' && (s.pageStyle === 'intro' || s.pageStyle === 'section' || s.isChapter)) return i;
    }
    return 0;
  }

  window.StudioSections = {
    addIntroSlide,
    addSectionSlide,
    findCurrentSectionIndex,
  };

  function boot() {
    injectStyles();
    mountButtons();
    patchStudioHooks();
    if (typeof STATE !== 'undefined' && STATE.slides && STATE.slides.length && typeof renderSlide === 'function') {
      renderSlide();
      if (typeof renderEditor === 'function') renderEditor();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

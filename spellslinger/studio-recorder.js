// =====================================================================
// Spellslinger Creator Studio — Built-In Browser Recording Studio (Zero-OBS)
// Captures #slideStage (via Chromium Region Capture CropTarget when available),
// overlays live draggable Webcam PiP right on the stage, runs a real Web Audio
// Studio Voice Chain (80Hz High-Pass -> Compressor -> Brickwall Limiter + VU Meter),
// auto-stamps YouTube chapters + 1-click Redo Slide retake markers, and exports
// a ready-to-upload MP4/WebM video + YouTube description with zero external servers.
// =====================================================================
(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.body) return;
  const isStagePopout = /[?&]stage=1\b/.test(location.search);
  if (isStagePopout) return; // Controls live in the main Studio window

  const SR = {
    open: false,
    recording: false,
    paused: false,
    startMs: 0,
    pausedAccumMs: 0,
    pauseAtMs: 0,
    timerId: null,
    // Audio DSP
    micEnabled: true,
    studioDsp: true,
    noiseSupp: true,
    micMuted: false,
    micDeviceId: '',
    micStream: null,
    audioCtx: null,
    analyser: null,
    dspDest: null,
    vuRaf: 0,
    audioNodes: [],
    pip: null,
    camPos: null, // dragged position, as fractions of the stage
    saved: true,
    // Webcam PiP
    camEnabled: false,
    camDeviceId: '',
    camStream: null,
    camCorner: 'br', // br | bl | tr | tl
    camShape: 'rounded', // rounded | circle | square
    camSize: 'md', // sm | md | lg
    camMirror: true,
    // Capture & Recording
    displayStream: null,
    recorder: null,
    chunks: [],
    mimeType: '',
    lastBlobUrl: '',
    lastExt: 'webm',
    chapters: [],
    retakes: [],
    lastSlideIdx: -1,
  };

  function fmtTime(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h
      ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  }

  function elapsedMs() {
    if (!SR.recording) return 0;
    const now = SR.paused ? SR.pauseAtMs : Date.now();
    return Math.max(0, now - SR.startMs - SR.pausedAccumMs);
  }

  function srToast(msg) {
    if (typeof window.setStatus === 'function') window.setStatus(msg);
  }

  function injectStyles() {
    if (document.getElementById('srStyles')) return;
    const st = document.createElement('style');
    st.id = 'srStyles';
    st.textContent = `
      .sr-top-btn { display:inline-flex; align-items:center; gap:6px; padding:6px 12px; border-radius:8px; font:600 13px/1 Inter,system-ui,sans-serif; border:1px solid rgba(239,68,68,0.48); background:rgba(239,68,68,0.14); color:#fecaca; cursor:pointer; transition:all .15s ease; height:32px; }
      .sr-top-btn:hover { background:rgba(239,68,68,0.24); border-color:rgba(248,113,113,0.8); color:#fff; }
      .sr-top-btn.live { background:#dc2626; border-color:#f87171; color:#fff; box-shadow:0 0 18px rgba(220,38,38,0.55); }
      .sr-dot { width:8px; height:8px; border-radius:50%; background:#ef4444; display:inline-block; }
      .sr-top-btn.live .sr-dot { background:#fff; animation:srPulse 1s infinite; }
      @keyframes srPulse { 0%,100%{opacity:1;transform:scale(1)} 50%{opacity:.35;transform:scale(.8)} }

      .sr-drawer { position:fixed; top:56px; right:14px; width:348px; max-width:calc(100vw - 24px); max-height:calc(100vh - 74px); overflow-y:auto; z-index:2600; background:rgba(11,16,29,0.96); backdrop-filter:blur(16px); border:1px solid rgba(230,190,108,0.34); border-radius:14px; box-shadow:0 22px 54px rgba(0,0,0,0.72); color:#e2e8f0; padding:14px; font:500 12.5px/1.4 Inter,system-ui,sans-serif; display:none; }
      .sr-drawer.open { display:block; }
      body.presenting .sr-drawer { display:none; }
      .sr-live-ctl { display:none; gap:4px; }
      .sr-live-ctl.on { display:inline-flex; }
      .sr-live-ctl button { height:32px; min-width:34px; border-radius:8px; border:1px solid rgba(148,163,184,0.35); background:rgba(255,255,255,0.06); color:#f1f5f9; cursor:pointer; font:600 12px/1 Inter,system-ui,sans-serif; padding:0 8px; }
      .sr-head { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; padding-bottom:8px; border-bottom:1px solid rgba(255,255,255,0.09); }
      .sr-head strong { font-size:13.5px; color:#f8fafc; display:flex; align-items:center; gap:6px; }
      .sr-x { background:transparent; border:0; color:#94a3b8; font-size:16px; cursor:pointer; padding:2px 6px; border-radius:6px; }
      .sr-x:hover { color:#fff; background:rgba(255,255,255,0.08); }
      .sr-sec { background:rgba(255,255,255,0.035); border:1px solid rgba(255,255,255,0.08); border-radius:10px; padding:10px; margin-bottom:10px; }
      .sr-sec-title { display:flex; align-items:center; justify-content:space-between; font-size:11px; font-weight:700; letter-spacing:0.08em; text-transform:uppercase; color:#e6be6c; margin-bottom:8px; }
      .sr-row { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:6px; }
      .sr-sel { width:100%; background:#0b1222; color:#e2e8f0; border:1px solid rgba(148,163,184,0.28); border-radius:7px; padding:5px 8px; font-size:12px; }
      .sr-chk { display:inline-flex; align-items:center; gap:5px; font-size:12px; color:#cbd5e1; cursor:pointer; user-select:none; }
      .sr-pill { padding:4px 8px; border-radius:7px; border:1px solid rgba(148,163,184,0.28); background:rgba(255,255,255,0.04); color:#cbd5e1; font-size:11.5px; font-weight:600; cursor:pointer; }
      .sr-pill.on { background:rgba(230,190,108,0.2); border-color:#e6be6c; color:#fef08a; }
      .sr-vu-wrap { width:100%; height:10px; border-radius:999px; background:rgba(15,23,42,0.9); border:1px solid rgba(255,255,255,0.1); overflow:hidden; margin-top:7px; }
      .sr-vu-bar { height:100%; width:0%; background:linear-gradient(90deg,#22c55e 0%,#eab308 72%,#ef4444 94%); transition:width 45ms linear; }
      .sr-vu-hint { display:flex; justify-content:space-between; font-size:10.5px; color:#94a3b8; margin-top:3px; }
      .sr-cta { width:100%; padding:10px 14px; border-radius:10px; border:1px solid #f87171; background:linear-gradient(180deg,#ef4444,#b91c1c); color:#fff; font:700 13.5px/1 Inter,system-ui,sans-serif; cursor:pointer; display:flex; align-items:center; justify-content:center; gap:8px; box-shadow:0 8px 22px rgba(220,38,38,0.34); }
      .sr-cta:hover { filter:brightness(1.07); }
      .sr-cta.stop { background:linear-gradient(180deg,#334155,#1e293b); border-color:#94a3b8; box-shadow:none; }
      .sr-btn { flex:1; padding:7px 10px; border-radius:8px; border:1px solid rgba(148,163,184,0.3); background:rgba(255,255,255,0.06); color:#f1f5f9; font:600 12px/1 Inter,system-ui,sans-serif; cursor:pointer; }
      .sr-btn:hover { background:rgba(255,255,255,0.13); }
      .sr-note { font-size:11px; color:#94a3b8; margin-top:7px; line-height:1.4; }
      .sr-status { font-size:11.5px; font-weight:600; color:#86efac; margin-bottom:8px; }

      /* Live Webcam PiP inside #slideStage */
      .sr-cam-pip { position:absolute; z-index:45; overflow:hidden; border:2.5px solid rgba(230,190,108,0.78); box-shadow:0 12px 32px rgba(0,0,0,0.68); background:#000; cursor:grab; user-select:none; }
      .sr-cam-pip:active { cursor:grabbing; }
      .sr-cam-pip video { width:100%; height:100%; object-fit:cover; display:block; pointer-events:none; }
      .sr-cam-pip.mirror video { transform:scaleX(-1); }
      .sr-cam-pip.shape-rounded { border-radius:16px; aspect-ratio:16/9; }
      .sr-cam-pip.shape-square { border-radius:14px; aspect-ratio:1/1; }
      .sr-cam-pip.shape-circle { border-radius:50%; aspect-ratio:1/1; }
      .sr-cam-pip.size-sm { width:18%; }
      .sr-cam-pip.size-md { width:24%; }
      .sr-cam-pip.size-lg { width:31%; }
      .sr-cam-pip.pos-br { right:2.5%; bottom:3.5%; }
      .sr-cam-pip.pos-bl { left:2.5%; bottom:3.5%; }
      .sr-cam-pip.pos-tr { right:2.5%; top:3.5%; }
      .sr-cam-pip.pos-tl { left:2.5%; top:3.5%; }

      /* Post-Recording Export Modal */
      .sr-modal-bg { position:fixed; inset:0; z-index:3200; background:rgba(4,7,14,0.82); backdrop-filter:blur(8px); display:flex; align-items:center; justify-content:center; padding:18px; }
      .sr-modal { width:720px; max-width:100%; max-height:92vh; overflow-y:auto; background:#0d1323; border:1px solid rgba(230,190,108,0.42); border-radius:16px; padding:18px; color:#e2e8f0; box-shadow:0 24px 60px rgba(0,0,0,0.8); }
      .sr-modal h3 { margin:0 0 10px; font-size:17px; color:#f8fafc; display:flex; align-items:center; justify-content:space-between; }
      .sr-modal video { width:100%; max-height:380px; border-radius:10px; background:#000; border:1px solid rgba(255,255,255,0.12); }
      .sr-chap-box { width:100%; min-height:90px; margin-top:10px; background:#070b15; color:#cbd5e1; border:1px solid rgba(148,163,184,0.25); border-radius:8px; padding:8px 10px; font:12px/1.45 ui-monospace,Consolas,monospace; resize:vertical; }
    `;
    document.head.appendChild(st);
  }

  function mountUI() {
    const presentBtn = document.getElementById('btnPresent');
    const host = presentBtn && presentBtn.parentElement && presentBtn.parentElement.parentElement;
    if (!host || document.getElementById('srTopBtn')) return;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'srTopBtn';
    btn.className = 'sr-top-btn';
    btn.title = 'Built-in Recording Studio (no OBS needed): Stage Capture + Webcam + Studio Mic DSP';
    btn.innerHTML = '<span class="sr-dot"></span><span id="srTopTxt">Record</span>';
    btn.onclick = toggleDrawer;
    host.insertBefore(btn, presentBtn.parentElement);
    // While recording, the panel stays shut (it would sit over the slide and be filmed): these stay in the top bar
    const ctl = document.createElement('span');
    ctl.id = 'srLiveCtl';
    ctl.className = 'sr-live-ctl';
    ctl.innerHTML = '<button type="button" id="srTopPause" title="Pause or resume">⏸</button><button type="button" id="srTopRetake" title="Mark a retake">↩ Redo</button><button type="button" id="srTopStop" title="Stop and preview">⏹ Stop</button>';
    host.insertBefore(ctl, presentBtn.parentElement);
    ctl.querySelector('#srTopPause').onclick = () => togglePause();
    ctl.querySelector('#srTopRetake').onclick = () => markRetake();
    ctl.querySelector('#srTopStop').onclick = () => stopRecording();

    const drawer = document.createElement('aside');
    drawer.id = 'srDrawer';
    drawer.className = 'sr-drawer';
    drawer.setAttribute('aria-label', 'Built-in Recording Studio');
    drawer.innerHTML = `
      <div class="sr-head">
        <strong>🎥 Browser Recording Studio</strong>
        <button type="button" class="sr-x" aria-label="Close" onclick="window.__srToggleDrawer(false)">✕</button>
      </div>
      <div id="srLiveStatus" class="sr-status" style="display:none;"></div>

      <div class="sr-sec">
        <div class="sr-sec-title">
          <span>🎙️ Studio Microphone</span>
          <label class="sr-chk"><input type="checkbox" id="srMicOn" checked> On</label>
        </div>
        <select id="srMicSel" class="sr-sel" aria-label="Microphone device"><option value="">Default Microphone</option></select>
        <div class="sr-row">
          <label class="sr-chk" title="Cuts low rumble, evens out your volume and holds down loud peaks"><input type="checkbox" id="srDspOn" checked> Studio Voice Polish</label>
          <label class="sr-chk"><input type="checkbox" id="srNsOn" checked> Noise Suppression</label>
        </div>
        <div class="sr-vu-wrap"><div class="sr-vu-bar" id="srVuBar"></div></div>
        <div class="sr-vu-hint"><span id="srVuLabel">Click Test Mic or Start Recording</span><span>Aim yellow (-12 to -6 dB)</span></div>
        <div class="sr-row">
          <button type="button" class="sr-btn" id="srTestMicBtn">🎧 Test Mic &amp; Meter</button>
          <button type="button" class="sr-btn" id="srMuteBtn" style="display:none;">🔇 Mute</button>
        </div>
      </div>

      <div class="sr-sec">
        <div class="sr-sec-title">
          <span>📷 Webcam Overlay (PiP)</span>
          <label class="sr-chk"><input type="checkbox" id="srCamOn"> Show on Stage</label>
        </div>
        <select id="srCamSel" class="sr-sel" aria-label="Camera device"><option value="">Default Camera</option></select>
        <div class="sr-row" id="srCamCornerRow">
          <button type="button" class="sr-pill on" data-corner="br">↘ Bottom-R</button>
          <button type="button" class="sr-pill" data-corner="bl">↙ Bottom-L</button>
          <button type="button" class="sr-pill" data-corner="tr">↗ Top-R</button>
          <button type="button" class="sr-pill" data-corner="tl">↖ Top-L</button>
        </div>
        <div class="sr-row" id="srCamShapeRow">
          <button type="button" class="sr-pill on" data-shape="rounded">16:9</button>
          <button type="button" class="sr-pill" data-shape="circle">Circle</button>
          <button type="button" class="sr-pill" data-shape="square">Square</button>
          <button type="button" class="sr-pill" data-size="sm">S</button>
          <button type="button" class="sr-pill on" data-size="md">M</button>
          <button type="button" class="sr-pill" data-size="lg">L</button>
          <label class="sr-chk"><input type="checkbox" id="srCamMirror" checked> Mirror</label>
        </div>
      </div>

      <button type="button" class="sr-cta" id="srMainRecBtn">🔴 Start Recording Stage</button>
      <div class="sr-row" id="srLiveBtns" style="display:none; margin-top:8px;">
        <button type="button" class="sr-btn" id="srPauseBtn">⏸ Pause</button>
        <button type="button" class="sr-btn" id="srRetakeBtn" title="Drop a [RETAKE] cut marker for this slide">↩ Redo Slide</button>
        <button type="button" class="sr-btn" id="srRedoSecBtn" title="Jump back to the start of this Section slide & drop a [RETAKE SECTION] cut marker">⏮ Redo Section</button>
      </div>
      <p class="sr-note">In Chrome or Edge, pick <b>this tab</b> when asked: the video is then cropped to your slide (webcam and 3D cards included). Slide changes stamp YouTube chapters. This panel closes while you record; use the buttons in the top bar.</p>
    `;
    document.body.appendChild(drawer);

    // Wire events
    document.getElementById('srMicOn').onchange = e => { SR.micEnabled = e.target.checked; if (!SR.micEnabled) stopMic(); };
    document.getElementById('srDspOn').onchange = e => { SR.studioDsp = e.target.checked; if (SR.micStream) rebuildAudioGraph(); };
    document.getElementById('srNsOn').onchange = e => { SR.noiseSupp = e.target.checked; if (SR.micStream) startMic(); };
    document.getElementById('srMicSel').onchange = e => { SR.micDeviceId = e.target.value; if (SR.micStream) startMic(); };
    document.getElementById('srTestMicBtn').onclick = () => startMic().then(ok => { if (ok) srToast('🎙️ Mic active — check your green/yellow level bar!'); });
    document.getElementById('srMuteBtn').onclick = toggleMute;

    document.getElementById('srCamOn').onchange = e => { SR.camEnabled = e.target.checked; if (SR.camEnabled) startCam(); else stopCam(); };
    document.getElementById('srCamSel').onchange = e => { SR.camDeviceId = e.target.value; if (SR.camEnabled) startCam(); };
    document.getElementById('srCamMirror').onchange = e => { SR.camMirror = e.target.checked; syncCamPipClasses(); };

    drawer.querySelectorAll('[data-corner]').forEach(b => b.onclick = () => {
      SR.camCorner = b.dataset.corner;
      drawer.querySelectorAll('[data-corner]').forEach(x => x.classList.toggle('on', x === b));
      syncCamPipClasses(true);
    });
    drawer.querySelectorAll('[data-shape]').forEach(b => b.onclick = () => {
      SR.camShape = b.dataset.shape;
      drawer.querySelectorAll('[data-shape]').forEach(x => x.classList.toggle('on', x === b));
      syncCamPipClasses();
    });
    drawer.querySelectorAll('[data-size]').forEach(b => b.onclick = () => {
      SR.camSize = b.dataset.size;
      drawer.querySelectorAll('[data-size]').forEach(x => x.classList.toggle('on', x === b));
      syncCamPipClasses();
    });

    document.getElementById('srMainRecBtn').onclick = () => { if (SR.recording) stopRecording(); else startRecording(); };
    document.getElementById('srPauseBtn').onclick = togglePause;
    document.getElementById('srRetakeBtn').onclick = markRetake;
    document.getElementById('srRedoSecBtn').onclick = redoSection;
  }

  function toggleDrawer(force) {
    SR.open = typeof force === 'boolean' ? force : !SR.open;
    const d = document.getElementById('srDrawer');
    if (d) d.classList.toggle('open', SR.open);
    if (SR.open) refreshDevices();
    else if (!SR.recording) stopMic();
  }
  window.__srToggleDrawer = toggleDrawer;

  async function refreshDevices() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const micSel = document.getElementById('srMicSel');
      const camSel = document.getElementById('srCamSel');
      if (micSel) {
        const mics = devs.filter(d => d.kind === 'audioinput');
        if (mics.length) {
          micSel.innerHTML = mics.map((d, i) => `<option value="${d.deviceId}">${d.label || 'Microphone ' + (i + 1)}</option>`).join('');
          if (SR.micDeviceId) micSel.value = SR.micDeviceId;
        }
      }
      if (camSel) {
        const cams = devs.filter(d => d.kind === 'videoinput');
        if (cams.length) {
          camSel.innerHTML = cams.map((d, i) => `<option value="${d.deviceId}">${d.label || 'Camera ' + (i + 1)}</option>`).join('');
          if (SR.camDeviceId) camSel.value = SR.camDeviceId;
        }
      }
    } catch (_) {}
  }

  // ---- Web Audio Studio Voice Chain (High-Pass -> Compressor -> Limiter + Live VU) ----
  async function startMic() {
    if (!SR.micEnabled) return false;
    stopMic();
    try {
      const constraints = {
        audio: {
          deviceId: SR.micDeviceId ? { exact: SR.micDeviceId } : undefined,
          echoCancellation: false, // keep full voice warmth (no Zoom hollowing)
          autoGainControl: false,  // our Compressor handles dynamics cleanly
          noiseSuppression: !!SR.noiseSupp,
          sampleRate: 48000,
        },
        video: false,
      };
      SR.micStream = await navigator.mediaDevices.getUserMedia(constraints);
      if (SR.micMuted) SR.micStream.getAudioTracks().forEach(t => { t.enabled = false; });
      rebuildAudioGraph();
      refreshDevices();
      const muteBtn = document.getElementById('srMuteBtn');
      if (muteBtn) muteBtn.style.display = '';
      const lbl = document.getElementById('srVuLabel');
      if (lbl) lbl.textContent = SR.studioDsp ? 'Studio DSP: HPF + Comp + Limiter' : 'Raw Mic Active';
      return true;
    } catch (e) {
      srToast('⚠️ Microphone access denied or unavailable.');
      return false;
    }
  }

  function rebuildAudioGraph() {
    if (!SR.micStream) return;
    if (SR.vuRaf) cancelAnimationFrame(SR.vuRaf);
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    // The recorder holds dest's track, so ctx and dest live until the mic is fully released
    unwireAudio();
    const ctx = SR.audioCtx || new AC();
    const src = ctx.createMediaStreamSource(SR.micStream);
    const dest = SR.dspDest || ctx.createMediaStreamDestination();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    SR.audioNodes = [src, analyser];

    if (SR.studioDsp) {
      // 1. 80Hz High-Pass Filter (cuts desk/AC rumble)
      const hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = 80;
      // 2. Gentle Voice Presence Shelf (+2.5 dB at 3.2 kHz for clarity)
      const eq = ctx.createBiquadFilter();
      eq.type = 'peaking';
      eq.frequency.value = 3200;
      eq.Q.value = 1.0;
      eq.gain.value = 2.5;
      // 3. Radio Compressor (-18 dB threshold, 3.5:1 ratio)
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.knee.value = 12;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.006;
      comp.release.value = 0.08;
      // 4. Makeup Gain (+3 dB)
      const gain = ctx.createGain();
      gain.gain.value = 1.35;
      // 5. Brickwall Limiter (-1.5 dB ceiling, 20:1 ratio — zero clipping)
      const lim = ctx.createDynamicsCompressor();
      lim.threshold.value = -1.5;
      lim.knee.value = 0;
      lim.ratio.value = 20;
      lim.attack.value = 0.001;
      lim.release.value = 0.04;

      SR.audioNodes.push(hpf, eq, comp, gain, lim);
      src.connect(hpf); hpf.connect(eq); eq.connect(comp); comp.connect(gain); gain.connect(lim);
      lim.connect(analyser); lim.connect(dest);
    } else {
      src.connect(analyser); src.connect(dest);
    }

    SR.audioCtx = ctx;
    SR.analyser = analyser;
    SR.dspDest = dest;
    pumpVu();
  }

  function pumpVu() {
    if (!SR.analyser) return;
    const buf = new Uint8Array(SR.analyser.fftSize);
    const bar = document.getElementById('srVuBar');
    const tick = () => {
      if (!SR.analyser) return;
      SR.analyser.getByteTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i] - 128) / 128;
        if (v > peak) peak = v;
      }
      const pct = SR.micMuted ? 0 : Math.min(100, Math.round(Math.pow(peak, 0.55) * 100));
      if (bar) bar.style.width = pct + '%';
      SR.vuRaf = requestAnimationFrame(tick);
    };
    SR.vuRaf = requestAnimationFrame(tick);
  }

  function toggleMute() {
    SR.micMuted = !SR.micMuted;
    if (SR.micStream) SR.micStream.getAudioTracks().forEach(t => { t.enabled = !SR.micMuted; });
    const btn = document.getElementById('srMuteBtn');
    if (btn) btn.textContent = SR.micMuted ? '🔊 Unmute' : '🔇 Mute';
  }

  function unwireAudio() {
    SR.audioNodes.forEach(n => { try { n.disconnect(); } catch (_) {} });
    SR.audioNodes = [];
  }

  function stopMic() {
    if (SR.vuRaf) cancelAnimationFrame(SR.vuRaf);
    SR.vuRaf = 0;
    if (SR.micStream) { SR.micStream.getTracks().forEach(t => t.stop()); SR.micStream = null; }
    unwireAudio();
    SR.analyser = null;
    // Mid-recording the output stays (silent) so turning the mic back on is heard
    if (!SR.recording) {
      if (SR.audioCtx) { try { SR.audioCtx.close(); } catch (_) {} SR.audioCtx = null; }
      if (SR.dspDest) SR.dspDest.stream.getTracks().forEach(t => t.stop());
      SR.dspDest = null;
    }
    const muteBtn = document.getElementById('srMuteBtn');
    if (muteBtn) muteBtn.style.display = 'none';
    const bar = document.getElementById('srVuBar');
    if (bar) bar.style.width = '0%';
  }

  // ---- Draggable Live Webcam PiP Inside #slideStage ----
  async function startCam() {
    stopCam();
    try {
      SR.camStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: SR.camDeviceId ? { exact: SR.camDeviceId } : undefined, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      refreshDevices();
      mountCamPip();
    } catch (e) {
      SR.camEnabled = false;
      const chk = document.getElementById('srCamOn');
      if (chk) chk.checked = false;
      srToast('⚠️ Camera access denied or unavailable.');
    }
  }

  function mountCamPip() {
    const stage = document.getElementById('slideStage');
    if (!stage || !SR.camStream) return;
    let pip = SR.pip;
    if (!pip) {
      pip = document.createElement('div');
      pip.id = 'srCamPip';
      pip.className = 'sr-cam-pip';
      const v = document.createElement('video');
      v.autoplay = true; v.muted = true; v.playsInline = true;
      pip.appendChild(v);
      makeDraggable(pip, stage);
      SR.pip = pip;
    }
    if (pip.parentNode !== stage) stage.appendChild(pip);
    const vid = pip.querySelector('video');
    vid.srcObject = SR.camStream;
    vid.play().catch(() => {});
    syncCamPipClasses();
  }

  function syncCamPipClasses(resetDrag) {
    const pip = SR.pip;
    if (!pip) return;
    pip.className = `sr-cam-pip shape-${SR.camShape} size-${SR.camSize} pos-${SR.camCorner}${SR.camMirror ? ' mirror' : ''}`;
    if (resetDrag) SR.camPos = null;
    const at = SR.camPos;
    pip.style.left = at ? (at.x * 100) + '%' : ''; pip.style.top = at ? (at.y * 100) + '%' : '';
    pip.style.right = pip.style.bottom = at ? 'auto' : '';
  }

  function makeDraggable(el, box) {
    let sx = 0, sy = 0, sl = 0, st = 0, dragging = false;
    el.addEventListener('pointerdown', e => {
      dragging = true;
      const r = el.getBoundingClientRect(), br = box.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY;
      sl = r.left - br.left; st = r.top - br.top;
      el.setPointerCapture(e.pointerId);
      e.stopPropagation();
    });
    el.addEventListener('pointermove', e => {
      if (!dragging) return;
      const br = box.getBoundingClientRect();
      const nx = Math.max(0, Math.min(br.width - el.offsetWidth, sl + (e.clientX - sx)));
      const ny = Math.max(0, Math.min(br.height - el.offsetHeight, st + (e.clientY - sy)));
      SR.camPos = { x: nx / br.width, y: ny / br.height };
      syncCamPipClasses();
    });
    el.addEventListener('pointerup', () => { dragging = false; });
    el.addEventListener('pointercancel', () => { dragging = false; });
  }

  function stopCam() {
    if (SR.camStream) { SR.camStream.getTracks().forEach(t => t.stop()); SR.camStream = null; }
    if (SR.pip) { SR.pip.remove(); SR.pip = null; }
  }

  // ---- Stage Recording (Region Capture CropTarget + Studio Mic DSP + MediaRecorder) ----
  function pickMime() {
    const candidates = [
      ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'mp4'],
      ['video/mp4;codecs=avc1.4d0028,mp4a.40.2', 'mp4'],
      ['video/mp4;codecs=avc1,mp4a.40.2', 'mp4'],
      ['video/webm;codecs=vp9,opus', 'webm'],
      ['video/webm;codecs=vp8,opus', 'webm'],
      ['video/webm', 'webm'],
    ];
    if (typeof MediaRecorder === 'undefined') return ['', 'webm'];
    for (const [m, ext] of candidates) {
      if (MediaRecorder.isTypeSupported(m)) return [m, ext];
    }
    return ['', 'webm'];
  }

  function currentSlideLabel() {
    try {
      if (typeof STATE !== 'undefined' && STATE.slides && STATE.slides[STATE.active]) {
        const s = STATE.slides[STATE.active];
        return s.title || (s.sc && s.sc.name) || s.group || `Slide ${STATE.active + 1}`;
      }
    } catch (_) {}
    return 'Intro';
  }

  function logSlideChapter() {
    if (!SR.recording || typeof STATE === 'undefined') return;
    if (STATE.active === SR.lastSlideIdx) return;
    SR.lastSlideIdx = STATE.active;
    const t = fmtTime(elapsedMs());
    const label = currentSlideLabel();
    if (!SR.chapters.length || SR.chapters[SR.chapters.length - 1].label !== label) {
      SR.chapters.push({ time: t, label });
    }
  }

  async function startRecording() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      srToast('⚠️ Browser tab recording requires Chrome or Edge on desktop.');
      return;
    }
    if (SR.recording) return;
    if (!SR.saved && !window.confirm('Your last recording has not been downloaded. Recording again throws it away. Continue?')) return;
    if (SR.micEnabled && !SR.micStream) await startMic();
    if (SR.audioCtx && SR.audioCtx.state === 'suspended') await SR.audioCtx.resume().catch(() => {});

    try {
      const disp = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 }, displaySurface: 'browser' },
        audio: false,
        preferCurrentTab: true,
        selfBrowserSurface: 'include',
      });
      SR.displayStream = disp;

      // Crop strictly to #slideStage when Chromium Region Capture is available!
      const vTrack = disp.getVideoTracks()[0];
      const stageEl = document.getElementById('slideStage');
      let cropped = false;
      if (stageEl && window.CropTarget && typeof window.CropTarget.fromElement === 'function' && vTrack && typeof vTrack.cropTo === 'function') {
        try {
          const target = await window.CropTarget.fromElement(stageEl);
          await vTrack.cropTo(target);
          cropped = true;
        } catch (_) { /* another window or screen was picked: it records uncropped, and says so below */ }
      }

      // Combine cropped stage video + Studio DSP mic audio
      const tracks = [vTrack];
      const micTrack = (SR.dspDest && SR.dspDest.stream.getAudioTracks()[0]) || (SR.micStream && SR.micStream.getAudioTracks()[0]);
      if (SR.micEnabled && micTrack) tracks.push(micTrack);
      const combined = new MediaStream(tracks);

      const [mime, ext] = pickMime();
      SR.mimeType = mime;
      SR.lastExt = ext;
      SR.chunks = [];
      SR.chapters = [];
      SR.retakes = [];
      SR.lastSlideIdx = -1;

      const opts = { videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 192_000 };
      if (mime) opts.mimeType = mime;
      const rec = new MediaRecorder(combined, opts);
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) SR.chunks.push(e.data); };
      rec.onstop = onRecordingFinished;
      rec.onerror = () => { srToast('⚠️ The recorder stopped with an error. Saving what it has.'); stopRecording(); };
      vTrack.onended = () => { if (SR.recording) stopRecording(); };

      SR.recorder = rec;
      SR.recording = true;
      SR.paused = false;
      SR.startMs = Date.now();
      SR.pausedAccumMs = 0;
      rec.start(1000);

      toggleDrawer(false);
      logSlideChapter();
      updateLiveUi();
      SR.timerId = setInterval(() => {
        logSlideChapter();
        const t = fmtTime(elapsedMs());
        const topTxt = document.getElementById('srTopTxt');
        if (topTxt) topTxt.textContent = SR.paused ? `PAUSED ${t}` : t;
        const st = document.getElementById('srLiveStatus');
        if (st) st.textContent = SR.paused ? `⏸ Recording paused at ${t}` : `🔴 Recording Stage · ${t} · ${SR.chapters.length} chapter${SR.chapters.length === 1 ? '' : 's'}`;
      }, 400);

      srToast(cropped ? '🔴 Recording the slide. Stop is in the top bar.' : '⚠️ Recording everything you shared, not just the slide. To crop to the slide, stop and pick this tab.');
    } catch (e) {
      if (SR.displayStream) { SR.displayStream.getTracks().forEach(t => t.stop()); SR.displayStream = null; }
      SR.recording = false;
      updateLiveUi();
      stopMic();
      srToast(e && e.name === 'NotAllowedError' ? 'Recording canceled.' : `⚠️ Could not start recording: ${(e && e.message) || e}`);
    }
  }

  function togglePause() {
    if (!SR.recording || !SR.recorder) return;
    if (!SR.paused) {
      SR.recorder.pause();
      SR.paused = true;
      SR.pauseAtMs = Date.now();
      document.getElementById('srPauseBtn').textContent = '▶ Resume';
      document.getElementById('srTopPause').textContent = '▶';
    } else {
      SR.pausedAccumMs += Date.now() - SR.pauseAtMs;
      SR.recorder.resume();
      SR.paused = false;
      document.getElementById('srPauseBtn').textContent = '⏸ Pause';
      document.getElementById('srTopPause').textContent = '⏸';
    }
  }

  function markRetake() {
    if (!SR.recording) return;
    const t = fmtTime(elapsedMs());
    const label = currentSlideLabel();
    SR.retakes.push({ time: t, label });
    srToast(`↩ Retake marked at ${t} (${label}) — pause 1 second and re-read your line!`);
  }

  function redoSection() {
    if (!SR.recording) return;
    const secIdx = window.StudioSections ? window.StudioSections.findCurrentSectionIndex() : 0;
    if (typeof STATE !== 'undefined' && STATE.slides && STATE.slides[secIdx]) {
      STATE.active = secIdx;
      if (typeof renderAll === 'function') renderAll();
    }
    const t = fmtTime(elapsedMs());
    const label = currentSlideLabel();
    SR.retakes.push({ time: t, label: `SECTION: ${label}` });
    SR.lastSlideIdx = -1;
    logSlideChapter();
    srToast(`⏮ Jumped back to "${label}" & marked [RETAKE SECTION @ ${t}]!`);
  }

  function stopRecording() {
    if (!SR.recording) return;
    SR.recording = false;
    SR.paused = false;
    clearInterval(SR.timerId);
    SR.timerId = null;
    if (SR.recorder && SR.recorder.state !== 'inactive') SR.recorder.stop();
    if (SR.displayStream) { SR.displayStream.getTracks().forEach(t => t.stop()); SR.displayStream = null; }
    stopMic();
    document.getElementById('srPauseBtn').textContent = '⏸ Pause';
    document.getElementById('srTopPause').textContent = '⏸';
    updateLiveUi();
  }

  function updateLiveUi() {
    const topBtn = document.getElementById('srTopBtn');
    const topTxt = document.getElementById('srTopTxt');
    const mainBtn = document.getElementById('srMainRecBtn');
    const liveBtns = document.getElementById('srLiveBtns');
    const st = document.getElementById('srLiveStatus');
    if (topBtn) topBtn.classList.toggle('live', SR.recording);
    if (topTxt && !SR.recording) topTxt.textContent = 'Record';
    if (mainBtn) {
      mainBtn.classList.toggle('stop', SR.recording);
      mainBtn.textContent = SR.recording ? '⏹ Stop & Preview Video' : '🔴 Start Recording Stage';
    }
    if (liveBtns) liveBtns.style.display = SR.recording ? 'flex' : 'none';
    const ctl = document.getElementById('srLiveCtl');
    if (ctl) ctl.classList.toggle('on', SR.recording);
    if (st) st.style.display = SR.recording ? 'block' : 'none';
  }

  function buildChaptersText() {
    const lines = ['CHAPTERS:'];
    if (SR.chapters.length) {
      SR.chapters.forEach(c => lines.push(`${c.time} ${c.label}`));
    } else {
      lines.push('00:00 Intro');
    }
    if (SR.retakes.length) {
      lines.push('', 'EDIT CUT MARKERS (RETAKES):');
      SR.retakes.forEach(r => lines.push(`[RETAKE @ ${r.time}] Re-read: ${r.label}`));
    }
    return lines.join('\n');
  }

  function onRecordingFinished() {
    if (!SR.chunks.length) return;
    if (SR.lastBlobUrl) URL.revokeObjectURL(SR.lastBlobUrl);
    const blob = new Blob(SR.chunks, { type: SR.mimeType || 'video/webm' });
    SR.lastBlobUrl = URL.createObjectURL(blob);
    SR.chunks = [];
    SR.saved = false;
    const mb = (blob.size / (1024 * 1024)).toFixed(1);
    const chapTxt = buildChaptersText();

    const old = document.getElementById('srExportModal');
    if (old) old.remove();
    const bg = document.createElement('div');
    bg.id = 'srExportModal';
    bg.className = 'sr-modal-bg';
    bg.innerHTML = `
      <div class="sr-modal" role="dialog" aria-modal="true" aria-label="Recording Ready">
        <h3><span>🎬 Recording Ready (${mb} MB · .${SR.lastExt})</span><button type="button" class="sr-x" aria-label="Close" data-close>✕</button></h3>
        <video src="${SR.lastBlobUrl}" controls playsinline></video>
        <textarea class="sr-chap-box" id="srChapOut" readonly></textarea>
        <div class="sr-row" style="margin-top:12px;">
          <a class="sr-cta" id="srDownload" style="text-decoration:none;flex:1.4;" href="${SR.lastBlobUrl}" download="spellslinger-video-${new Date().toISOString().slice(0,16).replace(/[:T]/g,'-')}.${SR.lastExt}">💾 Download Video (.${SR.lastExt})</a>
          <button type="button" class="sr-btn" id="srCopyChapBtn">📋 Copy Chapters &amp; Cuts</button>
          <button type="button" class="sr-btn" data-close>Close</button>
        </div>
      </div>
    `;
    document.body.appendChild(bg);
    document.getElementById('srChapOut').value = chapTxt;
    document.getElementById('srDownload').onclick = () => { SR.saved = true; };
    bg.querySelectorAll('[data-close]').forEach(b => b.onclick = () => {
      if (!SR.saved && !window.confirm('Close without downloading? This recording will be lost.')) return;
      SR.saved = true;
      bg.remove();
      URL.revokeObjectURL(SR.lastBlobUrl);
      SR.lastBlobUrl = '';
    });
    document.getElementById('srCopyChapBtn').onclick = () => {
      navigator.clipboard.writeText(chapTxt).then(() => srToast('✅ Copied YouTube chapters & retake cut markers!'));
    };
  }

  // Expose minimal debug/test API
  window.StudioRecorder = {
    toggle: toggleDrawer,
    startRecording,
    stopRecording,
    markRetake,
    buildChaptersText,
    state: () => ({ open: SR.open, recording: SR.recording, micEnabled: SR.micEnabled, studioDsp: SR.studioDsp, camEnabled: SR.camEnabled }),
  };

  function boot() {
    injectStyles();
    mountUI();
    // Slide changes replace the stage's contents, which drops the webcam box: put it straight back
    const stage = document.getElementById('slideStage');
    if (stage) new MutationObserver(() => { if (SR.camStream && SR.pip && SR.pip.parentNode !== stage) mountCamPip(); }).observe(stage, { childList: true });
    window.addEventListener('beforeunload', e => { if (SR.recording || !SR.saved) { e.preventDefault(); e.returnValue = ''; } });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

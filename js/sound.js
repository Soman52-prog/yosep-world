// 효과음 + 배경음악: Web Audio API로 직접 합성 (외부 파일 없음)
(function () {
  let ctx = null, master = null;
  let muted = false;
  try { muted = localStorage.getItem('yoseph_mute') === '1'; } catch (e) {}

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.32;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // 단음: freq(시작) -> slideTo(끝), when = 지연(초)
  function tone(freq, dur, type, vol, when, slideTo) {
    if (muted) return;
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.4, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(dur, vol, when, freq) {
    if (muted) return;
    const c = ensure(); if (!c) return;
    const t0 = c.currentTime + (when || 0);
    const len = Math.max(1, Math.floor(c.sampleRate * dur));
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq || 1200;
    const g = c.createGain(); g.gain.value = vol || 0.4;
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0);
  }


  // ================= 배경음악 =================
  // 곡은 8분음표 한 칸씩. '.' = 쉼, '|' = 마디 구분(무시). 드럼: k=킥 s=스네어 h=하이햇
  const TRACKS = {
    wake: { bpm: 96, vol: 0.9, lw: 'triangle', bw: 'triangle',
      lead: 'E5 . G5 . C6 . G5 . | A5 . G5 . E5 . . . | F5 . A5 . D6 . A5 . | G5 . F5 . D5 . . . | E5 . G5 . C6 . E6 . | D6 . C6 . A5 . . . | G5 . A5 . F5 . D5 . | C5 . . . . . . .',
      bass: 'C3 . . . G3 . . . | A2 . . . E3 . . . | F2 . . . C3 . . . | G2 . . . D3 . . . | C3 . . . G3 . . . | A2 . . . E3 . . . | F2 . . . G2 . . . | C3 . . . . . . .',
      drum: 'k . h . s . h .' },
    whack: { bpm: 138, vol: 0.8, lw: 'square', bw: 'triangle',
      lead: 'G4 . B4 D5 . B4 G4 . | A4 . C5 E5 . C5 A4 . | B4 . D5 G5 . D5 B4 . | A4 . F#4 . D4 . . . | G4 . B4 D5 . B4 G4 . | C5 . E5 G5 . E5 C5 . | B4 . A4 . G4 . F#4 . | G4 . . . G5 . . .',
      bass: 'G2 . G3 . G2 . G3 . | A2 . A3 . A2 . A3 . | G2 . G3 . G2 . G3 . | D2 . D3 . D2 . D3 . | G2 . G3 . G2 . G3 . | C3 . C4 . C3 . C4 . | D3 . D3 . D2 . D2 . | G2 . G3 . G2 . . .',
      drum: 'k . h k s . h .' },
    feed: { bpm: 122, vol: 0.8, lw: 'square', bw: 'triangle',
      lead: 'F5 . A5 . C6 . A5 . | G5 . . E5 C5 . . . | D5 . F5 . A5 . F5 . | E5 . . G5 C6 . . . | F5 . A5 . C6 . D6 . | C6 . A5 . F5 . . . | G5 . A5 . G5 . E5 . | F5 . . . . . . .',
      bass: 'F2 . C3 . F2 . C3 . | C3 . G2 . C3 . G2 . | D3 . A2 . D3 . A2 . | C3 . G2 . C3 . E3 . | F2 . C3 . F2 . C3 . | A2 . E3 . A2 . E3 . | C3 . G2 . C3 . G2 . | F2 . C3 . F2 . . .',
      drum: 'k . h . s . h h' },
    run: { bpm: 160, vol: 0.8, lw: 'square', bw: 'sawtooth',
      lead: 'A4 . A4 C5 . A4 E5 . | D5 . C5 . B4 . G4 . | A4 . A4 C5 . A4 E5 . | G5 . E5 . D5 . E5 . | F5 . E5 . D5 . C5 . | B4 . C5 . D5 . E5 . | A5 . G5 . E5 . C5 . | B4 . . . E5 . . .',
      bass: 'A2 A2 A3 A2 A2 A2 A3 A2 | G2 G2 G3 G2 G2 G2 G3 G2 | F2 F2 F3 F2 F2 F2 F3 F2 | E2 E2 E3 E2 E2 E2 E3 E2',
      drum: 'k h s h k k s h' },
    penalty: { bpm: 128, vol: 0.8, lw: 'square', bw: 'triangle',
      lead: 'D5 . D5 . F#5 . A5 . | A5 . . . F#5 . D5 . | E5 . E5 . G5 . B5 . | A5 . . . . . . . | D5 . D5 . F#5 . A5 . | B5 . A5 . F#5 . D5 . | E5 . F#5 . E5 . C#5 . | D5 . . . . . . .',
      bass: 'D3 . . D3 . . A2 . | D3 . . D3 . . A2 . | G2 . . G2 . . D3 . | A2 . . A2 . . E3 .',
      drum: 'k . s . k k s .' },
    react: { bpm: 92, vol: 0.55, lw: 'sine', bw: 'triangle',
      lead: 'E6 . . . . . . . | . . . . B5 . . . | . . . . . . . . | G5 . . . . . . .',
      bass: 'E2 . E2 . E2 . E2 . | E2 . E2 . E2 . E2 . | C2 . C2 . C2 . C2 . | D2 . D2 . D2 . D2 .',
      drum: 'k . . . h . . .' },
    bomb: { bpm: 120, vol: 0.75, lw: 'square', bw: 'triangle',
      lead: 'D5 . F5 . A5 . F5 . | C#5 . E5 . A5 . E5 . | D5 . F5 . A5 . D6 . | C#6 . A5 . E5 . C#5 .',
      bass: 'D2 . D3 . D2 . D3 . | A1 . A2 . A1 . A2 . | Bb1 . Bb2 . Bb1 . Bb2 . | A1 . A2 . A1 . A2 .',
      drum: 'k . h . k . h .' },
    tug: { bpm: 150, vol: 0.8, lw: 'square', bw: 'sawtooth',
      lead: 'E5 . E5 . B4 . E5 . | G#5 . F#5 . E5 . B4 . | A4 . A4 . C#5 . E5 . | F#5 . E5 . D#5 . B4 .',
      bass: 'E2 E2 E3 E2 E2 E2 E3 E2 | A2 A2 A3 A2 A2 A2 A3 A2 | A2 A2 A3 A2 A2 A2 A3 A2 | B2 B2 B3 B2 B2 B2 B3 B2',
      drum: 'k h s h k h s s' },
    mission: { bpm: 144, vol: 0.8, lw: 'square', bw: 'triangle',
      lead: 'C5 . E5 G5 . E5 C5 . | D5 . F5 A5 . F5 D5 . | E5 . G5 C6 . G5 E5 . | D5 . B4 . G4 . B4 . | C5 . E5 G5 . E5 C5 . | F5 . A5 C6 . A5 F5 . | G5 . F5 . E5 . D5 . | C5 . . . G4 . . .',
      bass: 'C3 C3 G2 C3 C3 C3 G2 C3 | D3 D3 A2 D3 D3 D3 A2 D3 | E3 E3 B2 E3 E3 E3 B2 E3 | G2 G2 D3 G2 G2 G2 D3 G2',
      drum: 'k h s h k k s h' },
    flappy: { bpm: 132, vol: 0.75, lw: 'square', bw: 'triangle',
      lead: 'G5 . E5 . C5 . E5 . | F5 . D5 . B4 . D5 . | E5 . C5 . A4 . C5 . | D5 . . . G4 . . . | G5 . E5 . C5 . G5 . | A5 . F5 . D5 . A5 . | G5 . E5 . D5 . B4 . | C5 . . . . . . .',
      bass: 'C3 . G2 . C3 . G2 . | G2 . D3 . G2 . D3 . | A2 . E3 . A2 . E3 . | G2 . D3 . G2 . B2 . | C3 . G2 . C3 . G2 . | F2 . C3 . F2 . C3 . | G2 . D3 . G2 . D3 . | C3 . G2 . C3 . . .',
      drum: 'k . h . s . h .' },
    memory: { bpm: 100, vol: 0.5, lw: 'sine', bw: 'triangle',
      lead: 'A5 . . . E5 . . . | F5 . . . C5 . . . | D5 . . . A4 . . . | B4 . . . E5 . . .',
      bass: 'A2 . . . . . . . | F2 . . . . . . . | D2 . . . . . . . | E2 . . . . . . .',
      drum: 'k . . . h . . .' },
    spot: { bpm: 150, vol: 0.7, lw: 'square', bw: 'triangle',
      lead: 'G5 . E5 . G5 A5 G5 . | E5 . C5 . D5 . . . | F5 . D5 . F5 G5 F5 . | D5 . B4 . C5 . . . | G5 . E5 . G5 A5 G5 . | C6 . A5 . G5 . E5 . | F5 . A5 . G5 . D5 . | C5 . E5 . C5 . . .',
      bass: 'C2 . C3 . C2 . C3 . | C2 . C3 . C2 . C3 . | G1 . G2 . G1 . G2 . | G1 . G2 . G1 . G2 . | C2 . C3 . C2 . C3 . | A1 . A2 . A1 . A2 . | F1 . F2 . F1 . F2 . | C2 . C3 . C2 . C3 .',
      drum: 'k h s h k h s h' },
    defuse: { bpm: 126, vol: 0.6, lw: 'triangle', bw: 'square',
      lead: 'A4 . . C5 . . B4 . | A4 . . E4 . . . . | A4 . . C5 . . D5 . | E5 . . D5 . C5 B4 . | F4 . . A4 . . G4 . | F4 . . C4 . . . . | E4 . G#4 . B4 . D5 . | C5 . B4 . G#4 . . .',
      bass: 'A1 . A2 . A1 . A2 . | A1 . A2 . A1 . A2 . | A1 . A2 . A1 . A2 . | E1 . E2 . E1 . E2 . | F1 . F2 . F1 . F2 . | F1 . F2 . F1 . F2 . | E1 . E2 . E1 . E2 . | A1 . A2 . A1 . A2 .',
      drum: 'k . h . s . h h' },
    guard: { bpm: 144, vol: 0.75, lw: 'square', bw: 'triangle',
      lead: 'C5 . E5 G5 . E5 C5 . | D5 . F5 A5 . F5 D5 . | E5 . G5 C6 . G5 E5 . | D5 E5 F5 . G5 . . . | C5 . E5 G5 . E5 C5 . | A4 . C5 F5 . C5 A4 . | G4 . B4 D5 . F5 E5 D5 | C5 . . . G4 . . .',
      bass: 'C2 . C3 . C2 . C3 . | D2 . D3 . D2 . D3 . | C2 . C3 . C2 . C3 . | G1 . G2 . G1 . G2 . | C2 . C3 . C2 . C3 . | F1 . F2 . F1 . F2 . | G1 . G2 . G1 . G2 . | C2 . C3 . C2 . C3 .',
      drum: 'k h s h k k s h' },
    raid: { bpm: 152, vol: 0.8, lw: 'sawtooth', bw: 'square',
      lead: 'E5 . G5 . A5 . B5 . | A5 . G5 . E5 . D5 . | E5 . G5 . A5 . C6 . | B5 . A5 . G5 . A5 . | E5 . E5 G5 . E5 D5 . | C5 . D5 . E5 . . . | A4 . C5 . E5 . G5 . | F#5 . . . B4 . . .',
      bass: 'E2 E2 E3 E2 E2 E2 D3 E2 | C2 C2 C3 C2 C2 C2 B2 C2 | A1 A1 A2 A1 A1 A1 G2 A1 | B1 B1 B2 B1 B1 B1 B2 B1',
      drum: 'k h s h k k s h' },
    stairs: { bpm: 160, vol: 0.75, lw: 'square', bw: 'triangle',
      lead: 'C5 D5 E5 G5 . E5 G5 . | A5 G5 E5 D5 . C5 D5 . | E5 F5 G5 C6 . G5 C6 . | B5 . G5 . D5 . . . | C5 D5 E5 G5 . E5 G5 . | A5 G5 A5 C6 . A5 C6 . | D6 C6 B5 G5 . F5 E5 D5 | C5 . E5 . G5 . C6 .',
      bass: 'C2 . C3 . C2 . C3 . | F2 . F3 . F2 . F3 . | C2 . C3 . C2 . C3 . | G1 . G2 . G1 . G2 . | C2 . C3 . C2 . C3 . | F2 . F3 . F2 . F3 . | G1 . G2 . G1 . G2 . | C2 . C3 . C2 . C3 .',
      drum: 'k h s h k h s s' },
    hoop: { bpm: 112, vol: 0.8, lw: 'triangle', bw: 'sawtooth',
      lead: 'E5 . . G5 . A5 . . | G5 . E5 . D5 . . . | C5 . . E5 . G5 . . | A5 . G5 . E5 . . . | E5 . . G5 . A5 . C6 | B5 . A5 . G5 . E5 . | D5 . E5 . G5 . A5 . | E5 . . . . . . .',
      bass: 'A1 . A2 . A1 . A2 . | A1 . A2 . A1 . A2 . | F1 . F2 . F1 . F2 . | F1 . F2 . F1 . F2 . | C2 . C3 . C2 . C3 . | C2 . C3 . C2 . C3 . | G1 . G2 . G1 . G2 . | E1 . E2 . E1 . E2 .',
      drum: 'k . s k . k s .' },
    dodge: { bpm: 168, vol: 0.75, lw: 'square', bw: 'sawtooth',
      lead: 'D5 . F5 . A5 . D6 . | C6 . A5 . F5 . A5 . | Bb4 . D5 . F5 . Bb5 . | A5 . G5 . F5 . E5 . | D5 . F5 . A5 . D6 . | E6 . D6 . C6 . A5 . | Bb5 . A5 . G5 . F5 . | E5 . . . A4 . . .',
      bass: 'D2 D2 D3 D2 D2 D2 C3 D2 | F2 F2 F3 F2 F2 F2 E3 F2 | Bb1 Bb1 Bb2 Bb1 Bb1 Bb1 A2 Bb1 | A1 A1 A2 A1 A1 A1 C3 A1',
      drum: 'k h s h k k s h' },
    lobby: { bpm: 108, vol: 0.6, lw: 'triangle', bw: 'triangle',
      lead: 'C5 . E5 . G5 . . . | A5 . G5 . E5 . . . | F5 . A5 . G5 . E5 . | D5 . . . . . . .',
      bass: 'C3 . . . A2 . . . | F2 . . . G2 . . .',
      drum: 'k . h . s . h .' }
  };
  const NOTE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const toks = (str) => str.split(/\s+/).filter((t) => t && t !== '|');
  function freqOf(t) {
    const m = /^([A-G])([#b]?)(\d)$/.exec(t);
    if (!m) return null;
    const midi = 12 * (+m[3] + 1) + NOTE[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    return 440 * Math.pow(2, (midi - 69) / 12);
  }
  for (const k in TRACKS) {
    const t = TRACKS[k];
    t.L = toks(t.lead).map(freqOf); t.B = toks(t.bass).map(freqOf); t.D = toks(t.drum);
  }

  let musicGain = null, mus = null;
  function mtone(freq, t0, dur, type, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(musicGain);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function mnoise(t0, dur, vol, freq) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = freq > 4000 ? 'highpass' : 'bandpass'; f.frequency.value = freq;
    const g = ctx.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(musicGain); s.start(t0);
  }
  // 다음 칸이 쉼표면 음을 조금 길게
  const len = (arr, i) => (arr[(i + 1) % arr.length] == null ? 1.8 : 0.9);
  function playStep(tr, i, t, dt) {
    const v = tr.vol;
    const l = tr.L[i % tr.L.length], b = tr.B[i % tr.B.length], d = tr.D[i % tr.D.length];
    if (l) mtone(l, t, dt * len(tr.L, i % tr.L.length), tr.lw, 0.11 * v);
    if (b) mtone(b, t, dt * len(tr.B, i % tr.B.length), tr.bw, 0.16 * v);
    if (d === 'k') { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.35 * v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14); o.connect(g); g.connect(musicGain); o.start(t); o.stop(t + 0.16); }
    else if (d === 's') mnoise(t, 0.1, 0.18 * v, 1800);
    else if (d === 'h') mnoise(t, 0.035, 0.08 * v, 7000);
  }
  function schedule() {
    if (!mus || !ctx) return;
    const dt = 60 / mus.tr.bpm / 2;
    if (mus.next < ctx.currentTime - 0.2) mus.next = ctx.currentTime + 0.05;   // 탭 전환 뒤 밀린 음 몰아치기 방지
    while (mus.next < ctx.currentTime + 0.15) {
      if (!muted) playStep(mus.tr, mus.step, mus.next, dt);
      mus.step++; mus.next += dt;
    }
  }
  function music(name) {
    if (mus && mus.name === name) return;
    stopMusic();
    const tr = TRACKS[name];
    const c = ensure();
    if (!tr || !c) return;
    if (!musicGain) { musicGain = c.createGain(); musicGain.gain.value = 0.7; musicGain.connect(master); }
    mus = { name, tr, step: 0, next: c.currentTime + 0.1, timer: setInterval(schedule, 25) };
  }
  function stopMusic() {
    if (!mus) return;
    clearInterval(mus.timer);
    mus = null;
  }

  const S = {
    unlock() { ensure(); },
    music, stopMusic,
    isMuted() { return muted; },
    setMuted(m) {
      muted = !!m;
      try { localStorage.setItem('yoseph_mute', muted ? '1' : '0'); } catch (e) {}
    },
    count()  { tone(660, 0.12, 'square', 0.35); },
    go()     { tone(880, 0.1, 'square', 0.4); tone(1320, 0.22, 'square', 0.4, 0.08); },
    tap(stage) { tone(300 + (stage || 0) * 120 + Math.random() * 60, 0.07, 'square', 0.3, 0, 200 + (stage || 0) * 80); },
    good()   { tone(660, 0.07, 'square', 0.35); tone(990, 0.1, 'square', 0.35, 0.06); },
    chomp()  { tone(220, 0.08, 'sawtooth', 0.4, 0, 120); noise(0.06, 0.25, 0, 800); },
    bad()    { tone(200, 0.28, 'sawtooth', 0.45, 0, 70); },
    gold()   { [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.12, 'triangle', 0.4, i * 0.06)); },
    whack()  { noise(0.1, 0.5, 0, 500); tone(180, 0.12, 'square', 0.4, 0, 70); },
    pop()    { tone(520, 0.08, 'sine', 0.3, 0, 900); },
    jump()   { tone(320, 0.18, 'square', 0.28, 0, 700); },
    crash()  { noise(0.35, 0.6, 0, 400); tone(160, 0.4, 'sawtooth', 0.45, 0, 40); },
    kick()   { noise(0.08, 0.5, 0, 300); tone(140, 0.12, 'sine', 0.6, 0, 60); },
    goal()   { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.35, i * 0.08)); noise(0.7, 0.25, 0.2, 2500); },
    save()   { tone(240, 0.12, 'square', 0.4, 0, 150); tone(180, 0.2, 'square', 0.4, 0.1, 100); },
    miss()   { tone(420, 0.35, 'triangle', 0.35, 0, 120); },
    over()   { [440, 370, 311, 220].forEach((f, i) => tone(f, 0.22, 'sawtooth', 0.35, i * 0.14)); },
    // 기억력 버튼 소리 (버튼마다 다른 음)
    note(i) { tone([392, 523, 659, 784, 880, 1047][i % 6], 0.28, 'triangle', 0.45); },
    click()  { tone(1100, 0.025, 'square', 0.12); },
    tick(fast) { tone(fast ? 1400 : 1000, 0.04, 'square', 0.25); },
    boom()   { noise(0.9, 0.8, 0, 300); tone(90, 0.8, 'sawtooth', 0.6, 0, 30); },
    pass()   { tone(500, 0.12, 'triangle', 0.35, 0, 1200); },
    pull(team) { tone(team ? 260 : 200, 0.05, 'square', 0.22, 0, team ? 180 : 140); },
    win()    { [523, 659, 784, 659, 784, 1047].forEach((f, i) => tone(f, 0.15, 'square', 0.35, i * 0.1)); }
  };
  window.Sound = S;
})();

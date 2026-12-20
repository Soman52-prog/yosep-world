// 요셉 모험 — 전투 장면 그리기 (캔버스). 게임 규칙은 engine.js, 여기는 보이는 것만.
// 이벤트(hit/kill/hurt/clear/fail)를 받아 연출을 만들고, 매 프레임 draw()로 그림.
(function () {
  const LINE = '#110a2c';
  const EMOJI = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  const DISPLAY = '"Black Han Sans","Jua",sans-serif';

  // 구역별 배경: [하늘 위, 하늘 아래, 땅, 땅 줄무늬, 배경 모양]
  const SCENES = [
    { sky: ['#ffb36b', '#ff7aa8'], ground: '#7a4bd6', stripe: '#6a3dc4', deco: 'room', far: 'rgba(120,40,110,.35)' },     // 아침 침대
    { sky: ['#4fb4ff', '#a7e3ff'], ground: '#5b5f7a', stripe: '#ffd23f', deco: 'city', far: 'rgba(40,70,140,.35)' },       // 출근길
    { sky: ['#b89bff', '#ffd6f2'], ground: '#c98a52', stripe: '#b5763f', deco: 'room', far: 'rgba(110,70,170,.3)' },       // 집안일
    { sky: ['#3fe0c5', '#c9fff0'], ground: '#e8e3f5', stripe: '#cfc6ea', deco: 'shelf', far: 'rgba(20,120,110,.3)' },      // 장보기
    { sky: ['#ff7a3d', '#ffd36b'], ground: '#5fae4a', stripe: '#4f9a3c', deco: 'hills', far: 'rgba(160,60,40,.35)' },      // 나른한 오후
    { sky: ['#4a5578', '#8b93b5'], ground: '#3b3f57', stripe: '#53597a', deco: 'rain', far: 'rgba(20,24,50,.4)' }          // 월요일
  ];

  const S = {
    atk: 0, crit: false, hurt: 0, shake: 0, flash: 0, knock: 0, spawn: 1, walk: 0,
    dying: null, parts: [], texts: [], trailE: 1, trailP: 1, scroll: 0, banner: null, lastKey: '', t: 0
  };

  function rnd(a, b) { return a + Math.random() * (b - a); }

  // ---------- 이벤트 → 연출 ----------
  function event(e, info) {
    if (e.t === 'hit') {
      S.atk = 1; S.crit = e.crit; S.flash = 1; S.knock = e.crit ? 16 : 8;
      if (e.crit) S.shake = Math.max(S.shake, 6);
      S.texts.push({ x: 0.72 + rnd(-0.06, 0.06), y: 0.42, vy: -70, txt: info.num(e.dmg), crit: e.crit, life: e.crit ? 1 : 0.75, max: e.crit ? 1 : 0.75 });
      // 맞은 곳 불꽃
      for (let i = 0; i < (e.crit ? 10 : 5); i++) {
        const a = rnd(0, Math.PI * 2), v = rnd(80, e.crit ? 260 : 170);
        S.parts.push({ k: 'spark', x: 0.7, y: 0.52, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35, max: 0.35, c: e.crit ? '#ffd23f' : '#ffffff', r: e.crit ? 4 : 3 });
      }
    } else if (e.t === 'hurt') {
      S.hurt = 1; S.shake = Math.max(S.shake, 3);
      S.texts.push({ x: 0.26, y: 0.4, vy: -50, txt: '-' + info.num(e.dmg), hurt: true, life: 0.7, max: 0.7 });
    } else if (e.t === 'kill') {
      S.dying = { icon: info.icon, t: 0, boss: e.boss };
      S.spawn = 0; S.walk = 1;
      for (let i = 0; i < 12; i++) {
        const a = rnd(0, Math.PI * 2), v = rnd(40, 160);
        S.parts.push({ k: 'puff', x: 0.72, y: 0.55, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0.55, max: 0.55, r: rnd(8, 16) });
      }
      for (let i = 0; i < (e.boss ? 14 : 4); i++) {
        S.parts.push({ k: 'coin', x: 0.72, y: 0.5, vx: rnd(-160, 60), vy: rnd(-380, -220), life: 1.1, max: 1.1, r: 7 });
      }
      S.texts.push({ x: 0.72, y: 0.3, vy: -40, txt: '💰+' + info.num(e.coins), coin: true, life: 1, max: 1 });
    } else if (e.t === 'clear') {
      S.banner = { txt: e.stage % 10 === 0 ? `보스 격파!` : `스테이지 ${e.stage} 클리어`, t: 0, boss: e.stage % 10 === 0 };
      S.trailE = 1;
    } else if (e.t === 'fail') {
      S.banner = { txt: e.why === 'time' ? '시간 초과…' : '쓰러졌다…', t: 0, bad: true };
      S.shake = 10; S.hurt = 1;
    } else if (e.t === 'retry') {
      S.banner = { txt: '다시 도전!', t: 0 };
    }
  }

  // ---------- 배경 ----------
  function drawScene(c, w, h, zi, gy) {
    const sc = SCENES[zi % SCENES.length];
    const g = c.createLinearGradient(0, 0, 0, gy);
    g.addColorStop(0, sc.sky[0]); g.addColorStop(1, sc.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, w, gy);
    const off = S.scroll;
    c.fillStyle = sc.far;
    if (sc.deco === 'city') {
      for (let i = -1; i < 9; i++) {
        const bw = 46, x = ((i * 58 - off * 0.3) % (w + 116) + w + 116) % (w + 116) - 58;
        const bh = 40 + ((i * 37) % 5) * 14;
        c.fillRect(x, gy - bh, bw, bh);
        c.fillStyle = 'rgba(255,240,150,.5)';
        for (let yy = gy - bh + 8; yy < gy - 10; yy += 14) for (let xx = x + 7; xx < x + bw - 8; xx += 13) c.fillRect(xx, yy, 6, 7);
        c.fillStyle = sc.far;
      }
    } else if (sc.deco === 'hills' || sc.deco === 'rain') {
      c.beginPath(); c.moveTo(0, gy);
      for (let x = 0; x <= w; x += 8) c.lineTo(x, gy - 34 - Math.sin((x + off * 0.25) / 46) * 16 - Math.sin((x + off * 0.25) / 17) * 5);
      c.lineTo(w, gy); c.fill();
      if (sc.deco === 'hills') { c.fillStyle = 'rgba(255,250,200,.85)'; c.beginPath(); c.arc(w * 0.82, gy * 0.32, 22, 0, Math.PI * 2); c.fill(); }
      if (sc.deco === 'rain') {
        c.strokeStyle = 'rgba(220,230,255,.45)'; c.lineWidth = 2;
        for (let i = 0; i < 26; i++) { const x = (i * 53 + S.t * 90) % (w + 40) - 20, y = (i * 31 + S.t * 420) % gy; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 5, y + 12); c.stroke(); }
      }
    } else if (sc.deco === 'shelf') {
      for (let i = -1; i < 6; i++) {
        const x = ((i * 120 - off * 0.3) % (w + 240) + w + 240) % (w + 240) - 120;
        c.fillRect(x, gy - 92, 96, 92);
        c.fillStyle = 'rgba(255,255,255,.35)';
        for (let r = 0; r < 3; r++) c.fillRect(x + 4, gy - 88 + r * 30, 88, 4);
        c.fillStyle = sc.far;
      }
    } else { // room: 창문 + 벽지 줄
      c.fillStyle = 'rgba(255,255,255,.12)';
      for (let x = ((-off * 0.2) % 28 + 28) % 28 - 28; x < w; x += 28) c.fillRect(x, 0, 12, gy);
      const wx = ((w * 0.7 - off * 0.3) % (w + 160) + w + 160) % (w + 160) - 80;
      c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(wx, gy * 0.18, 74, 58);
      c.fillStyle = sc.far; c.fillRect(wx + 34, gy * 0.18, 6, 58); c.fillRect(wx, gy * 0.18 + 26, 74, 6);
    }
    // 땅
    c.fillStyle = sc.ground; c.fillRect(0, gy, w, h - gy);
    c.fillStyle = sc.stripe;
    for (let x = ((-off) % 40 + 40) % 40 - 40; x < w; x += 40) { c.beginPath(); c.moveTo(x, gy); c.lineTo(x + 20, gy); c.lineTo(x + 4, h); c.lineTo(x - 16, h); c.fill(); }
    c.fillStyle = LINE; c.fillRect(0, gy - 2, w, 4);
  }

  // ---------- 체력바 ----------
  function bar(c, x, y, bw, frac, trail, col, label, boss) {
    const hgt = boss ? 16 : 12;
    rr(c, x - bw / 2 - 3, y - 3, bw + 6, hgt + 6, (hgt + 6) / 2, LINE);
    rr(c, x - bw / 2, y, bw, hgt, hgt / 2, 'rgba(0,0,0,.35)');
    if (trail > frac) rr(c, x - bw / 2, y, Math.max(hgt, bw * Math.min(1, trail)), hgt, hgt / 2, '#ffffff');
    if (frac > 0) rr(c, x - bw / 2, y, Math.max(hgt, bw * Math.min(1, frac)), hgt, hgt / 2, col);
    c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(x - bw / 2 + 6, y + 2, Math.max(0, bw * Math.min(1, frac) - 12), 3);
    c.font = `${boss ? 15 : 13}px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'bottom';
    outline(c, label, x, y - 5, '#fff', 4);
  }
  function rr(c, x, y, w, h, r, fill) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    c.fillStyle = fill; c.fill();
  }
  function outline(c, txt, x, y, fill, lw) {
    c.lineJoin = 'round'; c.lineWidth = lw; c.strokeStyle = LINE; c.strokeText(txt, x, y); c.fillStyle = fill; c.fillText(txt, x, y);
  }

  // ---------- 한 프레임 ----------
  // info: { zone, stage, boss, icon, name, eFrac, pFrac, bossT, idx, perStage, hero:{idle,hurt,win}, nick, weapon, num, farm }
  function draw(c, w, h, dt, info) {
    S.t += dt;
    S.atk = Math.max(0, S.atk - dt * 5.5); S.hurt = Math.max(0, S.hurt - dt * 3); S.flash = Math.max(0, S.flash - dt * 9);
    S.knock = Math.max(0, S.knock - dt * 90); S.shake = Math.max(0, S.shake - dt * 30);
    if (S.spawn < 1) { S.spawn = Math.min(1, S.spawn + dt * 3.2); S.scroll += dt * 160; } else S.scroll += dt * 8;
    const key = info.stage + '|' + info.idx;
    if (key !== S.lastKey) { S.lastKey = key; S.trailE = 1; }
    S.trailE += (info.eFrac - S.trailE) * Math.min(1, dt * 3.5);
    S.trailP += (info.pFrac - S.trailP) * Math.min(1, dt * 3.5);
    if (S.trailP < info.pFrac) S.trailP = info.pFrac;

    c.save();
    if (S.shake > 0) c.translate(rnd(-S.shake, S.shake), rnd(-S.shake, S.shake));
    const gy = h * 0.8;
    drawScene(c, w, h, info.zone, gy);

    // 보스 무대: 붉은 빛
    if (info.boss) {
      const pulse = 0.25 + Math.sin(S.t * 4) * 0.08;
      const rg = c.createRadialGradient(w * 0.72, gy - 50, 10, w * 0.72, gy - 50, h * 0.8);
      rg.addColorStop(0, `rgba(255,40,90,${pulse})`); rg.addColorStop(1, 'rgba(255,40,90,0)');
      c.fillStyle = rg; c.fillRect(0, 0, w, h);
    }

    // ----- 요셉 -----
    const hs = Math.min(104, h * 0.46);
    const lunge = Math.sin(Math.min(1, (1 - S.atk) * 1.0) * Math.PI) * (S.atk > 0 ? 1 : 0);
    const hx = w * 0.26 + lunge * w * 0.16;
    const bob = S.walk && S.spawn < 1 ? Math.abs(Math.sin(S.t * 18)) * 8 : Math.abs(Math.sin(S.t * 3)) * 4;
    const hy = gy - hs * 0.52 - bob;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(hx, gy + 4, hs * 0.38, 7, 0, 0, Math.PI * 2); c.fill();
    // 스티커 테두리
    c.beginPath(); c.arc(hx, hy, hs / 2 + 5, 0, Math.PI * 2); c.fillStyle = LINE; c.fill();
    c.beginPath(); c.arc(hx, hy, hs / 2 + 2, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    const face = S.hurt > 0.5 ? info.hero.hurt : (S.banner && !S.banner.bad && S.banner.t < 1.2) ? info.hero.win : info.hero.idle;
    const tilt = -lunge * 0.25 + (S.hurt > 0.5 ? Math.sin(S.t * 60) * 0.08 : 0);
    if (face && face.width) { c.save(); c.translate(hx, hy); c.rotate(tilt); c.beginPath(); c.arc(0, 0, hs / 2, 0, Math.PI * 2); c.clip(); c.drawImage(face, -hs / 2, -hs / 2, hs, hs); c.restore(); }
    if (S.hurt > 0.4) { c.beginPath(); c.arc(hx, hy, hs / 2, 0, Math.PI * 2); c.fillStyle = `rgba(255,40,60,${(S.hurt - 0.4) * 0.7})`; c.fill(); }
    // 무기 휘두르기
    if (info.weapon) {
      const sw = S.atk > 0 ? (1 - S.atk) * 2.4 - 1.1 : -0.9;
      c.save(); c.translate(hx + hs * 0.42, hy + hs * 0.12); c.rotate(sw);
      c.font = `${hs * 0.42}px ${EMOJI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000';
      c.fillText(info.weapon, hs * 0.2, -hs * 0.2); c.restore();
    }

    // ----- 적 -----
    const es = info.boss ? hs * 1.35 : hs * 0.95;
    const drop = 1 - S.spawn;
    const ex = w * 0.72 + S.knock;
    const eyBase = gy - es * 0.5;
    const ey = eyBase - drop * drop * h * 0.9 + (S.spawn === 1 ? Math.sin(S.t * 3.4) * 4 : 0);
    const squash = S.spawn < 1 && S.spawn > 0.85 ? 1 + (1 - S.spawn) * 2 : 1;
    c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(w * 0.72, gy + 4, es * 0.36 * (1 - drop * 0.6), 7, 0, 0, Math.PI * 2); c.fill();
    // 흰 빛(스티커 느낌) 뒤에 깔기
    c.save(); c.translate(ex, ey); c.scale(squash, 1 / squash); if (S.flash > 0.4) c.rotate(0.12);
    c.font = `${es}px ${EMOJI}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#000'; c.shadowColor = info.boss ? 'rgba(255,40,90,.9)' : 'rgba(255,255,255,.9)'; c.shadowBlur = info.boss ? 22 : 10;
    c.fillText(info.icon, 0, 0);
    c.shadowBlur = 0;
    if (S.flash > 0) { c.globalAlpha = S.flash * 0.75; c.globalCompositeOperation = 'lighter'; c.fillText(info.icon, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    c.restore();
    // 쓰러지는 적
    if (S.dying) {
      S.dying.t += dt;
      const k = S.dying.t / 0.35;
      if (k >= 1) S.dying = null;
      else { c.save(); c.globalAlpha = 1 - k; c.translate(w * 0.72 + k * 30, eyBase - k * 30); c.rotate(k * 1.2); c.scale(1 + k * 0.4, 1 - k * 0.6); c.font = `${es}px ${EMOJI}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#000'; c.fillText(S.dying.icon, 0, 0); c.restore(); }
    }
    // 베기 자국
    if (S.atk > 0.45) {
      const k = (S.atk - 0.45) / 0.55;
      c.save(); c.translate(ex, eyBase); c.rotate(-0.6);
      c.strokeStyle = S.crit ? `rgba(255,210,63,${k})` : `rgba(255,255,255,${k})`; c.lineWidth = S.crit ? 9 : 6; c.lineCap = 'round';
      c.beginPath(); c.arc(0, 0, es * 0.55, -1.1, 0.6); c.stroke(); c.restore();
    }

    // ----- 체력바 -----
    bar(c, w * 0.26, h * 0.1, Math.min(140, w * 0.34), info.pFrac, S.trailP, '#3ee06e', info.nick, false);
    bar(c, w * 0.72, h * 0.1, Math.min(info.boss ? 170 : 140, w * (info.boss ? 0.42 : 0.34)), info.eFrac, S.trailE, info.boss ? '#ff3d7a' : '#ffa21e', (info.boss ? '👑 ' : '') + info.name, info.boss);

    // ----- 아래: 진행 점 / 보스 시간 -----
    if (info.boss) {
      const left = Math.max(0, info.bossT), frac = left / 30;
      c.font = `18px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      rr(c, w / 2 - 70, h * 0.89 - 4, 140, 10, 5, 'rgba(0,0,0,.4)');
      rr(c, w / 2 - 70, h * 0.89 - 4, Math.max(10, 140 * frac), 10, 5, left < 8 ? '#ff3d5a' : '#ffd23f');
      outline(c, `⏱ ${left.toFixed(1)}`, w / 2, h * 0.89 - 14, left < 8 ? '#ff6b7f' : '#fff', 4);
    } else {
      for (let i = 0; i < info.perStage; i++) {
        c.beginPath(); c.arc(w / 2 + (i - (info.perStage - 1) / 2) * 15, h * 0.91, i < info.idx ? 5.5 : 4.5, 0, Math.PI * 2);
        c.fillStyle = i < info.idx ? '#ffd23f' : 'rgba(255,255,255,.4)'; c.fill();
        c.lineWidth = 2; c.strokeStyle = LINE; c.stroke();
      }
    }

    // ----- 입자 -----
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const p = S.parts[i];
      p.life -= dt;
      if (p.life <= 0) { S.parts.splice(i, 1); continue; }
      const k = p.life / p.max;
      p.x += (p.vx * dt) / w; p.y += (p.vy * dt) / h;
      if (p.k === 'coin') p.vy += 900 * dt; else p.vx *= 0.9, p.vy *= 0.9;
      const px = p.x * w, py = p.y * h;
      if (p.k === 'spark') { c.fillStyle = p.c; c.globalAlpha = k; c.beginPath(); c.arc(px, py, p.r * k + 1, 0, Math.PI * 2); c.fill(); }
      else if (p.k === 'puff') { c.fillStyle = '#fff'; c.globalAlpha = k * 0.8; c.beginPath(); c.arc(px, py, p.r * (1.6 - k), 0, Math.PI * 2); c.fill(); }
      else if (p.k === 'coin') { c.globalAlpha = Math.min(1, k * 2); c.fillStyle = '#ffd23f'; c.beginPath(); c.ellipse(px, py, p.r * Math.abs(Math.cos(S.t * 12 + i)), p.r, 0, 0, Math.PI * 2); c.fill(); c.lineWidth = 2; c.strokeStyle = LINE; c.stroke(); }
      c.globalAlpha = 1;
    }
    if (S.parts.length > 160) S.parts.splice(0, S.parts.length - 160);

    // ----- 숫자 -----
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = S.texts.length - 1; i >= 0; i--) {
      const f = S.texts[i];
      f.life -= dt; if (f.life <= 0) { S.texts.splice(i, 1); continue; }
      f.y += (f.vy * dt) / h; f.vy *= 0.92;
      const k = f.life / f.max, pop = f.crit ? 1 + Math.max(0, (k - 0.75)) * 3 : 1;
      c.globalAlpha = Math.min(1, k * 2.5);
      c.font = `${Math.round((f.crit ? 28 : f.coin ? 16 : 19) * pop)}px ${DISPLAY}`;
      outline(c, f.crit ? f.txt + '!' : f.txt, f.x * w, f.y * h, f.hurt ? '#ff6b7f' : f.crit ? '#ffd23f' : f.coin ? '#ffe680' : '#fff', 5);
      c.globalAlpha = 1;
    }
    if (S.texts.length > 30) S.texts.splice(0, S.texts.length - 30);

    // ----- 가운데 띠 (클리어·실패) -----
    if (S.banner) {
      const b = S.banner; b.t += dt;
      if (b.t > 1.4) S.banner = null;
      else {
        const k = b.t < 0.18 ? b.t / 0.18 : b.t > 1.1 ? 1 - (b.t - 1.1) / 0.3 : 1;
        c.globalAlpha = k;
        c.fillStyle = b.bad ? 'rgba(60,10,30,.72)' : b.boss ? 'rgba(90,20,60,.72)' : 'rgba(17,10,44,.6)';
        c.fillRect(0, h * 0.36, w, h * 0.22);
        c.font = `${b.boss ? 30 : 24}px ${DISPLAY}`;
        c.save(); c.translate(w / 2, h * 0.47); c.scale(0.7 + k * 0.3, 0.7 + k * 0.3);
        outline(c, b.txt, 0, 0, b.bad ? '#ff8a9a' : '#ffd23f', 6); c.restore();
        c.globalAlpha = 1;
      }
    }
    c.restore();
  }

  window.AdvBattle = { event, draw };
})();

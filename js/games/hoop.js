// 요셉 농구: 공을 위로 휙 밀어서(스와이프) 골대에 넣기. 골 = 2점, 림에 안 닿고 쏙 = 3점(클린슛).
// 연속 골이면 보너스. 못 넣으면 목숨 −1 (3개). 5골부터 골대가 좌우로 움직이고 점점 빨라짐. 기록 = 점수.
(function () {
  const FACES = ['smug_filter', 'sideeye_disgust', 'mouth_open', 'river_cheer'];
  const G = 1900;                  // 중력 (px/s²)
  const LIVES = 3;

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-hoop">
        <div class="hud">
          <div class="hud-box hearts bb-lives"></div>
          <div class="hud-box">🏀 <b class="bb-score">0</b></div>
          <div class="hud-box bb-streak" hidden>🔥<b>0</b></div>
        </div>
        <div class="bb-hint">공을 위로 휙! 밀어서 던져요</div>
      </div>`;
    const wrap = root.querySelector('.g-hoop');
    const elScore = root.querySelector('.bb-score');
    const elLives = root.querySelector('.bb-lives');
    const elStreak = root.querySelector('.bb-streak');
    let hint = root.querySelector('.bb-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    let phase = 'count', score = 0, lives = LIVES, makes = 0, streak = 0, t = 0, destroyed = false, ended = false;
    let faceName = 'smug_filter', faceT = 0, banner = null, netWave = 0;
    const hoop = { x: 0, dir: 1, ph: 0 };
    const B = { x: 0, y: 0, vx: 0, vy: 0, r: 22, rot: 0, state: 'rest', touched: false, scored: false, below: false };
    let drag = null, trail = [];

    const L = () => {
      const w = view.w, h = view.h;
      const rimHalf = Math.min(50, w * 0.12) * (HARD ? 0.86 : 1);
      return { rimY: h * 0.3, rimHalf, boardW: rimHalf * 3.1, boardH: rimHalf * 2.1, ballY: h * 0.8, br: Math.min(24, w * 0.058) };
    };
    // 골대 움직임: 보통은 5골부터, 하드는 처음부터
    const moveSpeed = () => {
      const m = HARD ? makes + 6 : makes;
      if (m < 5) return 0;
      return Math.min(HARD ? 210 : 170, 40 + (m - 5) * 9);
    };
    function resetBall() {
      const l = L();
      B.r = l.br;
      const spread = (HARD ? makes + 10 : makes) >= 12 ? view.w * 0.28 : 0;   // 후반엔 던지는 위치도 바뀜
      B.x = view.w / 2 + Kit.rand(-spread, spread);
      B.y = l.ballY; B.vx = 0; B.vy = 0; B.rot = 0;
      B.state = 'rest'; B.touched = false; B.scored = false; B.below = false;
    }

    function setLives() { elLives.textContent = '❤️'.repeat(lives) + '🖤'.repeat(LIVES - lives); }
    setLives();

    // ----- 던지기 (스와이프) -----
    // 스와이프 길이 → 얼마나 높이 (화면 높이의 28%만큼 밀면 딱 림 높이까지)
    // 스와이프 방향 → 그 방향 선을 림 높이까지 쭉 늘린 곳으로 날아감
    function launch(sx, sy) {
      const l = L();
      const up = Kit.clamp(-sy, 1, view.h * 0.7);
      const dRim = B.y - l.rimY;
      const apex = Math.max(40, up * dRim / (view.h * 0.28));
      B.vy = -Math.sqrt(2 * G * apex);
      const tUp = -B.vy / G;
      const tRim = apex > dRim ? tUp + Math.sqrt(2 * (apex - dRim) / G) : tUp;
      B.vx = (sx / up) * dRim / tRim;
      B.state = 'fly'; B.touched = false; B.scored = false; B.below = false;
      Sound.jump();
      if (hint) { hint.remove(); hint = null; }
    }
    function onDown(e) {
      if (phase !== 'play' || B.state !== 'rest' || e.target.closest('.quit')) return;
      e.preventDefault();
      const p = Kit.pos(wrap, e);
      if (p.y < view.h * 0.45) return;
      drag = { x: p.x, y: p.y, id: e.pointerId };
      trail = [p];
    }
    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      const p = Kit.pos(wrap, e);
      trail.push(p); if (trail.length > 12) trail.shift();
    }
    function onUp(e) {
      if (!drag || (e.pointerId != null && e.pointerId !== drag.id)) return;
      const p = Kit.pos(wrap, e);
      const sx = p.x - drag.x, sy = p.y - drag.y;
      drag = null; trail = [];
      if (sy < -30 && phase === 'play' && B.state === 'rest') launch(sx, sy);
    }
    wrap.addEventListener('pointerdown', onDown);
    wrap.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    function made() {
      B.scored = true;
      makes++; streak++;
      const clean = !B.touched;
      const bonus = streak >= 3 ? Math.min(streak - 2, 5) : 0;
      const pts = (clean ? 3 : 2) + bonus;
      score += pts; elScore.textContent = score;
      elStreak.hidden = streak < 2; elStreak.querySelector('b').textContent = streak;
      banner = { text: clean ? `클린슛! +${pts}` : `골! +${pts}`, color: clean ? '#7cf08a' : '#ffd84d', t: 0 };
      faceName = 'mouth_open'; faceT = 1.1; netWave = 1;
      Sound.goal(); Kit.vibrate(40);
      Kit.burst(wrap, hoop.x, L().rimY + 20, clean ? ['✨', '🏀', '⭐'] : ['🏀', '✨'], clean ? 12 : 7);
      if (makes === 5 && !HARD) Kit.pop(wrap, view.w / 2, view.h * 0.5, '골대가 움직인다!', { size: 26, color: '#fff', dur: 1200 });
    }
    function missed() {
      streak = 0; elStreak.hidden = true;
      lives--; setLives();
      banner = { text: lives > 0 ? '노골!' : '경기 끝!', color: '#ff7a7a', t: 0 };
      faceName = 'sideeye_disgust'; faceT = 1.1;
      Sound.miss(); Kit.shake(wrap, true); Kit.vibrate(100);
      if (lives <= 0) {
        phase = 'over';
        Sound.over();
        setTimeout(() => { if (!destroyed && !ended) { ended = true; onEnd(score); } }, 1200);
      }
    }

    function physics(dt) {
      const l = L();
      const steps = 3;
      for (let s = 0; s < steps; s++) {
        const h = dt / steps;
        B.vy += G * h;
        B.x += B.vx * h; B.y += B.vy * h;
        B.rot += B.vx * h * 0.03;
        // 림 양 끝 (작은 원) 충돌 — 공이 내려올 때만 (앞에서 보는 화면이라 올라갈 땐 림 뒤로 지나감)
        if (B.vy > 0) {
          for (const sgn of [-1, 1]) {
            const rx = hoop.x + sgn * l.rimHalf, ry = l.rimY;
            const dx = B.x - rx, dy = B.y - ry, d = Math.hypot(dx, dy), min = B.r + 4;
            if (d < min && d > 0) {
              const nx = dx / d, ny = dy / d, vn = B.vx * nx + B.vy * ny;
              if (vn < 0) { B.vx -= 1.75 * vn * nx; B.vy -= 1.75 * vn * ny; B.vx *= 0.82; B.vy *= 0.82; }
              B.x = rx + nx * min; B.y = ry + ny * min;
              if (!B.touched) Sound.pop();
              B.touched = true;
            }
          }
          // 골 판정: 위에서 아래로 림 높이를 지나갈 때 림 안쪽이면 골
          if (!B.scored && !B.below && B.y - B.vy * h <= l.rimY && B.y > l.rimY) {
            if (Math.abs(B.x - hoop.x) < l.rimHalf - B.r * 0.35) made();
            else B.below = true;
          }
        }
      }
      if (B.y > view.h + 60 || B.x < -80 || B.x > view.w + 80) {
        if (!B.scored && phase === 'play') missed();
        if (phase === 'play') resetBall(); else B.state = 'gone';
      }
    }

    function draw() {
      const w = view.w, h = view.h, l = L();
      // 체육관
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3b4a8a'); g.addColorStop(0.62, '#5a6bb0'); g.addColorStop(0.62, '#d9a066'); g.addColorStop(1, '#b8793f');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(w / 2, h * 0.98, w * 0.42, h * 0.2, 0, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,.08)';
      for (let x = 0; x < w; x += 34) ctx.fillRect(x, h * 0.62, 2, h);
      // 백보드 + 요셉 얼굴
      const bx = hoop.x - l.boardW / 2, by = l.rimY - l.boardH * 0.78;
      ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 4;
      ctx.fillRect(bx, by, l.boardW, l.boardH); ctx.strokeRect(bx, by, l.boardW, l.boardH);
      ctx.strokeStyle = '#e8454f'; ctx.lineWidth = 3;
      ctx.strokeRect(hoop.x - l.rimHalf * 0.75, l.rimY - l.boardH * 0.45, l.rimHalf * 1.5, l.boardH * 0.42);
      const fs = l.boardH * 0.62;
      Kit.drawFace(ctx, imgs[faceName], hoop.x, by - fs * 0.18, fs, 0);
      // 기둥
      ctx.fillStyle = '#2b2140'; ctx.fillRect(hoop.x - 4, by + l.boardH, 8, 18);
      // 날아가는 공이 림 근처 위쪽에 있으면 그물 뒤로 (골이 그물 속으로 쏙 들어가 보이게)
      const behind = B.state === 'fly' && B.y < l.rimY + l.rimHalf * 1.2 && (B.vy < 0 || B.scored || Math.abs(B.x - hoop.x) < l.rimHalf);
      if (behind) drawBall();
      drawNet(l);
      if (!behind) drawBall();
      // 조준선
      if (drag && trail.length > 1) {
        const a = trail[0], b = trail[trail.length - 1];
        ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      // 배너
      if (banner) {
        const k = Math.min(1, banner.t / 0.15);
        ctx.save(); ctx.globalAlpha = Math.min(1, (1.3 - banner.t) * 3);
        ctx.translate(w / 2, h * 0.52); ctx.scale(0.6 + k * 0.4, 0.6 + k * 0.4);
        ctx.font = '900 40px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 7; ctx.strokeStyle = '#2b2140'; ctx.strokeText(banner.text, 0, 0);
        ctx.fillStyle = banner.color; ctx.fillText(banner.text, 0, 0);
        ctx.restore();
      }
    }
    function drawNet(l) {
      const x0 = hoop.x - l.rimHalf, x1 = hoop.x + l.rimHalf, y = l.rimY;
      const wave = Math.sin(t * 30) * netWave * 6;
      ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2;
      const nh = l.rimHalf * 1.1 + netWave * 10;
      for (let i = 0; i <= 6; i++) {
        const xa = x0 + (x1 - x0) * i / 6, xb = hoop.x - l.rimHalf * 0.55 + l.rimHalf * 1.1 * i / 6 + wave;
        ctx.beginPath(); ctx.moveTo(xa, y); ctx.lineTo(xb, y + nh); ctx.stroke();
      }
      for (let j = 1; j <= 3; j++) {
        const yy = y + nh * j / 3, sh = l.rimHalf * (1 - 0.45 * j / 3);
        ctx.beginPath(); ctx.moveTo(hoop.x - sh + wave * j / 3, yy); ctx.lineTo(hoop.x + sh + wave * j / 3, yy); ctx.stroke();
      }
      ctx.strokeStyle = '#ff6a1c'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
    }
    function drawBall() {
      if (B.state === 'gone') return;
      // 멀리 갈수록(위로) 조금 작게
      const l = L();
      const s = B.r * Kit.lerp(0.78, 1, Kit.clamp((B.y - l.rimY) / (l.ballY - l.rimY), 0, 1));
      ctx.save(); ctx.translate(B.x, B.y); ctx.rotate(B.rot);
      ctx.fillStyle = '#ff8a1c'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.moveTo(0, -s); ctx.lineTo(0, s); ctx.stroke();
      ctx.beginPath(); ctx.arc(-s * 1.25, 0, s * 0.85, -0.8, 0.8); ctx.stroke();
      ctx.beginPath(); ctx.arc(s * 1.25, 0, s * 0.85, Math.PI - 0.8, Math.PI + 0.8); ctx.stroke();
      ctx.restore();
      if (B.state === 'rest') {
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        ctx.beginPath(); ctx.ellipse(B.x, B.y + B.r + 6, B.r * 0.9, 6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    hoop.x = view.w / 2;
    resetBall();
    const stopLoop = Kit.loop((dt) => {
      t += dt;
      faceT = Math.max(0, faceT - dt); if (faceT <= 0) faceName = 'smug_filter';
      netWave = Math.max(0, netWave - dt * 2);
      if (banner) { banner.t += dt; if (banner.t > 1.3) banner = null; }
      const l = L();
      const sp = moveSpeed();
      if (sp && phase === 'play') {
        hoop.x += hoop.dir * sp * dt;
        const lim = l.boardW / 2 + 10;
        if (hoop.x > view.w - lim) { hoop.x = view.w - lim; hoop.dir = -1; }
        if (hoop.x < lim) { hoop.x = lim; hoop.dir = 1; }
      } else if (!sp) hoop.x += (view.w / 2 - hoop.x) * Math.min(1, dt * 4);
      if (B.state === 'rest') { B.y = l.ballY + Math.sin(t * 3) * 3; }
      if (B.state === 'fly') physics(dt);
      draw();
    });

    if (window.__TEST) window.__bb = { B, hoop, L, launch, phase: () => phase, speed: moveSpeed, G };
    const cancelCd = Kit.countdown(root, () => { phase = 'play'; }, 'smug_filter', '휙 밀어서 슛!');

    return function destroy() {
      destroyed = true;
      cancelCd(); stopLoop(); view.destroy();
      wrap.removeEventListener('pointerdown', onDown);
      wrap.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
  }

  Games.hoop = {
    id: 'hoop', title: '요셉 농구', short: '농구', unit: '점', thumb: 'smug_filter',
    desc: '공을 휙 밀어서 요셉 골대에 슛!', endMsg: '경기 끝!', start
  };
})();

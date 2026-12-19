// 요셉 플래피: 탭하면 날아오르고, 책 기둥 사이를 통과. 통과한 기둥 수가 기록.
(function () {
  const FACES = ['filter_squish', 'hand_block', 'filter_talk'];
  const BOOK_COLORS = ['#ff5c8a', '#3fb6f5', '#5fd068', '#ff9f1c', '#8f6bff', '#ffd84d'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-flappy">
        <div class="flap-score">0</div>
        <div class="flap-hint">탭하면 날아올라요!<br><small>PC: 스페이스바</small></div>
      </div>`;
    const wrap = root.querySelector('.g-flappy');
    const elScore = root.querySelector('.flap-score');
    let hint = root.querySelector('.flap-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    // ready(카운트다운 끝, 첫 탭 대기) → fly → dead
    let phase = 'count', t = 0, score = 0, destroyed = false, ended = false;
    const B = { y: 0, vy: 0, rot: 0, flapT: 0 };
    let pipes = [], nextX = 0, groundOff = 0, lastCy = 0;
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 120, y: Kit.rand(40, 260), s: Kit.rand(0.6, 1.2) }));

    const R = () => Math.max(24, Math.min(view.w * 0.08, 34));
    const bx = () => view.w * 0.3;
    const groundY = () => view.h - 70;
    const speed = () => HARD ? Kit.lerp(205, 265, Math.min(1, score / 40)) : Kit.lerp(165, 235, score / 40);
    const gap = () => HARD ? Kit.lerp(165, 128, Math.min(1, score / 40)) : Kit.lerp(200, 145, score / 40);
    const spacing = () => Math.max(HARD ? 195 : 210, view.w * (HARD ? 0.55 : 0.6));

    function reset() { B.y = view.h * 0.42; B.vy = 0; pipes = []; nextX = view.w + 60; lastCy = view.h * 0.45; }
    reset();

    function addPipe() {
      const g = gap(), top = 90, bot = groundY() - 40;
      // 앞 기둥과 틈 높이 차이가 너무 크지 않게 (갈수록 조금 더 크게)
      const jump = Kit.lerp(170, 250, score / 30);
      const lo = Math.max(top + g / 2, lastCy - jump), hi = Math.min(bot - g / 2, lastCy + jump);
      const cy = Kit.rand(Math.min(lo, hi), Math.max(lo, hi));
      lastCy = cy;
      pipes.push({ x: nextX, w: 74, gy: cy - g / 2, gh: g, passed: false, seed: Math.floor(Math.random() * 100) });
      nextX += spacing();
    }

    function flap() {
      if (phase === 'ready') { phase = 'fly'; if (hint) { hint.remove(); hint = null; } }
      if (phase !== 'fly') return;
      B.vy = -470; B.flapT = 1;
      Sound.jump();
    }
    const down = (e) => { if (e.target.closest('.quit')) return; e.preventDefault(); flap(); };
    const key = (e) => { if ((e.code === 'Space' || e.code === 'ArrowUp') && !e.repeat) { e.preventDefault(); flap(); } };
    wrap.addEventListener('pointerdown', down);
    window.addEventListener('keydown', key);

    function hitRect(cx, cy, r, x, y, w, h) {
      const nx = Math.max(x, Math.min(cx, x + w)), ny = Math.max(y, Math.min(cy, y + h));
      return (cx - nx) ** 2 + (cy - ny) ** 2 < r * r;
    }

    function die() {
      if (phase === 'dead') return;
      phase = 'dead';
      Sound.crash(); Kit.shake(wrap, true); Kit.vibrate(150);
      B.vy = -260;
      setTimeout(() => { if (!destroyed && !ended) { ended = true; onEnd(score); } }, 1100);
    }

    function drawBooks(x, y, w, h, seed, fromTop) {
      // 책을 쌓아 만든 기둥
      const bh = 26;
      const n = Math.ceil(h / bh);
      for (let i = 0; i < n; i++) {
        const yy = fromTop ? y + h - (i + 1) * bh : y + i * bh;
        const inset = ((seed + i * 7) % 3) * 4;
        ctx.fillStyle = BOOK_COLORS[(seed + i) % BOOK_COLORS.length];
        ctx.fillRect(x + inset, yy, w - inset * 2, bh);
        ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
        ctx.strokeRect(x + inset, yy, w - inset * 2, bh);
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        ctx.fillRect(x + inset + 8, yy + 10, w - inset * 2 - 16, 3);
      }
    }

    function draw() {
      const w = view.w, h = view.h, gy = groundY();
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#7fd3ff'); g.addColorStop(1, '#d9f3ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const c of clouds) { ctx.beginPath(); ctx.ellipse(c.x, c.y, 44 * c.s, 18 * c.s, 0, 0, Math.PI * 2); ctx.ellipse(c.x + 26 * c.s, c.y - 10 * c.s, 30 * c.s, 16 * c.s, 0, 0, Math.PI * 2); ctx.fill(); }
      for (const p of pipes) {
        drawBooks(p.x, 0, p.w, p.gy, p.seed, true);
        drawBooks(p.x, p.gy + p.gh, p.w, gy - (p.gy + p.gh), p.seed + 3, false);
      }
      // 땅
      ctx.fillStyle = '#7ccf5a'; ctx.fillRect(0, gy, w, h - gy);
      ctx.fillStyle = '#5aa83e';
      for (let x = -groundOff % 28; x < w; x += 28) ctx.fillRect(x, gy, 14, 10);
      ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      // 요셉 + 날개
      const r = R(), x = bx(), y = B.y;
      const wing = Math.sin(t * (phase === 'fly' ? 30 : 10)) * 0.6 - B.flapT * 0.8;
      ctx.save(); ctx.translate(x, y);
      for (const s of [-1, 1]) {
        ctx.save(); ctx.scale(s, 1); ctx.rotate(wing);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(r * 0.95, -r * 0.1, r * 0.55, r * 0.28, -0.4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      const face = phase === 'dead' ? 'hand_block' : B.vy < -200 ? 'filter_talk' : 'filter_squish';
      Kit.drawFace(ctx, imgs[face], x, y, r * 2.2, B.rot);
    }

    const stopLoop = Kit.loop((dt) => {
      t += dt;
      B.flapT = Math.max(0, B.flapT - dt * 5);
      if (phase === 'count' || phase === 'ready') {
        B.y = view.h * 0.42 + Math.sin(t * 4) * 10;
        B.rot = 0;
      } else {
        B.vy = Math.min(720, B.vy + 1500 * dt);
        B.y += B.vy * dt;
        B.rot = Kit.clamp(B.vy / 900, -0.4, phase === 'dead' ? 1.6 : 0.9);
        if (B.y < R()) { B.y = R(); B.vy = Math.max(0, B.vy); }
      }
      if (phase === 'fly') {
        const sp = speed();
        groundOff += sp * dt;
        for (const c of clouds) { c.x -= sp * 0.2 * dt; if (c.x < -80) { c.x = view.w + 60; c.y = Kit.rand(40, 260); } }
        nextX -= sp * dt;
        while (nextX < view.w + 100) addPipe();
        for (const p of pipes) {
          p.x -= sp * dt;
          if (!p.passed && p.x + p.w < bx() - R()) {
            p.passed = true; score++; elScore.textContent = score;
            Sound.good();
            elScore.animate([{ transform: 'translateX(-50%) scale(1.35)' }, { transform: 'translateX(-50%) scale(1)' }], { duration: 160 });
            if (score % 10 === 0) { Kit.pop(wrap, view.w / 2, view.h * 0.3, `${score}개 돌파!`, { size: 34, color: '#ffd84d' }); Sound.gold(); }
          }
          const r = R() * 0.8;
          if (hitRect(bx(), B.y, r, p.x, 0, p.w, p.gy) || hitRect(bx(), B.y, r, p.x, p.gy + p.gh, p.w, groundY())) die();
        }
        pipes = pipes.filter((p) => p.x + p.w > -20);
        if (B.y + R() * 0.8 >= groundY()) { B.y = groundY() - R() * 0.8; die(); }
      } else if (phase === 'dead') {
        if (B.y + R() * 0.8 >= groundY()) { B.y = groundY() - R() * 0.8; B.vy = 0; }
      }
      draw();
    });

    if (window.__TEST) window.__fl = { B, pipes: () => pipes, R, bx, groundY, flap, phase: () => phase };
    const cancelCd = Kit.countdown(root, () => { if (phase === 'count') phase = 'ready'; }, 'filter_squish', '책 기둥을 피해 날아라!');

    return function destroy() {
      destroyed = true;
      cancelCd(); stopLoop(); view.destroy();
      wrap.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }

  Games.flappy = {
    id: 'flappy', title: '요셉 플래피', short: '플래피', unit: '개', thumb: 'filter_squish',
    desc: '탭해서 날갯짓! 책 기둥 사이를 통과해라', endMsg: '추락…', start
  };
})();

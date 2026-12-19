// 요셉 무한의 계단: 계단이 왼쪽/오른쪽으로 꺾이며 끝없이 이어짐.
// [⬆ 오르기] = 보고 있는 방향으로 한 칸, [🔄 방향전환] = 몸을 돌리고 한 칸. 틀리면 추락!
// 위쪽 시간 게이지가 계속 줄어들고, 한 칸 오를 때마다 조금 채워짐. 올라갈수록 빨리 줄어듦. 기록 = 오른 계단 수.
(function () {
  const FACES = ['running_scream', 'squish_hands', 'river_cheer'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-stairs">
        <div class="st-score">0</div>
        <div class="st-gauge"><i></i></div>
        <div class="st-btns">
          <button class="st-btn turn" type="button">🔄<b>방향전환</b><small>PC: ←</small></button>
          <button class="st-btn up" type="button">⬆<b>오르기</b><small>PC: →</small></button>
        </div>
      </div>`;
    const wrap = root.querySelector('.g-stairs');
    const elScore = root.querySelector('.st-score');
    const gauge = root.querySelector('.st-gauge i');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    // 계단: steps[i] = 가로 칸 위치. 0번이 출발 칸
    const steps = [0];
    let lastDir = 1, sinceTurn = 0;
    function grow(n) {
      while (steps.length < n) {
        const i = steps.length;
        // 처음 몇 칸은 쉽게, 그다음은 랜덤으로 꺾임 (같은 방향이 너무 길게 이어지지 않게)
        const turnP = i < 6 ? 0.15 : HARD ? 0.5 : Kit.lerp(0.3, 0.45, Math.min(1, i / 300));
        if ((i > 2 && Math.random() < turnP) || sinceTurn >= 7) { lastDir = -lastDir; sinceTurn = 0; } else sinceTurn++;
        steps.push(steps[i - 1] + lastDir);
      }
    }
    grow(60);

    let p = 0, face = 1, energy = 1, phase = 'count', score = 0, destroyed = false, ended = false;
    let cam = { x: 0, y: 0 }, hop = 0, fallT = 0, fallVy = 0, fallY = 0, t = 0;
    const SW = () => Math.min(62, view.w / 6.2), SH = () => SW() * 0.62;

    // 줄어드는 속도 (초당). 올라갈수록 빨라짐, 하드는 처음부터 빠름
    const drain = () => Math.min(HARD ? 1.05 : 0.9, (HARD ? 0.42 : 0.24) + score * (HARD ? 0.0028 : 0.0024));
    const GAIN = 0.1;

    function step(turn) {
      if (phase !== 'play') return;
      if (turn) face = -face;
      grow(p + 60);
      const want = steps[p + 1] - steps[p];
      if (want !== face) { fall(); return; }
      p++; score = p; hop = 1;
      energy = Math.min(1, energy + GAIN);
      elScore.textContent = score;
      Sound.tap(turn ? 2 : 1);
      if (score % 50 === 0) {
        Sound.gold();
        Kit.pop(wrap, view.w / 2, view.h * 0.3, `${score}층 돌파! 🔥`, { size: 30, color: '#ffd84d' });
      }
    }
    function fall() {
      if (phase !== 'play') return;
      phase = 'fall'; fallT = 0; fallVy = -320; fallY = 0;
      Sound.crash(); Kit.shake(wrap, true); Kit.vibrate(180);
      Kit.pop(wrap, view.w / 2, view.h * 0.4, energy <= 0 ? '시간 초과…' : '으악!!', { size: 40, dur: 900 });
      setTimeout(() => { if (!destroyed && !ended) { ended = true; onEnd(score); } }, 1300);
    }

    const btnUp = root.querySelector('.st-btn.up'), btnTurn = root.querySelector('.st-btn.turn');
    const press = (turn) => (e) => { e.preventDefault(); step(turn); const b = turn ? btnTurn : btnUp; b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 90); };
    const upDown = press(false), turnDown = press(true);
    btnUp.addEventListener('pointerdown', upDown);
    btnTurn.addEventListener('pointerdown', turnDown);
    const key = (e) => {
      if (e.repeat) return;
      if (['ArrowRight', 'KeyX', 'KeyL', 'ArrowUp'].includes(e.code)) { e.preventDefault(); step(false); }
      if (['ArrowLeft', 'KeyZ', 'KeyJ'].includes(e.code)) { e.preventDefault(); step(true); }
    };
    window.addEventListener('keydown', key);

    function draw() {
      const w = view.w, h = view.h, sw = SW(), sh = SH();
      // 높이 올라갈수록 하늘색 → 노을 → 밤 → 우주
      const k = Math.min(1, score / 400);
      const top = k < 0.5 ? mix('#7fd3ff', '#ff9a6b', k * 2) : mix('#ff9a6b', '#1b1440', (k - 0.5) * 2);
      const bot = k < 0.5 ? mix('#d9f3ff', '#ffd59a', k * 2) : mix('#ffd59a', '#3a2a6a', (k - 0.5) * 2);
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, top); g.addColorStop(1, bot);
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      if (k > 0.6) {
        ctx.fillStyle = `rgba(255,255,255,${(k - 0.6) * 2})`;
        for (let i = 0; i < 40; i++) { const sx = (i * 97 + 13) % w, sy = (i * 53 + cam.y * 0.05) % h; ctx.fillRect(sx, (sy + h) % h, 2, 2); }
      }
      // 계단 (플레이어 기준 아래 8칸 ~ 위 20칸)
      const ox = w / 2, oy = h * 0.62;
      const X = (i) => ox + (steps[i] - cam.x) * sw;
      const Y = (i) => oy - (i - cam.y) * sh;
      for (let i = Math.max(0, p - 8); i < Math.min(steps.length, p + 22); i++) {
        const x = X(i), y = Y(i);
        if (y < -40 || y > h + 40) continue;
        ctx.fillStyle = i % 10 === 0 ? '#ffd84d' : '#fff7e6';
        ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
        roundRect(x - sw / 2, y, sw, sh * 0.8, 6); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(43,33,64,.18)';
        ctx.fillRect(x - sw / 2 + 3, y + sh * 0.8 - 7, sw - 6, 4);
        if (i % 10 === 0 && i > 0) { ctx.fillStyle = '#2b2140'; ctx.font = '700 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(i, x, y + sh * 0.4); }
      }
      // 요셉
      const size = sw * 1.25;
      let px = X(p), py = Y(p) - size * 0.42 - Math.sin(hop * Math.PI) * 10;
      if (phase === 'fall') py += fallY;
      const img = imgs[phase === 'fall' ? 'squish_hands' : 'running_scream'];
      ctx.save(); ctx.translate(px, py); ctx.scale(face, 1);
      // 다리
      ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      const leg = Math.sin(hop * Math.PI) * 0.6;
      ctx.beginPath(); ctx.moveTo(-6, size * 0.4); ctx.lineTo(-10 - leg * 8, size * 0.62); ctx.moveTo(6, size * 0.4); ctx.lineTo(10 + leg * 8, size * 0.6); ctx.stroke();
      ctx.restore();
      Kit.drawFace(ctx, img, px, py, size, phase === 'fall' ? fallT * 6 : face * 0.08);
      // 보는 방향 화살표
      if (phase === 'play' || phase === 'ready') {
        ctx.fillStyle = '#2b2140'; ctx.font = '900 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(face > 0 ? '▶' : '◀', px + face * size * 0.68, py);
      }
    }
    function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
    function mix(a, b, k) {
      const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)), pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
      return `rgb(${pa.map((v, i) => Math.round(v + (pb[i] - v) * k)).join(',')})`;
    }

    const stopLoop = Kit.loop((dt) => {
      t += dt;
      hop = Math.max(0, hop - dt * 9);
      cam.x += (steps[p] - cam.x) * Math.min(1, dt * 14);
      cam.y += (p - cam.y) * Math.min(1, dt * 14);
      if (phase === 'play') {
        energy -= drain() * dt;
        if (energy <= 0) { energy = 0; fall(); }
      } else if (phase === 'fall') {
        fallT += dt; fallVy += 1600 * dt; fallY += fallVy * dt;
      }
      gauge.style.width = (energy * 100).toFixed(1) + '%';
      gauge.parentNode.classList.toggle('low', energy < 0.3);
      draw();
    });

    if (window.__TEST) window.__st = { next: () => steps[p + 1] - steps[p] === face ? 'up' : 'turn', step, phase: () => phase, energy: () => energy };
    const cancelCd = Kit.countdown(root, () => { phase = 'play'; }, 'running_scream', '끝없이 올라가라!');

    return function destroy() {
      destroyed = true;
      cancelCd(); stopLoop(); view.destroy();
      btnUp.removeEventListener('pointerdown', upDown);
      btnTurn.removeEventListener('pointerdown', turnDown);
      window.removeEventListener('keydown', key);
    };
  }

  Games.stairs = {
    id: 'stairs', title: '요셉 무한의 계단', short: '계단', unit: '층', thumb: 'running_scream',
    desc: '오르기·방향전환으로 끝없는 계단을 올라라!', endMsg: '추락!', start
  };
})();

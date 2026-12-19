// 요셉 먹이주기: 위에서 떨어지는 음식을 받아먹기. 이상한 걸 먹으면 목숨 -1
(function () {
  const GOOD = [
    { e: '🍗', p: 10, t: '치킨!' }, { e: '🍕', p: 10, t: '피자!' }, { e: '🍔', p: 10, t: '햄버거!' },
    { e: '🍪', p: 15, t: '다이제!' }, { e: '🍩', p: 8, t: '도넛!' }, { e: '🍙', p: 8, t: '삼각김밥!' }
  ];
  const BAD = [
    { e: '🧦', t: '양말 맛…' }, { e: '👟', t: '신발 맛…' }, { e: '🥦', t: '브로콜리…' }, { e: '🧅', t: '으엑 양파' }
  ];
  const FACES = ['mouth_open', 'night_squint', 'dandelion'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-feed">
        <div class="hud">
          <div class="hud-box">🍴 <b class="f-score">0</b></div>
          <div class="hud-box hearts f-lives">❤️❤️❤️</div>
          <div class="hud-box x2 f-x2" hidden>x2</div>
        </div>
        <div class="feed-hint">좌우로 움직여서 받아먹어!</div>
      </div>`;
    const wrap = root.querySelector('.g-feed');
    const elScore = root.querySelector('.f-score');
    const elLives = root.querySelector('.f-lives');
    const elX2 = root.querySelector('.f-x2');
    const hint = root.querySelector('.feed-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    const P = { x: view.w / 2, tx: view.w / 2, size: 100, pulse: 0 };
    let items = [], score = 0, lives = 3, t = 0, spawnT = 0.5, playing = false, over = false;
    let hurtUntil = 0, dandUntil = 0, stopLoop = null, destroyed = false, keys = {}, bgOff = 0;

    const faceSize = () => Math.min(120, Math.max(84, view.w * 0.26));
    const faceY = () => view.h - faceSize() * 0.62 - 12;

    function setX(clientX) {
      const r = wrap.getBoundingClientRect();
      P.tx = Kit.clamp(clientX - r.left, P.size / 2, view.w - P.size / 2);
    }
    function onMove(e) { if (playing) setX(e.clientX); }
    function onKeyDown(e) { keys[e.code] = true; }
    function onKeyUp(e) { keys[e.code] = false; }
    wrap.addEventListener('pointermove', onMove);
    wrap.addEventListener('pointerdown', onMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function spawn() {
      const r = Math.random();
      const tt = t + (HARD ? 30 : 0);
      const badRate = HARD ? Kit.lerp(0.4, 0.52, t / 60) : Kit.lerp(0.22, 0.42, t / 60);
      let it;
      if (r < 0.06) it = { e: '🌼', kind: 'dand' };
      else if (r < 0.06 + badRate) it = Object.assign({ kind: 'bad' }, Kit.pick(BAD));
      else it = Object.assign({ kind: 'good' }, Kit.pick(GOOD));
      it.size = 46;
      it.x = Kit.rand(it.size, view.w - it.size);
      it.y = -30;
      it.vy = Kit.lerp(190, 560, Math.min(1.25, tt / 70)) * Kit.rand(0.9, 1.15);
      it.rot = Kit.rand(-1, 1);
      it.vr = Kit.rand(-3, 3);
      items.push(it);
    }

    function setLives() { elLives.textContent = '❤️'.repeat(lives) + '🖤'.repeat(3 - lives); }

    function eat(it) {
      const now = t;
      P.pulse = 0.25;
      if (it.kind === 'bad') {
        lives--; setLives();
        hurtUntil = now + 0.5;
        Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(120);
        Kit.pop(wrap, it.x, it.y - 20, it.t, { color: '#ff7a7a', size: 26 });
        Kit.burst(wrap, it.x, it.y, ['💢', '🤢'], 6);
        if (lives <= 0) gameOver();
      } else if (it.kind === 'dand') {
        dandUntil = now + 6;
        hurtUntil = 0;
        Sound.gold();
        Kit.pop(wrap, it.x, it.y - 20, '민들레! 점수 x2', { color: '#ffd84d', size: 28, dur: 1000 });
        Kit.burst(wrap, it.x, it.y, ['🌼', '✨'], 10);
      } else {
        const mult = now < dandUntil ? 2 : 1;
        const gain = it.p * mult;
        score += gain; elScore.textContent = score;
        Sound.chomp(); Sound.good();
        Kit.pop(wrap, it.x, it.y - 24, `+${gain}`, { color: mult > 1 ? '#ffd84d' : '#fff', size: 30 });
        if (Math.random() < 0.5) Kit.pop(wrap, it.x + Kit.rand(-30, 30), it.y - 64, it.t, { size: 18 });
        Kit.burst(wrap, it.x, it.y, ['✨', '😋'], 4);
      }
    }

    function gameOver() {
      over = true; playing = false;
      Sound.over();
      Kit.pop(wrap, view.w / 2, view.h * 0.4, '배불러…', { size: 48, dur: 1000 });
      setTimeout(() => { stopLoop && stopLoop(); !destroyed && onEnd(score); }, 900);
    }

    function update(dt) {
      t += dt;
      bgOff = (bgOff + dt * 20) % 40;
      // 키보드
      const kd = (keys.ArrowRight || keys.KeyD ? 1 : 0) - (keys.ArrowLeft || keys.KeyA ? 1 : 0);
      if (kd) P.tx = Kit.clamp(P.tx + kd * 700 * dt, P.size / 2, view.w - P.size / 2);
      P.size = faceSize();
      P.x += (P.tx - P.x) * Math.min(1, dt * 16);
      P.pulse = Math.max(0, P.pulse - dt);
      if (!playing) { moveItems(dt); return; }
      spawnT -= dt;
      if (spawnT <= 0) { spawn(); spawnT = Kit.lerp(0.85, 0.32, Math.min(1, (t + (HARD ? 30 : 0)) / 60)) * Kit.rand(0.8, 1.2); }
      moveItems(dt);
      if (t > 4 && hint) { hint.remove(); }
      const dand = t < dandUntil;
      elX2.hidden = !dand;
      if (dand) elX2.textContent = `x2 ${(dandUntil - t).toFixed(0)}`;
    }

    function moveItems(dt) {
      const fy = faceY(), mouthY = fy + P.size * 0.12, reach = P.size * 0.46;
      for (let i = items.length - 1; i >= 0; i--) {
        const it = items[i];
        it.y += it.vy * dt;
        it.rot += it.vr * dt;
        if (playing) {
          const dx = it.x - P.x, dy = it.y - mouthY;
          if (dx * dx + dy * dy < (reach + it.size * 0.3) ** 2) { items.splice(i, 1); eat(it); continue; }
        }
        if (it.y > view.h + 40) items.splice(i, 1);
      }
    }

    function draw() {
      const w = view.w, h = view.h;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#ffb3d1'); g.addColorStop(1, '#ffe29a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 줄무늬 배경
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      for (let x = -40 + bgOff; x < w + 40; x += 40) { ctx.fillRect(x, 0, 20, h); }
      // 바닥
      ctx.fillStyle = '#ff9f1c'; ctx.fillRect(0, h - 10, w, 10);
      // 아이템
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      items.forEach((it) => {
        ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot * 0.4);
        ctx.font = `${it.size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        if (it.kind === 'dand') { ctx.shadowColor = '#ffd84d'; ctx.shadowBlur = 18; }
        ctx.fillText(it.e, 0, 0);
        ctx.restore();
      });
      // 요셉
      const hurt = t < hurtUntil, dand = t < dandUntil;
      const name = hurt ? 'night_squint' : dand ? 'dandelion' : 'mouth_open';
      const s = P.size * (1 + P.pulse * 0.9);
      const fy = faceY();
      ctx.save();
      ctx.translate(P.x, fy);
      ctx.rotate((P.tx - P.x) * 0.002);
      if (hurt) ctx.translate(Math.sin(t * 80) * 4, 0);
      ctx.shadowColor = 'rgba(0,0,0,.3)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 8;
      if (imgs[name] && imgs[name].width) ctx.drawImage(imgs[name], -s / 2, -s / 2, s, s);
      ctx.restore();
    }

    const cancelCd = Kit.countdown(root, () => { playing = true; });
    stopLoop = Kit.loop((dt) => { update(dt); draw(); });
    setLives();

    return function destroy() {
      destroyed = true; playing = false;
      cancelCd();
      stopLoop && stopLoop();
      view.destroy();
      wrap.removeEventListener('pointermove', onMove);
      wrap.removeEventListener('pointerdown', onMove);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }

  Games.feed = {
    id: 'feed', title: '요셉 먹이주기', short: '먹이주기', unit: '점', thumb: 'mouth_open',
    desc: '떨어지는 음식을 받아먹자! 양말은 안 돼!', endMsg: '배 터졌다!', start
  };
})();

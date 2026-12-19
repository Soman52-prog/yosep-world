// 요셉 승부차기: 왼쪽 / 가운데 / 오른쪽 중 하나를 골라 슛! 키퍼와 방향이 다를 때만 골.
// 안 멈추고 계속 차다가 막히거나 시간초과 3번이면 끝. 갈수록 키퍼가 속임수를 쓰고 제한시간이 줄어든다.
(function () {
  const MAX_LIVES = 3;
  const FACES = ['germany_smirk', 'germany_ipad_thumb'];
  const GOAL_LINES = ['아 그걸 막았어야 했는데', '아이패드 보다가 먹힘', '잠깐 VAR 확인좀', '엄지 빨다가 놓쳤다', '내 다리가 말을 안 들어'];
  const SAVE_LINES = ['ㅋ 막았다', '어딜 감히', '이 정도야 뭐', '독일 철벽', '다 보인다'];
  const TIMEOUT_LINES = ['쏠 거야 말 거야?', '주저주저…', '시간 끌지 마!'];
  const ZONE_NAMES = ['왼쪽', '가운데', '오른쪽'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-pk">
        <div class="hud">
          <div class="hud-box hearts pk-lives">❤️❤️❤️</div>
          <div class="hud-box">⭐ <b class="pk-score">0</b></div>
          <div class="hud-box pk-streak" hidden>🔥 <b>0</b></div>
        </div>
        <div class="pk-timer"><i></i></div>
        <div class="pk-count">1번째 슛</div>
        <div class="pk-hint">키퍼가 몸을 기울이는 쪽을 잘 봐!<br><small>키퍼와 <b>다른 방향</b>이면 골 · 막히면 목숨 -1</small></div>
        <div class="pk-btns">
          <button data-z="0">⬅<span>왼쪽</span></button>
          <button data-z="1">⬆<span>가운데</span></button>
          <button data-z="2">➡<span>오른쪽</span></button>
        </div>
      </div>`;
    const wrap = root.querySelector('.g-pk');
    const elLives = root.querySelector('.pk-lives');
    const elScore = root.querySelector('.pk-score');
    const elStreak = root.querySelector('.pk-streak');
    const elTimer = root.querySelector('.pk-timer');
    const elTimerBar = elTimer.querySelector('i');
    const elCount = root.querySelector('.pk-count');
    const btns = [...root.querySelectorAll('.pk-btns button')];
    let hint = root.querySelector('.pk-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });
    elTimer.style.visibility = 'hidden';

    // ----- 상태 -----
    let n = 0, lives = MAX_LIVES, score = 0, streak = 0;
    let phase = 'idle';                  // idle | aim | fly | after | over
    let clock = 0, aimT = 0, aimLimit = 3, hintZone = 1, realZone = 1, chosen = 1, flyT = 0, afterT = 0, outcome = null;
    let ball = null, bubble = null, banner = null, keeperFace = 'germany_smirk', netWave = 0;
    const K = { x: 0, rot: 0, jump: 0, armsUp: 0 };
    let leanDelay = 0.3, leanFrac = 0.5, fakeP = 0;
    let stopLoop = null, destroyed = false, playing = false;

    // ----- 레이아웃 -----
    const L = () => {
      const goalW = Math.min(view.w * 0.9, 390), goalH = goalW * 0.42;
      return { goalW, goalH, gx: (view.w - goalW) / 2, gy: view.h * 0.2, bx: view.w / 2, by: view.h * 0.66 };
    };
    const nShots = () => n;
    const zoneX = (l, z) => l.gx + l.goalW * (1 / 6 + z / 3);

    // ----- 난이도 (n = 지금까지 찬 횟수) -----
    function setupRound() {
      const n0 = nShots();
      aimT = 0;
      const n = HARD ? n0 + 10 : n0;   // 하드는 10번째 슛 난이도부터
      aimLimit = n0 === 0 && !HARD ? 4.5 : Math.max(1.15, 3.6 - n * 0.18);      // 제한시간 점점 짧아짐
      fakeP = Math.min(0.6, Math.max(0, (n - 2) * 0.055));             // 속임수 확률 점점 늘어남
      leanFrac = Kit.lerp(0.55, 0.16, n / 14);                          // 기울이는 정도 점점 작아짐
      leanDelay = Math.min(aimLimit * 0.6, 0.25 + n * 0.035);           // 힌트가 점점 늦게 나옴
      hintZone = Math.floor(Math.random() * 3);
      if (Math.random() < fakeP) {                                     // 속임수: 힌트와 다른 쪽으로 뛴다
        const others = [0, 1, 2].filter((z) => z !== hintZone);
        realZone = Kit.pick(others);
      } else realZone = hintZone;
      phase = 'aim';
      keeperFace = 'germany_smirk'; bubble = null; banner = null;
      ball = null;
      elCount.textContent = `${n0 + 1}번째 슛`;
      elTimer.style.visibility = 'visible';
      btns.forEach((b) => (b.disabled = false));
    }

    function setLives() { elLives.textContent = '❤️'.repeat(lives) + '🖤'.repeat(MAX_LIVES - lives); }
    function setStreak() { elStreak.hidden = streak < 2; elStreak.querySelector('b').textContent = streak; }

    function pick(z) {
      if (phase !== 'aim' || !playing) return;
      chosen = z; flyT = 0; phase = 'fly';
      n++;
      btns.forEach((b) => (b.disabled = true));
      elTimer.style.visibility = 'hidden';
      if (hint) { hint.remove(); hint = null; }
      const l = L();
      ball = { x: l.bx, y: l.by, s: 1, tx: zoneX(l, z) + Kit.rand(-14, 14), ty: l.gy + l.goalH * Kit.rand(0.4, 0.7) };
      Sound.kick();
    }

    function lose(kind) {
      lives--; setLives(); streak = 0; setStreak();
      Kit.shake(wrap, true); Kit.vibrate(120);
    }

    function resolve() {
      const l = L();
      if (chosen === realZone) {
        outcome = 'save'; keeperFace = 'germany_smirk';
        banner = { text: '막혔다!', color: '#ff7a7a', t: 0 };
        bubble = Kit.pick(SAVE_LINES);
        Sound.save();
        lose();
      } else {
        outcome = 'goal'; keeperFace = 'germany_ipad_thumb';
        streak++; setStreak();
        const pts = 100 + Math.min(streak - 1, 10) * 20;
        score += pts; elScore.textContent = score;
        banner = { text: streak >= 2 ? `GOAL! +${pts} 🔥${streak}` : `GOAL! +${pts}`, color: '#ffd84d', t: 0 };
        bubble = Kit.pick(GOAL_LINES);
        netWave = 1;
        Sound.goal(); Kit.shake(wrap); Kit.vibrate(60);
        Kit.burst(wrap, ball.x, ball.y, ['⚽', '✨', '⭐', '🎉'], 14);
      }
      phase = 'after'; afterT = 0;
    }

    function timeout() {
      outcome = 'timeout'; phase = 'after'; afterT = 0; n++;
      btns.forEach((b) => (b.disabled = true));
      elTimer.style.visibility = 'hidden';
      if (hint) { hint.remove(); hint = null; }
      banner = { text: '시간초과!', color: '#ff7a7a', t: 0 };
      bubble = Kit.pick(TIMEOUT_LINES);
      Sound.miss();
      lose();
    }

    function finish() {
      phase = 'over'; playing = false;
      Sound.over();
      Kit.pop(wrap, view.w / 2, view.h * 0.5, '경기 종료!', { size: 44, dur: 1100 });
      setTimeout(() => { stopLoop && stopLoop(); !destroyed && onEnd(score); }, 1100);
    }

    // ----- 입력 -----
    btns.forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); pick(+b.dataset.z); }));
    function onDown(e) {                                   // 골대를 직접 눌러도 선택
      if (e.target.closest('.pk-btns') || e.target.closest('.quit')) return;
      const l = L(), r = wrap.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (x > l.gx - 10 && x < l.gx + l.goalW + 10 && y > l.gy - 10 && y < l.gy + l.goalH + 10) {
        pick(Kit.clamp(Math.floor((x - l.gx) / (l.goalW / 3)), 0, 2));
      }
    }
    function onKey(e) {
      if (e.repeat) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') pick(0);
      else if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Space' || e.code === 'ArrowDown') { e.preventDefault(); pick(1); }
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') pick(2);
    }
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    // ----- 업데이트 -----
    function update(dt) {
      clock += dt;
      const l = L();
      const cx = l.gx + l.goalW / 2;
      netWave = Math.max(0, netWave - dt * 1.4);
      let tx = cx, trot = 0, tj = 0, tarms = 0;
      if (phase === 'aim') {
        aimT += dt;
        elTimerBar.style.width = Math.max(0, (1 - aimT / aimLimit)) * 100 + '%';
        tx = cx + Math.sin(clock * 2.4) * 12;
        if (aimT > leanDelay) {                           // 힌트: 한쪽으로 몸을 기울임
          const hx = zoneX(l, hintZone) - cx;
          tx = cx + hx * leanFrac + Math.sin(clock * 2.4) * 4;
          trot = (hintZone - 1) * 0.16 * (leanFrac / 0.55 + 0.4);
        }
        if (aimT >= aimLimit) timeout();
      } else if (phase === 'fly') {
        flyT += dt / 0.4;
        const k = Math.min(1, flyT), e = 1 - (1 - k) * (1 - k);
        ball.x = Kit.lerp(l.bx, ball.tx, k);
        ball.y = Kit.lerp(l.by, ball.ty, k) - Math.sin(Math.PI * k) * 20;
        ball.s = Kit.lerp(1, 0.55, k);
        // 키퍼 다이빙
        const kz = realZone;
        tx = Kit.lerp(K.x || cx, zoneX(l, kz), 1); K.x += (tx - K.x) * Math.min(1, dt * 14);
        tx = K.x;
        if (kz === 1) { tj = Math.sin(Math.PI * e) * 34; tarms = 1; trot = 0; }
        else { trot = (kz - 1) * 1.25 * e; tj = Math.sin(Math.PI * e) * 14; tarms = 1; }
        if (k >= 1) resolve();
      } else if (phase === 'after') {
        afterT += dt;
        if (banner) banner.t += dt;
        const kz = outcome === 'timeout' ? 1 : realZone;
        if (outcome === 'timeout') { tx = cx; }
        else {
          tx = zoneX(l, kz);
          trot = (kz - 1) * 1.25; tarms = 1;
          if (kz === 1) { trot = 0; }
        }
        if (outcome === 'save' && ball) { ball.y += 220 * dt; ball.x += (chosen - 1) * 40 * dt; }
        if (afterT > 1.2) {
          if (lives <= 0) finish();
          else {
            const m = n === 5 ? '키퍼가 속임수를 써요!' : n === 10 ? '더 빨리 골라야 해요!' : n === 15 ? '키퍼가 안 알려줘요…' : '';
            if (m) Kit.pop(wrap, view.w / 2, view.h * 0.5, m, { size: 26, color: '#ffd84d', dur: 1400 });
            setupRound();
          }
        }
      }
      if (phase !== 'fly') K.x += (tx - K.x) * Math.min(1, dt * 10);
      K.rot += (trot - K.rot) * Math.min(1, dt * (phase === 'after' ? 16 : 10));
      K.jump += (tj - K.jump) * Math.min(1, dt * 16);
      K.armsUp += (tarms - K.armsUp) * Math.min(1, dt * 12);
    }

    // ----- 그리기 -----
    function drawBall(x, y, s) {
      const r = 18 * s;
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(0, r * 0.9, r * 0.9, r * 0.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = Math.max(1.5, 3 * s);
      ctx.beginPath(); ctx.arc(0, 0, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2140';
      ctx.beginPath();
      for (let i = 0; i < 5; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 5; ctx.lineTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45); }
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    function drawKeeper(l) {
      const kb = l.gy + l.goalH;
      const bodyH = l.goalH * 0.42, headS = Math.min(70, l.goalH * 0.52);
      ctx.save();
      ctx.translate(K.x, kb - bodyH / 2 - 8 - K.jump);
      ctx.rotate(K.rot);
      const hy = bodyH / 2;
      ctx.lineCap = 'round';
      // 다리
      ctx.strokeStyle = '#1a1a2a'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-10, hy - 2); ctx.lineTo(-13, hy + 12); ctx.moveTo(10, hy - 2); ctx.lineTo(13, hy + 12); ctx.stroke();
      // 몸통 (독일 어웨이 유니폼 느낌)
      ctx.fillStyle = '#6a1b2b'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-20, -hy, 40, bodyH, 8) : ctx.rect(-20, -hy, 40, bodyH); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e0b34a'; ctx.fillRect(-20, -hy + 10, 40, 5); ctx.fillRect(-20, -hy + 19, 40, 5);
      // 팔: 평소엔 벌림, 다이빙/점프 땐 위로
      const up = K.armsUp;
      ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 7;
      const ay = -hy + 8, ex = 44, ey = Kit.lerp(ay + 14, ay - 36, up);
      ctx.beginPath(); ctx.moveTo(-18, ay); ctx.lineTo(-ex, ey); ctx.moveTo(18, ay); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.fillStyle = '#e8f0ff'; ctx.beginPath(); ctx.arc(-ex - 2, ey, 7, 0, 7); ctx.arc(ex + 2, ey, 7, 0, 7); ctx.fill();
      // 얼굴
      const im = imgs[keeperFace];
      if (im && im.width) ctx.drawImage(im, -headS / 2, -hy - headS + 8, headS, headS);
      ctx.restore();
    }

    function draw() {
      const w = view.w, h = view.h, l = L();
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = i % 2 ? '#4cb04a' : '#56bd53';
        ctx.fillRect(0, i * h / 12, w, h / 12 + 1);
      }
      const cg = ctx.createLinearGradient(0, 0, 0, l.gy - 20);
      cg.addColorStop(0, '#3a2f6b'); cg.addColorStop(1, '#6b5bb5');
      ctx.fillStyle = cg; ctx.fillRect(0, 0, w, l.gy - 18);
      ctx.fillStyle = 'rgba(255,255,255,.25)';
      for (let y = 20; y < l.gy - 30; y += 16) for (let x = (y % 32 ? 6 : 14); x < w; x += 22) { ctx.beginPath(); ctx.arc(x, y, 4, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#fff'; ctx.fillRect(0, l.gy - 18, w, 6);
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 4;
      ctx.strokeRect(l.gx - 30, l.gy, l.goalW + 60, h * 0.42);
      ctx.beginPath(); ctx.arc(l.bx, l.by, 6, 0, 7); ctx.stroke();
      // 골 그물 + 3구역
      ctx.save();
      ctx.beginPath(); ctx.rect(l.gx, l.gy, l.goalW, l.goalH); ctx.clip();
      ctx.fillStyle = 'rgba(20,20,40,.35)'; ctx.fillRect(l.gx, l.gy, l.goalW, l.goalH);
      ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 1;
      const wob = Math.sin(performance.now() / 40) * netWave * 8;
      for (let x = l.gx; x <= l.gx + l.goalW; x += 16) { ctx.beginPath(); ctx.moveTo(x + wob, l.gy); ctx.lineTo(x + wob, l.gy + l.goalH); ctx.stroke(); }
      for (let y = l.gy; y <= l.gy + l.goalH; y += 14) { ctx.beginPath(); ctx.moveTo(l.gx, y + wob); ctx.lineTo(l.gx + l.goalW, y + wob); ctx.stroke(); }
      if (phase === 'aim') {                              // 구역 안내
        ctx.fillStyle = 'rgba(255,255,255,.08)';
        for (let z = 0; z < 3; z++) if (z !== 1) ctx.fillRect(l.gx + z * l.goalW / 3, l.gy, l.goalW / 3, l.goalH);
        ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([6, 6]); ctx.lineWidth = 2;
        for (let z = 1; z < 3; z++) { ctx.beginPath(); ctx.moveTo(l.gx + z * l.goalW / 3, l.gy); ctx.lineTo(l.gx + z * l.goalW / 3, l.gy + l.goalH); ctx.stroke(); }
        ctx.setLineDash([]);
      }
      ctx.restore();
      // 골대 프레임
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(l.gx, l.gy + l.goalH); ctx.lineTo(l.gx, l.gy); ctx.lineTo(l.gx + l.goalW, l.gy); ctx.lineTo(l.gx + l.goalW, l.gy + l.goalH); ctx.stroke();

      if (!K.x) K.x = l.gx + l.goalW / 2;
      drawKeeper(l);

      if (bubble && phase === 'after') {
        ctx.font = 'bold 15px "Jua","Malgun Gothic",sans-serif';
        const tw = ctx.measureText(bubble).width + 22;
        const bx = Kit.clamp(K.x, tw / 2 + 6, w - tw / 2 - 6), by = l.gy + l.goalH + 26;
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx - tw / 2, by, tw, 32, 12) : ctx.rect(bx - tw / 2, by, tw, 32); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(K.x - 8, by); ctx.lineTo(K.x, by - 12); ctx.lineTo(K.x + 8, by); ctx.fillStyle = '#fff'; ctx.fill();
        ctx.fillStyle = '#2b2140'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(bubble, bx, by + 17);
      }
      if (phase === 'aim' || phase === 'idle') drawBall(l.bx, l.by, 1);
      if (ball && (phase === 'fly' || phase === 'after')) drawBall(ball.x, ball.y, ball.s);
      if (banner) {
        const k = Math.min(1, banner.t / 0.15);
        ctx.save();
        ctx.translate(w / 2, h * 0.5); ctx.scale(0.6 + 0.4 * k, 0.6 + 0.4 * k);
        ctx.font = 'bold 38px "Jua","Malgun Gothic",sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 8; ctx.strokeStyle = '#2b2140'; ctx.lineJoin = 'round'; ctx.strokeText(banner.text, 0, 0);
        ctx.fillStyle = banner.color; ctx.fillText(banner.text, 0, 0);
        ctx.restore();
      }
    }

    const cancelCd = Kit.countdown(root, () => { playing = true; setupRound(); }, 'germany_smirk', '키퍼랑 다른 방향으로 차면 골!');
    btns.forEach((b) => (b.disabled = true));
    stopLoop = Kit.loop((dt) => { update(dt); draw(); });
    setLives();

    return function destroy() {
      destroyed = true; playing = false;
      cancelCd();
      stopLoop && stopLoop();
      view.destroy();
      wrap.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }

  Games.penalty = {
    id: 'penalty', title: '요셉 승부차기', short: '승부차기', unit: '점', thumb: 'germany_smirk',
    desc: '왼쪽·가운데·오른쪽! 키퍼랑 다른 쪽으로 차면 골!', endMsg: '경기 종료!', start
  };
})();

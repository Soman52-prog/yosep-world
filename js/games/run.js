// 요셉 런: 탭/스페이스로 점프(길게 누르면 높이 점프), 대학생이 싫어하는 장애물을 피해 달리기
(function () {
  const OBST = [
    { id: 'hw',     w: 44, h: 44, emoji: '📚', label: '과제' },
    { id: 'alarm',  w: 42, h: 46, emoji: '⏰', label: '알람' },
    { id: 'exam',   w: 42, h: 44, emoji: '📝', label: '시험' },
    { id: 'monday', w: 74, h: 88, sign: '월요일', color: '#e8454f' },
    { id: 'class1', w: 74, h: 88, sign: '1교시', color: '#3a6fe0' }
  ];
  // 공중 장애물: 점프하면 부딪힘! (그냥 달려서 밑으로 통과)
  const FLIER = { id: 'kakao', w: 52, h: 44, label: '카톡', y0: 84, fly: true };
  const FULL_AT = 55;   // 이 시간(초)에 최고 난이도
  const FACES = ['running_scream', 'lying_lips_1'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-run">
        <div class="hud">
          <div class="hud-box">🏃 <b class="r-dist">0</b>m</div>
        </div>
        <div class="run-hint">탭 = 점프 · 길게 누르면 높이 점프!</div>
      </div>`;
    const wrap = root.querySelector('.g-run');
    const elDist = root.querySelector('.r-dist');
    const hint = root.querySelector('.run-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    const px = () => Math.max(70, view.w * 0.22);       // 플레이어 x
    const groundY = () => Math.round(view.h * 0.76);

    let t = 0, speed = 300, traveled = 0, jumpH = 0, vy = 0, holding = false, onGround = true;
    let obstacles = [], nextGap = 520, playing = false, dead = false, deadT = 0, tumble = 0;
    let stopLoop = null, destroyed = false, legPhase = 0;
    const clouds = Array.from({ length: 5 }, (_, i) => ({ x: i * 160, y: Kit.rand(40, 170), s: Kit.rand(.7, 1.3) }));
    const bldg = Array.from({ length: 9 }, (_, i) => ({ x: i * 90, w: Kit.rand(50, 80), h: Kit.rand(70, 160), c: Kit.pick(['#b8d8f0', '#c8c8f0', '#f0c8d8', '#d8e8b8']) }));

    function jump() {
      if (!playing || dead) return;
      holding = true;
      if (onGround) { vy = 690; onGround = false; Sound.jump(); }
    }
    function release() { holding = false; }
    const down = (e) => { e.preventDefault(); jump(); };
    const keyDown = (e) => { if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) { e.preventDefault(); if (!e.repeat) jump(); } };
    const keyUp = (e) => { if (['Space', 'ArrowUp', 'KeyW'].includes(e.code)) release(); };
    wrap.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('keydown', keyDown);
    window.addEventListener('keyup', keyUp);

    let warnedFlier = false;
    function spawnObstacle() {
      const T = t + (HARD ? 22 : 0);
      const q = Math.min(1, T / FULL_AT);                 // 난이도 0~1
      let o;
      if (T > 22 && Math.random() < Kit.lerp(0.12, 0.25, q)) {
        o = Object.assign({}, FLIER);
        if (!warnedFlier) { warnedFlier = true; Kit.pop(wrap, view.w / 2, 120, '카톡은 점프 말고 밑으로!', { size: 22, dur: 1800 }); }
      } else {
        o = Object.assign({}, Kit.pick(T < 6 ? OBST.slice(0, 3) : OBST));
      }
      o.x = view.w + 40;
      obstacles.push(o);
      let extra = 0, wide = o.sign;
      // 작은 장애물 2~3개 묶음 (한 번 높이 점프로 넘을 수 있게 붙여서)
      if (T > 10 && !o.sign && !o.fly && Math.random() < Kit.lerp(0.15, 0.42, q)) {
        const n = (q > 0.5 && Math.random() < 0.45) ? 2 : 1;
        let ex = o.x + o.w + 4;
        for (let i = 0; i < n; i++) {
          const o2 = Object.assign({}, Kit.pick(OBST.slice(0, 3)));
          o2.x = ex; ex += o2.w + 4; extra += o2.w + 4;
          obstacles.push(o2);
        }
      }
      // 다음 장애물까지 간격: 갈수록 촘촘해지지만 반드시 점프 가능한 최소 간격은 보장
      const f = Kit.rand(Kit.lerp(0.9, 0.6, q), Kit.lerp(1.7, 1.0, q));
      const minGap = wide ? speed * 0.88 + 110 : speed * 0.68 + 90;
      nextGap = Math.max(speed * f + 60, minGap) + extra;
    }

    function die() {
      dead = true; playing = false; deadT = 0;
      Sound.crash(); Kit.shake(wrap, true); Kit.vibrate(200);
      Kit.pop(wrap, px(), groundY() - 150, '으악!!', { size: 44, dur: 900 });
      Kit.burst(wrap, px(), groundY() - 40, ['💥', '⭐', '💫'], 10);
      setTimeout(() => { stopLoop && stopLoop(); !destroyed && onEnd(Math.floor(traveled / 38)); }, 1000);
    }

    function update(dt) {
      if (playing) {
        t += dt;
        speed = Math.min(950, 300 + (t + (HARD ? 22 : 0)) * 13);
        traveled += speed * dt;
        elDist.textContent = Math.floor(traveled / 38);
        if (t > 5 && hint) { hint.remove(); }
        // 점프 물리
        if (!onGround) {
          const g = vy > 0 ? (holding ? 1850 : 3900) : 2700;
          vy -= g * dt;
          jumpH += vy * dt;
          if (jumpH <= 0) { jumpH = 0; vy = 0; onGround = true; }
        }
        legPhase += dt * speed * 0.035;
        nextGap -= speed * dt;
        if (nextGap <= 0) spawnObstacle();
        // 충돌 (살짝 관대하게)
        const pl = px() - 12, pr = px() + 12, pb = jumpH, pt = jumpH + 64;
        for (const o of obstacles) {
          const ol = o.x + 6, or = o.x + o.w - 6, y0 = o.y0 || 0, oh = o.h - 6;
          if (pr > ol && pl < or && pb < y0 + oh && pt > y0 + 6) { die(); break; }
        }
      } else if (dead) {
        deadT += dt; tumble += dt * 9;
        jumpH = Math.max(0, jumpH + (deadT < 0.15 ? 120 * dt * 6 : -300 * dt));
      }
      const sp = dead ? 0 : speed;
      obstacles.forEach((o) => { o.x -= sp * dt; });
      obstacles = obstacles.filter((o) => o.x > -120);
      clouds.forEach((c) => { c.x -= sp * dt * 0.1 + 6 * dt; if (c.x < -100) { c.x = view.w + 60; c.y = Kit.rand(40, 170); } });
      bldg.forEach((b) => { b.x -= sp * dt * 0.3; if (b.x + b.w < 0) { b.x = view.w + Kit.rand(0, 60); b.h = Kit.rand(70, 160); } });
    }

    function drawSign(o, gy) {
      const x = o.x, h = o.h, w = o.w;
      ctx.fillStyle = '#6b6b78'; ctx.fillRect(x + w / 2 - 4, gy - h, 8, h);
      ctx.fillStyle = o.color; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 4;
      const bw = w, bh = 40, by = gy - h - 2;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, by, bw, bh, 8) : ctx.rect(x, by, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 20px "Jua","Malgun Gothic",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.sign, x + bw / 2, by + bh / 2 + 1);
    }

    // 공중 장애물: 노란 카톡 말풍선 (바닥에 그림자 = 밑으로 지나갈 수 있다는 표시)
    function drawFlier(o, gy) {
      const bx = o.x, bw = o.w, bh = o.h - 6, by = gy - o.y0 - o.h;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(bx + 4, gy - 3, bw - 8, 4);
      ctx.fillStyle = '#fee500'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 14); else ctx.rect(bx, by, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 10, by + bh - 1); ctx.lineTo(bx + 6, by + bh + 10); ctx.lineTo(bx + 24, by + bh - 1); ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2140'; ctx.font = 'bold 15px "Jua","Malgun Gothic",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('카톡', bx + bw / 2, by + bh / 2 + 1);
      ctx.fillStyle = '#e8454f'; ctx.beginPath(); ctx.arc(bx + bw - 3, by + 3, 8, 0, 7); ctx.fill();   // 알림 뱃지
      ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.fillText('1', bx + bw - 3, by + 4);
    }

    function drawPlayer() {
      const gy = groundY(), x = px(), feet = gy - jumpH;
      const run = !dead && onGround;
      const sw = Math.sin(legPhase) * (run ? 1 : 0.3);
      ctx.save();
      ctx.translate(x, feet);
      if (dead) { ctx.translate(0, -30); ctx.rotate(tumble); ctx.translate(0, 30); }
      // 그림자
      if (!dead) { ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, jumpH, 22 - jumpH * 0.05, 6, 0, 0, 7); ctx.fill(); ctx.translate(0, 0); }
      ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 7; ctx.lineCap = 'round';
      // 다리
      ctx.beginPath(); ctx.moveTo(-4, -26); ctx.lineTo(-4 + sw * 16, -2 - (sw > 0 ? 6 : 0)); ctx.moveTo(4, -26); ctx.lineTo(4 - sw * 16, -2 - (sw < 0 ? 6 : 0)); ctx.stroke();
      // 몸통(검은 티)
      ctx.fillStyle = '#1e1b2e'; ctx.strokeStyle = '#2b2140'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(-14, -52, 28, 30, 8) : ctx.rect(-14, -52, 28, 30); ctx.fill(); ctx.stroke();
      // 팔
      ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(-12, -46); ctx.lineTo(-12 - 10 - sw * 8, -34 + sw * 4); ctx.moveTo(12, -46); ctx.lineTo(12 + 10 + sw * 8, -34 - sw * 4); ctx.stroke();
      // 얼굴
      const name = dead ? 'lying_lips_1' : 'running_scream';
      const fs = 64;
      ctx.translate(0, -52 - fs * 0.38 + (run ? Math.abs(Math.sin(legPhase)) * -4 : 0));
      if (imgs[name] && imgs[name].width) ctx.drawImage(imgs[name], -fs / 2, -fs / 2, fs, fs);
      ctx.restore();
    }

    function draw() {
      const w = view.w, h = view.h, gy = groundY();
      const g = ctx.createLinearGradient(0, 0, 0, gy);
      g.addColorStop(0, '#79c8f5'); g.addColorStop(1, '#e8f8ff');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, gy);
      // 해
      ctx.fillStyle = '#ffe66b'; ctx.beginPath(); ctx.arc(w * 0.82, 80, 30, 0, 7); ctx.fill();
      // 구름
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      clouds.forEach((c) => { ctx.beginPath(); ctx.arc(c.x, c.y, 18 * c.s, 0, 7); ctx.arc(c.x + 20 * c.s, c.y + 4, 22 * c.s, 0, 7); ctx.arc(c.x + 42 * c.s, c.y, 16 * c.s, 0, 7); ctx.fill(); });
      // 학교 건물
      bldg.forEach((b) => {
        ctx.fillStyle = b.c; ctx.fillRect(b.x, gy - b.h, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        for (let yy = gy - b.h + 12; yy < gy - 14; yy += 24) for (let xx = b.x + 8; xx < b.x + b.w - 10; xx += 20) ctx.fillRect(xx, yy, 10, 12);
      });
      // 바닥
      ctx.fillStyle = '#6fd05a'; ctx.fillRect(0, gy, w, 14);
      ctx.fillStyle = '#c48a54'; ctx.fillRect(0, gy + 14, w, h - gy - 14);
      ctx.fillStyle = 'rgba(0,0,0,.12)';
      const off = traveled % 60;
      for (let x = -off; x < w; x += 60) ctx.fillRect(x, gy + 40, 28, 6);
      for (let x = -off * 0.7 - 20; x < w; x += 90) ctx.fillRect(x, gy + 80, 36, 6);
      // 장애물
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      obstacles.forEach((o) => {
        if (o.sign) drawSign(o, gy);
        else if (o.fly) drawFlier(o, gy);
        else {
          ctx.font = `${o.h + 4}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
          ctx.textBaseline = 'alphabetic';
          const y0 = o.y0 || 0;
          ctx.fillText(o.emoji, o.x + o.w / 2, gy - y0 - 2);
          ctx.font = 'bold 13px "Jua","Malgun Gothic",sans-serif';
          ctx.fillStyle = '#2b2140';
          ctx.fillText(o.label, o.x + o.w / 2, o.fly ? gy - y0 + 14 : gy + 16);
          ctx.fillStyle = '#000';
          if (o.fly) { ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.fillRect(o.x + 4, gy - 3, o.w - 8, 4); }  // 바닥 그림자 = 밑으로 통과 가능
        }
      });
      drawPlayer();
    }

    const cancelCd = Kit.countdown(root, () => { playing = true; }, 'night_turf', '달려라 요셉!');
    stopLoop = Kit.loop((dt) => { update(dt); draw(); });

    return function destroy() {
      destroyed = true; playing = false;
      cancelCd();
      stopLoop && stopLoop();
      view.destroy();
      wrap.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
    };
  }

  Games.run = {
    id: 'run', title: '요셉 런', short: '런', unit: 'm', thumb: 'running_scream',
    desc: '과제·알람·월요일을 피해 끝없이 달려라!', endMsg: '넘어졌다!', start
  };
})();

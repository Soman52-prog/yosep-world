// 요셉 탄막 피하기 (동방 스타일): 사방에서 날아오는 탄을 피해서 최대한 오래 버티기. 기록 = 버틴 시간(ms).
// - 조작: 화면 아무 데나 대고 끌면 요셉이 손가락 움직임만큼 따라 움직임 (손가락에 안 가려짐). PC는 방향키/WASD, Shift = 느리게
// - 판정은 요셉 가운데의 작은 점 하나. 한 번 맞으면 끝. 탄을 아슬아슬하게 스치면 '스침' 카운트(재미용)
(function () {
  const FACES = ['mango_hoodie', 'hand_block', 'filter_squish', 'smug_filter', 'filter_talk', 'sideeye_disgust', 'store_smile'];
  const EMIT_FACES = ['filter_squish', 'smug_filter', 'filter_talk', 'sideeye_disgust'];
  const COLORS = ['#ff4f8b', '#3fb6f5', '#ffd84d', '#a56bff', '#5fd068', '#ff8a3d'];
  const HIT_R = 3.2;          // 판정 반지름
  const GRAZE_R = 16;         // 이만큼 가까우면 '스침'

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-dodge">
        <div class="hud">
          <div class="hud-box">⏱ <b class="d-time">0.00</b></div>
          <div class="hud-box">✨ <b class="d-graze">0</b></div>
        </div>
        <div class="dodge-hint">화면 아무 데나 손가락을 대고 끌어서 움직여!<br><small>가운데 작은 점만 안 맞으면 OK</small></div>
      </div>`;
    const wrap = root.querySelector('.g-dodge');
    const elTime = root.querySelector('.d-time'), elGraze = root.querySelector('.d-graze');
    let hint = root.querySelector('.dodge-hint');
    const view = Kit.canvas(wrap);
    const ctx = view.ctx;
    let imgs = {};
    Kit.images(FACES).then((m) => { imgs = m; });

    let phase = 'count', t = 0, playT = 0, graze = 0, destroyed = false, ended = false, slow = 1;
    const P = { x: 0, y: 0, r: 18, inv: 0 };
    let bullets = [], emitters = [], tasks = [], nextPattern = 1.2, lastPattern = '';
    const stars = Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random(), s: Kit.rand(0.3, 1.2) }));

    function place() { P.x = view.w / 2; P.y = view.h * 0.78; }
    place();

    // ---------- 조작 (상대 드래그) ----------
    let drag = null;
    const down = (e) => {
      if (e.target.closest('.quit')) return;
      e.preventDefault();
      drag = { id: e.pointerId, fx: e.clientX, fy: e.clientY, px: P.x, py: P.y };
      if (hint) { hint.remove(); hint = null; }
    };
    const move = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      e.preventDefault();
      P.x = drag.px + (e.clientX - drag.fx) * 1.25;
      P.y = drag.py + (e.clientY - drag.fy) * 1.25;
      clampP();
    };
    const up = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
    const keys = {};
    const kd = (e) => { keys[e.code] = true; if (e.code.startsWith('Arrow')) e.preventDefault(); if (hint) { hint.remove(); hint = null; } };
    const ku = (e) => { keys[e.code] = false; };
    wrap.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    function clampP() { P.x = Kit.clamp(P.x, 10, view.w - 10); P.y = Kit.clamp(P.y, 70, view.h - 14); }

    // ---------- 탄 만들기 ----------
    const diff = () => Math.min(HARD ? 1.9 : 1.6, (HARD ? 0.65 : 0) + playT / 50);           // 0 → 50초에 1 → 최대 1.6
    const spd = (base) => base * (1 + diff() * 0.55);
    function shoot(x, y, ang, speed, o) {
      o = o || {};
      bullets.push({ x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: o.r || 6, c: o.c || COLORS[0], face: o.face || null, life: 0, split: o.split || 0, grazed: false, acc: o.acc || 0 });
    }
    const aimAt = (x, y) => Math.atan2(P.y - y, P.x - x);
    function emitter(x, y, dur, fire) {
      const e = { x, y, t: 0, dur, face: Kit.pick(EMIT_FACES), fire, fired: false };
      emitters.push(e);
      return e;
    }
    function later(sec, fn) { tasks.push({ at: playT + sec, fn }); }
    function edgePoint() {
      const w = view.w, h = view.h, s = Math.floor(Math.random() * 3);
      if (s === 0) return { x: Kit.rand(30, w - 30), y: 80 };
      if (s === 1) return { x: 20, y: Kit.rand(90, h * 0.55) };
      return { x: w - 20, y: Kit.rand(90, h * 0.55) };
    }

    const PATTERNS = {
      // 조준탄: 가장자리에서 요셉을 향해 부채꼴
      aimed() {
        const p = edgePoint(), n = 3 + Math.floor(diff() * 3), c = Kit.pick(COLORS);
        emitter(p.x, p.y, 0.55, () => {
          const a = aimAt(p.x, p.y);
          for (let k = 0; k < 3; k++) later(k * 0.18, () => {
            for (let i = 0; i < n; i++) shoot(p.x, p.y, a + (i - (n - 1) / 2) * 0.16, spd(190), { c, r: 6 });
          });
          Sound.pop();
        });
      },
      // 원형 탄: 한 점에서 사방으로
      ring() {
        const x = Kit.rand(60, view.w - 60), y = Kit.rand(100, view.h * 0.4), c = Kit.pick(COLORS);
        const n = Math.round(14 + diff() * 10), rings = diff() > 0.5 ? 3 : 2;
        emitter(x, y, 0.6, () => {
          for (let k = 0; k < rings; k++) later(k * 0.35, () => {
            const off = Math.random() * Math.PI * 2;
            for (let i = 0; i < n; i++) shoot(x, y, off + (i / n) * Math.PI * 2, spd(110 + k * 15), { c, r: 7 });
            Sound.tick(false);
          });
        });
      },
      // 소용돌이: 위에서 빙글빙글
      spiral() {
        const x = Kit.rand(view.w * 0.25, view.w * 0.75), y = Kit.rand(110, 170), arms = diff() > 0.6 ? 3 : 2;
        const cs = [Kit.pick(COLORS), Kit.pick(COLORS)], dir = Math.random() < 0.5 ? 1 : -1;
        emitter(x, y, 2.4, null).spin = (e, dt) => {
          e.acc = (e.acc || 0) + dt;
          e.ang = (e.ang || 0) + dt * 2.6 * dir;
          while (e.acc > 0.075) {
            e.acc -= 0.075;
            for (let a = 0; a < arms; a++) shoot(x, y, e.ang + (a / arms) * Math.PI * 2, spd(125), { c: cs[a % 2], r: 5.5 });
          }
        };
      },
      // 비: 위에서 우수수
      rain() {
        const n = Math.round(12 + diff() * 14), c = Kit.pick(COLORS);
        for (let i = 0; i < n; i++) later(i * 0.07, () => shoot(Kit.rand(10, view.w - 10), 60, Math.PI / 2 + Kit.rand(-0.25, 0.25), spd(Kit.rand(150, 220)), { c, r: 5 }));
      },
      // 벽: 옆에서 구멍 하나 뚫린 탄 벽이 밀려옴
      wall() {
        const fromLeft = Math.random() < 0.5, x = fromLeft ? -10 : view.w + 10, c = Kit.pick(COLORS);
        const top = 80, bot = view.h - 10, gap = Math.max(70, 120 - diff() * 30);
        const hole = Kit.rand(top + gap, bot - gap);
        for (let y = top; y < bot; y += 22) {
          if (Math.abs(y - hole) < gap / 2) continue;
          shoot(x, y, fromLeft ? 0 : Math.PI, spd(115), { c, r: 7 });
        }
        Sound.whack();
      },
      // 요셉 얼굴 대왕탄: 천천히 다가오다가 터져서 흩어짐
      bigface() {
        const p = edgePoint();
        bullets.push({ x: p.x, y: p.y, vx: 0, vy: 0, r: 24, c: '#fff', face: Kit.pick(EMIT_FACES), life: 0, split: 1.7, grazed: false, acc: 0, homing: spd(70) });
      }
    };

    function nextOne() {
      const d = diff();
      const pool = d < 0.15 ? ['aimed', 'rain', 'aimed', 'ring'] : d < 0.5 ? ['aimed', 'ring', 'rain', 'wall', 'spiral', 'bigface'] : ['aimed', 'ring', 'spiral', 'wall', 'bigface', 'rain', 'spiral', 'ring'];
      let k; do { k = Kit.pick(pool); } while (k === lastPattern && Math.random() < 0.7);
      lastPattern = k;
      PATTERNS[k]();
      // 뒤로 갈수록 패턴이 겹쳐 나옴
      nextPattern = playT + Kit.lerp(2.3, 0.85, Math.min(1, d));
    }

    // ---------- 맞음 ----------
    function die() {
      if (phase !== 'play') return;
      phase = 'dead';
      slow = 0.15;
      Sound.crash(); Kit.shake(wrap, true); Kit.vibrate([120, 60, 200]);
      Kit.burst(wrap, P.x, P.y, ['💥', '✨', '⭐', '💫'], 18);
      Kit.pop(wrap, view.w / 2, view.h * 0.42, '피탄!', { size: 52, color: '#ff4f8b', dur: 1100 });
      const score = Math.round(playT * 1000);
      setTimeout(() => { if (!destroyed && !ended) { ended = true; onEnd(score); } }, 1300);
    }

    // ---------- 그리기 ----------
    function draw() {
      const w = view.w, h = view.h;
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#120c2a'); g.addColorStop(1, '#2d1650');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (const s of stars) { ctx.globalAlpha = 0.3 + s.s * 0.4; ctx.fillRect(s.x * w, s.y * h, s.s * 2, s.s * 2); }
      ctx.globalAlpha = 1;
      // 발사대 요셉
      for (const e of emitters) {
        const a = Math.min(1, e.t / 0.25) * (e.t > e.dur - 0.25 ? Math.max(0, (e.dur - e.t) / 0.25) : 1);
        ctx.globalAlpha = a;
        Kit.drawFace(ctx, imgs[e.face], e.x, e.y, 48 + Math.sin(e.t * 20) * 3, Math.sin(e.t * 8) * 0.2);
        ctx.globalAlpha = 1;
      }
      // 탄
      for (const b of bullets) {
        if (b.face) {
          Kit.drawFace(ctx, imgs[b.face], b.x, b.y, b.r * 2.2, b.life * 3);
          if (b.split && b.life > b.split - 0.5) { ctx.strokeStyle = '#ff4f8b'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(b.x, b.y, b.r + 6 + Math.sin(b.life * 40) * 3, 0, Math.PI * 2); ctx.stroke(); }
          continue;
        }
        ctx.globalAlpha = 0.28; ctx.fillStyle = b.c;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 1.7, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(b.x, b.y, b.r * 0.5, 0, Math.PI * 2); ctx.fill();
      }
      // 요셉 + 판정점
      if (phase !== 'dead' || Math.floor(t * 10) % 2) {
        Kit.drawFace(ctx, imgs[phase === 'dead' ? 'hand_block' : 'mango_hoodie'], P.x, P.y, P.r * 2.4);
      }
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ff2f6d'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(P.x, P.y, HIT_R + 1.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // ---------- 루프 ----------
    const stopLoop = Kit.loop((rdt) => {
      const dt = rdt * slow;
      t += rdt;
      if (phase === 'play') {
        playT += dt;
        elTime.textContent = playT.toFixed(2);
        // 키보드
        const sp = (keys.ShiftLeft || keys.ShiftRight ? 140 : 330) * dt;
        if (keys.ArrowLeft || keys.KeyA) P.x -= sp;
        if (keys.ArrowRight || keys.KeyD) P.x += sp;
        if (keys.ArrowUp || keys.KeyW) P.y -= sp;
        if (keys.ArrowDown || keys.KeyS) P.y += sp;
        clampP();
        if (playT >= nextPattern) nextOne();
        for (let i = tasks.length - 1; i >= 0; i--) if (playT >= tasks[i].at) { const f = tasks[i].fn; tasks.splice(i, 1); f(); }
      }
      if (phase === 'play' || phase === 'dead') {
        for (const e of emitters) {
          e.t += dt;
          if (e.spin && e.t > 0.4) e.spin(e, dt);
          if (e.fire && !e.fired && e.t >= Math.min(0.45, e.dur * 0.7)) { e.fired = true; e.fire(); }
        }
        emitters = emitters.filter((e) => e.t < e.dur);
        const w = view.w, h = view.h;
        for (const b of bullets) {
          b.life += dt;
          if (b.homing) { const a = aimAt(b.x, b.y); b.vx += (Math.cos(a) * b.homing - b.vx) * dt * 2; b.vy += (Math.sin(a) * b.homing - b.vy) * dt * 2; }
          b.x += b.vx * dt; b.y += b.vy * dt;
          if (b.split && b.life >= b.split) {
            b.dead = true;
            const n = Math.round(12 + diff() * 8), c = Kit.pick(COLORS), off = Math.random() * 6;
            for (let i = 0; i < n; i++) shoot(b.x, b.y, off + (i / n) * Math.PI * 2, spd(130), { c, r: 6 });
            Sound.pop();
            continue;
          }
          if (phase === 'play') {
            const d = Math.hypot(b.x - P.x, b.y - P.y);
            if (d < b.r * (b.face ? 0.75 : 0.72) + HIT_R) { die(); }
            else if (!b.grazed && d < b.r + GRAZE_R) {
              b.grazed = true; graze++; elGraze.textContent = graze;
              if (graze % 10 === 0) Kit.pop(wrap, P.x, P.y - 34, `스침 ${graze}!`, { size: 18, color: '#ffd84d', dur: 600 });
            }
          }
          if (b.x < -60 || b.x > w + 60 || b.y < -60 || b.y > h + 60) b.dead = true;
        }
        bullets = bullets.filter((b) => !b.dead);
      }
      for (const s of stars) { s.y += s.s * 0.02 * rdt * (phase === 'dead' ? 0.2 : 1); if (s.y > 1) { s.y = 0; s.x = Math.random(); } }
      draw();
    });

    const cancelCd = Kit.countdown(root, () => {
      if (phase === 'count') phase = 'play';
      setTimeout(() => { if (hint) { hint.remove(); hint = null; } }, 4000);
    }, 'mango_hoodie', '총알을 피해라!');
    if (window.__TEST) window.__dg = { P, bullets: () => bullets, phase: () => phase, playT: () => playT, diff };

    return function destroy() {
      destroyed = true;
      cancelCd(); stopLoop(); view.destroy();
      wrap.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
      window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
    };
  }

  Games.dodge = {
    id: 'dodge', title: '요셉 탄막 피하기', short: '탄막', unit: '초', thumb: 'mango_hoodie',
    desc: '사방에서 쏟아지는 탄막을 피해 오래 버텨라!', endMsg: '피탄!', start,
    show: (v) => ({ n: (v / 1000).toFixed(2), u: '초' })
  };
})();

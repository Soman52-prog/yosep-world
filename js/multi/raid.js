// 요셉 보스 레이드 (협동, 1~6명) — 연타 없음. 손가락으로 내 캐릭터를 좌우로 움직여서
// 보스 공격(떨어지는 물건·레이저·파도)을 피하고, 떨어지는 ⭐을 받아서 보스 체력을 깎는다.
// room.raid = { hp, team, faces:{uid:얼굴}, ev:{id:{k,x,w,side,d,dur}}, got:{별id:uid}, hurt:{키:uid}, pos:{uid:x}, result }
// 방장 폰이 공격·별을 만들고 승패를 판정. 맞았는지·별을 받았는지는 각자 폰이 판단해서 올린다.
(function () {
  const AV_FACES = ['baby_hanbok', 'flower_crown', 'mango_hoodie', 'store_smile', 'hand_stop', 'dandelion'];
  const BOSS = { normal: 'filter_squish', angry: 'filter_talk', hurt: 'hand_block', down: 'overhead_look' };
  const STAR_FALL = 1800;   // 별이 떨어지는 시간(ms)
  const AV_R = 0.065;       // 내 캐릭터 반지름 (화면 너비 비율)
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const count = (o) => Object.keys(o || {}).length;
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);

  // 방장 전용 상태 (방장 폰 메모리에만)
  let H = { startAt: 0, nextAtk: 0, nextStar: 0, nextClean: 0, lock: 0 };

  function begin(room, ctx) {
    const act = ctx.active(room);
    const n = act.length;
    const faces = {};
    act.forEach((p, i) => (faces[p.uid] = AV_FACES[i % AV_FACES.length]));
    const now = Date.now();
    H = { startAt: now + 3600, nextAtk: now + 3600 + 1500, nextStar: now + 3600 + 300, nextClean: 0, lock: 0 };
    // 사람이 많을수록 어려움은 공격 쪽(hostTick)에서. 하트는 1인당 2개 + 4
    return { raid: { n, hp: 16 + 7 * n, team: 4 + 2 * n, faces, ev: null, got: null, hurt: null, pos: null, result: null } };
  }

  function hostTick(room, ctx) {
    const r = room.raid;
    if (!r || r.result) return;
    const now = Date.now();
    if (!H.startAt) { H = { startAt: now, nextAtk: now + 1200, nextStar: now + 300, nextClean: 0, lock: 0 }; }   // 방장이 바뀐 경우
    if (now < H.startAt || now < H.lock) return;
    const gotN = count(r.got), hurtN = count(r.hurt);
    if (gotN >= r.hp) { H.lock = now + 2000; ctx.update('', { state: 'over', 'raid/result': 'win' }); return; }
    if (hurtN >= r.team) { H.lock = now + 2000; ctx.update('', { state: 'over', 'raid/result': 'lose' }); return; }
    const angry = gotN >= r.hp / 2;
    // 인원 배율: 1명 1.0 → 6명 1.9. 공격이 그만큼 자주, 경고 시간은 짧게, 한 번에 떨어지는 개수는 많게
    const n = r.n || 1, f = 1 + 0.18 * (n - 1);
    const warn = Math.max(0.72, 1 - 0.055 * (n - 1));
    const multi = 2 + Math.floor((n - 1) / 2);
    const patch = {};
    if (now >= H.nextStar) {
      patch[`raid/ev/${newId()}`] = { k: 'star', x: +Kit.rand(0.08, 0.92).toFixed(3) };
      H.nextStar = now + Kit.rand(700, 1100) / (1 + 0.12 * (n - 1));   // 체력이 많은 만큼 별도 조금 더 자주
    }
    if (now >= H.nextAtk) {
      const kinds = angry ? ['drop', 'drop2', 'beam', 'wave', 'beam'] : n >= 3 ? ['drop', 'drop2', 'beam', 'wave'] : ['drop', 'drop', 'beam', 'wave'];
      const k = Kit.pick(kinds);
      if (k === 'drop') patch[`raid/ev/${newId()}`] = { k: 'drop', x: +Kit.rand(0.1, 0.9).toFixed(3), w: 0.2, d: Math.round(1100 * warn) };
      if (k === 'drop2') { for (let i = 0; i < multi; i++) patch[`raid/ev/${newId()}`] = { k: 'drop', x: +Kit.rand(0.1, 0.9).toFixed(3), w: 0.2, d: Math.round((1000 + i * 250) * warn) }; }
      if (k === 'beam') patch[`raid/ev/${newId()}`] = { k: 'beam', x: +Kit.rand(0.15, 0.85).toFixed(3), w: +(0.26 + 0.015 * (n - 1)).toFixed(3), d: Math.round(1000 * warn), dur: 450 };
      if (k === 'wave') patch[`raid/ev/${newId()}`] = { k: 'wave', side: Math.random() < 0.5 ? 0 : 1, d: Math.round(1300 * warn), dur: 500 };
      H.nextAtk = now + (angry ? Kit.rand(850, 1250) : Kit.rand(1300, 1800)) / f;
    }
    // 지난 공격 지우기 (데이터가 쌓이지 않게)
    if (now >= H.nextClean) {
      H.nextClean = now + 3000;
      const ids = Object.keys(r.ev || {}).sort();
      ids.slice(0, Math.max(0, ids.length - 14)).forEach((id) => (patch[`raid/ev/${id}`] = null));
    }
    if (Object.keys(patch).length) ctx.update('', patch);
  }

  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-raid">
        <div class="raid-top">
          <div class="raid-bar boss"><i></i><span>보스 요셉</span></div>
          <div class="raid-hearts"></div>
        </div>
        <div class="raid-hint">손가락을 대고 좌우로 움직여!<br><small>⭐ 받으면 보스 공격 · 빨간 곳은 피하기</small></div>
        <div class="raid-center"></div>
      </div>`;
    const wrap = root.querySelector('.g-raid');
    const bossBar = root.querySelector('.raid-bar.boss i');
    const hearts = root.querySelector('.raid-hearts');
    const bossName = root.querySelector('.raid-bar.boss span');
    const center = root.querySelector('.raid-center');
    let hint = root.querySelector('.raid-hint');
    const view = Kit.canvas(wrap);
    const c2 = view.ctx;
    let imgs = {};
    Kit.images(AV_FACES.concat(Object.values(BOSS), ['river_cheer', 'lying_lips_1'])).then((m) => { imgs = m; });

    const me = ctx.me.uid;
    let room = null, first = true, playing = false, over = false, destroyed = false;
    let myX = 0.5, targetX = 0.5, sentX = -1, lastSend = 0, invUntil = 0, hitFlash = 0;
    let bossHurtT = 0, lastGot = 0, bossShake = 0;
    const evs = new Map();     // id → { ...ev, t0(로컬 시작 시각), done }
    const others = {};         // uid → 화면에 보이는 x (부드럽게)
    const keys = { left: false, right: false };

    const cancelCd = Kit.countdown(wrap, () => {
      if (!destroyed && !over) playing = true;
      setTimeout(() => { if (hint) { hint.remove(); hint = null; } }, 5000);
    }, BOSS.normal, '보스 등장!');

    const L = () => {
      const w = view.w, h = view.h;
      return { w, h, groundY: h - 70, avY: h - 70 - w * AV_R, bossY: 150, bossR: Math.min(w * 0.22, 92), avR: w * AV_R };
    };

    function update(r) {
      room = r;
      const R = room.raid || {};
      const ev = R.ev || {};
      for (const [id, e] of Object.entries(ev)) {
        if (!e || evs.has(id)) continue;
        evs.set(id, Object.assign({}, e, { id, t0: performance.now(), done: first }));   // 처음 받은 옛날 공격은 무시
      }
      first = false;
      const hp = R.hp || 1, gotN = count(R.got);
      const nn = R.n || 1;
      bossName.textContent = `보스 요셉 · ${nn}명 모드 ${'★'.repeat(Math.min(5, Math.ceil(nn / 1.2)))}`;
      bossBar.style.width = Math.max(0, (1 - gotN / hp) * 100) + '%';
      if (gotN > lastGot) { bossHurtT = performance.now(); bossShake = 1; lastGot = gotN; }
      const left = Math.max(0, (R.team || 0) - count(R.hurt));
      hearts.textContent = '❤️'.repeat(left) + '🖤'.repeat(Math.max(0, (R.team || 0) - left));
      if (room.state === 'over' && R.result) showOver(R);
    }

    function showOver(R) {
      if (over) return;
      over = true; playing = false;
      const win = R.result === 'win';
      win ? Sound.win() : Sound.over();
      const stars = {}; Object.values(R.got || {}).forEach((u) => (stars[u] = (stars[u] || 0) + 1));
      const hits = {}; Object.values(R.hurt || {}).forEach((u) => (hits[u] = (hits[u] || 0) + 1));
      const members = Object.keys(R.faces || {}).sort((a, b) => (stars[b] || 0) - (stars[a] || 0));
      center.innerHTML = `<div class="mp-over">
        <img src="${Kit.face(win ? 'river_cheer' : 'lying_lips_1')}" alt="">
        <h2>${win ? '🎉 보스 처치!' : '💀 전멸…'}</h2>
        <ol>${members.map((u, i) => `<li class="${u === me ? 'me' : ''}">${i === 0 && win && stars[u] ? '🏅' : '🙂'} ${esc(ctx.name(u, room))} <small>⭐${stars[u] || 0} · 💥${hits[u] || 0}</small></li>`).join('')}</ol>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = center.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    const inGame = () => room && room.raid && (room.raid.faces || {})[me];

    // ---------- 입력: 손가락 위치를 따라감 ----------
    function setTarget(e) {
      const r = wrap.getBoundingClientRect();
      targetX = Kit.clamp((e.clientX - r.left) / r.width, AV_R, 1 - AV_R);
      if (hint) { hint.remove(); hint = null; }
    }
    let dragging = false;
    const down = (e) => { if (e.target.closest('.quit') || e.target.closest('button')) return; e.preventDefault(); dragging = true; setTarget(e); };
    const move = (e) => { if (dragging || e.pointerType === 'mouse') setTarget(e); };
    const up = () => { dragging = false; };
    const kd = (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = true; if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = true; };
    const ku = (e) => { if (e.code === 'ArrowLeft' || e.code === 'KeyA') keys.left = false; if (e.code === 'ArrowRight' || e.code === 'KeyD') keys.right = false; };
    wrap.addEventListener('pointerdown', down); wrap.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);

    function hurt(id) {
      if (performance.now() < invUntil || !inGame() || over) return;
      invUntil = performance.now() + 900; hitFlash = 1;
      Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(120);
      const l = L();
      Kit.pop(wrap, myX * l.w, l.avY - 50, '아야!', { color: '#ff5c5c', size: 28 });
      ctx.update('raid/hurt', { [`${id}_${me}`]: me });
    }

    // ---------- 그리기 ----------
    function draw(now) {
      const l = L(), w = l.w, h = l.h;
      const R = (room && room.raid) || {};
      const angry = count(R.got) >= (R.hp || 1) / 2;
      const g = c2.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, angry ? '#4a1530' : '#2a2352'); g.addColorStop(1, angry ? '#a8324a' : '#5a4aa8');
      c2.fillStyle = g; c2.fillRect(0, 0, w, h);

      // 공격 경고/실제 공격
      for (const e of evs.values()) {
        if (e.done && e.k !== 'star') continue;
        const el = now - e.t0;
        if (e.k === 'drop') {
          const x = e.x * w, half = e.w * w / 2, p = Math.min(1, el / e.d);
          c2.fillStyle = `rgba(255,60,60,${0.15 + 0.35 * p})`;
          c2.beginPath(); c2.ellipse(x, l.groundY, half, 14, 0, 0, Math.PI * 2); c2.fill();
          const fy = l.bossY + (l.groundY - l.bossY) * Math.max(0, (el - (e.d - 550)) / 550);
          if (el > e.d - 550) { c2.font = `${Math.round(half * 0.9)}px sans-serif`; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('⏰', x, Math.min(fy, l.groundY - 10)); }
        } else if (e.k === 'beam') {
          const x = e.x * w, half = e.w * w / 2;
          if (el < e.d) { c2.fillStyle = `rgba(255,80,80,${0.12 + 0.25 * (el / e.d)})`; c2.fillRect(x - half, l.bossY, half * 2, h); c2.setLineDash([10, 8]); c2.strokeStyle = 'rgba(255,120,120,.9)'; c2.lineWidth = 3; c2.strokeRect(x - half, l.bossY, half * 2, h); c2.setLineDash([]); }
          else { c2.fillStyle = 'rgba(255,240,120,.9)'; c2.fillRect(x - half, l.bossY, half * 2, h); c2.fillStyle = 'rgba(255,255,255,.9)'; c2.fillRect(x - half * 0.4, l.bossY, half * 0.8, h); }
        } else if (e.k === 'wave') {
          const x0 = e.side ? w / 2 : 0;
          if (el < e.d) { c2.fillStyle = `rgba(255,80,80,${0.1 + 0.25 * (el / e.d)})`; c2.fillRect(x0, l.bossY + 60, w / 2, h); c2.fillStyle = 'rgba(255,255,255,.8)'; c2.font = 'bold 22px sans-serif'; c2.textAlign = 'center'; c2.fillText('하품 파도 주의!', x0 + w / 4, l.groundY - 120); }
          else { c2.fillStyle = 'rgba(120,200,255,.8)'; c2.fillRect(x0, l.groundY - 110, w / 2, 110); c2.font = '40px sans-serif'; c2.fillText('🌊🌊', x0 + w / 4, l.groundY - 60); }
        } else if (e.k === 'star' && !e.done) {
          const p = el / STAR_FALL;
          const y = l.bossY + (l.avY - l.bossY) * p;
          c2.font = `${Math.round(l.avR * 1.6)}px sans-serif`; c2.textAlign = 'center'; c2.textBaseline = 'middle';
          c2.fillText('⭐', e.x * w, y);
        }
      }

      // 땅
      c2.fillStyle = '#2b2140'; c2.fillRect(0, l.groundY, w, h - l.groundY);

      // 보스
      const shake = bossShake * Math.sin(now / 20) * 8;
      const face = now - bossHurtT < 300 ? BOSS.hurt : angry ? BOSS.angry : BOSS.normal;
      Kit.drawFace(c2, imgs[face], w / 2 + shake, l.bossY, l.bossR * 2, Math.sin(now / 500) * 0.08);

      // 다른 사람들
      const faces = R.faces || {}, pos = R.pos || {};
      c2.textAlign = 'center'; c2.textBaseline = 'top'; c2.font = 'bold 12px sans-serif';
      for (const u of Object.keys(faces)) {
        if (u === me) continue;
        const tx = typeof pos[u] === 'number' ? pos[u] : 0.5;
        others[u] = others[u] == null ? tx : others[u] + (tx - others[u]) * 0.25;
        c2.globalAlpha = 0.55;
        Kit.drawFace(c2, imgs[faces[u]], others[u] * w, l.avY, l.avR * 2);
        c2.globalAlpha = 1;
        c2.fillStyle = '#fff'; c2.fillText(ctx.name(u, room), others[u] * w, l.avY + l.avR + 4);
      }
      // 나
      if (faces[me]) {
        const blink = now < invUntil && Math.floor(now / 80) % 2;
        if (!blink) Kit.drawFace(c2, imgs[faces[me]], myX * w, l.avY, l.avR * 2.2);
        c2.fillStyle = '#ffd84d'; c2.font = 'bold 13px sans-serif';
        c2.fillText('나', myX * w, l.avY + l.avR + 4);
      }
      if (hitFlash > 0) { c2.fillStyle = `rgba(255,0,0,${hitFlash * 0.3})`; c2.fillRect(0, 0, w, h); }
    }

    // ---------- 루프: 이동, 충돌, 별 받기 ----------
    const stopLoop = Kit.loop((dt) => {
      const now = performance.now();
      hitFlash = Math.max(0, hitFlash - dt * 3);
      bossShake = Math.max(0, bossShake - dt * 4);
      if (!room) return;
      if (inGame() && !over) {
        if (keys.left) targetX = Math.max(AV_R, targetX - dt * 1.1);
        if (keys.right) targetX = Math.min(1 - AV_R, targetX + dt * 1.1);
        myX += (targetX - myX) * Math.min(1, dt * 14);
        if (Math.abs(myX - sentX) > 0.01 && now - lastSend > 140) {
          lastSend = now; sentX = myX;
          ctx.update('raid/pos', { [me]: +myX.toFixed(3) });
        }
      }
      const got = (room.raid && room.raid.got) || {};
      for (const e of evs.values()) {
        if (e.done) continue;
        const el = now - e.t0;
        if (e.k === 'star') {
          if (got[e.id]) { e.done = true; continue; }
          const p = el / STAR_FALL;
          if (p >= 0.92 && p <= 1.05 && playing && inGame() && Math.abs(e.x - myX) < AV_R + 0.03) {
            e.done = true;
            Sound.good(); Kit.vibrate(20);
            const l = L();
            Kit.burst(wrap, e.x * l.w, l.avY, ['⭐', '✨'], 8);
            Kit.pop(wrap, e.x * l.w, l.avY - 50, '보스 공격!', { color: '#ffd84d', size: 22 });
            ctx.update('raid/got', { [e.id]: me });
          } else if (p > 1.1) e.done = true;
        } else if (e.k === 'drop') {
          if (el >= e.d) { e.done = true; Sound.whack(); if (playing && Math.abs(e.x - myX) < e.w / 2 + AV_R * 0.7) hurt(e.id); }
        } else if (e.k === 'beam') {
          if (el >= e.d && el < e.d + e.dur && playing && Math.abs(e.x - myX) < e.w / 2 + AV_R * 0.6) { hurt(e.id); }
          if (el >= e.d + e.dur) e.done = true;
          if (el >= e.d && !e.zap) { e.zap = true; Sound.miss(); }
        } else if (e.k === 'wave') {
          const inSide = e.side ? myX > 0.5 - AV_R * 0.5 : myX < 0.5 + AV_R * 0.5;
          if (el >= e.d && el < e.d + e.dur && playing && inSide) hurt(e.id);
          if (el >= e.d && !e.zap) { e.zap = true; Sound.crash(); }
          if (el >= e.d + e.dur) e.done = true;
        }
      }
      if (evs.size > 40) for (const [id, e] of evs) { if (e.done && now - e.t0 > 6000) evs.delete(id); }
      draw(now);
    });

    if (window.__TEST) window.__raid = { evs, setX: (x) => { targetX = x; }, myX: () => myX };
    return {
      update,
      destroy() {
        destroyed = true; cancelCd(); stopLoop(); view.destroy();
        wrap.removeEventListener('pointerdown', down); wrap.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku);
      }
    };
  }

  MultiGames.raid = {
    id: 'raid', title: '요셉 보스 레이드', thumb: 'filter_squish', min: 1, max: 6,
    desc: '다 같이 공격을 피하고 ⭐을 모아 보스 요셉을 쓰러뜨려라!', begin, create, hostTick
  };
})();

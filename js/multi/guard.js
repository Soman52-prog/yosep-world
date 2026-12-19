// 요셉 지키기 (협동, 1~4명) — 가운데서 자는 요셉한테 위·오른쪽·아래·왼쪽에서 알람이 몰려온다.
// 방향마다 담당이 정해져 있고(사람 수에 따라 나눔), 내 방향에서 오는 것만 탭해서 막을 수 있다.
// ⏰ 1번 · 📱 빠름 · 📢 3번 탭 · 🍪 다이제는 건드리지 말 것 (요셉한테 가면 하트 +1)
// room.gd = { n, hp, max, ev:{id:{d,k,tt}}, dead:{id:uid}, hit:{id:1}, res }
// 방장 폰이 알람을 만들고 '요셉한테 닿았는지'를 판정(하트 관리). 막은 건 담당 폰이 dead에 올린다.
(function () {
  const DIRS = ['위', '오른쪽', '아래', '왼쪽'];
  const DV = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const KINDS = { n: { e: '⏰', taps: 1 }, f: { e: '📱', taps: 1 }, b: { e: '📢', taps: 3 }, c: { e: '🍪', taps: 1 } };
  const GRACE = 650;         // 화면에서 닿은 뒤 이만큼 더 기다렸다가 판정 (폰끼리 시간 차이 여유)
  const HP = 5;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const owners = (room, ctx) => { const a = ctx.active(room).map((p) => p.uid); return DV.map((_, i) => a.length ? a[i % a.length] : null); };

  let H = { start: 0, next: 0, seen: {}, lock: 0, clean: 0 };

  function begin(room, ctx) {
    const n = Math.max(1, ctx.active(room).length);
    const now = Date.now();
    H = { start: now + 3600, next: now + 3600 + 600, seen: {}, lock: 0, clean: 0 };
    return { gd: { n, hp: HP, max: HP + 2, ev: null, dead: null, hit: null, res: null } };
  }

  function hostTick(room, ctx) {
    const g = room.gd;
    if (!g || g.res != null) return;
    const now = Date.now();
    if (!H.start) H = { start: now, next: now + 800, seen: {}, lock: 0, clean: 0 };   // 방장이 바뀐 경우
    if (now < H.start || now < H.lock) return;
    const patch = {};
    const el = now - H.start;
    const wave = 1 + Math.floor(el / 20000);
    const n = g.n || 1;
    let hp = g.hp;
    // 닿았는지 판정
    const ev = g.ev || {}, dead = g.dead || {}, hit = g.hit || {};
    for (const id in ev) {
      if (dead[id] || hit[id]) continue;
      if (!H.seen[id]) H.seen[id] = now;
      if (now - H.seen[id] >= ev[id].tt + GRACE) {
        patch[`gd/hit/${id}`] = 1;
        if (ev[id].k === 'c') hp = Math.min(g.max || HP + 2, hp + 1);
        else hp -= ev[id].k === 'b' ? 2 : 1;
      }
    }
    if (hp !== g.hp) patch['gd/hp'] = hp;
    if (hp <= 0) {
      patch['gd/res'] = Math.round(el / 100) / 10;
      patch.state = 'over';
      H.lock = now + 5000;
      ctx.update('', patch);
      return;
    }
    // 새 알람
    if (now >= H.next) {
      const f = 1 + 0.35 * (n - 1);
      const tt0 = Math.max(1500, 3300 - wave * 160);
      const count = wave >= 3 && Math.random() < Math.min(0.5, 0.12 * (wave - 2)) ? 2 : 1;
      const used = [];
      for (let i = 0; i < count; i++) {
        let d = Math.floor(Math.random() * 4);
        if (used.includes(d)) d = (d + 2) % 4;
        used.push(d);
        const r = Math.random();
        const k = r < 0.07 ? 'c' : wave >= 2 && r < 0.07 + Math.min(0.22, 0.06 * wave) ? 'f' : wave >= 3 && r < 0.4 ? 'b' : 'n';
        const tt = Math.round(k === 'f' ? tt0 * 0.55 : k === 'b' ? tt0 * 1.35 : tt0);
        const id = newId() + i;
        patch[`gd/ev/${id}`] = { d, k, tt };
        H.seen[id] = now;
      }
      H.next = now + Math.max(330, 1350 - wave * 95) / f * Kit.rand(0.75, 1.25);
    }
    // 지난 것 지우기
    if (now >= H.clean) {
      H.clean = now + 3000;
      for (const id in ev) {
        if ((dead[id] || hit[id]) && H.seen[id] && now - H.seen[id] > ev[id].tt + 3000) {
          patch[`gd/ev/${id}`] = null; patch[`gd/dead/${id}`] = null; patch[`gd/hit/${id}`] = null; delete H.seen[id];
        }
      }
    }
    if (Object.keys(patch).length) ctx.update('', patch);
  }

  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-guard">
        <div class="hud gd-hud">
          <div class="hud-box hearts gd-hp"></div>
          <div class="hud-box">⏱ <b class="gd-time">0.0</b></div>
        </div>
        <div class="gd-mine"></div>
        <div class="gd-over" hidden></div>
      </div>`;
    const wrap = root.querySelector('.g-guard');
    const elHp = root.querySelector('.gd-hp');
    const elTime = root.querySelector('.gd-time');
    const elMine = root.querySelector('.gd-mine');
    const overEl = root.querySelector('.gd-over');
    const view = Kit.canvas(wrap);
    const c2 = view.ctx;
    let imgs = {};
    Kit.images(['sleep_bus', 'sleep_closeup', 'mouth_open', 'night_squint']).then((m) => { imgs = m; });
    const me = ctx.me.uid;

    let room = null, g = null, destroyed = false, over = false, t = 0, startLocal = 0, hurtT = 0, lastHp = null, mineSig = '';
    const local = {};      // id → { seen, taps, gone, fx }
    let own = [null, null, null, null];

    const geo = () => {
      const cx = view.w / 2, cy = view.h * 0.53;
      const far = Math.min(view.w, view.h * 0.86) / 2 - 26;
      return { cx, cy, far, r0: Math.min(64, view.w * 0.15) };
    };
    const posOf = (e, L, now) => {
      const { cx, cy, far, r0 } = geo();
      const p = Math.min(1, (now - L.seen) / e.tt);
      const dist = far - (far - r0) * p;
      const [dx, dy] = DV[e.d];
      return { x: cx + dx * dist, y: cy + dy * dist, p };
    };

    function update(r) {
      room = r; g = room.gd;
      if (!g) return;
      if (!startLocal) startLocal = Date.now();
      own = owners(room, ctx);
      const sig = own.join(',');
      if (sig !== mineSig) {
        mineSig = sig;
        const mine = DIRS.filter((_, i) => own[i] === me);
        elMine.innerHTML = mine.length === 4 ? '🛡 <b>전부 내 담당!</b> 사방을 막아라' : `🛡 내 담당: <b>${mine.join(' · ') || '없음'}</b>`;
      }
      elHp.textContent = '❤️'.repeat(Math.max(0, g.hp)) + '🖤'.repeat(Math.max(0, HP - g.hp));
      if (lastHp != null && g.hp < lastHp) { hurtT = 0.6; Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(120); }
      if (lastHp != null && g.hp > lastHp) { Sound.chomp(); Kit.pop(wrap, view.w / 2, view.h * 0.4, '🍪 다이제 냠! ❤️+1', { size: 24, color: '#ffd84d' }); }
      lastHp = g.hp;
      const now = Date.now();
      for (const id in (g.ev || {})) if (!local[id]) local[id] = { seen: now, taps: 0, gone: false };
      for (const id in (g.hit || {})) if (local[id] && !local[id].gone) { local[id].gone = 'hit'; }
      for (const id in (g.dead || {})) if (local[id] && !local[id].gone) { local[id].gone = 'dead'; }
      if (room.state === 'over') showOver();
    }

    function onDown(e) {
      if (e.target.closest('.quit') || e.target.closest('button')) return;
      if (!g || !room || room.state !== 'play') return;
      e.preventDefault();
      const p = Kit.pos(wrap, e), now = Date.now();
      let best = null, bd = 1e9, other = null;
      for (const id in (g.ev || {})) {
        const L = local[id], ev = g.ev[id];
        if (!L || L.gone) continue;
        const q = posOf(ev, L, now);
        if (q.p >= 1) continue;
        const dd = Math.hypot(q.x - p.x, q.y - p.y);
        if (dd > 48) continue;
        if (own[ev.d] !== me) { other = ev.d; continue; }
        if (dd < bd) { bd = dd; best = id; }
      }
      if (!best) {
        if (other != null) Kit.pop(wrap, p.x, p.y - 30, `🙅 ${esc(ctx.name(own[other], room))} 담당!`, { size: 18, color: '#fff' });
        return;
      }
      const ev = g.ev[best], L = local[best], kind = KINDS[ev.k];
      L.taps++;
      if (L.taps < kind.taps) { Sound.tap(L.taps); Kit.vibrate(10); Kit.pop(wrap, p.x, p.y - 26, `${kind.taps - L.taps}`, { size: 22, color: '#fff' }); return; }
      L.gone = 'dead';
      ctx.update('gd/dead', { [best]: me });
      if (ev.k === 'c') { Sound.bad(); Kit.pop(wrap, p.x, p.y - 30, '앗 다이제…', { size: 22, color: '#ffb3b3' }); }
      else { Sound.whack(); Kit.vibrate(15); Kit.burst(wrap, p.x, p.y, ['💥', '✨'], 6); }
    }
    wrap.addEventListener('pointerdown', onDown);
    // 테스트용: 내가 막아야 할 알람 위치 (화면 좌표)
    if (window.__TEST) window.__gd = () => {
      const out = [], now = Date.now(), r = wrap.getBoundingClientRect();
      for (const id in ((g && g.ev) || {})) {
        const L = local[id], ev = g.ev[id];
        if (!L || L.gone || own[ev.d] !== me || ev.k === 'c') continue;
        const q = posOf(ev, L, now); if (q.p < 1 && q.p > 0.15) out.push({ x: q.x + r.left, y: q.y + r.top });
      }
      return out;
    };

    function draw(now) {
      const w = view.w, h = view.h, { cx, cy, far, r0 } = geo();
      const bg = c2.createRadialGradient(cx, cy, 20, cx, cy, Math.max(w, h) * 0.7);
      bg.addColorStop(0, '#3a3270'); bg.addColorStop(1, '#14112e');
      c2.fillStyle = bg; c2.fillRect(0, 0, w, h);
      // 길 4개 (내 담당은 밝게)
      for (let i = 0; i < 4; i++) {
        const [dx, dy] = DV[i], mine = own[i] === me;
        c2.save();
        c2.translate(cx, cy); c2.rotate(Math.atan2(dy, dx));
        c2.fillStyle = mine ? 'rgba(255,216,77,.22)' : 'rgba(255,255,255,.06)';
        c2.fillRect(r0 * 0.7, -34, far + 30, 68);
        c2.strokeStyle = mine ? 'rgba(255,216,77,.7)' : 'rgba(255,255,255,.12)'; c2.lineWidth = 2;
        c2.setLineDash([8, 8]); c2.strokeRect(r0 * 0.7, -34, far + 30, 68); c2.setLineDash([]);
        c2.restore();
        // 담당 이름
        const nm = own[i] ? ctx.name(own[i], room) : '';
        c2.font = '700 12px sans-serif'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
        c2.fillStyle = mine ? '#ffd84d' : 'rgba(255,255,255,.45)';
        const lx = cx + dx * (far + 12) + (dy ? 46 : 0), ly = cy + dy * (far + 12) + (dx ? -44 : 0);
        c2.fillText(mine ? `${nm} (나)` : nm, Kit.clamp(lx, 50, w - 50), Kit.clamp(ly, 64, h - 12));
      }
      // 요셉
      const hurt = hurtT > 0, face = over ? 'mouth_open' : hurt ? 'night_squint' : (g && g.hp <= 2 ? 'sleep_closeup' : 'sleep_bus');
      const s = r0 * 2 * (1 + (hurt ? Math.sin(t * 50) * 0.04 : Math.sin(t * 2) * 0.02));
      c2.save(); c2.beginPath(); c2.arc(cx, cy, s / 2 + 4, 0, Math.PI * 2); c2.fillStyle = '#fff'; c2.fill(); c2.restore();
      Kit.drawFace(c2, imgs[face], cx, cy, s, 0);
      if (!hurt && !over) { c2.font = '800 18px sans-serif'; c2.fillStyle = 'rgba(255,255,255,.8)'; c2.fillText('Zzz', cx + s * 0.48, cy - s * 0.5 - Math.sin(t * 2) * 4); }
      // 알람들
      if (!g) return;
      c2.textAlign = 'center'; c2.textBaseline = 'middle';
      for (const id in (g.ev || {})) {
        const L = local[id], ev = g.ev[id];
        if (!L || L.gone) continue;
        const q = posOf(ev, L, now);
        if (q.p >= 1) continue;
        const k = KINDS[ev.k], mine = own[ev.d] === me;
        const size = ev.k === 'b' ? 44 : 36;
        c2.save(); c2.translate(q.x, q.y);
        if (ev.k !== 'c') c2.rotate(Math.sin(t * 30 + q.p * 10) * 0.18);
        if (mine) { c2.beginPath(); c2.arc(0, 0, size * 0.66, 0, Math.PI * 2); c2.fillStyle = ev.k === 'c' ? 'rgba(120,255,140,.25)' : 'rgba(255,92,92,.28)'; c2.fill(); }
        c2.font = `${size}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
        c2.globalAlpha = mine ? 1 : 0.55;
        c2.fillText(k.e, 0, 0);
        c2.restore();
        if (ev.k === 'b') {
          const left = k.taps - L.taps;
          for (let j = 0; j < left; j++) { c2.beginPath(); c2.arc(q.x - 12 + j * 12, q.y + 30, 4, 0, Math.PI * 2); c2.fillStyle = '#ffd84d'; c2.fill(); }
        }
      }
    }

    function showOver() {
      if (over) return;
      over = true;
      const sec = g.res || 0;
      let best = 0;
      try { best = +localStorage.getItem('yoseph_guard_best') || 0; if (sec > best) localStorage.setItem('yoseph_guard_best', sec); } catch (e) {}
      Sound.over();
      overEl.hidden = false;
      overEl.innerHTML = `<div class="mp-over">
        <img src="${Kit.face('mouth_open')}" alt="">
        <h2>요셉 기상!! ⏰</h2>
        <p class="mp-note"><b style="font-size:26px">${sec.toFixed(1)}초</b> 동안 지켰다!</p>
        <p class="mp-note">${sec > best ? '🎉 우리 팀 최고 기록!' : `이 폰 최고 기록: ${Math.max(best, sec).toFixed(1)}초`}</p>
        <ol>${ctx.active(room).map((p) => `<li class="${p.uid === me ? 'me' : ''}">🛡 ${esc(p.name)}</li>`).join('')}</ol>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = overEl.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    const stopLoop = Kit.loop((dt) => {
      t += dt; hurtT = Math.max(0, hurtT - dt);
      const now = Date.now();
      if (!over && startLocal) elTime.textContent = Math.max(0, (now - startLocal - 3600) / 1000).toFixed(1);
      draw(now);
    });
    // 시작 전 카운트다운 (방장이 3.6초 뒤부터 알람을 보냄)
    const cancelCd = Kit.countdown(wrap, () => {}, 'sleep_bus', '내 방향 알람만 탭!');

    return {
      update,
      destroy() { destroyed = true; stopLoop(); cancelCd(); view.destroy(); wrap.removeEventListener('pointerdown', onDown); }
    };
  }

  MultiGames.guard = {
    id: 'guard', title: '요셉 지키기', thumb: 'sleep_bus', min: 1, max: 4,
    desc: '잠든 요셉한테 오는 알람을 막아라! 방향마다 담당이 달라요', begin, create, hostTick
  };
})();

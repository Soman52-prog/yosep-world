// 요셉 폭탄 돌리기 (2~6명)
// room.bomb = { r(판 번호), phase:'live'|'boom', holder, from, passes, boomAt, boomT,
//               alive:{uid:true}, out:{uid:탈락순서}, loser, winner }
// 방장 폰이 시간을 재서 터뜨리고 다음 판을 시작한다. 폭탄 든 사람은 3번 탭하면 랜덤한 다른 사람에게 넘김.
(function () {
  const TAPS = 3;
  const FUSE = [7000, 16000];      // 한 판 폭탄 시간(랜덤)
  const BOOM_PAUSE = 2800;         // 터진 뒤 다음 판까지
  const FACES = ['smug_filter', 'squish_hands', 'lying_lips_1', 'river_cheer', 'mouth_open'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pickOther = (list, not) => { const c = list.filter((u) => u !== not); return c.length ? Kit.pick(c) : null; };
  let hostLock = 0;                // 방장 동작이 연달아 두 번 나가지 않게

  function begin(room, ctx) {
    const act = ctx.active(room).map((p) => p.uid);
    const alive = {}; act.forEach((u) => (alive[u] = true));
    hostLock = Date.now() + 800;
    return {
      bomb: {
        r: 1, phase: 'live', holder: Kit.pick(act), from: null, passes: 0,
        boomAt: Date.now() + 3000 + Kit.rand(FUSE[0], FUSE[1]), alive, out: null, loser: null, winner: null
      }
    };
  }

  function hostTick(room, ctx) {
    const b = room.bomb;
    if (!b || Date.now() < hostLock) return;
    const now = Date.now();
    const activeSet = new Set(ctx.active(room).map((p) => p.uid));
    const alive = Object.keys(b.alive || {});
    const aliveActive = alive.filter((u) => activeSet.has(u));
    const outCount = Object.keys(b.out || {}).length;

    // 나간 사람은 탈락 처리
    const left = alive.filter((u) => !activeSet.has(u));
    if (left.length) {
      const patch = {};
      left.forEach((u, i) => { patch[`bomb/alive/${u}`] = null; patch[`bomb/out/${u}`] = outCount + i + 1; });
      if (b.phase === 'live' && left.includes(b.holder)) patch['bomb/holder'] = Kit.pick(aliveActive) || null;
      if (aliveActive.length <= 1) { patch.state = 'over'; patch['bomb/winner'] = aliveActive[0] || null; }
      hostLock = now + 600;
      ctx.update('', patch);
      return;
    }

    if (b.phase === 'live' && now >= b.boomAt) {
      hostLock = now + 600;
      ctx.update('', {
        'bomb/phase': 'boom', 'bomb/loser': b.holder, 'bomb/boomT': now,
        [`bomb/alive/${b.holder}`]: null, [`bomb/out/${b.holder}`]: outCount + 1
      });
    } else if (b.phase === 'boom' && (now - (b.boomT || 0) >= BOOM_PAUSE || now < (b.boomT || 0))) {
      hostLock = now + 800;
      if (aliveActive.length <= 1) {
        ctx.update('', { state: 'over', 'bomb/winner': aliveActive[0] || null });
      } else {
        ctx.update('', {
          'bomb/r': (b.r || 1) + 1, 'bomb/phase': 'live', 'bomb/holder': Kit.pick(aliveActive), 'bomb/from': null,
          'bomb/boomAt': now + 1200 + Kit.rand(FUSE[0], FUSE[1]), 'bomb/loser': null
        });
      }
    }
  }

  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-bomb">
        <div class="bomb-top"><b class="bomb-round"></b><span class="bomb-alive"></span></div>
        <div class="bomb-ring"></div>
        <div class="bomb-obj"><img src="${Kit.face('smug_filter')}" alt=""><i class="fuse">✨</i></div>
        <div class="bomb-center"></div>
        <div class="bomb-tap" hidden><div class="bomb-tap-n"></div><div>빨리 탭!! 탭!! 탭!!</div></div>
      </div>`;
    const wrap = root.querySelector('.g-bomb');
    const ring = root.querySelector('.bomb-ring');
    const obj = root.querySelector('.bomb-obj');
    const objImg = obj.querySelector('img');
    const center = root.querySelector('.bomb-center');
    const tapBox = root.querySelector('.bomb-tap');
    const tapN = root.querySelector('.bomb-tap-n');
    const elRound = root.querySelector('.bomb-round');
    const elAlive = root.querySelector('.bomb-alive');
    Kit.images(FACES);

    let room = null, taps = 0, sentFor = null, seenR = 0, seenBoom = 0, roundLocalStart = Date.now();
    let destroyed = false, over = false, chips = {};
    const me = ctx.me.uid;

    function layout() {
      const b = room.bomb || {};
      const players = Object.keys(b.alive || {}).concat(Object.keys(b.out || {}));
      const uniq = [...new Set(players)].sort();
      const r = wrap.getBoundingClientRect();
      const cx = r.width / 2, cy = r.height * 0.46, rad = Math.min(r.width * 0.38, r.height * 0.3);
      const sig = uniq.join(',');
      if (ring.dataset.sig !== sig) {
        ring.dataset.sig = sig;
        ring.innerHTML = uniq.map((u) => `<div class="bomb-chip" data-u="${u}"></div>`).join('');
      }
      chips = {};
      uniq.forEach((u, i) => {
        const a = -Math.PI / 2 + (i / uniq.length) * Math.PI * 2;
        const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
        const el = ring.querySelector(`[data-u="${u}"]`);
        el.style.left = x + 'px'; el.style.top = y + 'px';
        const dead = !(b.alive || {})[u];
        el.className = 'bomb-chip' + (u === me ? ' me' : '') + (dead ? ' dead' : '') + (u === b.holder && b.phase === 'live' ? ' hold' : '');
        el.innerHTML = `${dead ? '💀' : u === b.holder && b.phase === 'live' ? '😱' : '🙂'} ${esc(ctx.name(u, room))}${u === me ? '<small>나</small>' : ''}`;
        chips[u] = { x, y };
      });
      return { cx, cy };
    }
    const near = (u, cx, cy) => { const c = chips[u]; return c ? { x: c.x + (cx - c.x) * 0.58, y: c.y + (cy - c.y) * 0.58 } : { x: cx, y: cy }; };

    function update(r) {
      room = r;
      const b = room.bomb;
      if (!b) return;
      const { cx, cy } = layout();
      const aliveN = Object.keys(b.alive || {}).length;
      elRound.textContent = `${b.r || 1}번째 폭탄`;
      elAlive.textContent = ` · 생존 ${aliveN}명`;

      if (room.state === 'over') { showOver(b); return; }

      if (b.r !== seenR) { seenR = b.r; roundLocalStart = Date.now(); taps = 0; sentFor = null; wrap.classList.remove('boomed'); }
      if (b.holder !== sentFor) { /* 새로 받은 폭탄 */ }

      if (b.phase === 'live') {
        const pos = near(b.holder, cx, cy);
        obj.style.left = pos.x + 'px'; obj.style.top = pos.y + 'px';
        obj.hidden = false;
        objImg.src = Kit.face('smug_filter');
        const mine = b.holder === me && (b.alive || {})[me];
        const iHaveIt = mine && sentFor !== b.holder + ':' + (b.passes || 0);
        tapBox.hidden = !iHaveIt;
        wrap.classList.toggle('danger', !!iHaveIt);
        if (iHaveIt) tapN.textContent = `${TAPS - taps}`;
        center.innerHTML = iHaveIt ? '' : (b.alive || {})[me]
          ? `<b>${esc(ctx.name(b.holder, room))}</b>한테 있어요`
          : `<b>구경 중</b><br><small>${esc(ctx.name(b.holder, room))}한테 있어요</small>`;
      } else if (b.phase === 'boom' && seenBoom !== b.r) {
        seenBoom = b.r;
        const pos = near(b.loser, cx, cy);
        obj.style.left = pos.x + 'px'; obj.style.top = pos.y + 'px';
        objImg.src = Kit.face('squish_hands');
        tapBox.hidden = true; wrap.classList.remove('danger');
        wrap.classList.add('boomed');
        Sound.boom(); Kit.shake(wrap, true);
        Kit.burst(wrap, pos.x, pos.y, ['💥', '🔥', '💨', '⭐'], 18);
        const isMe = b.loser === me;
        if (isMe) Kit.vibrate([200, 80, 300]);
        center.innerHTML = `<div class="bomb-boom">펑!! 💥</div><b>${esc(ctx.name(b.loser, room))}</b> 탈락${isMe ? '…ㅠㅠ' : '!'}`;
        setTimeout(() => { if (!destroyed && room.bomb.phase === 'boom') obj.hidden = true; }, 700);
      }
    }

    function showOver(b) {
      if (over) return;
      over = true;
      tapBox.hidden = true; obj.hidden = true; wrap.classList.remove('danger'); wrap.classList.add('over');
      const order = Object.entries(b.out || {}).sort((x, y) => y[1] - x[1]).map(([u]) => u);
      const ranks = (b.winner ? [b.winner] : []).concat(order);
      const win = b.winner === me;
      if (win) Sound.win(); else Sound.over();
      center.innerHTML = `<div class="mp-over">
        <img src="${Kit.face(win ? 'river_cheer' : 'lying_lips_1')}" alt="">
        <h2>${b.winner ? `👑 ${esc(ctx.name(b.winner, room))} 우승!` : '무승부!'}</h2>
        <ol>${ranks.map((u, i) => `<li class="${u === me ? 'me' : ''}">${i === 0 && b.winner ? '🥇' : i + 1 + '등'} ${esc(ctx.name(u, room))}</li>`).join('')}</ol>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = center.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    function onDown(e) {
      if (e.target.closest('.quit') || e.target.closest('button')) return;
      if (!room || room.state !== 'play') return;
      const b = room.bomb;
      if (!b || b.phase !== 'live' || b.holder !== me || !(b.alive || {})[me]) return;
      const key = b.holder + ':' + (b.passes || 0);
      if (sentFor === key) return;
      e.preventDefault();
      taps++;
      Sound.tap(taps); Kit.vibrate(12);
      obj.animate([{ transform: 'translate(-50%,-50%) scale(1.25)' }, { transform: 'translate(-50%,-50%) scale(1)' }], { duration: 120 });
      tapN.textContent = `${Math.max(0, TAPS - taps)}`;
      if (taps >= TAPS) {
        const alive = Object.keys(b.alive || {});
        const activeSet = new Set(ctx.active(room).map((p) => p.uid));
        const next = pickOther(alive.filter((u) => activeSet.has(u)), me) || pickOther(alive, me);
        if (!next) return;
        sentFor = key; taps = 0;
        tapBox.hidden = true; wrap.classList.remove('danger');
        Sound.pass();
        ctx.update('bomb', { holder: next, from: me, passes: (b.passes || 0) + 1 });
      }
    }
    wrap.addEventListener('pointerdown', onDown);

    // 터질 때를 알려주는 소리·화면 변화는 일부러 없음 (배경음악도 처음부터 끝까지 같은 빠르기)
    const stopLoop = () => {};
    const onResize = () => room && update(room);
    window.addEventListener('resize', onResize);

    return {
      update,
      destroy() { destroyed = true; stopLoop(); wrap.removeEventListener('pointerdown', onDown); window.removeEventListener('resize', onResize); }
    };
  }

  MultiGames.bomb = {
    id: 'bomb', title: '요셉 폭탄 돌리기', thumb: 'smug_filter', min: 2, max: 6,
    desc: '터지기 전에 3번 탭해서 넘겨라! 마지막 생존자 우승', begin, create, hostTick
  };
})();

// 요셉 찾기 대결 (경쟁, 2~6명) — 위에 나온 요셉 사진을 얼굴판에서 제일 먼저 찾아 누른 사람이 1점.
// 틀리게 누르면 그 라운드는 끝(못 누름). 10라운드, 점수 제일 많은 사람이 우승.
// room.sp = { r, phase:'go'|'win'|'none', grid:[얼굴], target:얼굴, rot:[각도], winner, scores:{uid:점수}, claim:{라운드:{uid:{t, ok}}} }
// 누가 먼저인지는 서버 시간(t)으로 판정 → 폰 시계가 달라도 공정. 방장 폰이 판정하고 다음 라운드를 만든다.
(function () {
  const ROUNDS = 10;
  const ROUND_MS = 12000;            // 이 시간 안에 아무도 못 찾으면 다음 라운드
  const POOL = ['baby_hanbok', 'cap_receipt', 'closeup_down_1', 'closeup_down_2', 'closeup_smile', 'cookie_fisheye', 'dandelion', 'filter_point',
    'filter_squish', 'filter_talk', 'flower_crown', 'germany_ipad_thumb', 'germany_smirk', 'hand_block', 'hand_stop', 'lying_lips_1', 'lying_lips_2',
    'mango_hoodie', 'mouth_open', 'night_squint', 'night_turf', 'overhead_look', 'river_cheer', 'running_scream', 'sideeye_disgust', 'sleep_bus',
    'sleep_closeup', 'smug_filter', 'squish_hands', 'store_smile', 'talking_hoodie', 'upside_grin'];
  // 비슷하게 생긴 짝 — 정답 옆에 일부러 같이 넣어서 헷갈리게
  const TWINS = [['closeup_down_1', 'closeup_down_2'], ['lying_lips_1', 'lying_lips_2'], ['germany_smirk', 'germany_ipad_thumb'], ['sleep_bus', 'sleep_closeup'], ['filter_talk', 'filter_squish'], ['cap_receipt', 'store_smile'], ['talking_hoodie', 'mango_hoodie']];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  function makeRound(r) {
    const n = r <= 3 ? 16 : r <= 7 ? 20 : 25;            // 4×4 → 4×5 → 5×5
    const target = Kit.pick(POOL);
    const twin = TWINS.find((t) => t.includes(target));
    let others = shuffle(POOL.filter((f) => f !== target));
    if (twin && r >= 2) { const tw = twin.find((f) => f !== target); others = [tw].concat(others.filter((f) => f !== tw)); }
    const grid = shuffle([target].concat(others.slice(0, n - 1)));
    // 5라운드부터 사진이 돌아가 있음
    const rot = grid.map(() => (r >= 5 ? Kit.pick([0, 0, 90, 180, 270]) : 0));
    return { phase: 'go', grid, target, rot, winner: null };
  }

  let H = { lock: 0, r: 0, at: 0 };

  function begin(room, ctx) {
    const scores = {};
    ctx.active(room).forEach((p) => (scores[p.uid] = 0));
    H = { lock: Date.now() + 3200, r: 1, at: Date.now() + 3200 };   // 카운트다운 동안은 판정 안 함
    return { sp: Object.assign({ r: 1, scores, claim: null }, makeRound(1)) };
  }

  function hostTick(room, ctx) {
    const s = room.sp;
    if (!s) return;
    const now = Date.now();
    if (now < H.lock) return;
    if (H.r !== s.r) { H.r = s.r; H.at = now; }
    const act = ctx.active(room).map((p) => p.uid);
    if (s.phase === 'go') {
      const cl = ((s.claim || {})[s.r]) || {};
      const oks = Object.entries(cl).filter(([u, c]) => c && c.ok && typeof c.t === 'number');
      if (oks.length) {
        oks.sort((a, b) => a[1].t - b[1].t || (a[0] < b[0] ? -1 : 1));
        const w = oks[0][0];
        H.lock = now + 600; H.at = now;
        ctx.update('sp', { phase: 'win', winner: w, [`scores/${w}`]: ((s.scores || {})[w] || 0) + 1 });
        return;
      }
      const outAll = act.length && act.every((u) => cl[u] && cl[u].ok === false);
      if (outAll || now - H.at > ROUND_MS) {
        H.lock = now + 600; H.at = now;
        ctx.update('sp', { phase: 'none', winner: null });
      }
    } else if (now - H.at > 1900) {
      H.lock = now + 900;
      if (s.r >= ROUNDS) { ctx.update('', { state: 'over' }); return; }
      ctx.update('sp', Object.assign({ r: s.r + 1 }, makeRound(s.r + 1)));
    }
  }

  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-spot">
        <div class="sp-top"><div class="sp-round"></div><div class="sp-board"></div></div>
        <div class="sp-target"><span>이 요셉을 찾아라!</span><img alt=""></div>
        <div class="sp-grid"></div>
        <div class="sp-msg"></div>
        <div class="sp-over" hidden></div>
      </div>`;
    const wrap = root.querySelector('.g-spot');
    const elRound = root.querySelector('.sp-round'), board = root.querySelector('.sp-board');
    const tImg = root.querySelector('.sp-target img'), tBox = root.querySelector('.sp-target');
    const grid = root.querySelector('.sp-grid'), msg = root.querySelector('.sp-msg'), overEl = root.querySelector('.sp-over');
    Kit.images(POOL);
    const me = ctx.me.uid;
    let ready = false;
    wrap.classList.add('wait');
    const cancelCd = Kit.countdown(wrap, () => { ready = true; wrap.classList.remove('wait'); }, 'overhead_look', '같은 요셉을 먼저 찾아라!');
    let room = null, s = null, shownR = 0, shownPhase = '', locked = false, over = false, sentR = 0;

    function standings() {
      const sc = s.scores || {};
      const act = ctx.active(room);
      const ids = [...new Set(Object.keys(sc).concat(act.map((p) => p.uid)))];
      return ids.map((u) => ({ u, n: sc[u] || 0, name: ctx.name(u, room) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
    }
    function drawBoard() {
      board.innerHTML = standings().map((x) => `<span class="${x.u === me ? 'me' : ''}${s.winner === x.u && s.phase === 'win' ? ' got' : ''}">${esc(x.name)} <b>${x.n}</b></span>`).join('');
    }

    function update(r) {
      room = r; s = room.sp;
      if (!s) return;
      if (room.state === 'over') { showOver(); return; }
      elRound.textContent = `${s.r} / ${ROUNDS} 라운드`;
      drawBoard();
      if (s.r !== shownR) {
        shownR = s.r; shownPhase = ''; locked = false;
        tImg.src = Kit.face(s.target);
        grid.className = 'sp-grid n' + s.grid.length;
        grid.innerHTML = s.grid.map((f, i) => `<button class="sp-cell" data-i="${i}"><img src="${Kit.face(f)}" style="transform:rotate(${(s.rot || [])[i] || 0}deg)" alt=""></button>`).join('');
        msg.textContent = s.r >= 5 && s.r === 5 ? '이제부터 사진이 돌아가 있어요! 🌀' : '';
        tBox.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 250, easing: 'ease-out' });
        wrap.classList.remove('locked');
        Sound.pop();
      }
      if (s.phase !== shownPhase) {
        shownPhase = s.phase;
        const ans = grid.querySelector(`[data-i="${s.grid.indexOf(s.target)}"]`);
        if (s.phase === 'win') {
          if (ans) ans.classList.add('answer');
          const mine = s.winner === me;
          msg.innerHTML = mine ? '🎉 <b>내가 찾았다!</b> +1' : `⚡ <b>${esc(ctx.name(s.winner, room))}</b>이(가) 먼저 찾았어요`;
          if (mine) { Sound.win(); Kit.vibrate(40); Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.5, ['⭐', '✨', '🎉'], 12); }
          else Sound.miss();
        } else if (s.phase === 'none') {
          if (ans) ans.classList.add('answer');
          msg.textContent = '아무도 못 찾았어요! 정답은 여기 👀';
          Sound.miss();
        }
      }
    }

    function onDown(e) {
      const b = e.target.closest('.sp-cell');
      if (!b || !ready || !s || s.phase !== 'go' || locked || sentR === s.r || room.state !== 'play') return;
      e.preventDefault();
      const i = +b.dataset.i, ok = s.grid[i] === s.target;
      sentR = s.r;
      ctx.update(`sp/claim/${s.r}/${me}`, { t: { '.sv': 'timestamp' }, ok });
      if (ok) { b.classList.add('mine'); Sound.good(); Kit.vibrate(20); msg.textContent = '찾았다!! 판정 중…'; }
      else {
        locked = true; b.classList.add('wrong'); wrap.classList.add('locked');
        Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(120);
        msg.textContent = '❌ 땡! 이번 라운드는 구경…';
      }
    }
    wrap.addEventListener('pointerdown', onDown);

    function showOver() {
      if (over) return;
      over = true;
      const st = standings();
      const top = st.length ? st[0].n : 0;
      const winners = st.filter((x) => x.n === top && top > 0);
      const iWin = winners.some((x) => x.u === me);
      if (iWin) Sound.win(); else Sound.over();
      let rank = 0, prev = null;
      overEl.hidden = false;
      overEl.innerHTML = `<div class="mp-over">
        <img src="${Kit.face(iWin ? 'river_cheer' : 'sideeye_disgust')}" alt="">
        <h2>${winners.length === 1 ? `👑 ${esc(winners[0].name)} 우승!` : winners.length ? '🤝 공동 우승!' : '무승부!'}</h2>
        <ol>${st.map((x, i) => { if (x.n !== prev) { rank = i + 1; prev = x.n; } return `<li class="${x.u === me ? 'me' : ''}">${rank === 1 && top > 0 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank + '등'} ${esc(x.name)} — ${x.n}점</li>`; }).join('')}</ol>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = overEl.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    return {
      update,
      destroy() { cancelCd(); wrap.removeEventListener('pointerdown', onDown); }
    };
  }

  MultiGames.spot = {
    id: 'spot', title: '요셉 찾기 대결', thumb: 'overhead_look', min: 2, max: 6,
    desc: '같은 요셉을 제일 먼저 찾아라! 10라운드 점수 대결', begin, create, hostTick
  };
})();

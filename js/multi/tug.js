// 요셉 줄다리기 (2~8명, 두 팀)
// room.tug = { teams:{uid:0|1}, taps:{uid:횟수}, result:{winner:0|1|-1} }
// 각자 탭 수를 0.12초마다 올리고, 모두가 같은 계산으로 줄 위치를 그린다.
// 팀 인원이 달라도 공평하게 '팀 평균 탭 수' 차이로 계산. 방장 폰이 승패를 판정.
(function () {
  const LEAD = 24;            // 평균 이만큼 앞서면 즉시 승리
  const TIME = 15;            // 제한 시간(초)
  const COUNT = 3;            // 시작 카운트다운(초)
  const TEAM = [{ name: '빨강팀', ic: '🔴', c: '#ff5c5c' }, { name: '파랑팀', ic: '🔵', c: '#3f8fff' }];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let hostStart = 0;          // 방장 폰 기준 시작 시각

  function begin(room, ctx) {
    const teams = {};
    ctx.active(room).forEach((p, i) => (teams[p.uid] = i % 2));
    hostStart = Date.now() + COUNT * 1000 + 200;
    return { tug: { teams, taps: null, result: null } };
  }

  // 팀별 평균 탭 수와 줄 위치(-1 빨강 끝 ~ +1 파랑 끝)
  function calc(room, ctx) {
    const t = room.tug || {};
    const teams = t.teams || {}, taps = t.taps || {};
    const activeSet = new Set(ctx.active(room).map((p) => p.uid));
    const sum = [0, 0], n = [0, 0];
    for (const [u, team] of Object.entries(teams)) {
      if (!activeSet.has(u) && !taps[u]) continue;
      sum[team] += taps[u] || 0; n[team]++;
    }
    const avg = [n[0] ? sum[0] / n[0] : 0, n[1] ? sum[1] / n[1] : 0];
    const diff = avg[1] - avg[0];
    return { avg, n, diff, pos: Math.max(-1, Math.min(1, diff / LEAD)) };
  }

  function hostTick(room, ctx) {
    const t = room.tug;
    if (!t || t.result) return;
    if (!hostStart) hostStart = Date.now();          // 방장이 중간에 바뀐 경우
    const c = calc(room, ctx);
    const el = (Date.now() - hostStart) / 1000;
    let winner = null;
    if (Math.abs(c.diff) >= LEAD) winner = c.diff > 0 ? 1 : 0;
    else if (c.n[0] === 0 || c.n[1] === 0) winner = c.n[0] ? 0 : 1;      // 한 팀이 다 나감
    else if (el >= TIME) winner = Math.abs(c.diff) < 0.5 ? -1 : c.diff > 0 ? 1 : 0;
    if (winner !== null) {
      ctx.update('', { state: 'over', 'tug/result': { winner, diff: Math.round(c.diff) } });
      hostStart = 0;
    }
  }

  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-tug">
        <div class="tug-top"><span class="tug-time">${TIME}</span></div>
        <div class="tug-team tug-l"></div>
        <div class="tug-team tug-r"></div>
        <div class="tug-field">
          <div class="tug-goal tug-goal-l"></div><div class="tug-goal tug-goal-r"></div>
          <div class="tug-mid"></div>
          <div class="tug-rope"><div class="tug-knot"><img src="${Kit.face('mouth_open')}" alt=""></div></div>
        </div>
        <div class="tug-score"><span class="ts0">0</span><span class="tug-vs">vs</span><span class="ts1">0</span></div>
        <div class="tug-me"></div>
        <div class="tug-center"></div>
      </div>`;
    const wrap = root.querySelector('.g-tug');
    const rope = root.querySelector('.tug-rope');
    const knotImg = root.querySelector('.tug-knot img');
    const elTime = root.querySelector('.tug-time');
    const elL = root.querySelector('.tug-l'), elR = root.querySelector('.tug-r');
    const elS = [root.querySelector('.ts0'), root.querySelector('.ts1')];
    const elMe = root.querySelector('.tug-me');
    const center = root.querySelector('.tug-center');
    Kit.images(['mouth_open', 'squish_hands', 'sideeye_disgust', 'river_cheer', 'lying_lips_1']);

    const me = ctx.me.uid;
    let room = null, myTaps = 0, sent = 0, playing = false, startLocal = 0, over = false, destroyed = false, shownPos = 0, lastFace = '';
    let myTeam = null;

    const cancelCd = Kit.countdown(wrap, () => { if (!destroyed && !over) { playing = true; startLocal = Date.now(); } }, 'mouth_open', '탭해서 당겨!');

    function update(r) {
      room = r;
      const t = room.tug || {};
      const teams = t.teams || {};
      myTeam = teams[me] === undefined ? null : teams[me];
      const members = [[], []];
      Object.entries(teams).forEach(([u, team]) => members[team].push(u));
      const li = (arr) => arr.map((u) => `<div class="${u === me ? 'me' : ''}">${esc(ctx.name(u, room))}</div>`).join('');
      elL.innerHTML = `<b>${TEAM[0].ic} ${TEAM[0].name}</b>${li(members[0])}`;
      elR.innerHTML = `<b>${TEAM[1].ic} ${TEAM[1].name}</b>${li(members[1])}`;
      elMe.innerHTML = myTeam === null ? '👀 구경 중 — 다음 판부터 같이 해요' : `너는 <b style="color:${TEAM[myTeam].c}">${TEAM[myTeam].ic} ${TEAM[myTeam].name}</b> · 마구 탭해서 당겨!`;
      wrap.dataset.team = myTeam === null ? '' : myTeam;
      if (room.state === 'over' && t.result) showOver(t.result, members);
    }

    function showOver(res, members) {
      if (over) return;
      over = true; playing = false;
      flush();
      const w = res.winner;
      const mine = myTeam !== null && w === myTeam;
      if (w === -1) Sound.over(); else if (mine) Sound.win(); else Sound.over();
      shownPos = w === 1 ? 1 : w === 0 ? -1 : 0;
      center.innerHTML = `<div class="mp-over">
        <img src="${Kit.face(w === -1 ? 'sideeye_disgust' : mine ? 'river_cheer' : 'lying_lips_1')}" alt="">
        <h2>${w === -1 ? '무승부!' : `${TEAM[w].ic} ${TEAM[w].name} 승리!`}</h2>
        ${myTeam !== null && w !== -1 ? `<p class="tug-res ${mine ? 'win' : 'lose'}">${mine ? '🎉 우리 팀이 이겼다!' : '😭 우리 팀이 졌다…'}</p>` : ''}
        ${w !== -1 ? `<p>${members[w].map((u) => esc(ctx.name(u, room))).join(', ')}</p>` : ''}
        <p class="mp-note">내 탭: <b>${myTaps}번</b></p>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = center.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    function flush() {
      if (myTeam === null || myTaps === sent) return;
      sent = myTaps;
      ctx.update('tug/taps', { [me]: myTaps });
    }
    const flusher = setInterval(flush, 120);

    function onDown(e) {
      if (e.target.closest('.quit') || e.target.closest('button')) return;
      e.preventDefault();
      if (!playing || over || myTeam === null) return;
      myTaps++;
      Sound.pull(myTeam); Kit.vibrate(6);
      rope.animate([{ marginLeft: (myTeam ? 6 : -6) + 'px' }, { marginLeft: '0px' }], { duration: 90 });
    }
    function onKey(e) { if (e.code === 'Space' && !e.repeat) onDown({ target: wrap, preventDefault() { e.preventDefault(); } }); }
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    const stopLoop = Kit.loop((dt) => {
      if (!room) return;
      const c = calc(room, ctx);
      // 내 탭은 바로 반영해서 손맛 살리기
      let target = over ? shownPos : c.pos;
      if (!over && myTeam !== null && myTaps > sent) {
        const n = Math.max(1, c.n[myTeam]);
        target = Math.max(-1, Math.min(1, (c.diff + (myTeam ? 1 : -1) * (myTaps - sent) / n) / LEAD));
      }
      shownPos += (target - shownPos) * Math.min(1, dt * 10);
      const fw = wrap.querySelector('.tug-field').clientWidth;
      rope.style.transform = `translateX(${shownPos * fw * 0.36}px)`;
      const face = Math.abs(shownPos) > 0.7 ? 'squish_hands' : Math.abs(shownPos) > 0.35 ? 'sideeye_disgust' : 'mouth_open';
      if (face !== lastFace) { lastFace = face; knotImg.src = Kit.face(face); }
      elS[0].textContent = Math.round(c.avg[0]); elS[1].textContent = Math.round(c.avg[1]);
      if (playing && !over) elTime.textContent = Math.max(0, Math.ceil(TIME - (Date.now() - startLocal) / 1000));
    });

    return {
      update,
      destroy() { destroyed = true; cancelCd(); stopLoop(); clearInterval(flusher); wrap.removeEventListener('pointerdown', onDown); window.removeEventListener('keydown', onKey); }
    };
  }

  MultiGames.tug = {
    id: 'tug', title: '요셉 줄다리기', thumb: 'mouth_open', min: 2, max: 8,
    desc: '두 팀으로 나눠 연타! 요셉을 우리 쪽으로 끌어와라', begin, create, hostTick
  };
})();

// 멀티 대기실 + 게임 화면 전환.
// 게임 모듈(MultiGames[id])은 이런 모양:
//   { id, title, thumb, min, max, desc,
//     begin(room, ctx)    → 방장이 '시작'을 누르면 호출. 방 데이터에 넣을 PATCH 객체 반환
//     create(root, ctx)   → 게임 화면. { update(room), destroy() } 반환
//     hostTick(room, ctx) → 방장 폰에서만 0.12초마다 호출 (폭탄 터뜨리기, 승패 판정 등) }
(function () {
  window.MultiGames = window.MultiGames || {};
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  function open(root, opt) {
    const { code, me, onExit } = opt;
    const G = MultiGames[opt.game];
    root.innerHTML = `<div class="mp"><div class="mp-lobby"></div><div class="mp-game"></div></div>`;
    const elLobby = root.querySelector('.mp-lobby');
    const elGame = root.querySelector('.mp-game');
    let view = null, viewRound = -1, destroyed = false, lastRoom = null, gone = false, overRound = -1;

    const net = Net.open(code, me, onRoom);
    const ctx = {
      me, code,
      net,
      isHost: (room) => net.isHost(room || lastRoom),
      active: (room) => net.active(room || lastRoom),
      update: net.update,
      set: net.set,
      name: (uid, room) => { const p = ((room || lastRoom || {}).players || {})[uid]; return p ? p.name : '???'; },
      backToLobby: () => net.update('', { state: 'lobby' })
    };

    let lobbySig = '';
    function renderLobby(room) {
      const act = net.active(room);
      const host = net.isHost(room);
      const enough = act.length >= G.min;
      // 바뀐 게 없으면 다시 그리지 않음 (버튼 누르는 중에 사라지지 않게)
      const sig = JSON.stringify([act.map((p) => p.uid + p.name), host, enough]);
      if (sig === lobbySig) return;
      lobbySig = sig;
      const link = `${location.origin}${location.pathname}?room=${code}`;
      elLobby.innerHTML = `
        <img class="mp-thumb" src="${Kit.face(G.thumb)}" alt="">
        <h2>${esc(G.title)}</h2>
        <div class="mp-code-label">방 코드</div>
        <div class="mp-code">${code}</div>
        <button class="btn-sub mp-copy">🔗 초대 링크 복사</button>
        <div class="mp-players">
          <div class="mp-ptitle">들어온 사람 ${act.length}/${G.max}</div>
          ${act.map((p, i) => `<div class="mp-p${p.uid === me.uid ? ' me' : ''}">${i === 0 ? '👑' : '🙂'} ${esc(p.name)}${p.uid === me.uid ? ' <small>(나)</small>' : ''}</div>`).join('')}
        </div>
        ${host
          ? `<button class="btn-big mp-start" ${enough ? '' : 'disabled'}>시작!</button>
             <p class="mp-note">${enough ? '다 모이면 시작을 눌러줘!' : `${G.min}명 이상 모여야 시작할 수 있어요`}</p>`
          : `<p class="mp-note">👑 방장이 시작하길 기다리는 중…</p>`}`;
      elLobby.querySelector('.mp-copy').onclick = async (e) => {
        try { await navigator.clipboard.writeText(link); e.target.textContent = '✅ 복사됐어요!'; }
        catch (err) { prompt('이 링크를 복사해서 보내줘', link); }
      };
      const st = elLobby.querySelector('.mp-start');
      if (st) st.onclick = () => {
        if (net.active(lastRoom).length < G.min) return;
        st.disabled = true;
        const patch = G.begin(lastRoom, ctx);
        net.update('', Object.assign({ state: 'play', round: (lastRoom.round || 0) + 1 }, patch));
      };
    }

    function onRoom(room) {
      if (destroyed) return;
      if (!room || !room.game) {
        if (!gone) { gone = true; elLobby.innerHTML = '<h2>방이 없어졌어요 😢</h2><p class="mp-note">메뉴로 돌아가서 새로 만들어줘</p>'; elLobby.hidden = false; elGame.hidden = true; }
        return;
      }
      lastRoom = room;
      const inGame = room.state === 'play' || room.state === 'over';
      // 한 판 끝 → 요셉 모험 미션('같이 하기 1판') 반영
      if (room.state === 'over' && overRound !== room.round) { overRound = room.round; if (window.Adv) Adv.onMulti(opt.game); }
      Sound.music(inGame ? opt.game : 'lobby');
      if (inGame) {
        if (!view || viewRound !== room.round) {
          view && view.destroy();
          elGame.innerHTML = '';
          view = G.create(elGame, ctx);
          viewRound = room.round;
        }
        elLobby.hidden = true; elGame.hidden = false;
        view.update(room);
      } else {
        if (view) { view.destroy(); view = null; elGame.innerHTML = ''; lobbySig = ''; }
        elLobby.hidden = false; elGame.hidden = true;
        renderLobby(room);
      }
    }

    const tick = setInterval(() => {
      if (lastRoom && G.hostTick && net.isHost(lastRoom) && lastRoom.state === 'play') {
        try { G.hostTick(lastRoom, ctx); } catch (e) { console.error(e); }
      }
      // 사람이 나가도 대기실 인원 표시가 갱신되도록
      if (lastRoom && lastRoom.state === 'lobby' && !elLobby.hidden) renderLobby(lastRoom);
    }, 120);

    return function destroy() {
      destroyed = true;
      clearInterval(tick);
      view && view.destroy();
      net.leave();
      onExit && onExit();
    };
  }

  window.Lobby = { open };
})();

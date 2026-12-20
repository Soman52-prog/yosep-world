// 메뉴, 화면 전환, 닉네임, 랭킹 화면, 결과 화면
(function () {
  const $ = (s) => document.querySelector(s);
  const ORDER = ['wake', 'whack', 'feed', 'run', 'penalty', 'react', 'mission', 'flappy', 'memory', 'dodge', 'stairs', 'hoop'].filter((id) => window.Games && Games[id]);
  const LB = Leaderboard;
  let nick = '';
  let current = null;      // { id, destroy }
  let rankTab = 'overall';
  let rankHard = false;   // 랭킹 화면: 보통 / 하드
  let lastGameTab = null;
  // 닉네임 저장 키. v2: 2026-11-14 모두 처음부터 (예전 닉네임은 지움)
  const NICK_KEY = 'yoseph_nick2';
  try { localStorage.removeItem('yoseph_nick'); nick = LB.cleanName(localStorage.getItem(NICK_KEY) || ''); } catch (e) {}

  // 하드모드 기록은 '게임id_h' 칸에 따로 저장
  const baseOf = (id) => String(id).replace(/_h$/, '');
  const isHardId = (id) => /_h$/.test(id);
  // 점수 표시: 게임에 show()가 있으면 그걸로 (미션 러시는 ms → 초)
  const disp = (id, v) => { const g = Games[baseOf(id)]; return g.show ? g.show(v) : { n: v, u: g.unit }; };
  const fmt = (id, v) => { const d = disp(id, v); return d.n + d.u; };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- 화면 전환 ----------
  function showScreen(name) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === 'screen-' + name));
    $('#tabbar').classList.toggle('hidden', name === 'game');
    document.querySelectorAll('#tabbar button').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    if (name === 'menu') renderMenu();
    if (name === 'rank') renderRank();
    if (name === 'adv' && window.Adv) Adv.show();
    else if (window.Adv && Adv.close) Adv.close();
  }

  // ---------- 메뉴 ----------
  const NEW = new Set(['stairs', 'hoop', 'spot']);    // 새로 나온 게임에 NEW 표시
  const MULTI = ['spot', 'defuse', 'guard', 'raid', 'bomb', 'tug'].filter((id) => window.MultiGames && MultiGames[id]);
  let mode = 'solo';
  try { mode = localStorage.getItem('yoseph_mode') === 'multi' ? 'multi' : 'solo'; } catch (e) {}

  function setMode(m) {
    mode = m;
    try { localStorage.setItem('yoseph_mode', m); } catch (e) {}
    document.querySelectorAll('#mode-tabs button').forEach((b) => b.classList.toggle('active', b.dataset.mode === m));
    $('#game-list').hidden = m !== 'solo';
    $('#multi-list').hidden = m !== 'multi';
  }
  $('#mode-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && b.dataset.mode !== mode) { Sound.unlock(); Sound.pop(); setMode(b.dataset.mode); $('#screen-menu').scrollTo({ top: 0 }); }
  });

  function renderMenu() {
    $('#nick-label').textContent = nick || '닉네임';
    $('#cnt-solo').textContent = ORDER.length;
    $('#cnt-multi').textContent = MULTI.length;
    const list = $('#game-list');
    if (!list.children.length) {
      list.innerHTML = ORDER.map((id, i) => {
        const g = Games[id];
        return `<button class="card grow c${i % 6}" data-game="${id}">
          <img class="gr-face" src="${Kit.face(g.thumb)}" alt="">
          <span class="gr-main"><b>${esc(g.title.replace('요셉 ', ''))}${NEW.has(id) ? ' <i class="new">NEW</i>' : ''}</b>
            <span class="gr-desc">${esc(g.desc)}</span>
            <span class="gr-top">👑 <em data-top="${id}">-</em></span></span>
          <span class="gr-my"><small>내 기록</small><em data-my="${id}">-</em></span>
        </button>`;
      }).join('');
    }
    renderHub();
    renderMulti();
    setMode(mode);
    ORDER.forEach((id) => {
      const my = LB.localBest(id, nick);
      list.querySelector(`[data-my="${id}"]`).textContent = my ? fmt(id, my) : '-';
      LB.getTop(id, 1).then((t) => {
        const el = list.querySelector(`[data-top="${id}"]`);
        if (el) el.textContent = t[0] ? `${t[0].name} ${fmt(id, t[0].score)}` : '아직 없음';
      }).catch(() => {});
    });
  }

  // ---------- 홈: 오늘 할 일 ----------
  function renderHub() {
    const box = $('#home-hub');
    const sm = window.Adv && Adv.summary ? Adv.summary() : null;
    if (!box) return;
    if (!sm) { box.innerHTML = ''; box.hidden = true; return; }
    box.hidden = false;
    const ms = sm.missions.map((m) => {
      const act = m.cl ? '<span class="hb-ok">✓</span>' : m.done ? `<button class="hb-claim" data-claim="${m.i}">받기</button>` : `<span class="hb-p">${m.p}/${m.n}</span>`;
      const go = !m.done && (m.g ? `data-hgo="${m.g}"` : m.k === 'multi' ? 'data-hmode="multi"' : '');
      return `<div class="hb-m${m.cl ? ' got' : ''}${m.done && !m.cl ? ' ready' : ''}" ${go || ''}><span class="hb-t">${esc(m.txt)}</span><span class="hb-bar"><i style="width:${(m.p / m.n) * 100}%"></i></span>${act}</div>`;
    }).join('');
    box.innerHTML = `<div class="hub-head"><b>오늘 할 일</b><span>🎮 보상 받은 판 <b>${sm.plays}/${sm.limit}</b></span></div>
      ${ms}
      <button class="hub-adv" data-hadv="1"><span class="ha-ic">⚔️</span><span class="ha-main"><b>모험 스테이지 ${sm.stage}</b><small>${esc(sm.zone)}${sm.farm ? ' · 반복 사냥 중' : ' · 요셉이 싸우는 중'}</small></span>
        <span class="ha-tags">${sm.claim ? `<i class="dot">받을 보상 ${sm.claim}</i>` : ''}${sm.tickets ? `<i>🎟 ${sm.tickets}</i>` : ''}</span><span class="gr-go">›</span></button>`;
  }
  setInterval(() => { if ($('#screen-menu').classList.contains('active') && document.visibilityState === 'visible') renderHub(); }, 3000);
  $('#home-hub').addEventListener('click', (e) => {
    const c = e.target.closest('[data-claim]');
    if (c) {
      const r = Adv.claimDay(+c.dataset.claim);
      if (r) { Sound.gold(); Kit.vibrate(20); const b = c.getBoundingClientRect(), a = $('#app').getBoundingClientRect(); Kit.pop($('#app'), b.left - a.left, b.top - a.top, r, { size: 20, color: '#ffd84d' }); renderHub(); }
      return;
    }
    const g = e.target.closest('[data-hgo]');
    if (g && Games[g.dataset.hgo]) { Sound.unlock(); Sound.pop(); play(g.dataset.hgo); return; }
    const mm = e.target.closest('[data-hmode]');
    if (mm) { Sound.pop(); setMode(mm.dataset.hmode); $('#mode-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (e.target.closest('[data-hadv]')) { Sound.pop(); showScreen('adv'); }
  });

  // ---------- 멀티 목록 ----------
  function renderMulti() {
    const box = $('#multi-list');
    if (box.children.length) return;
    box.innerHTML = MULTI.map((id, i) => {
      const g = MultiGames[id];
      return `<button class="card grow multi c${(i + 3) % 6}" data-multi="${id}">
        <img class="gr-face" src="${Kit.face(g.thumb)}" alt="">
        <span class="gr-main"><b>${esc(g.title.replace('요셉 ', ''))}${NEW.has(id) ? ' <i class="new">NEW</i>' : ''}</b>
          <span class="gr-desc">${esc(g.desc)}</span></span>
        <span class="gr-my"><small>인원</small><em>${g.min}~${g.max}명</em></span>
      </button>`;
    }).join('') + `<button class="card grow multi join-any" data-multi="">
        <span class="gr-face code-ic">🔢</span>
        <span class="gr-main"><b>코드로 들어가기</b><span class="gr-desc">친구가 알려준 4자리 방 코드 입력</span></span>
        <span class="gr-go">›</span>
      </button>
      <p class="multi-note">한 명이 방을 만들고, 방 코드나 초대 링크로 모여요</p>`;
    box.addEventListener('click', (e) => {
      const c = e.target.closest('[data-multi]');
      if (c) { Sound.unlock(); Sound.pop(); openMulti(c.dataset.multi); }
    });
  }

  // ---------- 랭킹 ----------
  function renderRank() {
    const isGame = rankTab !== 'overall' && rankTab !== 'adv';
    const tabsEl = $('#rank-tabs');
    const seg = [['overall', '🏆 종합'], ['adv', '⚔️ 모험'], [isGame ? rankTab : (lastGameTab || ORDER[0]), '🎮 게임별']];
    tabsEl.innerHTML = `<div class="rk-seg">${seg.map(([id, t], i) => `<button data-rt="${id}" class="${(i === 2 ? isGame : id === rankTab) ? 'active' : ''}">${t}</button>`).join('')}</div>` +
      (isGame ? `<div class="rk-games">${ORDER.map((id) => `<button data-rt="${id}" class="${id === rankTab ? 'active' : ''}"><img src="${Kit.face(Games[id].thumb)}" alt=""><span>${esc(Games[id].short)}</span></button>`).join('')}</div>` : '');
    if (isGame) lastGameTab = rankTab;
    const act = tabsEl.querySelector('.rk-games .active');
    if (act) { const box = act.parentNode; box.scrollLeft = act.offsetLeft - box.clientWidth / 2 + act.offsetWidth / 2; }
    $('#rank-mode').textContent = LB.mode() === 'online' ? '🌐 온라인 랭킹 (친구들 기록이 같이 보여요)' : '📱 이 폰에만 저장되는 랭킹';
    const body = $('#rank-body');
    body.innerHTML = '<p class="empty">불러오는 중…</p>';
    // 게임 탭이면 보통 / 🔥하드 전환 버튼
    let sw = $('#rank-sw');
    if (!sw) { sw = document.createElement('div'); sw.id = 'rank-sw'; sw.className = 'rank-mode-sw'; body.parentNode.insertBefore(sw, body); }
    sw.hidden = rankTab === 'overall' || rankTab === 'adv';
    sw.innerHTML = `<button data-rh="0" class="${rankHard ? '' : 'active'}">보통</button><button data-rh="1" class="${rankHard ? 'active' : ''}">🔥 하드</button>`;
    const isMe = (n) => !!nick && LB.cleanName(n).toLowerCase() === nick.toLowerCase();
    const row = (i, name, val) => `<div class="row${isMe(name) ? ' me' : ''}"><div class="m"><span class="no">${i + 1}</span></div><div class="n">${esc(name)}${isMe(name) ? ' <small>나</small>' : ''}</div><div class="s">${val}</div></div>`;
    function draw(list, valOf, note, tab) {
      if (rankTab !== tab) return;
      if (!list.length) { body.innerHTML = '<p class="empty">아직 기록이 없어요. 첫 기록의 주인공이 되어보세요!</p>'; return; }
      const pod = (i, cls) => {
        const e = list[i];
        if (!e) return `<div class="pod ${cls} empty"><div class="pb"></div></div>`;
        return `<div class="pod ${cls}${isMe(e.name) ? ' me' : ''}"><div class="pm">${['🥇', '🥈', '🥉'][i]}</div><div class="pn">${esc(e.name)}</div><div class="ps">${valOf(e)}</div><div class="pb">${i + 1}</div></div>`;
      };
      let html = `<p class="rank-note">${note}</p><div class="podium">${pod(1, 'p2')}${pod(0, 'p1')}${pod(2, 'p3')}</div>`;
      html += list.slice(3, 10).map((e, k) => row(k + 3, e.name, valOf(e))).join('');
      const mi = list.findIndex((e) => isMe(e.name));
      if (mi >= 10) html += `<div class="row-gap">⋯</div>${row(mi, list[mi].name, valOf(list[mi]))}`;
      else if (mi < 0 && nick) html += `<p class="rank-note mine">아직 ${esc(nick)}의 기록이 없어요 — 한 판 해서 이름을 올려봐!</p>`;
      body.innerHTML = html;
    }
    if (rankTab === 'adv') {
      LB.getTop('adv', 1000).then((list) => draw(list, (e) => `${e.score}스테이지`, '⚔️ 요셉 모험 · 최고 클리어 스테이지', 'adv')).catch(() => {});
    } else if (rankTab === 'overall') {
      LB.getOverall().then((list) => draw(list, (e) => `${e.points}점`, '게임별 순위 점수 합계 (보통·하드 각각 1등 10점 ~ 10등 1점)', 'overall')).catch(() => {});
    } else {
      const base = rankTab, id = rankHard ? base + '_h' : base;
      LB.getTop(id, 1000).then((list) => {
        draw(list, (e) => fmt(id, e.score), `${esc(Games[base].title)}${rankHard ? ' 🔥하드' : ''} · ${LB.lowerIsBetter(id) ? '낮을수록' : '높을수록'} 1등`, base);
      }).catch(() => {});
    }
  }

  // ---------- 닉네임 ----------
  // 닉네임은 한 번 정하면 못 바꿈. (다른 폰이 이미 쓰는 이름일 때만 다시 정하게 함)
  let pendingName = '';
  // 닉네임에 쓸 수 있는 글자: 한글, 영어, 숫자, 띄어쓰기, _ - .  (이모지·특수문자 금지)
  const NICK_OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9 _.\-]+$/;
  const NICK_BAD_MSG = '한글·영어·숫자만 쓸 수 있어요 (이모지·특수문자는 안 돼요)';
  function askNick(force) {
    const m = $('#modal-nick'), input = $('#input-nick');
    input.value = nick;
    nickErr('');
    pendingName = '';
    m.querySelector('p').innerHTML = '랭킹에 이 이름으로 올라가요 (최대 12자)<br><b style="color:#e8454f">⚠️ 한 번 정하면 바꿀 수 없어요!</b>';
    m.querySelector('.btn-big').textContent = '시작하기';
    $('#btn-nick-cancel').hidden = !nick || force;
    m.hidden = false;
    setTimeout(() => input.focus(), 50);
  }
  function nickErr(msg) {
    let p = $('#nick-err');
    if (!p) {
      p = document.createElement('p');
      p.id = 'nick-err';
      p.style.cssText = 'color:#e8454f;font-weight:bold;margin:6px 0 0;font-size:14px';
      $('#input-nick').after(p);
    }
    p.textContent = msg || '';
    p.hidden = !msg;
  }
  let claiming = false;
  $('#form-nick').addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = LB.cleanName($('#input-nick').value);
    if (!n || claiming) return;
    if (!NICK_OK.test(n)) { pendingName = ''; $('#form-nick .btn-big').textContent = '시작하기'; nickErr(NICK_BAD_MSG); return; }
    // 한 번 더 확인
    if (pendingName !== n) {
      pendingName = n;
      nickErr('');
      $('#form-nick .btn-big').textContent = `'${n}'(으)로 확정!`;
      const p = $('#nick-err') || (nickErr(' '), $('#nick-err'));
      p.hidden = false; p.style.color = '#2b2140';
      p.textContent = '정말 이 이름으로 할까요? 나중에 못 바꿔요. 맞으면 한 번 더 눌러줘!';
      return;
    }
    const p0 = $('#nick-err'); if (p0) p0.style.color = '#e8454f';
    claiming = true;
    nickErr('확인하는 중…');
    const res = await LB.claimName(n);
    claiming = false;
    if (res === 'taken') { pendingName = ''; $('#form-nick .btn-big').textContent = '시작하기'; nickErr(`'${n}'은(는) 이미 누가 쓰고 있어요. 내 이름이면 아래 🔑 버튼으로 불러오고, 아니면 다른 이름으로 해줘!`); return; }
    nickErr('');
    nick = n;
    try { localStorage.setItem(NICK_KEY, nick); } catch (err) {}
    $('#modal-nick').hidden = true;
    Sound.unlock();
    renderMenu();
    if ($('#screen-rank').classList.contains('active')) renderRank();
  });
  $('#btn-nick-cancel').addEventListener('click', () => { $('#modal-nick').hidden = true; });
  $('#input-nick').addEventListener('input', () => { if (pendingName) { pendingName = ''; $('#form-nick .btn-big').textContent = '시작하기'; nickErr(''); } });
  $('#btn-nick').addEventListener('click', () => {
    if (!nick) { askNick(true); return; }
    showMyCode();
  });

  // ---------- 이어하기 코드 (브라우저·폰이 바뀌어도 같은 닉네임) ----------
  function modal(html) {
    const m = document.createElement('div');
    m.className = 'modal howto';
    m.innerHTML = `<div class="modal-card howto-card">${html}</div>`;
    $('#app').appendChild(m);
    m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    return m;
  }
  async function copyText(text, btn, done) {
    try { await navigator.clipboard.writeText(text); btn.textContent = done; }
    catch (e) { prompt('복사해서 보내줘', text); }
  }
  function showMyCode() {
    const code = LB.code();
    const link = `${location.origin}${location.pathname}?restore=${encodeURIComponent(code)}&n=${encodeURIComponent(nick)}`;
    const m = modal(`
      <img src="${Kit.face('cap_receipt')}" alt="">
      <h3>👤 ${esc(nick)}</h3>
      <p class="howto-goal">🔒 닉네임은 바꿀 수 없어요</p>
      <div class="howto-sec"><b>🔑 내 이어하기 코드</b>
        <div class="my-code">${code}</div>
        <ul><li>다른 브라우저나 폰, 바탕화면 앱에서 이 닉네임을 쓰려면 이 코드가 필요해요</li><li>⚠️ 코드는 나만 알고 있어야 해요 (친구한테 보내면 내 이름으로 기록을 올릴 수 있어요)</li></ul>
      </div>
      <button type="button" class="btn-big code-link">🔗 이어하기 링크 복사</button>
      <button type="button" class="btn-sub code-copy">코드만 복사</button>
      <button type="button" class="btn-ghost code-close">닫기</button>`);
    m.querySelector('.code-link').onclick = (e) => copyText(link, e.target, '✅ 복사됐어요! 새 브라우저 주소창에 붙여넣기');
    m.querySelector('.code-copy').onclick = (e) => copyText(code, e.target, '✅ 코드 복사됐어요');
    m.querySelector('.code-close').onclick = () => m.remove();
  }
  function showRestore(preName, preCode) {
    const m = modal(`
      <img src="${Kit.face('river_cheer')}" alt="">
      <h3>🔑 쓰던 닉네임 불러오기</h3>
      <p class="howto-goal">원래 쓰던 브라우저에서 닉네임 버튼(👤)을 누르면 이어하기 코드가 있어요</p>
      <form class="restore-form">
        <input class="r-name" maxlength="12" placeholder="쓰던 닉네임" autocomplete="off" value="${esc(preName || '')}">
        <input class="r-code" maxlength="19" placeholder="이어하기 코드 (XXXX-XXXX-XXXX-XXXX)" autocomplete="off" autocapitalize="characters" value="${esc(preCode || '')}">
        <p class="r-err" hidden></p>
        <button type="submit" class="btn-big">불러오기</button>
        <button type="button" class="btn-ghost r-back">뒤로</button>
      </form>`);
    const f = m.querySelector('form'), err = m.querySelector('.r-err');
    const say = (t) => { err.hidden = !t; err.textContent = t || ''; };
    m.querySelector('.r-back').onclick = () => m.remove();
    let busy = false;
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const n = LB.cleanName(m.querySelector('.r-name').value);
      busy = true; say('확인하는 중…');
      const res = await LB.restore(n, m.querySelector('.r-code').value);
      busy = false;
      if (res === 'bad') return say('코드는 영어·숫자 16자리예요 (XXXX-XXXX-XXXX-XXXX)');
      if (res === 'none') return say(`'${n}' 닉네임을 찾을 수 없어요. 철자를 확인해줘!`);
      if (res === 'wrong') return say('코드가 이 닉네임 것이 아니에요');
      if (res === 'offline') return say('인터넷 연결을 확인하고 다시 해줘');
      nick = n;
      if (window.Adv) Adv.reload();
      try { localStorage.setItem(NICK_KEY, nick); } catch (x) {}
      m.remove();
      $('#modal-nick').hidden = true;
      Sound.unlock(); Sound.win && Sound.win();
      renderMenu();
      if ($('#screen-rank').classList.contains('active')) renderRank();
      Kit.pop($('#app'), $('#app').clientWidth / 2, 150, `다시 왔구나 ${n}! 👋`, { size: 24, color: '#ff5c8a', dur: 1800 });
    });
    return m;
  }
  $('#btn-nick-restore').addEventListener('click', () => showRestore($('#input-nick').value, ''));

  // ---------- 소리 ----------
  function syncMute() { $('#btn-mute').textContent = Sound.isMuted() ? '🔇' : '🔊'; }
  $('#btn-mute').addEventListener('click', () => { Sound.setMuted(!Sound.isMuted()); Sound.unlock(); Sound.pop(); syncMute(); });
  syncMute();

  // ---------- 게임 실행 ----------
  function stopCurrent() {
    Sound.stopMusic();
    if (current && current.destroy) { try { current.destroy(); } catch (e) { console.error(e); } }
    current = null;
  }
  // ---------- 게임 설명 ----------
  const HOWTO = {
    wake: {
      goal: '10초 안에 잠든 요셉을 최대한 많이 두드려서 깨우기!',
      how: ['화면 아무 데나 마구 탭하기 (손가락 여러 개 OK)', 'PC는 스페이스바 연타'],
      score: ['탭 1번 = 1점', '많이 칠수록 요셉 표정이 바뀌어요: 잠듦 → 뒤척 → 실눈 → 기상!']
    },
    whack: {
      goal: '구멍에서 튀어나오는 요셉을 잡아라!',
      how: ['튀어나온 요셉 얼굴을 탭', '🙂 (다른 사람)은 절대 누르지 말기'],
      score: ['요셉 = +10점', '✨황금 요셉 = +50점', '🙂 누르면 −20점 + 목숨 1개 잃음', '목숨 3개 다 잃으면 끝 · 갈수록 빨라져요']
    },
    feed: {
      goal: '입 벌린 요셉을 움직여서 떨어지는 음식을 받아먹기!',
      how: ['화면을 터치/드래그한 쪽으로 요셉이 따라와요', 'PC는 마우스나 ← → 방향키'],
      score: ['🍗🍕🍔 +10 · 🍪다이제 +15 · 🍩🍙 +8', '🧦👟🥦🧅 먹으면 목숨 −1 (목숨 3개)', '🌼 민들레 먹으면 6초 동안 점수 2배']
    },
    run: {
      goal: '과제·알람·월요일을 피해서 최대한 멀리 달리기!',
      how: ['탭 = 점프 · 길게 누르면 높이 점프', 'PC는 스페이스바 / ↑', '💬카톡(공중 장애물)은 점프하지 말고 그냥 밑으로 통과!'],
      score: ['달린 거리(m)가 점수', '한 번 부딪히면 끝 · 갈수록 빨라져요']
    },
    bomb: {
      goal: '요셉 폭탄이 터지기 전에 다른 사람한테 넘겨라!',
      how: ['폭탄이 나한테 오면 화면을 3번 탭해서 넘기기', '누구한테 갈지는 랜덤!', '언제 터질지 아무도 몰라요 · 소리나 화면으로는 절대 알 수 없어요!'],
      score: ['터질 때 폭탄을 들고 있던 사람이 탈락', '마지막까지 살아남은 1명이 우승 👑']
    },
    tug: {
      goal: '두 팀으로 나눠서 요셉을 우리 쪽으로 끌어와라!',
      how: ['들어온 순서대로 🔴빨강 / 🔵파랑 팀이 정해져요', '화면을 미친 듯이 탭하면 줄이 우리 쪽으로 당겨져요', '인원이 달라도 공평하게 팀 평균으로 계산해요'],
      score: ['요셉을 우리 쪽 끝까지 끌어오면 승리', '15초가 지나면 더 많이 당긴 팀이 승리']
    },
    stairs: {
      goal: '꺾이는 계단을 끝없이 올라가기! 시간 게이지가 다 닳기 전에 계속 올라야 해요',
      how: ['⬆ 오르기 = 보고 있는 방향으로 한 칸', '🔄 방향전환 = 몸을 돌리고 한 칸', '다음 계단이 반대쪽이면 방향전환! 틀리면 추락', 'PC는 → 오르기 · ← 방향전환'],
      score: ['오른 계단 수가 기록', '한 칸 오를 때마다 게이지가 조금 차요', '올라갈수록 게이지가 빨리 줄어들어요']
    },
    hoop: {
      goal: '요셉 골대에 공을 최대한 많이 넣기!',
      how: ['공을 손가락으로 위로 휙 밀어서 던지기', '미는 방향 = 날아가는 방향 · 미는 길이 = 높이', '림 위에서 떨어지게 살짝 높게 던지는 게 요령'],
      score: ['골 = 2점 · 림에 안 닿고 쏙 = 3점 (클린슛)', '3골 연속부터 보너스 +1 ~ +5', '못 넣으면 목숨 −1 (목숨 3개)', '5골부터 골대가 움직이고 점점 빨라져요']
    },
    dodge: {
      goal: '사방에서 날아오는 탄막을 피해서 최대한 오래 버티기!',
      how: ['화면 아무 데나 손가락을 대고 끌면 요셉이 따라 움직여요 (손가락에 안 가려지게 떨어져서 움직여요)', '판정은 요셉 가운데의 작은 점 하나뿐!', 'PC는 방향키·WASD, Shift 누르면 천천히'],
      score: ['버틴 시간이 기록 (길수록 1등)', '한 번 맞으면 끝 · 갈수록 탄막이 많아지고 빨라져요', '✨는 아슬아슬하게 스친 횟수 (자랑용)']
    },
    flappy: {
      goal: '날개 달린 요셉을 날려서 책 기둥 사이를 통과하기!',
      how: ['탭할 때마다 날갯짓 (PC는 스페이스바)', '가만히 있으면 떨어져요', '기둥이나 땅에 부딪히면 끝'],
      score: ['통과한 기둥 개수가 기록', '갈수록 빨라지고 틈이 좁아져요']
    },
    memory: {
      goal: '요셉 사진이 빛나는 순서를 기억해서 똑같이 누르기!',
      how: ['"잘 봐!"일 때 빛나는 순서를 기억', '"따라 해!"가 나오면 같은 순서로 탭', '단계를 깰 때마다 완전히 새로운 순서가 나와요 (하나씩 길어지고 점점 빨라져요)'],
      score: ['성공한 단계 수가 기록', '한 번이라도 틀리면 끝', '8단계부터 요셉이 6명으로 늘어나요']
    },
    spot: {
      goal: '위에 나온 요셉 사진을 얼굴판에서 제일 먼저 찾아 누르기! (2~6명 경쟁)',
      how: ['모두 똑같은 얼굴판을 봐요', '위에 나온 요셉이랑 똑같은 사진을 찾아서 탭', '틀리게 누르면 그 라운드는 끝 — 신중하게!', '라운드가 갈수록 판이 커지고, 5라운드부터는 사진이 돌아가 있어요'],
      score: ['제일 먼저 찾은 사람 +1점 (서버 시간으로 판정해서 공정해요)', '10라운드 동안 점수가 제일 많은 사람이 우승 👑']
    },
    defuse: {
      goal: '말로만 협동해서 시간 안에 폭탄을 해체하라! (2~6명, 같이 모여서 하면 제일 재밌어요)',
      how: ['한 명은 💣 해체 담당 — 폭탄은 보이는데 설명서가 없어요', '나머지는 📖 설명서 담당 — 설명서만 있고 폭탄은 안 보여요 (사람이 많으면 설명서를 나눠 가져요)', '해체 담당이 폭탄 모양을 말로 설명하면, 설명서 담당이 뭘 해야 하는지 알려주기', '모듈 3개: ✂️ 전선 자르기 · 🔢 얼굴 키패드 순서 · 🔴 큰 버튼'],
      score: ['3개 다 풀면 해체 성공 → 해체 담당이 바뀌고 다음 폭탄 (시간이 점점 짧아짐)', '실수 3번이나 시간 초과면 펑! 💥', '몇 개 해체했는지가 우리 팀 기록']
    },
    guard: {
      goal: '가운데서 자는 요셉한테 몰려오는 알람을 다 같이 막아라! (1~4명)',
      how: ['위·오른쪽·아래·왼쪽 중 내 담당 방향이 노랗게 빛나요', '내 방향에서 오는 알람만 탭해서 막을 수 있어요', '⏰ 한 번 · 📱 빠름 · 📢 3번 탭', '🍪 다이제는 건드리지 마! 요셉한테 가면 하트 +1'],
      score: ['알람이 요셉한테 닿으면 하트 −1 (📢는 −2)', '하트 5개 다 잃으면 요셉 기상 → 끝', '버틴 시간이 우리 팀 기록 · 20초마다 웨이브가 올라가요']
    },
    raid: {
      goal: '다 같이 보스 요셉의 공격을 피하면서 ⭐을 모아 쓰러뜨려라!',
      how: ['화면에 손가락을 대고 좌우로 움직이면 내 캐릭터가 따라와요 (PC는 ← →)', '빨갛게 표시된 곳에 공격이 떨어져요 — 피하기!', '위에서 떨어지는 ⭐을 받으면 보스에게 데미지'],
      score: ['보스 체력을 0으로 만들면 다 같이 승리', '팀 하트를 다 잃으면 전멸', '사람이 많을수록 보스가 세져요 (공격 빨라지고 하트는 빠듯하게)', '혼자서도 연습할 수 있어요 (1~6명)']
    },
    mission: {
      goal: '짧은 미션 8개를 최대한 빨리 전부 클리어!',
      how: ['미션 순서는 매번 랜덤', '깨우기 연타 · 다른 사진 찾기 · 숫자 순서 · 과자 먹이기 · 화살표 · 꾹 누르기 · 풍선 · 게이지 슛', '화면 위에 지금 할 미션이 나와요'],
      score: ['8개 다 끝낸 시간이 기록 (낮을수록 1등)', '틀리게 누르면 +1초']
    },
    react: {
      goal: '가만히 있던 요셉이 입을 쩍 벌리는 순간 최대한 빨리 탭!',
      how: ['화면 아무 데나 탭 (PC는 스페이스바)', '입 벌리기 전에 누르면 부정출발!', '다른 표정으로 바뀌는 건 속임수 — 누르면 안 돼요'],
      score: ['5번 반응한 시간의 평균(ms)이 기록', '낮을수록 1등 (빠를수록 좋아요)', '부정출발 · 속임수에 걸림 · 1초 넘게 못 누름 = 그 판 1000ms']
    },
    penalty: {
      goal: '골키퍼 요셉을 속이고 골을 넣어라!',
      how: ['왼쪽 · 가운데 · 오른쪽 버튼 중 하나로 슛', '키퍼가 몸을 기울이는 쪽을 보고 반대로 차기', '제한시간 안에 안 차면 시간초과'],
      score: ['골 = +100점, 연속 골이면 보너스 (최대 +300)', '막히거나 시간초과 = 목숨 −1 (목숨 3개)', '갈수록 키퍼가 속임수를 써요']
    }
  };
  // 하드 모드 설명 (기록은 하드 랭킹에 따로)
  const HARD_TXT = {
    wake: ['가끔 ✋ 멈춰! 가 나와요 — 그때 누르면 −3', '멈춰 신호는 예고 없이 랜덤'],
    whack: ['처음부터 빠르고 동시에 여러 마리', '🙂가 훨씬 자주 나와요'],
    feed: ['처음부터 빨리 떨어지고', '양말·신발 같은 이상한 음식이 절반 가까이!'],
    run: ['처음부터 빠른 속도로 시작', '카톡도 처음부터 날아와요'],
    penalty: ['처음부터 제한시간이 짧고', '키퍼가 처음부터 속임수를 많이 써요'],
    react: ['거의 매 판 속임수, 가끔 두 번', '속임수도 똑같이 튀어나와요', '0.6초 안에 못 누르면 1000ms'],
    mission: ['미션이 전부 커져요 (35번 탭, 5×5, 1~8, 화살표 8개, 3초 가까이 꾹, 풍선 9개, 슛 3번)', '실수하면 +2초'],
    flappy: ['처음부터 빠르고', '틈이 훨씬 좁아요'],
    memory: ['처음부터 요셉 6명', '3개 순서부터 시작 · 훨씬 빨리 깜빡여요'],
    dodge: ['탄막이 처음부터 많고 빨라요', '최고 난이도도 더 높아요'],
    stairs: ['게이지가 처음부터 빨리 줄어요', '계단이 훨씬 자주 꺾여요'],
    hoop: ['처음부터 골대가 빠르게 움직여요', '림이 더 좁고, 던지는 위치도 바뀌어요']
  };
  Object.keys(HARD_TXT).forEach((k) => { if (HOWTO[k]) HOWTO[k].hard = HARD_TXT[k]; });

  // 게임 설명: 아래에서 올라오는 짧은 창 (조작 한 줄 + 보통/하드 + 시작). 자세한 규칙은 접어 둠
  const hardPref = (id) => { try { return localStorage.getItem('yoseph_hard_' + id) === '1'; } catch (e) { return false; } };
  function showHowto(id, go) {
    const g = Games[id], h = HOWTO[id];
    if (!h) { go(false); return; }
    const best = (lid) => { const v = LB.localBest(lid, nick); return v ? fmt(lid, v) : '아직 없음'; };
    const li = (a) => a.map((x) => `<li>${esc(x)}</li>`).join('');
    let hard = !!h.hard && hardPref(id);
    const m = document.createElement('div');
    m.className = 'sheet-wrap howto-sheet';
    m.innerHTML = `<div class="sheet">
      <div class="hs-top"><img src="${Kit.face(g.thumb)}" alt=""><div class="hs-tt"><h3>${esc(g.title)}</h3><p>${esc(h.goal)}</p></div><button type="button" class="sh-x howto-back" aria-label="닫기">✕</button></div>
      <div class="hs-how">👆 ${esc(h.how[0])}</div>
      ${h.hard ? `<div class="hs-seg"><button type="button" data-hm="0">보통</button><button type="button" data-hm="1">🔥 하드</button></div><div class="hs-hard"><ul>${li(h.hard)}</ul></div>` : ''}
      <div class="hs-best">내 기록 <b class="hs-bv"></b></div>
      <button type="button" class="btn-big howto-start">▶ 시작</button>
      <details class="hs-more"><summary>자세한 규칙</summary>
        <div class="howto-sec"><b>🎮 조작</b><ul>${li(h.how)}</ul></div>
        <div class="howto-sec"><b>⭐ 점수</b><ul>${li(h.score)}</ul></div></details>
    </div>`;
    const sync = () => {
      m.classList.toggle('is-hard', hard);
      m.querySelectorAll('[data-hm]').forEach((b) => b.classList.toggle('active', (b.dataset.hm === '1') === hard));
      m.querySelector('.hs-bv').textContent = best(hard ? id + '_h' : id);
      m.querySelector('.howto-start').textContent = hard ? '🔥 하드 시작' : '▶ 시작';
    };
    sync();
    $('#app').appendChild(m);
    const close = () => { m.classList.add('out'); setTimeout(() => m.remove(), 180); };
    m.addEventListener('click', (e) => {
      if (e.target === m || e.target.closest('.howto-back')) { close(); return; }
      const hm = e.target.closest('[data-hm]');
      if (hm) { hard = hm.dataset.hm === '1'; try { localStorage.setItem('yoseph_hard_' + id, hard ? '1' : '0'); } catch (e2) {} Sound.pop(); sync(); return; }
      if (e.target.closest('.howto-start')) { m.remove(); go(hard); }
    });
  }

  function play(id, skipHowto, hard) {
    if (!nick) { askNick(true); return; }
    if (!skipHowto) { Sound.unlock(); showHowto(id, (h) => play(id, true, h)); return; }
    Sound.unlock();
    stopCurrent();
    const root = $('#game-root');
    root.innerHTML = '';
    root.className = 'game-root' + (hard ? ' hard' : '');
    $('#result').hidden = true;
    $('#result').innerHTML = '';
    showScreen('game');
    const lid = hard ? id + '_h' : id;          // 랭킹에 쓰는 id
    current = { id: lid, destroy: null };
    Sound.music(id);
    const mine = current;
    mine.destroy = Games[id].start(root, (score) => finish(lid, score, mine), { hard: !!hard });
    if (hard) {
      const hb = document.createElement('div'); hb.className = 'hard-badge'; hb.textContent = '🔥 HARD';
      const hud = root.querySelector('.hud');
      if (hud) hud.appendChild(hb); else root.appendChild(hb);
    }
  }

  // ---------- 멀티: 방 만들기 / 코드로 들어가기 ----------
  function openMulti(id, presetCode) {
    if (!nick) { askNick(true); return; }
    Sound.unlock();
    const g = id ? MultiGames[id] : null, h = id ? HOWTO[id] : null;
    const li = (a) => a.map((s) => `<li>${esc(s)}</li>`).join('');
    const m = document.createElement('div');
    m.className = 'modal howto';
    const online = window.Net && Net.available();
    m.innerHTML = `<div class="modal-card howto-card">
      ${g ? `<img src="${Kit.face(g.thumb)}" alt=""><h3>${esc(g.title)}</h3>` : '<h3>🔢 코드로 들어가기</h3>'}
      ${h ? `<p class="howto-goal">${esc(h.goal)}</p>
      <div class="howto-sec"><b>🎮 하는 법</b><ul>${li(h.how)}</ul></div>
      <div class="howto-sec"><b>🏆 이기는 법</b><ul>${li(h.score)}</ul></div>` : ''}
      ${!online ? '<p class="mp-err">멀티는 온라인 랭킹(Firebase)이 켜져 있어야 할 수 있어요</p>' : `
      ${g ? '<button type="button" class="btn-big mp-create">방 만들기</button><div class="mp-or">또는 친구 방에 들어가기</div>' : ''}
      <form class="mp-join"><input class="mp-code-in" inputmode="numeric" maxlength="4" placeholder="방 코드 4자리" value="${presetCode || ''}"><button class="btn-sub" type="submit">들어가기</button></form>
      <p class="mp-err" hidden></p>`}
      <button type="button" class="btn-ghost howto-back">뒤로</button>
    </div>`;
    $('#app').appendChild(m);
    const err = (t) => { const e = m.querySelector('.mp-err'); if (e) { e.hidden = !t; e.textContent = t || ''; } };
    m.querySelector('.howto-back').onclick = () => m.remove();
    if (!online) return;
    const me = { uid: LB.uid(), name: nick };
    let busy = false;
    const create = m.querySelector('.mp-create');
    if (create) create.onclick = async () => {
      if (busy) return; busy = true; err('방 만드는 중…');
      try { const code = await Net.createRoom(id, me); m.remove(); playMulti(id, code); }
      catch (e) { busy = false; err('방을 못 만들었어요. 인터넷을 확인해줘!'); }
    };
    const input = m.querySelector('.mp-code-in');
    m.querySelector('.mp-join').onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const code = input.value.replace(/\D/g, '');
      if (code.length !== 4) { err('방 코드는 숫자 4자리예요'); return; }
      busy = true; err('들어가는 중…');
      try {
        const max = id ? MultiGames[id].max : 8;
        const r = await Net.joinRoom(code, me, max);
        busy = false;
        if (!r.ok) { err({ none: '그런 방이 없어요. 코드를 다시 확인해줘!', full: '방이 꽉 찼어요 😢', name: '방에 같은 닉네임이 있어요. 닉네임을 바꿔줘!' }[r.reason] || '못 들어갔어요'); return; }
        if (!MultiGames[r.game]) { err('이 버전에 없는 게임이에요. 새로고침 해줘!'); return; }
        m.remove(); playMulti(r.game, code);
      } catch (e2) { busy = false; err('못 들어갔어요. 인터넷을 확인해줘!'); }
    };
    if (presetCode) setTimeout(() => m.querySelector('.mp-join').requestSubmit(), 50);
  }

  function playMulti(id, code) {
    stopCurrent();
    const root = $('#game-root');
    root.innerHTML = '';
    root.className = 'game-root';
    $('#result').hidden = true;
    showScreen('game');
    current = { id: 'multi:' + id, destroy: null };
    current.destroy = Lobby.open(root, { game: id, code, me: { uid: LB.uid(), name: nick } });
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
  }

  // 점수 차이를 게임 단위로 (초 단위 게임은 소수 둘째 자리)
  function fmtDiff(id, d) {
    const g = Games[baseOf(id)];
    return g.show ? `${(d / 1000).toFixed(2)}${g.show(0).u}` : `${d}${g.unit}`;
  }
  // 결과 점수가 0부터 올라가는 연출
  function countUp(el, id, to) {
    const start = performance.now(), dur = Math.min(900, 300 + String(to).length * 90);
    let lastTick = 0;
    (function step(now) {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - start) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = disp(id, Math.round(to * e)).n;
      if (now - lastTick > 70 && p < 1) { lastTick = now; Sound.tick(false); }
      if (p < 1) requestAnimationFrame(step);
      else el.animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    })(start);
  }

  async function finish(id, score, token) {
    if (current !== token) return;
    stopCurrent();
    score = Math.max(0, Math.floor(score));
    const g = Games[baseOf(id)], hard = isHardId(id);
    const prev = LB.localBest(id, nick);
    const isBest = LB.isBetter(id, score, prev);
    isBest ? Sound.win() : Sound.over();
    const res = $('#result');
    const face = isBest ? 'upside_grin' : (score === 0 ? 'lying_lips_1' : 'germany_ipad_thumb');
    const title = isBest ? '🎉 신기록!!' : (score === 0 ? '헉… 0점?' : g.endMsg || '게임 끝!');
    res.innerHTML = `<div class="result-card ${isBest ? 'best' : ''}">
      <img class="res-face" src="${Kit.face(face)}" alt="">
      <div class="res-title">${title}</div>
      <div class="res-game">${esc(g.title)}${hard ? ' <b class="hard-tag">🔥 하드</b>' : ''}</div>
      <div class="res-score"><span class="num">${disp(id, 0).n}</span><small>${disp(id, score).u}</small></div>
      <div class="res-sub" id="res-sub"><span class="loading">랭킹에 등록하는 중…</span></div>
      <div class="res-actions">
        <button class="btn-big" id="res-retry">↻ 다시하기${hard ? ' <small>🔥하드</small>' : ''}</button>
        <div class="res-small"><button class="btn-ghost" id="res-rank">🏆 랭킹</button><button class="btn-ghost" id="res-menu">✕ 나가기</button></div>
      </div></div>`;
    res.hidden = false;
    countUp(res.querySelector('.res-score .num'), id, score);
    // 요셉 모험 보상 (모험 능력치는 점수·랭킹과 상관없음)
    const adv = window.Adv ? Adv.onGame({ id, base: baseOf(id), hard, score, prev, isBest, lower: LB.lowerIsBetter(id) }) : null;
    if (adv) {
      const line = document.createElement('div');
      line.className = 'res-adv';
      line.innerHTML = (adv.limit ? '⚔️ 오늘 판 보상은 다 받았어요 (20판)' : `⚔️ 모험 보상 <b>💰 +${adv.coinsTxt}</b>${isBest ? ' <small>신기록 2배!</small>' : ''}`) +
        (adv.done.length ? `<div class="res-adv-m">🎯 미션 완료! ${esc(adv.done[0])}${adv.done.length > 1 ? ` 외 ${adv.done.length - 1}개` : ''} <small>모험 탭에서 받기</small></div>` : '');
      res.querySelector('.res-actions').before(line);
    }
    if (isBest) { setTimeout(() => Kit.confetti(res), 350); Kit.vibrate([40, 40, 80]); }
    $('#res-retry').onclick = () => play(baseOf(id), true, hard);
    $('#res-menu').onclick = () => showScreen('menu');
    $('#res-rank').onclick = () => { rankTab = baseOf(id); rankHard = hard; showScreen('rank'); };

    const meKey = nick.toLowerCase();
    const findIdx = (list) => list.findIndex((e) => LB.cleanName(e.name).toLowerCase() === meKey);
    const before = await LB.getTop(id, 1000).catch(() => []);
    const oldRank = findIdx(before) + 1 || null;
    const r = await LB.submitScore(id, nick, score);
    const sub = $('#res-sub');
    if (!sub || !sub.isConnected) return;
    if (r.taken) {
      sub.innerHTML = `<b style="color:#e8454f">'${esc(nick)}'은(는) 다른 친구가 쓰는 이름이라 랭킹에 못 올렸어요.</b><br><small>메뉴에서 닉네임을 바꿔주세요</small>`;
      return;
    }
    if (!r.ok && score > 0) {
      sub.innerHTML = `<b style="color:#e8454f">이 기록은 랭킹에 못 올렸어요 😳</b><br><small>버그 같으면 만든 사람한테 알려주세요</small>`;
      return;
    }
    const best = LB.isBetter(id, score, prev) ? score : prev;
    const after = await LB.getTop(id, 1000).catch(() => []);
    const mi = findIdx(after), newRank = mi + 1 || r.rank;
    let rankLine = '', gapLine = '';
    if (newRank) {
      if (oldRank && newRank < oldRank) rankLine = `<div class="res-rank up">🚀 ${oldRank}위 → <b>${newRank}위</b> <span>⬆${oldRank - newRank}</span></div>`;
      else if (!oldRank) rankLine = `<div class="res-rank up">🆕 <b>${newRank}위</b>로 첫 등장!</div>`;
      else rankLine = `<div class="res-rank">지금 <b>${newRank}위</b></div>`;
      if (newRank === 1) gapLine = '<div class="res-gap">👑 1등이에요! 다들 덤벼라~</div>';
      else if (mi > 0) {
        const above = after[mi - 1], d = Math.abs(above.score - after[mi].score);
        gapLine = `<div class="res-gap">👆 ${newRank - 1}위 <b>${esc(above.name)}</b>까지 ${d ? fmtDiff(id, d) : '동점!'}</div>`;
      }
    }
    sub.innerHTML = `<div>내 최고기록 <b>${fmt(id, best)}</b></div>${rankLine}${gapLine}` +
      (LB.mode() === 'local' ? '<small>이 폰에만 저장됨</small>' : '');
    sub.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 250 });
  }

  // ---------- 이벤트 ----------
  $('#game-list').addEventListener('click', (e) => {
    const c = e.target.closest('.card');
    if (c) { Sound.unlock(); Sound.pop(); Kit.vibrate(8); play(c.dataset.game); }
  });
  $('#tabbar').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) showScreen(b.dataset.tab);
  });
  $('#rank-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) { rankTab = b.dataset.rt; renderRank(); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('#rank-sw [data-rh]');
    if (b) { rankHard = b.dataset.rh === '1'; renderRank(); }
  });
  $('#btn-quit').addEventListener('click', () => { stopCurrent(); $('#game-root').innerHTML = ''; showScreen('menu'); });

  // 버튼 누를 때 '딸깍' 소리
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.btn-big, .btn-sub, #tabbar button, .nick-chip, .icon-btn, .rank-tabs button, .btn-ghost, .mp-copy')) { Sound.unlock(); Sound.click(); }
  });

  // 더블탭 확대 / 길게 눌러 메뉴 방지
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  let lastTouch = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    if (now - lastTouch < 300) e.preventDefault();
    lastTouch = now;
  }, { passive: false });

  // 시작
  renderMenu();
  const roomParam = (new URLSearchParams(location.search).get('room') || '').replace(/\D/g, '').slice(0, 4);
  if (roomParam.length === 4) {
    const go = () => openMulti('', roomParam);
    if (nick) go();
    else { const f = $('#form-nick'); f.addEventListener('submit', function once() { f.removeEventListener('submit', once); setTimeout(() => { if (nick) go(); }, 600); }); }
  }
  // 이어하기 링크로 들어온 경우 (?restore=코드&n=닉네임)
  const sp = new URLSearchParams(location.search);
  const restoreCode = sp.get('restore');
  if (restoreCode) {
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
    if (!nick) setTimeout(() => showRestore(sp.get('n') || '', restoreCode), 50);
  }
  // 예전에 이모지 등으로 정한 닉네임이면 다시 정하게
  if (nick && !NICK_OK.test(nick)) {
    nick = '';
    try { localStorage.removeItem(NICK_KEY); } catch (e) {}
    askNick(true); nickErr('닉네임 규칙이 바뀌었어요! ' + NICK_BAD_MSG);
  } else if (!nick) askNick(true);
  else {
    // 예전부터 쓰던 이름이면 이 폰 것으로 차지. 이미 다른 폰이 차지했으면 바꾸라고 안내.
    LB.claimName(nick).then((res) => {
      if (res === 'taken') { askNick(true); nickErr(`'${nick}'은(는) 다른 친구가 이미 쓰고 있어요. 새 이름을 정해줘!`); }
    });
  }

  // 디버그/자동 확인용
  window.YosephApp = { play, showScreen, getNick: () => nick };

  // ---------- 바탕화면에 추가 (앱처럼 설치) ----------
  (function () {
    const btn = $('#btn-install');
    if (!btn) return;
    const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    if (standalone) return;                      // 이미 앱으로 열었으면 버튼 안 보임
    let deferred = null;
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; });
    window.addEventListener('appinstalled', () => { btn.hidden = true; });
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const mobile = ios || /Android/i.test(ua);
    btn.hidden = !mobile && !window.__TEST;
    function guide() {
      const inApp = /KAKAOTALK|Instagram|FBAN|FBAV|NAVER|Line\//i.test(ua);
      const steps = inApp
        ? ['지금은 카톡·인스타 안의 브라우저라서 바로 추가가 안 돼요', `오른쪽 위(또는 아래) 메뉴에서 <b>${ios ? 'Safari로 열기' : '다른 브라우저로 열기(크롬)'}</b>를 눌러요`, '열린 화면에서 이 버튼을 다시 눌러요']
        : ios
          ? ['Safari 아래쪽(또는 위쪽)의 <b>공유 버튼 ⬆️</b>을 눌러요', '목록을 내려서 <b>홈 화면에 추가</b>를 눌러요', '오른쪽 위 <b>추가</b>를 누르면 끝!', '아이폰은 앱으로 처음 열면 닉네임을 다시 물어봐요 → <b>🔑 이미 닉네임 있어요</b>를 눌러 이어하기 코드를 넣어줘 (코드는 지금 화면의 👤 닉네임 버튼에 있어요)']
          : ['크롬 오른쪽 위 <b>⋮ 메뉴</b>를 눌러요', '<b>홈 화면에 추가</b> (또는 <b>앱 설치</b>)를 눌러요', '<b>설치/추가</b>를 누르면 끝!'];
      const m = document.createElement('div');
      m.className = 'modal howto';
      m.innerHTML = `<div class="modal-card howto-card">
        <img src="assets/icons/apple-touch-icon.png" alt="">
        <h3>📲 바탕화면에 추가하기</h3>
        <p class="howto-goal">요셉 아이콘이 생기고, 누르면 앱처럼 전체 화면으로 열려요!</p>
        <div class="howto-sec"><ol class="install-steps">${steps.map((x) => `<li>${x}</li>`).join('')}</ol></div>
        <button type="button" class="btn-big install-ok">알겠어!</button>
      </div>`;
      $('#app').appendChild(m);
      m.querySelector('.install-ok').onclick = () => m.remove();
      m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    }
    btn.onclick = async () => {
      if (deferred) {
        deferred.prompt();
        try { const r = await deferred.userChoice; if (r && r.outcome === 'accepted') btn.hidden = true; } catch (e) {}
        deferred = null;
      } else guide();
    };
  })();

})();

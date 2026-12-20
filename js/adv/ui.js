// 요셉 모험 — 화면 (⚔️ 모험 탭), 미니게임 보상 연결
(function () {
  const E = window.AdvEngine, S = window.AdvStore, D = window.AdvData;
  const $ = (q, r) => (r || document).querySelector(q);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nick = () => { try { return Leaderboard.cleanName(localStorage.getItem('yoseph_nick2') || ''); } catch (e) { return ''; } };

  // 큰 숫자: 만·억·조…
  const UNITS = ['', '만', '억', '조', '경', '해', '자', '양', '구', '간', '정', '재', '극'];
  function num(v) {
    v = Math.floor(v);
    if (v < 10000) return v.toLocaleString('ko-KR');
    let u = 0;
    while (v >= 10000 && u < UNITS.length - 1) { v /= 10000; u++; }
    return (v >= 100 ? String(Math.floor(v)) : (v >= 10 ? v.toFixed(1) : v.toFixed(2)).replace(/\.?0+$/, '')) + UNITS[u];
  }
  const pct = (x) => `${Math.round(x * 100)}%`;

  function soloGames() {
    const n = nick();
    return Object.values(window.Games || {}).filter((g) => g && g.id && g.title && Leaderboard.GAME_IDS.includes(g.id))
      .map((g) => ({ id: g.id, title: g.title, hasBest: !!(n && Leaderboard.localBest(g.id, n) > 0) }));
  }
  const soloCount = () => soloGames().length || 12;

  let st = null, ready = false, panel = 'up', lastTick = 0, offlineMsg = null;
  const fx = [];               // 데미지 숫자 등
  let hitAnim = 0, hurtAnim = 0, clearAnim = 0, imgs = {};
  const HERO = { idle: 'smug_filter', hurt: 'squish_hands', win: 'river_cheer' };

  // ---------- 시작 ----------
  async function init() {
    st = await S.load();
    const off = E.offline(st, Date.now());
    if (off.coins > 0) offlineMsg = off;
    E.refresh(st, Date.now(), Leaderboard.uid(), soloGames());
    lastTick = Date.now();
    ready = true;
    S.touch(); S.flush();
    badge();
    if (isActive()) render();
    Kit.images(Object.values(HERO)).then((m) => { imgs = m; });
  }
  async function reload() { ready = false; await init(); }

  // ---------- 전투는 앱이 켜져 있는 동안 계속 ----------
  setInterval(() => {
    if (!ready) return;
    const t = Date.now();
    let dt = (t - lastTick) / 1000;
    lastTick = t;
    if (dt > 60) { const off = E.offline(st, t); if (off.coins > 0) { offlineMsg = off; if (isActive()) showOffline(); } dt = 0; }
    st.last = t;
    if (dt <= 0) return;
    const ev = E.step(st, dt);
    for (const e of ev) onEvent(e);
    S.touch();
  }, 100);
  setInterval(() => { if (ready) { S.flush(); S.submitRank(nick()); } }, 5000);

  function onEvent(e) {
    const vis = isActive();
    if (e.t === 'hit') { hitAnim = 1; if (vis) fx.push({ x: 0.68 + Math.random() * 0.12, y: 0.35, txt: num(e.dmg), crit: e.crit, life: 0.8 }); }
    else if (e.t === 'hurt') { hurtAnim = 1; if (vis) fx.push({ x: 0.22, y: 0.4, txt: '-' + num(e.dmg), hurt: true, life: 0.7 }); }
    else if (e.t === 'kill') { if (vis) { fx.push({ x: 0.72, y: 0.55, txt: '🪙+' + num(e.coins), coin: true, life: 1 }); topBar(); } }
    else if (e.t === 'clear') {
      clearAnim = 1.2;
      if (vis) { Sound.good(); if (e.stage % 10 === 0) { Sound.win(); Kit.pop($('#screen-adv'), $('#screen-adv').clientWidth / 2, 170, `👑 보스 격파! 스테이지 ${e.stage}`, { size: 24, color: '#ffd84d', dur: 1500 }); } topBar(); }
      badge();
    } else if (e.t === 'fail') {
      if (vis) { Sound.bad(); Kit.shake($('.adv-battle')); Kit.pop($('#screen-adv'), $('#screen-adv').clientWidth / 2, 170, e.why === 'time' ? '⏰ 시간 초과… 더 강해져서 오자!' : '💫 쓰러졌다… 더 강해져서 오자!', { size: 18, color: '#ff8a8a', dur: 1800 }); topBar(); }
    } else if (e.t === 'retry') { if (vis) { Kit.pop($('#screen-adv'), $('#screen-adv').clientWidth / 2, 170, '🔥 강해졌다! 다시 도전!', { size: 20, color: '#7cf08a', dur: 1400 }); topBar(); } }
  }

  // ---------- 화면 ----------
  const isActive = () => { const el = $('#screen-adv'); return el && el.classList.contains('active'); };
  function show() {
    if (!ready) { $('#adv-panel').innerHTML = '<p class="empty">불러오는 중…</p>'; return; }
    E.refresh(st, Date.now(), Leaderboard.uid(), soloGames());
    render();
    if (offlineMsg) showOffline();
  }
  function render() { topBar(); tabs(); renderPanel(); }

  function topBar() {
    if (!st) return;
    const e = E.enemyOf(st.stage, st.b.idx);
    $('#adv-stage').innerHTML = `${E.isBoss(st.stage) ? '👑 ' : ''}스테이지 <b>${st.stage}</b>${st.farm ? ' <small>반복 사냥 중</small>' : ''}`;
    $('#adv-zone').textContent = `${e.zone}${e.lap ? ` ${e.lap + 1}회차` : ''} · 최고 ${st.maxClear}`;
    $('#adv-power').innerHTML = `💪 <b>${num(E.power(st))}</b>`;
    $('#adv-money').innerHTML = `<span>🪙 <b>${num(st.coins)}</b></span><span>💎 <b>${num(st.stones)}</b></span><span>🎟 <b>${num(st.tickets)}</b></span>`;
    const ch = $('#adv-challenge');
    ch.hidden = !st.farm;
  }
  function tabs() {
    const n = E.claimable(st, soloCount());
    document.querySelectorAll('#adv-tabs button').forEach((b) => {
      b.classList.toggle('active', b.dataset.p === panel);
      if (b.dataset.p === 'mission') b.querySelector('i').hidden = !n;
    });
  }
  function badge() {
    const dot = $('#tab-adv-dot');
    if (!dot || !st) return;
    dot.hidden = !(E.claimable(st, soloCount()) > 0 || offlineMsg);
  }

  function renderPanel() {
    const el = $('#adv-panel');
    if (!el || !st) return;
    if (panel === 'up') el.innerHTML = upHtml();
    else if (panel === 'gear') el.innerHTML = gearHtml();
    else el.innerHTML = missionHtml();
    tabs(); badge();
  }

  function upHtml() {
    const t = E.stats(st);
    const val = { atk: num(t.atk), hp: num(t.hp), spd: `${t.spd.toFixed(2)}회/초`, crit: pct(t.crit) };
    return `<div class="adv-list">` + Object.keys(E.STATS).map((k) => {
      const S2 = E.STATS[k], l = st.lv[k], max = l >= S2.max, c = E.statCost(k, l);
      return `<div class="adv-row"><div class="ar-ic">${S2.icon}</div><div class="ar-main"><b>${S2.name}</b> <small>Lv.${l}</small><div class="ar-sub">${val[k]}</div></div>
        <button class="adv-buy" data-up="${k}" ${max || st.coins < c ? 'disabled' : ''}>${max ? 'MAX' : `🪙 ${num(c)}`}</button></div>`;
    }).join('') + `</div><p class="adv-tip">💡 버튼을 꾹 누르면 연속으로 올라가요 · 🪙 코인은 싸우거나 미니게임을 하면 생겨요</p>`;
  }

  function gname(it) { return `${D.gear[it.slot].icon} ${it.name}${it.plus ? ` +${it.plus}` : ''}`; }
  function gearHtml() {
    const slots = E.SLOTS.map((k) => {
      const it = E.equipped(st, k), meta = D.gear[k];
      if (!it) return `<div class="gslot none"><div class="gs-ic">${meta.icon}</div><div><b>${meta.name}</b><div class="ar-sub">비어 있음</div></div></div>`;
      const g = D.grades[it.grade];
      return `<div class="gslot" data-item="${it.id}" style="--gc:${g.color}"><div class="gs-ic">${meta.icon}</div><div class="gs-main"><b>${esc(it.name)}${it.plus ? ` +${it.plus}` : ''}</b><div class="ar-sub"><span class="gtag">${g.name}</span> ${meta.stat} +${pct(E.gearBonus(it) * (k === 'shoes' ? 0.4 : 1))}</div></div></div>`;
    }).join('');
    const inv = st.inv.slice().sort((a, b) => b.grade - a.grade || b.plus - a.plus || a.slot.localeCompare(b.slot));
    const eq = new Set(E.SLOTS.map((k) => st.gear[k]));
    const cells = inv.map((it) => `<button class="gcell${eq.has(it.id) ? ' on' : ''}" data-item="${it.id}" style="--gc:${D.grades[it.grade].color}">${D.gear[it.slot].icon}<small>${it.plus ? '+' + it.plus : ''}</small></button>`).join('');
    return `<div class="gslots">${slots}</div>
      <div class="gacha"><button class="btn-big adv-roll" data-roll="1" ${st.tickets < 1 ? 'disabled' : ''}>🎟 장비 뽑기 <small>${st.tickets}장</small></button>
      <button class="btn-sub adv-roll" data-roll="10" ${st.tickets < 10 ? 'disabled' : ''}>10번 뽑기</button></div>
      <p class="adv-tip">확률: 일반 70% · <span style="color:#3fb6f5">희귀 22%</span> · <span style="color:#a86bff">영웅 7%</span> · <span style="color:#ffb300">전설 1%</span> · 🎟은 미션에서 받아요</p>
      <div class="ginv-head"><b>가방 ${st.inv.length}/${E.N.invMax}</b><button class="btn-ghost adv-dis-low">일반·희귀 한 번에 분해</button></div>
      <div class="ginv">${cells || '<p class="empty">아직 장비가 없어요</p>'}</div>`;
  }
  function itemSheet(id) {
    const it = E.item(st, id);
    if (!it) return;
    const g = D.grades[it.grade], meta = D.gear[it.slot], on = st.gear[it.slot] === id;
    const cur = E.equipped(st, it.slot);
    const mul = it.slot === 'shoes' ? 0.4 : 1;
    const m = document.createElement('div');
    m.className = 'modal howto';
    const draw = () => {
      const it2 = E.item(st, id);
      if (!it2) { m.remove(); return; }
      const c = E.enhanceCost(it2), maxed = it2.plus >= E.PLUS_MAX;
      m.innerHTML = `<div class="modal-card adv-sheet" style="--gc:${g.color}">
        <div class="as-ic">${meta.icon}</div>
        <h3>${esc(it2.name)}${it2.plus ? ` +${it2.plus}` : ''}</h3>
        <p><span class="gtag">${g.name}</span> ${meta.name} · ${meta.stat} <b>+${pct(E.gearBonus(it2) * mul)}</b></p>
        ${!on && cur ? `<p class="adv-tip">지금 장착: ${esc(cur.name)}${cur.plus ? ' +' + cur.plus : ''} (+${pct(E.gearBonus(cur) * mul)})</p>` : ''}
        ${on ? '<p class="adv-tip">✅ 장착 중</p>' : '<button class="btn-big as-eq">장착하기</button>'}
        <button class="btn-sub as-up" ${maxed || st.stones < c ? 'disabled' : ''}>${maxed ? '최대 강화 (+10)' : `💎 ${c} 강화 → +${it2.plus + 1}`}</button>
        ${on ? '' : `<button class="btn-sub as-dis">분해하기 (💎 +${E.dismantleValue(it2)})</button>`}
        <button class="btn-ghost as-close">닫기</button></div>`;
      const q = (s) => m.querySelector(s);
      if (q('.as-eq')) q('.as-eq').onclick = () => { E.equip(st, id); Sound.good(); S.touch(); m.remove(); renderPanel(); topBar(); };
      q('.as-up').onclick = () => { if (E.enhance(st, id)) { Sound.gold(); Kit.vibrate(15); S.touch(); draw(); renderPanel(); topBar(); } };
      if (q('.as-dis')) q('.as-dis').onclick = () => { const v = E.dismantle(st, id); if (v) { Sound.pop(); S.touch(); m.remove(); renderPanel(); topBar(); } };
      q('.as-close').onclick = () => m.remove();
    };
    draw();
    m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    $('#app').appendChild(m);
  }

  function rew(r) { return [r.tickets ? `🎟${r.tickets}` : '', r.stones ? `💎${r.stones}` : '', r.coins ? `🪙${num(r.coins)}` : ''].filter(Boolean).join(' '); }
  function mRow(m, kind, i) {
    const p = Math.min(m.p, m.n);
    const btn = m.cl ? '<span class="mdone">✅</span>' : m.done ? `<button class="adv-claim" data-k="${kind}" data-i="${i}">받기</button>` : `<span class="mprog">${p}/${m.n}</span>`;
    return `<div class="mrow${m.done && !m.cl ? ' ready' : ''}${m.cl ? ' got' : ''}"><div class="mm"><div>${esc(m.txt)}</div><div class="mbar"><i style="width:${(p / m.n) * 100}%"></i></div></div>${btn}</div>`;
  }
  function missionHtml() {
    const d = st.day, w = st.week;
    const R = E.REWARD;
    const allCl = d.ms.every((m) => m.cl);
    const ach = E.achList(st, soloCount());
    return `<div class="adv-plays">🎮 오늘 미니게임 보상 <b>${Math.min(d.plays, E.N.playLimit)}/${E.N.playLimit}</b>판 <button class="btn-sub adv-go">미니게임 하러 가기 ▶</button></div>
      <h4 class="msec">📅 오늘의 미션 <small>개당 ${rew(R.daily)}</small></h4>${d.ms.map((m, i) => mRow(m, 'day', i)).join('')}
      <div class="mrow bonus${allCl && !d.bonus ? ' ready' : ''}${d.bonus ? ' got' : ''}"><div class="mm">🎁 오늘 미션 전부 받기 보너스 <small>${rew(R.dailyAll)}</small></div>${d.bonus ? '<span class="mdone">✅</span>' : allCl ? '<button class="adv-claim" data-k="dayAll">받기</button>' : '<span class="mprog">🔒</span>'}</div>
      <h4 class="msec">🗓 이번 주 미션 <small>개당 ${rew(R.weekly)}</small></h4>${w.ms.map((m, i) => mRow(m, 'week', i)).join('')}
      <h4 class="msec">🏅 업적</h4>${ach.map((a) => `<div class="mrow${a.done && !a.cl ? ' ready' : ''}${a.cl ? ' got' : ''}"><div class="mm">${esc(a.txt)} <small>${rew(a.r)}</small></div>${a.cl ? '<span class="mdone">✅</span>' : a.done ? `<button class="adv-claim" data-k="ach" data-id="${a.id}">받기</button>` : '<span class="mprog">🔒</span>'}</div>`).join('')}`;
  }

  // 꺼 놓은 동안 번 코인
  function showOffline() {
    const o = offlineMsg; offlineMsg = null; badge();
    if (!o) return;
    const h = Math.floor(o.sec / 3600), mi = Math.floor((o.sec % 3600) / 60);
    const m = document.createElement('div');
    m.className = 'modal howto';
    m.innerHTML = `<div class="modal-card"><img src="${Kit.face('sleep_bus')}" alt=""><h3>요셉이 혼자 싸웠어요!</h3>
      <p>${h ? h + '시간 ' : ''}${mi}분 동안</p>${o.to > o.from ? `<div class="adv-off-st">🏁 스테이지 ${o.from} → <b>${o.to}</b></div>` : ''}<div class="adv-off">🪙 +${num(o.coins)}</div>
      <p class="adv-tip">꺼 놔도 최대 8시간까지 혼자 싸워요 (코인은 조금 덜 벌어요)</p><button class="btn-big">받기</button></div>`;
    m.querySelector('button').onclick = () => { Sound.gold(); m.remove(); topBar(); renderPanel(); };
    $('#app').appendChild(m);
  }

  // ---------- 버튼 ----------
  document.addEventListener('click', (e) => {
    const scr = $('#screen-adv');
    if (!scr || !scr.contains(e.target) || !st) return;
    const tb = e.target.closest('#adv-tabs button');
    if (tb) { panel = tb.dataset.p; Sound.pop(); renderPanel(); $('#adv-panel').scrollTop = 0; return; }
    if (e.target.closest('#adv-challenge')) { if (E.challenge(st)) { Sound.go(); S.touch(); topBar(); } return; }
    const roll = e.target.closest('.adv-roll');
    if (roll) { doRoll(+roll.dataset.roll); return; }
    if (e.target.closest('.adv-dis-low')) {
      const v = E.dismantleLow(st);
      if (v) { Sound.pop(); Kit.pop(scr, $('#screen-adv').clientWidth / 2, $('#screen-adv').clientHeight * 0.5, `💎 +${v}`, { size: 26, color: '#7fd3ff' }); S.touch(); renderPanel(); topBar(); }
      return;
    }
    const it = e.target.closest('[data-item]');
    if (it) { itemSheet(+it.dataset.item); return; }
    const cl = e.target.closest('.adv-claim');
    if (cl) {
      const k = cl.dataset.k;
      const r = k === 'ach' ? E.claimAch(st, cl.dataset.id, soloCount()) : E.claim(st, k, +cl.dataset.i);
      if (r) { Sound.gold(); Kit.vibrate(20); const b = cl.getBoundingClientRect(), ar = scr.getBoundingClientRect(); Kit.pop(scr, b.left - ar.left, b.top - ar.top, rew(r), { size: 20, color: '#ffd84d' }); S.touch(); S.flush(true); renderPanel(); topBar(); }
      return;
    }
    if (e.target.closest('.adv-go')) { const tab = document.querySelector('#tabbar [data-tab="menu"]'); if (tab) tab.click(); }
  });
  // 능력치 버튼: 꾹 누르면 연속
  let holdT = null;
  function buy(k) {
    if (E.upgrade(st, k)) { Sound.tap(1); S.touch(); renderPanel(); topBar(); return true; }
    return false;
  }
  document.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.adv-buy');
    if (!b || b.disabled || !st) return;
    const k = b.dataset.up;
    buy(k);
    let n = 0;
    clearInterval(holdT);
    holdT = setInterval(() => { n++; if (n < 4) return; if (!buy(k)) clearInterval(holdT); }, 90);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => document.addEventListener(ev, () => clearInterval(holdT)));

  function doRoll(times) {
    const got = [];
    for (let i = 0; i < times; i++) {
      const r = E.roll(st);
      if (r.err) { if (!got.length) Kit.pop($('#screen-adv'), $('#screen-adv').clientWidth / 2, $('#screen-adv').clientHeight * 0.5, r.err === 'full' ? '가방이 꽉 찼어요! 분해해 주세요' : '🎟 뽑기권이 없어요', { size: 18, color: '#ff8a8a' }); break; }
      got.push(r);
    }
    if (!got.length) return;
    S.touch(); S.flush(true);
    const best = Math.max(...got.map((r) => r.item.grade));
    best >= 3 ? Sound.win() : best >= 2 ? Sound.gold() : Sound.good();
    if (best >= 2) Kit.vibrate([30, 40, 60]);
    const m = document.createElement('div');
    m.className = 'modal howto';
    m.innerHTML = `<div class="modal-card adv-gacha-res"><h3>${best >= 3 ? '🌟 전설!!' : best >= 2 ? '✨ 영웅!' : '🎟 뽑기 결과'}</h3>
      <div class="gres">${got.map((r, i) => `<div class="gr" style="--gc:${D.grades[r.item.grade].color};animation-delay:${i * 0.06}s"><div>${D.gear[r.item.slot].icon}</div><small>${esc(r.item.name)}</small><span class="gtag">${D.grades[r.item.grade].name}</span>${r.equipped ? '<em>장착!</em>' : ''}</div>`).join('')}</div>
      <button class="btn-big">확인</button></div>`;
    m.querySelector('button').onclick = () => m.remove();
    $('#app').appendChild(m);
    if (best >= 3) Kit.confetti(m);
    renderPanel(); topBar();
  }

  // ---------- 전투 그리기 ----------
  let view = null;
  function ensureView() {
    const host = $('#adv-canvas-host');
    if (!host) return null;
    if (!view) view = Kit.canvas(host);
    return view;
  }
  const ZONE_BG = [['#ffe9b0', '#ffc8d6'], ['#c9ecff', '#9fd2ff'], ['#e6dcff', '#c8b6ff'], ['#d8f5d0', '#a8e39a'], ['#ffe0c8', '#ffb38a'], ['#d6d6e8', '#a9a9c9']];
  Kit.loop((dt) => {
    if (!ready || !isActive()) return;
    const v = ensureView();
    if (!v) return;
    const c = v.ctx, w = v.w, h = v.h;
    hitAnim = Math.max(0, hitAnim - dt * 6); hurtAnim = Math.max(0, hurtAnim - dt * 4); clearAnim = Math.max(0, clearAnim - dt);
    const zi = Math.floor((st.stage - 1) / E.N.bossEvery) % ZONE_BG.length;
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, ZONE_BG[zi][0]); g.addColorStop(1, ZONE_BG[zi][1]);
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(43,33,64,.12)'; c.fillRect(0, h * 0.78, w, h * 0.22);
    const t = E.stats(st), b = st.b, en = E.enemyOf(st.stage, b.idx);
    // 요셉
    const hx = w * 0.24 + hitAnim * 16, hy = h * 0.55, hs = Math.min(110, h * 0.5);
    const face = hurtAnim > 0.5 ? HERO.hurt : clearAnim > 0 ? HERO.win : HERO.idle;
    c.save(); c.globalAlpha = 0.2; c.fillStyle = '#000'; c.beginPath(); c.ellipse(hx, h * 0.8, hs * 0.4, 8, 0, 0, Math.PI * 2); c.fill(); c.restore();
    Kit.drawFace(c, imgs[face], hx, hy - Math.abs(Math.sin(Date.now() / 260)) * 6, hs, hitAnim * 0.15);
    // 적
    const ex = w * 0.74 - hitAnim * 6, ey = h * 0.55, es = en.boss ? hs * 1.3 : hs * 0.9;
    c.save(); c.globalAlpha = 0.2; c.fillStyle = '#000'; c.beginPath(); c.ellipse(ex, h * 0.8, es * 0.4, 8, 0, 0, Math.PI * 2); c.fill(); c.restore();
    c.save(); c.translate(ex, ey + Math.sin(Date.now() / 300) * 4); if (hitAnim > 0.5) c.rotate(0.12);
    c.font = `${es}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(en.icon, 0, 0); c.restore();
    // 이름·체력바
    const bar = (x, y, bw, frac, col) => {
      c.fillStyle = 'rgba(43,33,64,.85)'; c.fillRect(x - bw / 2 - 2, y - 2, bw + 4, 12);
      c.fillStyle = '#fff'; c.fillRect(x - bw / 2, y, bw, 8);
      c.fillStyle = col; c.fillRect(x - bw / 2, y, bw * Math.max(0, Math.min(1, frac)), 8);
    };
    bar(hx, h * 0.14, w * 0.3, b.php / t.hp, '#5fd068');
    bar(ex, h * 0.14, w * 0.3, b.ehp / en.hp, en.boss ? '#ff5c8a' : '#ff9f1c');
    c.font = '800 13px sans-serif'; c.textAlign = 'center'; c.fillStyle = '#2b2140';
    c.fillText(`${nick() || '요셉'}`, hx, h * 0.1);
    c.fillText(`${en.boss ? '👑 ' : ''}${en.name}`, ex, h * 0.1);
    // 진행 점 / 보스 시간
    if (en.boss) {
      c.fillStyle = b.bt < 8 ? '#e8454f' : '#2b2140'; c.font = '900 16px sans-serif';
      c.fillText(`⏱ ${Math.max(0, b.bt).toFixed(1)}초`, w / 2, h * 0.92);
    } else {
      for (let i = 0; i < E.N.perStage; i++) {
        c.beginPath(); c.arc(w / 2 + (i - 4.5) * 14, h * 0.92, 4.5, 0, Math.PI * 2);
        c.fillStyle = i < b.idx ? '#2b2140' : 'rgba(43,33,64,.25)'; c.fill();
      }
    }
    // 떠오르는 숫자
    for (let i = fx.length - 1; i >= 0; i--) {
      const f = fx[i]; f.life -= dt; f.y -= dt * 0.18;
      if (f.life <= 0) { fx.splice(i, 1); continue; }
      c.globalAlpha = Math.min(1, f.life * 2);
      c.font = `900 ${f.crit ? 24 : f.coin ? 15 : 17}px sans-serif`;
      c.lineWidth = 4; c.strokeStyle = '#2b2140';
      c.strokeText(f.txt, f.x * w, f.y * h);
      c.fillStyle = f.hurt ? '#ff6b6b' : f.crit ? '#ffd84d' : f.coin ? '#ffe27a' : '#fff';
      c.fillText(f.txt, f.x * w, f.y * h);
      c.globalAlpha = 1;
    }
    if (fx.length > 40) fx.splice(0, fx.length - 40);
  });

  // ---------- 미니게임 연결 ----------
  // info = { id, base, hard, score, prev, isBest, lower }
  function onGame(info) {
    if (!ready || !st) return null;
    const r = E.onGame(st, info, Date.now(), Leaderboard.uid(), soloGames());
    S.touch(); S.flush(true); badge();
    return { coins: r.coins, coinsTxt: num(r.coins), done: r.done, limit: r.limit };
  }
  function onMulti(id) {
    if (!ready || !st) return null;
    const r = E.onMulti(st, id, Date.now(), Leaderboard.uid(), soloGames());
    S.touch(); S.flush(true); badge();
    if (r.done.length) Kit.pop(document.getElementById('app'), document.getElementById('app').clientWidth / 2, 120, `🎯 미션 완료! ${r.done[0]}`, { size: 16, color: '#ffd84d', dur: 2000 });
    return r;
  }

  window.Adv = { show, onGame, onMulti, reload, badge, num, state: () => st };
  if (window.__TEST) window.__adv = { E, get st() { return st; }, setStage(n) { st.stage = n; st.maxClear = Math.max(st.maxClear, n - 1); st.b = null; E.fix(st, Date.now()); } };
  init();
})();

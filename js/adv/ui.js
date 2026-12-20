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
  let imgs = {};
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
    if (vis && window.AdvBattle) {
      const en = E.enemyOf(st.stage, st.b.idx);
      AdvBattle.event(e, { num, icon: lastIcon || en.icon });
    }
    if (e.t === 'kill') { if (vis) topBar(); }
    else if (e.t === 'clear') { if (vis) { Sound.good(); if (e.stage % 10 === 0) Sound.win(); topBar(); } badge(); }
    else if (e.t === 'fail') { if (vis) { Sound.bad(); topBar(); } }
    else if (e.t === 'retry') { if (vis) topBar(); }
  }
  let lastIcon = null;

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
    $('#adv-money').innerHTML = `<span>💰 <b>${num(st.coins)}</b></span><span>💎 <b>${num(st.stones)}</b></span><span>🎟 <b>${num(st.tickets)}</b></span>`;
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
        <button class="adv-buy" data-up="${k}" ${max || st.coins < c ? 'disabled' : ''}>${max ? 'MAX' : `💰 ${num(c)}`}</button></div>`;
    }).join('') + `</div><p class="adv-tip">💡 버튼을 꾹 누르면 연속으로 올라가요 · 💰 코인은 싸우거나 미니게임을 하면 생겨요</p>`;
  }

  function gname(it) { return `${D.gear[it.slot].icon} ${it.name}${it.plus ? ` +${it.plus}` : ''}`; }
  let gearView = 'bag';   // 'bag' | 'fuse'
  function gachaBox() {
    const g = E.gachaLevel(st);
    const frac = g.max ? 1 : (g.pulls - g.from) / (g.next - g.from);
    return `<div class="gbox">
      <div class="gb-top"><div class="gb-lv">뽑기 <b>Lv.${g.lv}</b></div>
        <div class="gb-bar"><i style="width:${(frac * 100).toFixed(1)}%"></i><span>${g.max ? '최고 레벨!' : `${g.pulls - g.from}/${g.next - g.from} → Lv.${g.lv + 1}`}</span></div>
        <button class="gb-info" data-rates="1" aria-label="확률표">확률표</button></div>
      <div class="gb-rates">${g.rates.map((r, i) => `<span style="--gc:${D.grades[i].color}">${D.grades[i].name} <b>${(r * 100).toFixed(1).replace(/\.0$/, '')}%</b></span>`).join('')}</div>
      <div class="gacha"><button class="btn-big adv-roll" data-roll="1" ${st.tickets < 1 ? 'disabled' : ''}>🎟 1번 뽑기</button>
      <button class="btn-sub adv-roll" data-roll="10" ${st.tickets < 10 ? 'disabled' : ''}>🎟 10번 뽑기</button></div>
      <p class="adv-tip">가진 뽑기권 <b>${st.tickets}장</b> · 뽑기권은 미션에서 받아요</p></div>`;
  }
  function gearHtml() {
    const slots = E.SLOTS.map((k) => {
      const it = E.equipped(st, k), meta = D.gear[k];
      if (!it) return `<div class="gslot none"><div class="gs-ic">${meta.icon}</div><div><b>${meta.name}</b><div class="ar-sub">비어 있음</div></div></div>`;
      const g = D.grades[it.grade];
      return `<div class="gslot g${it.grade}" data-item="${it.id}" style="--gc:${g.color}"><div class="gs-ic">${meta.icon}</div><div class="gs-main"><b>${esc(it.name)}${it.plus ? ` +${it.plus}` : ''}</b><div class="ar-sub"><span class="gtag">${g.name}</span> ${meta.stat} +${pct(E.gearBonus(it) * (k === 'shoes' ? 0.4 : 1))}</div></div></div>`;
    }).join('');
    const sw = `<div class="gview"><button data-gv="bag" class="${gearView === 'bag' ? 'active' : ''}">🎒 가방 ${st.inv.length}/${E.N.invMax}</button><button data-gv="fuse" class="${gearView === 'fuse' ? 'active' : ''}">🔮 합성${fuseCount() ? ` <i>${fuseCount()}</i>` : ''}</button></div>`;
    if (gearView === 'fuse') return `<div class="gslots">${slots}</div>${sw}${fuseHtml()}`;
    const inv = st.inv.slice().sort((a, b) => b.grade - a.grade || b.plus - a.plus || a.slot.localeCompare(b.slot));
    const eq = new Set(E.SLOTS.map((k) => st.gear[k]));
    const cells = inv.map((it) => `<button class="gcell g${it.grade}${eq.has(it.id) ? ' on' : ''}" data-item="${it.id}" style="--gc:${D.grades[it.grade].color}">${D.gear[it.slot].icon}<small>${it.plus ? '+' + it.plus : ''}</small></button>`).join('');
    return `<div class="gslots">${slots}</div>${gachaBox()}${sw}
      <div class="ginv-head"><span></span><button class="btn-ghost adv-dis-low">일반·희귀 한 번에 분해</button></div>
      <div class="ginv">${cells || '<p class="empty">아직 장비가 없어요. 위에서 뽑아봐요!</p>'}</div>`;
  }
  // 합성할 수 있는 묶음 수
  function fuseCount() {
    let n = 0;
    for (const sl of E.SLOTS) for (let g = 0; g < 4; g++) n += Math.floor(E.fusable(st, sl, g).length / E.FUSE_N);
    return n;
  }
  function fuseHtml() {
    const rows = [];
    for (let g = 0; g < 4; g++) for (const sl of E.SLOTS) {
      const have = E.fusable(st, sl, g).length;
      if (!have) continue;
      const ok = have >= E.FUSE_N, to = D.grades[g + 1];
      rows.push(`<div class="frow${ok ? ' ready' : ''}" style="--gc:${D.grades[g].color};--gc2:${to.color}">
        <div class="f-in">${D.gear[sl].icon}<span class="gtag">${D.grades[g].name}</span></div>
        <div class="f-cnt"><div class="f-dots">${Array.from({ length: E.FUSE_N }, (_, i) => `<i class="${i < Math.min(have, E.FUSE_N) ? 'on' : ''}"></i>`).join('')}</div><small>${have}개 있음</small></div>
        <div class="f-arrow">➜</div>
        <div class="f-out">${D.gear[sl].icon}<span class="gtag" style="--gc:${to.color}">${to.name}</span></div>
        <button class="f-go" data-fuse="${sl}:${g}" ${ok ? '' : 'disabled'}>합성</button></div>`);
    }
    return `<div class="fhead"><p>같은 부위·같은 등급 <b>${E.FUSE_N}개</b> → 한 등급 위 <b>1개</b><br><span class="myth">전설 ${E.FUSE_N}개 → 🌈 신화</span> (뽑기로는 안 나와요)</p>
      <button class="btn-big f-all" ${fuseCount() ? '' : 'disabled'}>전부 합성 (${fuseCount()}번)</button></div>
      ${rows.join('') || '<p class="empty">합성할 장비가 없어요. 뽑기로 모아봐요!</p>'}
      <p class="adv-tip">장착 중인 장비는 재료로 안 써요 · 재료에 강화로 쓴 💎는 절반 돌려받아요</p>`;
  }
  function showRates() {
    const g = E.gachaLevel(st);
    const m = document.createElement('div');
    m.className = 'modal howto';
    m.innerHTML = `<div class="modal-card rates-card"><h3>🎟 뽑기 확률표</h3>
      <p>많이 뽑을수록 뽑기 레벨이 오르고, 좋은 등급이 잘 나와요</p>
      <div class="rt-wrap"><table class="rt"><thead><tr><th>레벨</th><th>누적</th>${D.grades.slice(0, 4).map((x) => `<th style="color:${x.color}">${x.name}</th>`).join('')}</tr></thead>
      <tbody>${E.GACHA_RATE.map((r, i) => `<tr class="${i + 1 === g.lv ? 'me' : ''}"><td>Lv.${i + 1}</td><td>${E.GACHA_LV[i]}번</td>${r.map((x) => `<td>${(x * 100).toFixed(1).replace(/\.0$/, '')}%</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="rt-note">🌈 <b>신화</b>는 뽑기로 안 나오고, 같은 부위 전설 ${E.FUSE_N}개를 합성하면 만들어져요.<br>지금 <b>Lv.${g.lv}</b> · 지금까지 ${g.pulls}번 뽑았어요</p>
      <button class="btn-big">닫기</button></div>`;
    m.querySelector('.btn-big').onclick = () => m.remove();
    m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    $('#app').appendChild(m);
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

  function rew(r) { return [r.tickets ? `🎟${r.tickets}` : '', r.stones ? `💎${r.stones}` : '', r.coins ? `💰${num(r.coins)}` : ''].filter(Boolean).join(' '); }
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
      <p>${h ? h + '시간 ' : ''}${mi}분 동안</p>${o.to > o.from ? `<div class="adv-off-st">🏁 스테이지 ${o.from} → <b>${o.to}</b></div>` : ''}<div class="adv-off">💰 +${num(o.coins)}</div>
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
    const gv = e.target.closest('[data-gv]');
    if (gv) { gearView = gv.dataset.gv; Sound.pop(); renderPanel(); const sw = $('#adv-panel .gview'); if (sw) sw.scrollIntoView({ block: 'nearest' }); return; }
    if (e.target.closest('[data-rates]')) { showRates(); return; }
    const fz = e.target.closest('[data-fuse]');
    if (fz) { const [sl, g] = fz.dataset.fuse.split(':'); doFuse(sl, +g); return; }
    if (e.target.closest('.f-all')) { doFuseAll(); return; }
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
      if (r.err) { if (!got.length) Kit.pop($('#screen-adv'), $('#screen-adv').clientWidth / 2, $('#screen-adv').clientHeight * 0.5, r.err === 'full' ? '가방이 꽉 찼어요! 분해하거나 합성해 주세요' : '🎟 뽑기권이 없어요', { size: 18, color: '#ff8a8a' }); break; }
      got.push(r);
    }
    if (!got.length) return;
    S.touch(); S.flush(true);
    const lvUp = Math.max(0, ...got.map((r) => r.lvUp || 0));
    reveal(got, { mode: 'gacha', lvUp, again: times });
    renderPanel(); topBar();
  }
  function doFuse(slot, grade) {
    const r = E.fuse(st, slot, grade);
    if (!r) return;
    S.touch(); S.flush(true);
    reveal([r], { mode: 'fuse', used: r.used });
    renderPanel(); topBar();
  }
  function doFuseAll() {
    const rs = E.fuseAll(st);
    if (!rs.length) return;
    S.touch(); S.flush(true);
    // 최종 결과만(다음 합성 재료로 쓰인 건 빼고) 보여줌
    const alive = new Set(st.inv.map((x) => x.id));
    const final = rs.filter((r) => alive.has(r.item.id));
    reveal(final, { mode: 'fuse', used: rs[0].used, many: rs.length });
    renderPanel(); topBar();
  }

  // ---------- 뽑기·합성 연출 ----------
  // 1) 상자(또는 재료 3개)가 흔들리며 빛남 → 2) 펑! → 3) 카드가 하나씩 뒤집힘. 화면을 누르면 건너뜀
  function reveal(list, opt) {
    const best = Math.max(...list.map((r) => r.item.grade));
    const bc = D.grades[best].color;
    const m = document.createElement('div');
    m.className = 'gx' + (best >= 3 ? ' legend' : '') + (best >= 4 ? ' myth' : '');
    m.style.setProperty('--bc', bc);
    const stage1 = opt.mode === 'fuse'
      ? `<div class="gx-fuse">${opt.used.map((u, i) => `<div class="gx-mat m${i}" style="--gc:${D.grades[u.grade].color}">${D.gear[u.slot].icon}</div>`).join('')}<div class="gx-core"></div></div>`
      : `<div class="gx-box"><div class="gx-lid">🎁</div></div>`;
    m.innerHTML = `<div class="gx-rays"></div><div class="gx-stage">${stage1}</div>
      <div class="gx-cards n${Math.min(list.length, 10)}" hidden>${list.map((r) => {
        const g = D.grades[r.item.grade];
        return `<div class="gx-card g${r.item.grade}" style="--gc:${g.color}"><div class="gx-in"><div class="gx-back">?</div>
          <div class="gx-front"><div class="gx-ic">${D.gear[r.item.slot].icon}</div><div class="gx-nm">${esc(r.item.name)}</div><span class="gtag">${g.name}</span>${r.equipped ? '<em>장착!</em>' : ''}</div></div></div>`;
      }).join('')}</div>
      <div class="gx-msg" hidden></div>
      <div class="gx-btns" hidden><button class="btn-big gx-ok">확인</button>${opt.mode === 'gacha' ? `<button class="btn-sub gx-again" ${st.tickets < opt.again ? 'disabled' : ''}>🎟 한 번 더${opt.again > 1 ? ' (10)' : ''}</button>` : ''}</div>
      <div class="gx-skip">화면을 누르면 건너뛰어요</div>`;
    $('#app').appendChild(m);
    const cards = [...m.querySelectorAll('.gx-card')];
    let phase = 1, timers = [];
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    Sound.tick && Sound.tick();
    // 1단계: 흔들기 (좋은 게 있으면 더 오래, 색이 비침)
    const shakeMs = best >= 3 ? 1500 : best >= 2 ? 1100 : 800;
    later(() => { if (best >= 2) m.classList.add('tease'); Sound.tick && Sound.tick(); }, shakeMs * 0.45);
    later(burst, shakeMs);
    function burst() {
      if (phase !== 1) return;
      phase = 2;
      m.classList.add('burst');
      best >= 3 ? Sound.win() : Sound.gold();
      Kit.vibrate(best >= 3 ? [40, 30, 80] : 30);
      later(() => {
        m.querySelector('.gx-stage').hidden = true;
        m.querySelector('.gx-cards').hidden = false;
        flipAll(false);
      }, 260);
    }
    function flipAll(instant) {
      phase = 3;
      // 낮은 등급부터 순서대로, 높은 등급은 조금 더 뜸 들이고
      const order = cards.map((c, i) => [i, list[i].item.grade]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
      let t = 150;
      order.forEach(([i, g]) => {
        const c = cards[i];
        if (instant) { c.classList.add('open'); return; }
        t += g >= 3 ? 520 : g >= 2 ? 260 : 110;
        later(() => {
          c.classList.add('open');
          if (g >= 3) { Sound.win(); Kit.vibrate([30, 30, 60]); Kit.confetti(m, 40); } else if (g >= 2) Sound.gold(); else Sound.pop();
        }, t);
      });
      later(done, instant ? 0 : t + 350);
    }
    function done() {
      if (phase === 4) return;
      phase = 4;
      cards.forEach((c) => c.classList.add('open'));
      const msg = m.querySelector('.gx-msg');
      const parts = [];
      if (opt.lvUp) parts.push(`🎉 뽑기 <b>Lv.${opt.lvUp}</b>! 좋은 등급 확률이 올랐어요`);
      if (opt.many) parts.push(`🔮 ${opt.many}번 합성했어요`);
      if (best >= 4) parts.push('🌈 <b>신화</b> 장비 탄생!!');
      if (parts.length) { msg.innerHTML = parts.join('<br>'); msg.hidden = false; }
      m.querySelector('.gx-btns').hidden = false;
      m.querySelector('.gx-skip').hidden = true;
    }
    m.addEventListener('click', (e) => {
      if (e.target.closest('.gx-ok')) { timers.forEach(clearTimeout); m.remove(); return; }
      if (e.target.closest('.gx-again')) { timers.forEach(clearTimeout); m.remove(); doRoll(opt.again); return; }
      if (phase === 1) { timers.forEach(clearTimeout); timers = []; burst(); }
      else if (phase === 3) { timers.forEach(clearTimeout); timers = []; flipAll(true); }
    });
  }

  // ---------- 전투 그리기 (battle.js) ----------
  let view = null;
  function ensureView() {
    const host = $('#adv-canvas-host');
    if (!host) return null;
    if (!view) view = Kit.canvas(host);
    return view;
  }
  Kit.loop((dt) => {
    if (!ready || !isActive() || !window.AdvBattle) return;
    const v = ensureView();
    if (!v) return;
    const t = E.stats(st), b = st.b, en = E.enemyOf(st.stage, b.idx);
    lastIcon = en.icon;
    const w = E.equipped(st, 'weapon');
    AdvBattle.draw(v.ctx, v.w, v.h, dt, {
      zone: Math.floor((st.stage - 1) / E.N.bossEvery), stage: st.stage, idx: b.idx, perStage: E.N.perStage,
      boss: en.boss, icon: en.icon, name: en.name, eFrac: Math.max(0, b.ehp / en.hp), pFrac: Math.max(0, b.php / t.hp), bossT: b.bt,
      hero: { idle: imgs[HERO.idle], hurt: imgs[HERO.hurt], win: imgs[HERO.win] }, nick: nick() || '요셉',
      weapon: w ? D.gear.weapon.icon : null, num
    });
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

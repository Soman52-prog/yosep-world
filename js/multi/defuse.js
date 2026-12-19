// 요셉 폭탄 해체 (협동, 2~6명)
// 한 명(해체 담당)만 폭탄을 보고, 나머지는 설명서만 본다. 말로 설명하면서 시간 안에 모듈 3개를 다 풀면 성공.
// 성공하면 해체 담당이 다음 사람으로 바뀌고 다음 폭탄(시간이 더 짧음). 실수 3번이거나 시간이 다 되면 펑 → 끝.
// room.df = { n(몇 번째 폭탄), id, defuser, dur(ms), phase:'live'|'clear'|'boom', strikes, solved:{w,k,b}, cleared,
//             spec:{ wires:[색], keys:{col, faces:[화면 순서]}, btn:{color,label,strip} } }
// 해체 담당 폰이 정답을 판단해서 solved / strikes를 올리고, 방장 폰이 시간·성공·폭발을 판정한다.
(function () {
  const STRIKES = 3;
  const DUR0 = 180000, DUR_STEP = 20000, DUR_MIN = 90000;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- 모듈 규칙 (설명서와 정답 판단이 같은 데이터를 씀) ----------
  const COLORS = { R: ['빨강', '#e8454f'], B: ['파랑', '#3a6fe0'], Y: ['노랑', '#ffd84d'], G: ['초록', '#47b85a'], K: ['검정', '#2b2140'], W: ['하양', '#ffffff'] };
  const cnt = (w, c) => w.filter((x) => x === c).length;
  const first = (w, c) => w.indexOf(c);
  const lastOf = (w, c) => w.lastIndexOf(c);
  // 각 개수별 규칙: [설명, 조건(w), 자를 선 번호(w)] — 위에서부터 처음 맞는 규칙
  const WIRE_RULES = {
    3: [
      ['빨강이 하나도 없으면', (w) => cnt(w, 'R') === 0, () => 1, '가운데 선'],
      ['맨 위 선이 노랑이면', (w) => w[0] === 'Y', (w) => w.length - 1, '맨 아래 선'],
      ['그 밖에는', () => true, (w) => first(w, 'R'), '첫 번째 빨강 선']
    ],
    4: [
      ['파랑이 2개 이상이면', (w) => cnt(w, 'B') >= 2, (w) => lastOf(w, 'B'), '마지막 파랑 선'],
      ['검정이 있으면', (w) => cnt(w, 'K') > 0, () => 0, '맨 위 선'],
      ['맨 아래 선이 하양이면', (w) => w[3] === 'W', () => 2, '세 번째 선'],
      ['그 밖에는', () => true, () => 1, '두 번째 선']
    ],
    5: [
      ['노랑이 하나도 없으면', (w) => cnt(w, 'Y') === 0, () => 3, '네 번째 선'],
      ['빨강과 초록이 둘 다 있으면', (w) => cnt(w, 'R') > 0 && cnt(w, 'G') > 0, (w) => first(w, 'G'), '첫 번째 초록 선'],
      ['맨 위 선과 맨 아래 선 색이 같으면', (w) => w[0] === w[4], () => 4, '맨 아래 선'],
      ['그 밖에는', () => true, () => 1, '두 번째 선']
    ],
    6: [
      ['하양이 3개 이상이면', (w) => cnt(w, 'W') >= 3, (w) => first(w, 'W'), '첫 번째 하양 선'],
      ['빨강이 딱 1개면', (w) => cnt(w, 'R') === 1, (w) => first(w, 'R'), '그 빨강 선'],
      ['맨 아래 선이 검정이면', (w) => w[5] === 'K', () => 4, '다섯 번째 선'],
      ['그 밖에는', () => true, () => 2, '세 번째 선']
    ]
  };
  const wireAnswer = (w) => { for (const r of WIRE_RULES[w.length]) if (r[1](w)) return r[2](w); return 0; };

  // 얼굴 키패드: 4개 열. 폭탄에 나온 얼굴 4개가 전부 들어 있는 열은 딱 하나 → 그 열의 위→아래 순서로 누르기
  const KEY_COLS = [
    ['sleep_bus', 'mango_hoodie', 'hand_stop', 'dandelion', 'cookie_fisheye', 'mouth_open'],
    ['flower_crown', 'sleep_bus', 'upside_grin', 'cap_receipt', 'hand_stop', 'river_cheer'],
    ['germany_smirk', 'running_scream', 'mango_hoodie', 'flower_crown', 'store_smile', 'upside_grin'],
    ['filter_point', 'dandelion', 'store_smile', 'baby_hanbok', 'running_scream', 'overhead_look']
  ];
  const KEY_FACES = [...new Set(KEY_COLS.flat())];

  // 큰 버튼
  const BTN_COLORS = ['R', 'B', 'Y', 'W'];
  const BTN_LABELS = ['누르기', '멈춰', '폭발', '요셉'];
  const BTN_RULES = [
    ['파랑 버튼에 "멈춰"라고 써 있으면', (b) => b.color === 'B' && b.label === '멈춰', 'hold'],
    ['"요셉"이라고 써 있으면', (b) => b.label === '요셉', 'tap'],
    ['빨강 버튼이면', (b) => b.color === 'R', 'hold'],
    ['노랑 버튼에 "폭발"이라고 써 있으면', (b) => b.color === 'Y' && b.label === '폭발', 'tap'],
    ['하양 버튼이면', (b) => b.color === 'W', 'hold'],
    ['그 밖에는', () => true, 'tap']
  ];
  const STRIP = { B: 4, R: 3, Y: 5, W: 1 };     // 꾹 누르면 나오는 띠 색 → 숫자가 이것일 때 떼기
  const btnAnswer = (b) => { for (const r of BTN_RULES) if (r[1](b)) return r[2]; return 'tap'; };
  const STRIP_STEP = 700;                       // 띠 숫자가 바뀌는 간격(ms) 1→5→1…

  function makeSpec() {
    const n = 3 + Math.floor(Math.random() * 4);
    const keys = Object.keys(COLORS);
    let wires;
    do { wires = Array.from({ length: n }, () => Kit.pick(keys)); } while (n === 3 && cnt(wires, 'R') === 0 && Math.random() < 0.3);
    // 3개짜리에서 '첫 번째 빨강'이 필요한데 빨강이 없는 경우는 규칙상 생기지 않음 (빨강 없으면 1번 규칙)
    let col, faces;
    for (let t = 0; t < 200; t++) {
      col = Math.floor(Math.random() * 4);
      faces = KEY_COLS[col].slice().sort(() => Math.random() - 0.5).slice(0, 4);
      const others = KEY_COLS.filter((c, i) => i !== col && faces.every((f) => c.includes(f)));
      if (!others.length) break;
    }
    const btn = { color: Kit.pick(BTN_COLORS), label: Kit.pick(BTN_LABELS), strip: Kit.pick(Object.keys(STRIP)) };
    return { wires, keys: { col, faces }, btn };
  }

  // ---------- 방장 ----------
  let H = { lock: 0, id: null, start: 0, phaseAt: 0 };
  const newId = () => Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const order = (room, ctx) => ctx.active(room).map((p) => p.uid);

  function bombPatch(n, defuser, cleared) {
    return { n, id: newId(), defuser, dur: Math.max(DUR_MIN, DUR0 - (n - 1) * DUR_STEP), phase: 'live', strikes: 0, solved: null, cleared, spec: makeSpec() };
  }

  function begin(room, ctx) {
    const act = order(room, ctx);
    H = { lock: Date.now() + 1500, id: null, start: 0, phaseAt: 0 };
    return { df: bombPatch(1, act[0], 0) };
  }

  function hostTick(room, ctx) {
    const d = room.df;
    if (!d) return;
    const now = Date.now();
    if (now < H.lock) return;
    if (H.id !== d.id) { H.id = d.id; H.start = now; H.phaseAt = now; }
    const act = order(room, ctx);
    if (d.phase === 'live') {
      // 해체 담당이 나가면 다른 사람이 이어받음
      if (!act.includes(d.defuser) && act.length) {
        H.lock = now + 600;
        ctx.update('df', { defuser: act[0] });
        return;
      }
      const s = d.solved || {};
      if (s.w && s.k && s.b) {
        H.lock = now + 800; H.phaseAt = now;
        ctx.update('df', { phase: 'clear', cleared: (d.cleared || 0) + 1 });
      } else if ((d.strikes || 0) >= STRIKES || now - H.start >= d.dur + 400) {
        H.lock = now + 800; H.phaseAt = now;
        ctx.update('df', { phase: 'boom', why: (d.strikes || 0) >= STRIKES ? 'strike' : 'time' });
      }
    } else if (d.phase === 'clear' && now - H.phaseAt >= 3200) {
      // 다음 폭탄: 해체 담당은 다음 사람
      const i = act.indexOf(d.defuser);
      const next = act.length ? act[(i + 1) % act.length] : d.defuser;
      H.lock = now + 1200;
      ctx.update('', { df: bombPatch((d.n || 1) + 1, next, d.cleared || 0) });
    } else if (d.phase === 'boom' && now - H.phaseAt >= 2600) {
      H.lock = now + 5000;
      ctx.update('', { state: 'over' });
    }
  }

  // ---------- 화면 ----------
  function create(root, ctx) {
    root.innerHTML = `
      <div class="g-df">
        <div class="df-top">
          <div class="df-box">💣 <b class="df-n">1</b>번째</div>
          <div class="df-box df-time">⏱ <b>3:00</b></div>
          <div class="df-box df-x"></div>
        </div>
        <div class="df-role"></div>
        <div class="df-body"></div>
        <div class="df-overlay" hidden></div>
      </div>`;
    const wrap = root.querySelector('.g-df');
    const body = root.querySelector('.df-body');
    const role = root.querySelector('.df-role');
    const elN = root.querySelector('.df-n');
    const elTime = root.querySelector('.df-time b');
    const elX = root.querySelector('.df-x');
    const overlay = root.querySelector('.df-overlay');
    Kit.images(KEY_FACES.concat(['smug_filter', 'river_cheer', 'squish_hands']));
    const me = ctx.me.uid;

    let room = null, d = null, viewKey = '', bombId = null, lseen = 0, destroyed = false, over = false;
    let L = null;          // 해체 담당 폰의 이번 폭탄 상태
    let lastStrikes = 0, lastPhase = '', page = 0;

    function resetLocal() { L = { cut: {}, kp: 0, strikes: 0, sent: {}, hold: null }; }
    resetLocal();

    // ---- 해체 담당 화면 ----
    function renderBomb() {
      const sp = d.spec;
      body.innerHTML = `
        <div class="df-bomb">
          <div class="df-mod" data-m="w"><div class="df-led"></div><div class="df-mt">✂️ 전선</div>
            <div class="df-wires">${sp.wires.map((c, i) => `<button class="df-wire" data-i="${i}" style="--c:${COLORS[c][1]}"><span></span><i>${i + 1}</i></button>`).join('')}</div>
          </div>
          <div class="df-mod" data-m="k"><div class="df-led"></div><div class="df-mt">🔢 얼굴 키패드</div>
            <div class="df-keys">${sp.keys.faces.map((f) => `<button class="df-key" data-f="${f}"><img src="${Kit.face(f)}" alt=""><i></i></button>`).join('')}</div>
          </div>
          <div class="df-mod" data-m="b"><div class="df-led"></div><div class="df-mt">🔴 큰 버튼</div>
            <div class="df-btnrow">
              <button class="df-big" style="--c:${COLORS[sp.btn.color][1]}" data-light="${sp.btn.color === 'W' || sp.btn.color === 'Y' ? 1 : 0}">${esc(sp.btn.label)}</button>
              <div class="df-strip"><b></b></div>
            </div>
          </div>
        </div>`;
      paintSolved();
    }
    function paintSolved() {
      const s = (d && d.solved) || {};
      body.querySelectorAll('.df-mod').forEach((m) => m.classList.toggle('ok', !!s[m.dataset.m] || !!L.sent[m.dataset.m]));
    }

    function strike(e, msg) {
      L.strikes = Math.max(L.strikes, d.strikes || 0) + 1;
      ctx.update('df', { strikes: L.strikes });
      Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(200);
      const r = wrap.getBoundingClientRect();
      Kit.pop(wrap, e ? e.clientX - r.left : r.width / 2, e ? e.clientY - r.top - 30 : r.height / 2, msg || '❌ 틀렸다!', { color: '#ff5c5c', size: 28 });
    }
    function solve(m) {
      if (L.sent[m]) return;
      L.sent[m] = true;
      ctx.update('df/solved', { [m]: true });
      Sound.good(); Kit.vibrate(30);
      paintSolved();
    }
    const live = () => room && room.state === 'play' && d && d.phase === 'live' && d.defuser === me;
    const done = (m) => L.sent[m] || ((d.solved || {})[m]);

    function onDown(e) {
      if (!live()) return;
      const w = e.target.closest('.df-wire');
      if (w) {
        e.preventDefault();
        const i = +w.dataset.i;
        if (done('w') || L.cut[i]) return;
        L.cut[i] = true; w.classList.add('cut'); Sound.pop();
        if (i === wireAnswer(d.spec.wires)) solve('w'); else strike(e, '❌ 그 선 아니야!');
        return;
      }
      const k = e.target.closest('.df-key');
      if (k) {
        e.preventDefault();
        if (done('k') || k.classList.contains('on')) return;
        const col = KEY_COLS[d.spec.keys.col];
        const want = col.filter((f) => d.spec.keys.faces.includes(f));
        if (k.dataset.f === want[L.kp]) {
          L.kp++; k.classList.add('on'); Sound.note(L.kp);
          if (L.kp >= 4) solve('k');
        } else { k.classList.add('no'); setTimeout(() => k.classList.remove('no'), 400); strike(e, '❌ 순서 틀림!'); }
        return;
      }
      const b = e.target.closest('.df-big');
      if (b) {
        e.preventDefault();
        if (done('b') || L.hold) return;
        try { b.setPointerCapture(e.pointerId); } catch (x) {}
        L.hold = { t: performance.now(), shown: false };
        b.classList.add('down');
      }
    }
    function onUp(e) {
      if (!L.hold) return;
      const b = body.querySelector('.df-big'), strip = body.querySelector('.df-strip');
      const held = performance.now() - L.hold.t, shown = L.hold.shown;
      L.hold = null;
      if (b) b.classList.remove('down');
      if (strip) { strip.classList.remove('on'); strip.style.removeProperty('--c'); strip.querySelector('b').textContent = ''; }
      if (!live() || done('b')) return;
      const ans = btnAnswer(d.spec.btn);
      if (!shown) {             // 바로 뗌 (띠가 나오기 전)
        if (ans === 'tap') solve('b'); else strike(e, '❌ 꾹 눌러야 했어!');
      } else {
        const num = stripNum(held);
        if (ans === 'hold' && num === STRIP[d.spec.btn.strip]) solve('b');
        else strike(e, ans === 'tap' ? '❌ 바로 뗐어야 했어!' : `❌ ${num}일 때 뗐어!`);
      }
    }
    const HOLD_SHOW = 450;    // 이만큼 누르고 있으면 띠가 나옴
    const stripNum = (held) => 1 + (Math.floor((held - HOLD_SHOW) / STRIP_STEP) % 5);
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);

    // ---- 설명서 화면 ----
    const PAGES = { w: '✂️ 전선', k: '🔢 얼굴 키패드', b: '🔴 큰 버튼' };
    function myPages() {
      const readers = ctx.active(room).map((p) => p.uid).filter((u) => u !== d.defuser);
      const i = readers.indexOf(me);
      if (i < 0) return ['w', 'k', 'b'];
      // 설명서 3장을 나눠 가짐 (1명이면 전부, 2명이면 2장+1장, 3명 이상이면 1장씩 — 4명째부터는 겹침)
      const m = Math.min(readers.length, 3);
      return ['w', 'k', 'b'].filter((_, j) => j % m === i % m);
    }
    function pageHtml(p) {
      if (p === 'w') {
        return `<p class="df-tip">선 개수부터 물어봐! 맨 위가 1번. 위에서부터 <b>처음 맞는 규칙</b>대로 딱 하나만 잘라요.</p>` +
          [3, 4, 5, 6].map((n) => `<div class="df-rule"><h4>선이 ${n}개</h4><ol>${WIRE_RULES[n].map((r) => `<li>${r[0]} → <b>${r[3]}</b></li>`).join('')}</ol></div>`).join('') +
          `<p class="df-tip small">색: ${Object.values(COLORS).map((c) => `<i class="df-sw" style="background:${c[1]}"></i>${c[0]}`).join(' ')}</p>`;
      }
      if (p === 'k') {
        return `<p class="df-tip">폭탄에 나온 요셉 얼굴 4개가 <b>전부 들어 있는 줄</b>은 딱 하나! 그 줄의 <b>위→아래 순서</b>대로 누르게 해줘.</p>
          <div class="df-cols">${KEY_COLS.map((c, i) => `<div class="df-col"><b>${'ABCD'[i]}</b>${c.map((f) => `<img src="${Kit.face(f)}" alt="">`).join('')}</div>`).join('')}</div>`;
      }
      return `<p class="df-tip">버튼 색이랑 글자를 물어봐! 위에서부터 <b>처음 맞는 규칙</b>대로.</p>
        <div class="df-rule"><ol>${BTN_RULES.map((r) => `<li>${r[0]} → <b>${r[2] === 'hold' ? '꾹 누르고 있기' : '눌렀다가 바로 떼기'}</b></li>`).join('')}</ol></div>
        <div class="df-rule"><h4>꾹 누르고 있으면 옆에 색 띠와 숫자(1~5)가 나와요</h4><ul>${Object.entries(STRIP).map(([c, n]) => `<li><i class="df-sw" style="background:${COLORS[c][1]}"></i>${COLORS[c][0]} 띠 → 숫자가 <b>${n}</b>일 때 떼기</li>`).join('')}</ul></div>`;
    }
    function renderManual() {
      const ps = myPages();
      if (page >= ps.length) page = 0;
      body.innerHTML = `
        <div class="df-manual">
          ${ps.length > 1 ? `<div class="df-tabs">${ps.map((p, i) => `<button data-pg="${i}" class="${i === page ? 'active' : ''}">${PAGES[p]}</button>`).join('')}</div>` : `<div class="df-tabs one"><button class="active">${PAGES[ps[0]]}</button></div>`}
          <div class="df-page">${pageHtml(ps[page])}</div>
          <p class="df-tip small">📖 내 설명서: ${ps.map((p) => PAGES[p]).join(', ')}${ps.length < 3 ? ' (나머지는 다른 친구가 갖고 있어요)' : ''}</p>
        </div>`;
      paintManualSolved();
    }
    function paintManualSolved() {
      const s = d.solved || {};
      body.querySelectorAll('.df-tabs button[data-pg]').forEach((b) => { const p = myPages()[+b.dataset.pg]; b.classList.toggle('ok', !!s[p]); });
    }
    body.addEventListener('click', (e) => {
      const b = e.target.closest('[data-pg]');
      if (b) { page = +b.dataset.pg; viewKey = ''; update(room); }
    });

    function fmtT(ms) { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

    function update(r) {
      room = r;
      d = room.df;
      if (!d) return;
      if (room.state === 'over') { showOver(); return; }
      if (d.id !== bombId) {
        bombId = d.id; lseen = Date.now(); resetLocal(); lastStrikes = 0; page = 0; viewKey = '';
        overlay.hidden = true; wrap.classList.remove('boom', 'clear');
      }
      elN.textContent = d.n || 1;
      elX.innerHTML = Array.from({ length: STRIKES }, (_, i) => `<i class="${i < (d.strikes || 0) ? 'on' : ''}">✕</i>`).join('');
      const isDef = d.defuser === me;
      const readers = ctx.active(room).map((p) => p.uid).filter((u) => u !== d.defuser);
      const key = [isDef ? 'D' : 'R', d.id, isDef ? '' : myPages().join('') + page + readers.length].join('|');
      if (key !== viewKey) {
        viewKey = key;
        wrap.classList.toggle('defuser', isDef);
        role.innerHTML = isDef
          ? `💣 <b>네가 해체 담당!</b> 설명서는 친구들만 갖고 있어. 폭탄 모양을 말로 설명해줘!`
          : `📖 <b>설명서 담당</b> · 해체 담당 <b>${esc(ctx.name(d.defuser, room))}</b>한테 물어보고 알려줘!`;
        if (isDef) renderBomb(); else renderManual();
      } else if (isDef) paintSolved(); else paintManualSolved();
      if ((d.strikes || 0) > lastStrikes) {
        if (!isDef) { Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(150); }
        lastStrikes = d.strikes || 0;
      }
      if (d.phase !== lastPhase) {
        lastPhase = d.phase;
        if (d.phase === 'clear') {
          wrap.classList.add('clear'); Sound.win();
          overlay.hidden = false;
          overlay.innerHTML = `<div class="df-pop ok"><img src="${Kit.face('river_cheer')}" alt=""><h2>해체 성공! ✅</h2><p>지금까지 <b>${d.cleared}</b>개</p><small>다음 폭탄은 시간이 더 짧아요…</small></div>`;
          Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.4, ['🎉', '✨', '⭐'], 16);
        } else if (d.phase === 'boom') {
          wrap.classList.add('boom'); Sound.boom(); Kit.shake(wrap, true); Kit.vibrate([200, 80, 300]);
          overlay.hidden = false;
          overlay.innerHTML = `<div class="df-pop bad"><div class="df-bang">펑!! 💥</div><img src="${Kit.face('squish_hands')}" alt=""><p>${d.why === 'strike' ? '실수 3번…' : '시간 초과…'}</p></div>`;
          Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.45, ['💥', '🔥', '💨'], 20);
        }
      }
    }

    function showOver() {
      if (over) return;
      over = true;
      const n = d.cleared || 0;
      let best = 0;
      try { best = +localStorage.getItem('yoseph_defuse_best') || 0; if (n > best) localStorage.setItem('yoseph_defuse_best', n); } catch (e) {}
      overlay.hidden = false;
      overlay.innerHTML = `<div class="mp-over">
        <img src="${Kit.face(n ? 'river_cheer' : 'squish_hands')}" alt="">
        <h2>💣 폭탄 ${n}개 해체!</h2>
        <p class="mp-note">${n > best ? '🎉 우리 팀 최고 기록!' : `이 폰 최고 기록: ${Math.max(best, n)}개`}</p>
        <ol>${ctx.active(room).map((p) => `<li class="${p.uid === me ? 'me' : ''}">🙂 ${esc(p.name)}</li>`).join('')}</ol>
        ${ctx.isHost(room) ? '<button class="btn-big mp-again">한 판 더!</button>' : '<p class="mp-note">👑 방장이 한 판 더 누르길 기다리는 중…</p>'}
      </div>`;
      const again = overlay.querySelector('.mp-again');
      if (again) again.onclick = () => { again.disabled = true; ctx.backToLobby(); };
    }

    // 타이머 + 꾹 누르기 띠
    const stopLoop = Kit.loop(() => {
      if (!d || over) return;
      const left = d.phase === 'live' ? d.dur - (Date.now() - lseen) : d.phase === 'boom' ? 0 : null;
      if (left != null) { elTime.textContent = fmtT(left); }
      if (L.hold) {
        const held = performance.now() - L.hold.t;
        const strip = body.querySelector('.df-strip');
        if (held >= HOLD_SHOW && strip) {
          if (!L.hold.shown) { L.hold.shown = true; strip.classList.add('on'); strip.style.setProperty('--c', COLORS[d.spec.btn.strip][1]); Sound.tick && Sound.tick(); }
          strip.querySelector('b').textContent = stripNum(held);
        }
      }
    });

    return {
      update,
      destroy() {
        destroyed = true; stopLoop();
        wrap.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      }
    };
  }

  MultiGames.defuse = {
    id: 'defuse', title: '요셉 폭탄 해체', thumb: 'cap_receipt', min: 2, max: 6,
    desc: '한 명은 폭탄, 나머지는 설명서! 말로 협동해서 해체해라', begin, create, hostTick,
    // 테스트용
    _t: { wireAnswer, btnAnswer, KEY_COLS, STRIP, makeSpec }
  };
})();

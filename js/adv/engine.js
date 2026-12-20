// 요셉 모험 — 게임 규칙 (화면 없음, Node에서도 돌아감)
// 상태(state)는 JSON 하나. 저장·서버 동기화는 store.js, 그리기는 ui.js.
(function (root) {
  const DATA = (typeof module !== 'undefined') ? require('./data.js') : root.AdvData;

  // ---------- 숫자 ----------
  const N = {
    perStage: 10,          // 일반 스테이지 적 수
    bossEvery: 10,         // 10, 20, 30… 보스
    bossTime: 30,          // 보스 제한시간(초)
    // 적 강함 = exp(k × 스테이지^curve): 뒤로 갈수록 오르는 폭이 조금씩 줄어서 매일 꾸준히 몇 스테이지씩 나아감
    enemyHp: 20, hpK: 0.3, curve: 0.85,
    enemyAtk: 3, atkRatio: 0.92,        // 적 공격력은 체력 증가의 0.92제곱만큼
    coinRatio: 0.82,                    // 코인은 적 체력 증가의 0.82제곱만큼
    enemyAtkEvery: 1.6,    // 적 공격 간격(초)
    bossHp: 8, bossAtk: 2,
    coin: 2, bossCoin: 15,
    healOnKill: 0.3,       // 적을 잡을 때마다 최대 체력의 30% 회복
    offlineMax: 8 * 3600, offlineRate: 0.4,
    playLimit: 20,         // 미니게임 판 보상 하루 한도
    playCoin: 250,         // 한 판 = 지금 스테이지 적 250마리 코인 (신기록이면 2배)
    invMax: 40
  };
  // 능력치: 값(레벨) / 비용(레벨 → 다음 레벨)
  const STATS = {
    atk: { name: '공격력', icon: '⚔️', max: 9999, val: (l) => 10 * Math.pow(1.06, l), base: 15, g: 1.065 },
    hp: { name: '체력', icon: '❤️', max: 9999, val: (l) => 100 * Math.pow(1.06, l), base: 15, g: 1.065 },
    spd: { name: '공격속도', icon: '⚡', max: 60, val: (l) => 1 + 0.035 * l, base: 40, g: 1.16 },
    crit: { name: '치명타', icon: '💥', max: 45, val: (l) => 0.05 + 0.01 * l, base: 30, g: 1.17 }
  };
  const statCost = (k, l) => Math.ceil(STATS[k].base * Math.pow(STATS[k].g, l));

  // 장비: 등급별 기본 보너스(%), 강화 +1마다 기본의 15%씩 더
  // 등급: 0 일반 · 1 희귀 · 2 영웅 · 3 전설 · 4 신화(뽑기로는 안 나오고 전설 3개 합성으로만)
  const GRADE_BASE = [0.15, 0.4, 0.9, 2, 4.2];
  const ENH_COST = [1, 2, 3, 5, 8];       // 강화석: ENH_COST[등급] × (현재+1)
  const DISMANTLE = [1, 3, 8, 20, 50];
  // 뽑기 레벨: 누적 뽑기 횟수가 기준을 넘으면 레벨업 → 좋은 등급 확률이 오름
  const GACHA_LV = [0, 10, 30, 60, 100, 150, 220, 300, 400, 520];   // Lv.1~10 시작 횟수
  const GACHA_RATE = [                                               // [일반, 희귀, 영웅, 전설]
    [0.700, 0.220, 0.070, 0.010], [0.660, 0.240, 0.085, 0.015], [0.620, 0.260, 0.100, 0.020],
    [0.580, 0.270, 0.120, 0.030], [0.540, 0.280, 0.140, 0.040], [0.500, 0.290, 0.160, 0.050],
    [0.460, 0.300, 0.180, 0.060], [0.420, 0.310, 0.200, 0.070], [0.380, 0.320, 0.220, 0.080],
    [0.340, 0.330, 0.240, 0.090]
  ];
  const GRADE_RATE = GACHA_RATE[0];
  const FUSE_N = 3;                       // 같은 부위·같은 등급 3개 → 한 등급 위
  function gachaLevel(s) {
    const n = (s.gacha && s.gacha.pulls) || 0;
    let lv = 1;
    for (let i = 0; i < GACHA_LV.length; i++) if (n >= GACHA_LV[i]) lv = i + 1;
    const next = GACHA_LV[lv] != null ? GACHA_LV[lv] : null;
    return { lv, pulls: n, from: GACHA_LV[lv - 1], next, rates: GACHA_RATE[lv - 1], max: lv >= GACHA_LV.length };
  }
  const PLUS_MAX = 10;
  const SLOTS = ['weapon', 'armor', 'shoes'];
  const gearBonus = (it) => (it ? GRADE_BASE[it.grade] * (1 + 0.15 * it.plus) : 0);

  // ---------- 랜덤 (시드) ----------
  function rngFrom(seed) {
    let h = 2166136261 >>> 0;
    const s = String(seed);
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6D2B79F5; let t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- 상태 ----------
  function newState(now) {
    const s = {
      v: 1, coins: 50, stones: 5, tickets: 3,
      lv: { atk: 0, hp: 0, spd: 0, crit: 0 },
      gear: { weapon: null, armor: null, shoes: null }, inv: [], nextId: 1,
      stage: 1, maxClear: 0, farm: false, failPower: 0,
      b: null, last: now || 0,
      day: null, week: null, ach: {},
      gacha: { pulls: 0 },
      cnt: { plays: 0, played: {}, hard: 0, multi: 0, best: 0, legend: 0, plus10: 0, kills: 0, fuse: 0, myth: 0 }
    };
    startStage(s);
    return s;
  }
  // 저장본을 불러올 때 빠진 칸 채우기
  function fix(s, now) {
    const d = newState(now);
    for (const k in d) if (s[k] === undefined) s[k] = d[k];
    for (const k in d.lv) if (typeof s.lv[k] !== 'number') s.lv[k] = 0;
    for (const k in d.cnt) if (s.cnt[k] === undefined) s.cnt[k] = d.cnt[k];
    for (const k of SLOTS) if (s.gear[k] === undefined) s.gear[k] = null;
    if (!s.gacha || typeof s.gacha.pulls !== 'number') s.gacha = { pulls: 0 };
    if (!s.b) startStage(s);
    return s;
  }

  const item = (s, id) => s.inv.find((x) => x.id === id) || null;
  const equipped = (s, slot) => (s.gear[slot] ? item(s, s.gear[slot]) : null);

  // 실제 능력치 (장비 포함)
  function stats(s) {
    const atk = STATS.atk.val(s.lv.atk) * (1 + gearBonus(equipped(s, 'weapon')));
    const hp = STATS.hp.val(s.lv.hp) * (1 + gearBonus(equipped(s, 'armor')));
    const spd = STATS.spd.val(s.lv.spd) * (1 + 0.4 * gearBonus(equipped(s, 'shoes')));
    const crit = STATS.crit.val(s.lv.crit);
    return { atk, hp, spd, crit, dps: atk * spd * (1 + crit) };
  }
  function power(s) {
    const t = stats(s);
    return Math.round(t.dps * 3 + t.hp / 4);
  }

  // ---------- 적 ----------
  const isBoss = (stage) => stage % N.bossEvery === 0;
  const growth = (stage) => Math.exp(N.hpK * (Math.pow(stage, N.curve) - 1));
  function enemyOf(stage, idx) {
    const zi = Math.floor((stage - 1) / N.bossEvery);
    const z = DATA.zones[zi % DATA.zones.length];
    const boss = isBoss(stage);
    const m = growth(stage);
    const hp = N.enemyHp * m * (boss ? N.bossHp : 1);
    const atk = N.enemyAtk * Math.pow(m, N.atkRatio) * (boss ? N.bossAtk : 1);
    const e = boss ? z.boss : z.enemies[(idx + stage) % z.enemies.length];
    return { icon: e[0], name: e[1], hp, atk, boss, zone: z.name, lap: Math.floor(zi / DATA.zones.length) };
  }
  const coinPerKill = (stage) => Math.ceil(N.coin * Math.pow(growth(stage), N.coinRatio) * (isBoss(stage) ? N.bossCoin : 1));

  function startStage(s) {
    const t = stats(s);
    const e = enemyOf(s.stage, 0);
    s.b = { idx: 0, ehp: e.hp, php: t.hp, pt: 0, et: 0, bt: isBoss(s.stage) ? N.bossTime : 0 };
  }
  function nextEnemy(s) {
    const e = enemyOf(s.stage, s.b.idx);
    s.b.ehp = e.hp; s.b.et = 0;
  }

  // ---------- 전투 한 걸음 ----------
  // dt초 진행. 일어난 일 목록 반환 (그리기·소리용)
  function step(s, dt, rnd, sub) {
    rnd = rnd || Math.random;
    const ev = [];
    const t = stats(s);
    let b = s.b;
    let left = sub ? dt : Math.min(dt, 1);
    while (left > 0) {
      const d = Math.min(left, sub || 0.05);
      left -= d;
      b = s.b;                 // 스테이지가 바뀌면 s.b가 새로 만들어짐
      const e = enemyOf(s.stage, b.idx);
      if (b.php > t.hp) b.php = t.hp;
      b.pt += d; b.et += d;
      if (e.boss) b.bt -= d;
      // 요셉 공격
      const every = 1 / t.spd;
      while (b.pt >= every) {
        b.pt -= every;
        const crit = rnd() < t.crit;
        const dmg = t.atk * (crit ? 2 : 1);
        b.ehp -= dmg;
        ev.push({ t: 'hit', dmg, crit });
        if (b.ehp <= 0) break;
      }
      if (b.ehp <= 0) {
        const c = coinPerKill(s.stage);
        s.coins += c; s.cnt.kills++;
        ev.push({ t: 'kill', coins: c, boss: e.boss });
        b.php = Math.min(t.hp, b.php + t.hp * N.healOnKill);
        if (e.boss) { clear(s, ev); continue; }
        b.idx++;
        if (b.idx >= N.perStage) { clear(s, ev); continue; }
        nextEnemy(s);
        continue;
      }
      // 적 공격
      while (b.et >= N.enemyAtkEvery) {
        b.et -= N.enemyAtkEvery;
        b.php -= e.atk;
        ev.push({ t: 'hurt', dmg: e.atk });
      }
      if (b.php <= 0) { fail(s, ev, 'dead'); continue; }
      if (e.boss && b.bt <= 0) { fail(s, ev, 'time'); continue; }
    }
    return ev;
  }
  function clear(s, ev) {
    const st = s.stage;
    if (!s.farm) {
      if (st > s.maxClear) s.maxClear = st;
      ev.push({ t: 'clear', stage: st });
      s.stage = st + 1;
    } else {
      // 막혀서 반복 사냥 중: 그사이 강해졌으면 다시 도전
      if (power(s) >= s.failPower * 1.08) { s.farm = false; s.stage = st + 1; ev.push({ t: 'retry', stage: s.stage }); }
    }
    startStage(s);
  }
  function fail(s, ev, why) {
    ev.push({ t: 'fail', stage: s.stage, why, boss: isBoss(s.stage) });
    s.failPower = power(s);
    s.farm = true;
    s.stage = Math.max(1, s.stage - 1);
    startStage(s);
  }
  // '도전!' 버튼: 반복 사냥을 멈추고 다음 스테이지로
  function challenge(s) {
    if (!s.farm) return false;
    s.farm = false; s.stage += 1; startStage(s);
    return true;
  }

  // ---------- 꺼 놓은 동안 ----------
  // 꺼 놓은 동안에도 실제로 싸운 것처럼 스테이지를 깸 (최대 8시간).
  // 강화는 안 하니까 막히는 곳에서는 반복 사냥. 코인은 실시간의 offlineRate만큼만.
  function offline(s, now) {
    const sec = Math.max(0, Math.min(N.offlineMax, (now - (s.last || now)) / 1000));
    s.last = now;
    if (sec < 60) return { sec, coins: 0, from: s.stage, to: s.stage };
    const from = s.stage, c0 = s.coins;
    // 0.25초 단위로 빠르게 돌림 (8시간 ≈ 11만 번)
    let left = sec;
    while (left > 0) { const d = Math.min(60, left); step(s, d, null, 0.25); left -= d; }
    const coins = Math.floor((s.coins - c0) * N.offlineRate);
    s.coins = c0 + coins;
    return { sec, coins, from, to: s.stage, best: s.maxClear };
  }

  // ---------- 강화 ----------
  function upgrade(s, k) {
    const l = s.lv[k];
    if (l >= STATS[k].max) return false;
    const c = statCost(k, l);
    if (s.coins < c) return false;
    s.coins -= c; s.lv[k]++;
    return true;
  }

  // ---------- 장비 ----------
  function roll(s, rnd) {
    rnd = rnd || Math.random;
    if (s.tickets < 1) return { err: 'ticket' };
    if (s.inv.length >= N.invMax) return { err: 'full' };
    s.tickets--;
    const before = gachaLevel(s).lv;
    const rates = gachaLevel(s).rates;
    s.gacha.pulls++;
    let r = rnd(), grade = 0;
    let acc = 0;
    for (let g = 0; g < rates.length; g++) { acc += rates[g]; if (r < acc) { grade = g; break; } grade = g; }
    const slot = SLOTS[Math.floor(rnd() * SLOTS.length)];
    const it = makeItem(s, slot, grade, rnd);
    s.inv.push(it);
    if (grade === 3) s.cnt.legend++;
    const lvUp = gachaLevel(s).lv > before ? gachaLevel(s).lv : 0;
    // 빈 칸이거나 지금 것보다 좋으면 바로 장착
    const cur = equipped(s, slot);
    let equippedNow = false;
    if (!cur || gearBonus(it) > gearBonus(cur)) { s.gear[slot] = it.id; equippedNow = true; }
    return { item: it, equipped: equippedNow, lvUp };
  }
  function makeItem(s, slot, grade, rnd) {
    rnd = rnd || Math.random;
    const g = DATA.gear[slot];
    const name = grade >= 4 ? g.myth : g.names[Math.min(g.names.length - 1, grade * 2 + Math.floor(rnd() * 2))];
    return { id: s.nextId++, slot, grade, plus: 0, name };
  }
  // ---------- 합성 ----------
  // 같은 부위·같은 등급, 장착 안 한 것 3개 → 한 등급 위 1개 (+0). 넣은 장비 강화에 쓴 강화석은 절반 돌려줌
  const isEquipped = (s, id) => SLOTS.some((k) => s.gear[k] === id);
  function fusable(s, slot, grade) {
    return s.inv.filter((x) => x.slot === slot && x.grade === grade && !isEquipped(s, x.id)).sort((a, b) => a.plus - b.plus);
  }
  function fuse(s, slot, grade, rnd) {
    if (grade >= 4) return null;
    const pool = fusable(s, slot, grade);
    if (pool.length < FUSE_N) return null;
    const used = pool.slice(0, FUSE_N);
    let refund = 0;
    for (const it of used) refund += dismantleValue(it) - DISMANTLE[it.grade];
    s.inv = s.inv.filter((x) => !used.includes(x));
    const it = makeItem(s, slot, grade + 1, rnd);
    s.inv.push(it);
    s.stones += refund;
    s.cnt.fuse = (s.cnt.fuse || 0) + 1;
    if (it.grade === 3) s.cnt.legend++;
    if (it.grade === 4) s.cnt.myth = (s.cnt.myth || 0) + 1;
    const cur = equipped(s, slot);
    let equippedNow = false;
    if (!cur || gearBonus(it) > gearBonus(cur)) { s.gear[slot] = it.id; equippedNow = true; }
    return { item: it, used, refund, equipped: equippedNow };
  }
  // 되는 것 전부 합성 (낮은 등급부터, 결과가 또 3개가 되면 계속)
  function fuseAll(s, rnd) {
    const out = [];
    for (let g = 0; g < 4; g++) for (const slot of SLOTS) { let r; while ((r = fuse(s, slot, g, rnd))) out.push(r); }
    return out;
  }
  function equip(s, id) {
    const it = item(s, id);
    if (!it) return false;
    s.gear[it.slot] = id;
    return true;
  }
  const enhanceCost = (it) => ENH_COST[it.grade] * (it.plus + 1);
  function enhance(s, id) {
    const it = item(s, id);
    if (!it || it.plus >= PLUS_MAX) return false;
    const c = enhanceCost(it);
    if (s.stones < c) return false;
    s.stones -= c; it.plus++;
    if (it.plus === PLUS_MAX) s.cnt.plus10++;
    return true;
  }
  function dismantleValue(it) {
    let spent = 0;
    for (let p = 0; p < it.plus; p++) spent += ENH_COST[it.grade] * (p + 1);
    return DISMANTLE[it.grade] + Math.floor(spent / 2);
  }
  function dismantle(s, id) {
    const it = item(s, id);
    if (!it || SLOTS.some((k) => s.gear[k] === id)) return 0;
    const v = dismantleValue(it);
    s.inv = s.inv.filter((x) => x !== it);
    s.stones += v;
    return v;
  }
  // 장착 안 한 일반·희귀 장비 한 번에 분해
  function dismantleLow(s) {
    let got = 0;
    for (const it of s.inv.slice()) if (it.grade <= 1 && !SLOTS.some((k) => s.gear[k] === it.id)) got += dismantle(s, it.id);
    return got;
  }

  // ---------- 미션 ----------
  function dayKey(now) {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function weekKey(now) {
    const d = new Date(now);
    const back = (d.getDay() + 6) % 7;     // 월요일 시작
    d.setDate(d.getDate() - back);
    return dayKey(d.getTime());
  }
  const REWARD = {
    daily: { tickets: 1, stones: 4 }, dailyAll: { tickets: 3, stones: 0 },
    weekly: { tickets: 5, stones: 15 }
  };
  // games: [{id, title, hasBest}]  (hasBest: 이 사람이 그 게임 기록이 있는지)
  function makeDaily(key, uid, games) {
    const r = rngFrom('d' + key + uid);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const solo = games.slice();
    const g1 = pick(solo), g2 = pick(solo.filter((g) => g.id !== g1.id)) || g1;
    const pool = [
      { k: 'play', n: 3, txt: '아무 게임 3판 하기' },
      { k: 'play_g', g: g1.id, n: 2, txt: `${g1.title} 2판 하기` },
      g2.hasBest ? { k: 'rel', g: g2.id, n: 1, txt: `${g2.title}에서 내 최고기록의 70% 넘기` } : { k: 'play_g', g: g2.id, n: 1, txt: `${g2.title} 한 판 하기` },
      { k: 'hard', n: 1, txt: '아무 게임 🔥하드모드 1판' },
      { k: 'multi', n: 1, txt: '같이 하기 게임 1판' },
      { k: 'play', n: 5, txt: '아무 게임 5판 하기' }
    ];
    // 섞어서 3개 (같은 종류 'play'는 하나만)
    const out = [];
    const order = pool.map((m) => [r(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    for (const m of order) { if (out.length >= 3) break; if (m.k === 'play' && out.some((o) => o.k === 'play')) continue; out.push(m); }
    return { key, bonus: false, plays: 0, ms: out.map((m) => Object.assign({ p: 0, done: false, cl: false }, m)) };
  }
  function makeWeekly(key, uid) {
    const r = rngFrom('w' + key + uid);
    const pool = [
      { k: 'play', n: 25, txt: '이번 주 게임 25판' },
      { k: 'hard', n: 5, txt: '이번 주 🔥하드모드 5판' },
      { k: 'best', n: 3, txt: '이번 주 최고기록 3번 갱신' },
      { k: 'multi', n: 3, txt: '이번 주 같이 하기 3판' },
      { k: 'kinds', n: 6, txt: '이번 주 서로 다른 게임 6개 하기', seen: {} }
    ];
    const order = pool.map((m) => [r(), m]).sort((a, b) => a[0] - b[0]).map((x) => x[1]).slice(0, 3);
    return { key, ms: order.map((m) => Object.assign({ p: 0, done: false, cl: false }, m)) };
  }
  // 날짜가 바뀌었으면 미션 새로 뽑기
  function refresh(s, now, uid, games) {
    const dk = dayKey(now), wk = weekKey(now);
    let changed = false;
    if (!s.day || s.day.key !== dk) { s.day = makeDaily(dk, uid || '', games); changed = true; }
    if (!s.week || s.week.key !== wk) { s.week = makeWeekly(wk, uid || '', games); changed = true; }
    return changed;
  }
  // 한 미션에 이번 판을 반영
  function bump(m, ctx) {
    if (m.done) return false;
    let hit = false;
    if (m.k === 'play' && ctx.solo !== false) hit = true;
    else if (m.k === 'play_g' && ctx.base === m.g) hit = true;
    else if (m.k === 'rel' && ctx.base === m.g && ctx.rel >= 0.7) hit = true;
    else if (m.k === 'hard' && ctx.hard) hit = true;
    else if (m.k === 'multi' && ctx.multi) hit = true;
    else if (m.k === 'best' && ctx.isBest) hit = true;
    else if (m.k === 'kinds' && ctx.base && !ctx.multi) {
      m.seen = m.seen || {};
      if (!m.seen[ctx.base]) { m.seen[ctx.base] = 1; hit = true; }
    }
    if (!hit) return false;
    m.p = Math.min(m.n, m.p + 1);
    if (m.p >= m.n) { m.done = true; return true; }
    return false;
  }

  // 미니게임 한 판 끝났을 때
  // g = { base, hard, score, prev(이전 최고, 0=없음), lower(낮을수록 좋음), isBest }
  function onGame(s, g, now, uid, games) {
    refresh(s, now, uid, games);
    const out = { coins: 0, done: [], limit: false };
    let rel = 0;
    if (g.prev > 0 && g.score > 0) rel = g.lower ? g.prev / g.score : g.score / g.prev;
    else if (g.score > 0) rel = 1;
    if (s.day.plays < N.playLimit) {
      s.day.plays++;
      const c = coinPerKill(Math.max(1, s.stage)) * N.playCoin * (g.isBest ? 2 : 1);
      s.coins += c; out.coins = c;
    } else out.limit = true;
    s.cnt.plays++;
    s.cnt.played[g.base] = 1;
    if (g.hard) s.cnt.hard++;
    if (g.isBest) s.cnt.best++;
    const ctx = { base: g.base, hard: g.hard, rel, isBest: g.isBest, solo: true };
    for (const m of s.day.ms.concat(s.week.ms)) if (bump(m, ctx)) out.done.push(m.txt);
    return out;
  }
  function onMulti(s, id, now, uid, games) {
    refresh(s, now, uid, games);
    s.cnt.multi++;
    const out = { coins: 0, done: [] };
    const ctx = { multi: true, solo: false };
    for (const m of s.day.ms.concat(s.week.ms)) if (bump(m, ctx)) out.done.push(m.txt);
    return out;
  }
  function give(s, r) { s.tickets += r.tickets || 0; s.stones += r.stones || 0; s.coins += r.coins || 0; }
  // 미션 보상 받기. kind: 'day' | 'week' | 'dayAll'
  function claim(s, kind, i) {
    if (kind === 'dayAll') {
      if (!s.day || s.day.bonus || !s.day.ms.every((m) => m.cl)) return null;
      s.day.bonus = true; give(s, REWARD.dailyAll); return REWARD.dailyAll;
    }
    const m = (kind === 'day' ? s.day : s.week).ms[i];
    if (!m || !m.done || m.cl) return null;
    m.cl = true;
    const r = kind === 'day' ? REWARD.daily : REWARD.weekly;
    give(s, r);
    return r;
  }

  // ---------- 업적 (한 번만) ----------
  const ACH = [
    { id: 'first', txt: '첫 미니게임 하기', ok: (s) => s.cnt.plays >= 1, r: { tickets: 2 } },
    { id: 'p50', txt: '미니게임 50판', ok: (s) => s.cnt.plays >= 50, r: { tickets: 5, stones: 10 } },
    { id: 'p200', txt: '미니게임 200판', ok: (s) => s.cnt.plays >= 200, r: { tickets: 10, stones: 30 } },
    { id: 'all', txt: '혼자 하기 게임 전부 해보기', ok: (s, n) => Object.keys(s.cnt.played).length >= n, r: { tickets: 5 } },
    { id: 'hard10', txt: '🔥하드모드 10판', ok: (s) => s.cnt.hard >= 10, r: { tickets: 3, stones: 10 } },
    { id: 'multi5', txt: '같이 하기 5판', ok: (s) => s.cnt.multi >= 5, r: { tickets: 3, stones: 10 } },
    { id: 'best10', txt: '최고기록 10번 갱신', ok: (s) => s.cnt.best >= 10, r: { tickets: 5 } },
    { id: 's10', txt: '스테이지 10 클리어', ok: (s) => s.maxClear >= 10, r: { tickets: 2, stones: 5 } },
    { id: 's30', txt: '스테이지 30 클리어', ok: (s) => s.maxClear >= 30, r: { tickets: 4, stones: 10 } },
    { id: 's50', txt: '스테이지 50 클리어', ok: (s) => s.maxClear >= 50, r: { tickets: 6, stones: 20 } },
    { id: 's100', txt: '스테이지 100 클리어', ok: (s) => s.maxClear >= 100, r: { tickets: 10, stones: 40 } },
    { id: 'legend', txt: '전설 장비 뽑기', ok: (s) => s.cnt.legend >= 1, r: { stones: 20 } },
    { id: 'plus10', txt: '장비 +10 만들기', ok: (s) => s.cnt.plus10 >= 1, r: { tickets: 5 } },
    { id: 'fuse1', txt: '처음 합성하기', ok: (s) => (s.cnt.fuse || 0) >= 1, r: { tickets: 2 } },
    { id: 'glv5', txt: '뽑기 Lv.5 달성', ok: (s) => gachaLevel(s).lv >= 5, r: { tickets: 5, stones: 20 } },
    { id: 'myth', txt: '🌈 신화 장비 만들기', ok: (s) => (s.cnt.myth || 0) >= 1, r: { tickets: 10, stones: 50 } }
  ];
  function achList(s, soloCount) {
    return ACH.map((a) => ({ id: a.id, txt: a.txt, r: a.r, done: !!a.ok(s, soloCount || 12), cl: !!s.ach[a.id] }));
  }
  function claimAch(s, id, soloCount) {
    const a = ACH.find((x) => x.id === id);
    if (!a || s.ach[id] || !a.ok(s, soloCount || 12)) return null;
    s.ach[id] = 1; give(s, a.r);
    return a.r;
  }
  // 받을 수 있는 보상 개수 (빨간 점)
  function claimable(s, soloCount) {
    let n = 0;
    if (s.day) { n += s.day.ms.filter((m) => m.done && !m.cl).length; if (!s.day.bonus && s.day.ms.every((m) => m.cl)) n++; }
    if (s.week) n += s.week.ms.filter((m) => m.done && !m.cl).length;
    n += achList(s, soloCount).filter((a) => a.done && !a.cl).length;
    return n;
  }

  const Engine = {
    N, STATS, SLOTS, GRADE_BASE, GRADE_RATE, GACHA_LV, GACHA_RATE, FUSE_N, PLUS_MAX, REWARD, DATA,
    gachaLevel, fusable, fuse, fuseAll, isEquipped,
    newState, fix, stats, power, statCost, upgrade, enemyOf, isBoss, coinPerKill,
    step, challenge, offline, roll, equip, enhance, enhanceCost, dismantle, dismantleLow, dismantleValue,
    gearBonus, equipped, item, dayKey, weekKey, refresh, onGame, onMulti, claim, achList, claimAch, claimable, rngFrom
  };
  if (typeof module !== 'undefined') module.exports = Engine; else root.AdvEngine = Engine;
})(this);

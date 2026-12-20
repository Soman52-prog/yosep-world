// 랭킹 저장/불러오기.
// 저장소는 교체 가능: config.js에 Firebase 설정이 있으면 온라인(REST), 없으면 localStorage.
// 같은 닉네임은 최고기록만 남김. 닉네임 12자 제한. 비정상적으로 큰 점수는 거부.
(function () {
  const BASE_IDS = ['wake', 'whack', 'feed', 'run', 'penalty', 'react', 'mission', 'flappy', 'memory', 'dodge', 'stairs', 'hoop'];
  const GAME_IDS = BASE_IDS.concat(BASE_IDS.map((g) => g + '_h'));     // 하드모드 기록은 '_h' 칸
  // 요셉 월드 밖의 게임(요셉으로 살기 = life). 기록은 같은 서버에 저장하지만 종합 순위에는 안 들어감
  const EXTRA_IDS = ['life', 'adv'];      // adv = 요셉 모험 최고 스테이지
  const ALL_IDS = GAME_IDS.concat(EXTRA_IDS);
  const MAX_SCORE = { wake: 1500, wake_h: 1500 };           // 깨우기만 한도: 10초에 1500번(1초 150번). 서버 규칙과 같은 숫자로
  const MIN_SCORE = { react: 100, mission: 3000, react_h: 100, mission_h: 3000 };            // 사람이 낼 수 없는 기록은 거부
  const LOWER = { react: true, mission: true, react_h: true, mission_h: true };               // 낮을수록 좋은 게임 (반응속도 ms)
  const better = (game, a, b) => (LOWER[game] ? a < b : a > b);
  const LS_BOARD = 'yoseph_lb_v2';   // v2: 2026-11-14 기록 초기화 (키를 바꾸면 모든 폰의 기록이 새로 시작)
  const LS_BOARD_OLD = 'yoseph_lb_v1';   // 오프라인 랭킹 { game: { key: {name, score} } }
  const LS_BEST = 'yoseph_best_v2';
  const LS_BEST_OLD = 'yoseph_best_v1';
  try { localStorage.removeItem(LS_BOARD_OLD); localStorage.removeItem(LS_BEST_OLD); } catch (e) {}  // 이 폰에서 닉네임별 최고기록 { name: { game: score } }

  // 서버 저장 칸. 시즌을 새로 시작하려면 숫자를 올리고 database.rules.json의 이름도 같이 바꿀 것
  const SCORES = 'scores2', NAMES = 'names2';

  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };

  function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').trim().slice(0, 12); }
  function nameKey(n) { return encodeURIComponent(cleanName(n).toLowerCase()).replace(/\./g, '%2E'); }

  // ---------- 저장소 1: localStorage ----------
  const localStore = {
    mode: 'local',
    async getAll(game) {
      const b = read(LS_BOARD, {});
      return Object.values(b[game] || {});
    },
    async submit(game, name, score) {
      const b = read(LS_BOARD, {});
      const g = (b[game] = b[game] || {});
      const k = nameKey(name);
      if (!g[k] || better(game, score, g[k].score)) g[k] = { name, score };
      write(LS_BOARD, b);
    }
  };

  // ---------- 저장소 2: Firebase Realtime Database (REST, SDK 불필요) ----------
  function makeRemote(cfg) {
    const base = String(cfg.databaseURL).replace(/\/+$/, '');
    const url = (path) => `${base}/${path}.json`;
    return {
      mode: 'online',
      async getAll(game) {
        const r = await fetch(url(`${SCORES}/${game}`));
        if (!r.ok) throw new Error('fetch ' + r.status);
        const data = await r.json();
        return data ? Object.values(data).filter((v) => v && typeof v.score === 'number') : [];
      },
      async submit(game, name, score) {
        // 키에 '.'이 들어가면 Firebase가 거부하므로 nameKey는 '%2E' 문자열로 치환해 둔 상태.
        // URL 경로에서 다시 디코딩되지 않도록 한 번 더 인코딩해서 보낸다.
        const p = `${SCORES}/${game}/${encodeURIComponent(nameKey(name))}`;
        const cur = await fetch(url(p)).then((r) => r.json());
        if (cur && typeof cur.score === 'number' && !better(game, score, cur.score)) return;
        const r = await fetch(url(p), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, score, uid: myUid(), t: Date.now() })
        });
        if (!r.ok) throw new Error('put ' + r.status);
      },
      // 이름 차지하기: 아무도 안 쓰면 내 것으로 등록, 내 거면 OK, 다른 폰 거면 taken
      async claim(name) {
        const p = `${NAMES}/${encodeURIComponent(nameKey(name))}`;
        const r0 = await fetch(url(p));
        if (!r0.ok) throw new Error('fetch ' + r0.status);
        const cur = await r0.json();
        if (cur && cur.uid) return cur.uid === myUid() ? 'ok' : 'taken';
        // 아직 주인이 없지만 랭킹에 예전 기록이 있는 이름 → 그 기록을 남긴 폰에서만 차지 가능
        if (!usedHere(name)) {
          const k = encodeURIComponent(nameKey(name));
          const olds = await Promise.all(ALL_IDS.map((g) => fetch(url(`${SCORES}/${g}/${k}`)).then((x) => x.json()).catch(() => null)));
          if (olds.some((v) => v && typeof v.score === 'number')) return 'taken';
        }
        const r = await fetch(url(p), {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ uid: myUid(), name, t: Date.now() })
        });
        if (!r.ok) {
          // 그 사이 다른 사람이 먼저 차지했을 수 있음
          const again = await fetch(url(p)).then((x) => x.json()).catch(() => null);
          return again && again.uid === myUid() ? 'ok' : 'taken';
        }
        return 'ok';
      },
      async owner(name) {
        const r = await fetch(url(`${NAMES}/${encodeURIComponent(nameKey(name))}`));
        if (!r.ok) throw new Error('fetch ' + r.status);
        const cur = await r.json();
        return cur && cur.uid ? cur.uid : null;
      },
      async mine(name) {
        const k = encodeURIComponent(nameKey(name));
        const out = {};
        await Promise.all(ALL_IDS.map((g) => fetch(url(`${SCORES}/${g}/${k}`)).then((x) => x.json()).then((v) => { if (v && typeof v.score === 'number') out[g] = v.score; }).catch(() => {})));
        return out;
      }
    };
  }

  // 이 폰에서 이 이름으로 기록을 남긴 적이 있는지
  function usedHere(name) {
    const b = read(LS_BEST, {});
    const m = b[cleanName(name).toLowerCase()];
    return !!m && Object.values(m).some((v) => v > 0);
  }

  // 이 폰(브라우저)의 고유 번호. 이름 주인 확인용.
  function myUid() {
    let u = '';
    try { u = localStorage.getItem('yoseph_uid') || ''; } catch (e) {}
    if (!/^[a-z0-9]{16}$/.test(u)) {
      u = Array.from({ length: 16 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join('');
      try { localStorage.setItem('yoseph_uid', u); } catch (e) {}
    }
    return u;
  }

  const cfg = window.FIREBASE_CONFIG;
  const remote = cfg && cfg.databaseURL ? makeRemote(cfg) : null;
  let store = remote || localStore;
  let offlineFallback = false;

  // 온라인이 실패하면 localStorage로 자동 대체
  async function safe(fn, fallback) {
    try { return await fn(store); }
    catch (e) {
      if (store !== localStore) { offlineFallback = true; return await fallback(localStore); }
      throw e;
    }
  }

  function sortFor(game, list) {
    const dir = LOWER[game] ? 1 : -1;
    return list.slice().sort((a, b) => dir * (a.score - b.score) || String(a.name).localeCompare(String(b.name)));
  }

  const LB = {
    GAME_IDS, MAX_SCORE, cleanName,
    uid: () => myUid(),
    dbBase: () => (remote ? String(cfg.databaseURL).replace(/\/+$/, '') : null),
    lowerIsBetter: (game) => !!LOWER[game],
    // a가 b보다 좋은 기록인지. b가 0(기록 없음)이면 항상 true
    isBetter: (game, a, b) => a > 0 && (!b || better(game, a, b)),
    mode() { return remote && !offlineFallback ? 'online' : 'local'; },

    // 닉네임 차지. 반환: 'ok' | 'taken' | 'offline'(확인 못 함 → 일단 허용)
    async claimName(name) {
      name = cleanName(name);
      if (!name) return 'taken';
      if (!remote) return 'ok';
      try { return await remote.claim(name); } catch (e) { return 'offline'; }
    },

    // 이어하기 코드 = 이 브라우저의 고유 번호(uid). 다른 브라우저·폰에 넣으면 같은 닉네임 주인이 됨
    code: () => myUid().toUpperCase().replace(/(.{4})(?=.)/g, '$1-'),
    // 다른 브라우저에서 닉네임 불러오기. 반환: 'ok' | 'none'(그런 닉네임 없음) | 'wrong'(코드 틀림) | 'bad'(코드 모양 틀림) | 'offline'
    async restore(name, code) {
      name = cleanName(name);
      const u = String(code || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!name) return 'none';
      if (!/^[a-z0-9]{16}$/.test(u)) return 'bad';
      if (remote) {
        let owner;
        try { owner = await remote.owner(name); } catch (e) { return 'offline'; }
        if (!owner) return 'none';
        if (owner !== u) return 'wrong';
      }
      try { localStorage.setItem('yoseph_uid', u); } catch (e) {}
      // 서버에 있는 내 기록을 이 브라우저의 '내 기록'으로 가져오기
      if (remote) {
        try {
          const mine = await remote.mine(name);
          const b = read(LS_BEST, {}), k = name.toLowerCase();
          b[k] = Object.assign({}, b[k] || {});
          for (const g in mine) if (!b[k][g] || better(g, mine[g], b[k][g])) b[k][g] = mine[g];
          write(LS_BEST, b);
        } catch (e) {}
      }
      return 'ok';
    },

    // 이 폰에서의 닉네임별 최고기록 (즉시 반환)
    localBest(game, name) {
      const b = read(LS_BEST, {});
      return ((b[cleanName(name).toLowerCase()] || {})[game]) || 0;
    },

    async getTop(game, n) {
      const all = await safe((s) => s.getAll(game), (s) => s.getAll(game));
      return sortFor(game, all).slice(0, n || 10);
    },

    // 등록. 반환: { ok, isNewBest, prevBest, rank }
    async submitScore(game, name, score) {
      name = cleanName(name);
      score = Math.floor(Number(score));
      if (!name || !ALL_IDS.includes(game) || !isFinite(score) || score < 0 || score > (MAX_SCORE[game] || Number.MAX_SAFE_INTEGER) || (score > 0 && score < (MIN_SCORE[game] || 0))) {
        return { ok: false, isNewBest: false, prevBest: 0, rank: null };
      }
      const prevBest = LB.localBest(game, name);
      const isNewBest = LB.isBetter(game, score, prevBest);
      if (isNewBest) {
        const b = read(LS_BEST, {});
        const k = name.toLowerCase();
        b[k] = b[k] || {};
        b[k][game] = score;
        write(LS_BEST, b);
      }
      if (score <= 0) return { ok: true, isNewBest: false, prevBest, rank: null };
      let rank = null;
      if (remote && !offlineFallback && (await LB.claimName(name)) === 'taken') {
        return { ok: false, taken: true, isNewBest, prevBest, rank: null };
      }
      try {
        await safe((s) => s.submit(game, name, score), (s) => s.submit(game, name, score));
        const top = await LB.getTop(game, 1000);
        const idx = top.findIndex((e) => nameKey(e.name) === nameKey(name));
        rank = idx >= 0 ? idx + 1 : null;
      } catch (e) { /* 등록 실패해도 게임은 계속 */ }
      return { ok: true, isNewBest, prevBest, rank };
    },

    // 종합 순위: 게임별 1등 10점 ... 10등 1점 합산
    async getOverall() {
      const tops = await Promise.all(GAME_IDS.map((g) => LB.getTop(g, 10)));
      const map = {};
      tops.forEach((list, gi) => {
        list.forEach((e, i) => {
          const k = nameKey(e.name);
          const m = (map[k] = map[k] || { name: e.name, points: 0, per: {} });
          m.points += 10 - i;
          m.per[GAME_IDS[gi]] = 10 - i;
        });
      });
      return Object.values(map).sort((a, b) => b.points - a.points || String(a.name).localeCompare(String(b.name)));
    }
  };
  window.Leaderboard = LB;
})();

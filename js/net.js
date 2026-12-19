// 멀티플레이 방: Firebase Realtime Database REST + EventSource(실시간 스트리밍). SDK 없이 동작.
// rooms/{4자리 코드} = { game, created, state, round, players: { uid: { name, joined, seen } }, ...게임별 데이터 }
// 방장은 저장하지 않고 "지금 접속 중인 사람 중 가장 먼저 들어온 사람"으로 모두가 똑같이 계산한다.
// → 방장이 나가도 다음 사람이 자동으로 방장이 됨.
(function () {
  const TS = { '.sv': 'timestamp' };      // Firebase 서버 시간
  const HEARTBEAT = 2500;                 // 접속 중 표시 간격
  const ACTIVE_MS = 9000;                 // 이 시간 동안 소식 없으면 나간 걸로 봄

  const base = () => (window.Leaderboard && Leaderboard.dbBase()) || null;
  const url = (path) => `${base()}/${path}.json`;

  async function req(method, path, body) {
    const r = await fetch(url(path), {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    if (!r.ok) throw new Error(method + ' ' + path + ' ' + r.status);
    return r.json();
  }

  // 경로("/a/b")에 값을 넣기. null이면 삭제
  function setAt(obj, path, val) {
    const keys = path.split('/').filter(Boolean);
    if (!keys.length) return val;
    obj = obj && typeof obj === 'object' ? obj : {};
    let o = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!o[keys[i]] || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
      o = o[keys[i]];
    }
    const last = keys[keys.length - 1];
    if (val === null) delete o[last]; else o[last] = val;
    return obj;
  }

  const Net = {
    available: () => !!base(),

    // 빈 방 코드 만들고 방 생성 (1시간 넘은 방 코드는 재사용)
    async createRoom(game, me) {
      for (let i = 0; i < 12; i++) {
        const code = String(Math.floor(1000 + Math.random() * 9000));
        const cur = await req('GET', `rooms/${code}/created`);
        if (cur && Date.now() - cur < 3600e3) continue;
        await req('PUT', `rooms/${code}`, {
          game, created: TS, state: 'lobby', round: 0,
          players: { [me.uid]: { name: me.name, joined: TS, seen: TS } }
        });
        return code;
      }
      throw new Error('no-code');
    },

    // 방 들어가기. 반환: { ok, game } 또는 { ok:false, reason: 'none'|'full'|'name' }
    async joinRoom(code, me, maxPlayers) {
      if (!/^[0-9]{4}$/.test(code)) return { ok: false, reason: 'none' };
      const room = await req('GET', `rooms/${code}`);
      if (!room || !room.game) return { ok: false, reason: 'none' };
      const players = room.players || {};
      const seens = Object.values(players).map((p) => p.seen || 0);
      const now = Math.max(0, ...seens);
      const active = Object.entries(players).filter(([, p]) => (p.seen || 0) > now - ACTIVE_MS);
      if (!players[me.uid] && active.length >= (maxPlayers || 8)) return { ok: false, reason: 'full' };
      if (active.some(([u, p]) => u !== me.uid && p.name === me.name)) return { ok: false, reason: 'name' };
      const joined = players[me.uid] ? players[me.uid].joined : TS;
      await req('PUT', `rooms/${code}/players/${me.uid}`, { name: me.name, joined, seen: TS });
      return { ok: true, game: room.game };
    },

    // 방 실시간 구독. onChange(room) 가 바뀔 때마다 호출됨
    open(code, me, onChange) {
      let data = null, es = null, hb = 0, closed = false, retry = 0;
      const prefix = `rooms/${code}`;

      function connect() {
        if (closed) return;
        es = new EventSource(url(prefix));
        const handle = (kind) => (ev) => {
          let msg; try { msg = JSON.parse(ev.data); } catch (e) { return; }
          if (!msg) return;
          if (kind === 'put') data = setAt(data, msg.path, msg.data);
          else if (msg.data && typeof msg.data === 'object') {
            for (const k of Object.keys(msg.data)) data = setAt(data, msg.path.replace(/\/$/, '') + '/' + k, msg.data[k]);
          }
          retry = 0;
          onChange(data);
        };
        es.addEventListener('put', handle('put'));
        es.addEventListener('patch', handle('patch'));
        es.onerror = () => {
          if (closed) return;
          es.close();
          setTimeout(connect, Math.min(5000, 500 * ++retry));
        };
      }
      connect();
      const beat = () => req('PATCH', `${prefix}/players/${me.uid}`, { seen: TS, name: me.name }).catch(() => {});
      hb = setInterval(beat, HEARTBEAT);

      const api = {
        code,
        get data() { return data; },
        set: (path, val) => req('PUT', `${prefix}/${path}`, val).catch((e) => console.warn(e)),
        update: (path, obj) => req('PATCH', path ? `${prefix}/${path}` : prefix, obj).catch((e) => console.warn(e)),
        // 지금 접속 중인 사람들 (먼저 들어온 순)
        active(room) {
          room = room || data;
          const players = (room && room.players) || {};
          const now = Math.max(0, ...Object.values(players).map((p) => p.seen || 0));
          return Object.entries(players)
            .filter(([, p]) => p && (p.seen || 0) > now - ACTIVE_MS)
            .map(([uid, p]) => ({ uid, name: p.name, joined: p.joined || 0 }))
            .sort((a, b) => a.joined - b.joined || (a.uid < b.uid ? -1 : 1));
        },
        hostUid(room) { const a = api.active(room); return a.length ? a[0].uid : null; },
        isHost(room) { return api.hostUid(room) === me.uid; },
        async leave() {
          api.close();
          try { await req('DELETE', `${prefix}/players/${me.uid}`); } catch (e) {}
        },
        close() {
          if (closed) return;
          closed = true;
          clearInterval(hb);
          es && es.close();
        }
      };
      return api;
    }
  };
  window.Net = Net;
})();

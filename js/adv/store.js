// 요셉 모험 — 저장 (이 폰 localStorage + 서버 Firebase `adv/{uid}`) 과 최고 스테이지 랭킹 등록
(function () {
  const E = window.AdvEngine;
  const LS = 'yoseph_adv_v1';
  let state = null, dirty = false, lastRemote = 0, lastRank = 0, rankSent = 0, loadingUid = null;

  const now = () => Date.now();
  const base = () => Leaderboard.dbBase();
  const url = () => `${base()}/adv/${Leaderboard.uid()}.json`;

  function readLocal() {
    try { const s = JSON.parse(localStorage.getItem(LS)); return s && s.uid === Leaderboard.uid() ? s : (s && !s.uid ? s : null); } catch (e) { return null; }
  }
  function saveLocal() {
    if (!state) return;
    state.uid = Leaderboard.uid();
    state.savedAt = now();
    try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e) {}
  }
  async function saveRemote(force) {
    if (!state || !base() || Leaderboard.mode() !== 'online') return;
    if (!force && now() - lastRemote < 30000) return;
    lastRemote = now();
    saveLocal();
    try { await fetch(url(), { method: 'PUT', body: JSON.stringify(state), keepalive: true }); } catch (e) {}
  }
  // 처음 불러오기: 이 폰 저장본 → 서버 저장본이 더 최근이면 그걸로
  async function load() {
    const uid = Leaderboard.uid();
    loadingUid = uid;
    let s = readLocal();
    state = E.fix(s || E.newState(now()), now());
    if (base() && Leaderboard.mode() === 'online') {
      try {
        const r = await fetch(url());
        if (r.ok) {
          const remote = await r.json();
          if (loadingUid !== uid) return state;
          if (remote && remote.v && (!s || (remote.savedAt || 0) > (s.savedAt || 0))) state = E.fix(remote, now());
        }
      } catch (e) {}
    }
    saveLocal();
    return state;
  }
  // 최고 스테이지 랭킹 (scores2/adv). 1분에 한 번까지
  async function submitRank(nick) {
    if (!state || !nick || state.maxClear <= rankSent) return;
    if (now() - lastRank < 60000) return;
    lastRank = now();
    const v = state.maxClear;
    try { const r = await Leaderboard.submitScore('adv', nick, v); if (r && r.ok) rankSent = v; } catch (e) {}
  }

  window.AdvStore = {
    get: () => state,
    load,
    touch() { dirty = true; },
    flush(force) { if (dirty || force) { saveLocal(); dirty = false; } saveRemote(force); },
    submitRank,
    resetRankThrottle() { lastRank = 0; }
  };
  document.addEventListener('visibilitychange', () => { if (document.hidden) window.AdvStore.flush(true); });
  window.addEventListener('pagehide', () => window.AdvStore.flush(true));
})();

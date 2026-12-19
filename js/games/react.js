// 요셉 반응속도: 가만히 있던 요셉이 입을 쩍 벌리는 순간 탭! 5판 평균(ms), 낮을수록 좋음.
// 입 벌리기 전에 누르면 부정출발, 다른 표정(속임수)에 누르면 낚임 → 그 판 1000ms.
(function () {
  const ROUNDS = 5;
  const PENALTY = 1000;
  const CALM = 'cap_receipt';
  const OPEN = 'mouth_open';
  const FAKES = ['sideeye_disgust', 'smug_filter', 'store_smile', 'squish_hands', 'night_squint'];
  const FACES = [CALM, OPEN].concat(FAKES);

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-react">
        <div class="hud">
          <div class="hud-box">🎯 <b class="r-round">1</b>/${ROUNDS}</div>
          <div class="hud-box">⏱ <b class="r-avg">-</b></div>
        </div>
        <div class="react-dots">${'<i></i>'.repeat(ROUNDS)}</div>
        <div class="react-stage"><img class="react-face" src="${Kit.face(CALM)}" alt=""></div>
        <div class="react-msg">기다려…</div>
        <div class="react-sub">요셉이 입을 쩍 벌리면 탭!</div>
      </div>`;
    const wrap = root.querySelector('.g-react');
    const face = root.querySelector('.react-face');
    const msg = root.querySelector('.react-msg');
    const sub = root.querySelector('.react-sub');
    const elRound = root.querySelector('.r-round');
    const elAvg = root.querySelector('.r-avg');
    const dots = [...root.querySelectorAll('.react-dots i')];
    Kit.images(FACES);

    // phase: 'wait'(가만히) → 'fake'(속임수 표정) → 'open'(입 벌림, 측정 중) → 'show'(결과 보여주는 중)
    let phase = 'idle', round = 0, results = [], openAt = 0, timers = [], destroyed = false, ended = false;

    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); return id; };
    const clearAll = () => { timers.forEach(clearTimeout); timers = []; };
    const setFace = (n) => { face.src = Kit.face(n); };
    const setBg = (c) => { wrap.dataset.bg = c; };

    function startRound() {
      clearAll();
      round = results.length;
      phase = 'grace';                              // 시작 직후 0.35초는 연타 잔여 탭 무시
      later(() => { if (phase === 'grace') phase = 'wait'; }, 350);
      elRound.textContent = round + 1;
      setFace(CALM); setBg('wait');
      msg.textContent = '기다려…';
      sub.textContent = '요셉이 입을 쩍 벌리면 탭!';
      const wait = Kit.rand(1500, HARD ? 4800 : 4200);
      // 2판째부터 가끔 속임수 표정이 잠깐 나옴 (입 벌리기 전에)
      const fakeOne = (at, dur) => later(() => {
        if (phase !== 'wait') return;
        phase = 'fake'; setFace(Kit.pick(FAKES));
        if (HARD) face.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
        later(() => { if (phase === 'fake') { phase = 'wait'; setFace(CALM); } }, dur);
      }, at);
      if (HARD) {
        // 하드: 거의 매 판 속임수, 가끔 두 번. 속임수도 똑같이 튀어나옴
        if (Math.random() < 0.8) {
          const two = wait > 3000 && Math.random() < 0.4;
          if (two) { fakeOne(Kit.rand(500, wait / 2 - 500), 380); fakeOne(Kit.rand(wait / 2 + 100, wait - 600), 380); }
          else fakeOne(Kit.rand(500, wait - 600), 380);
        }
      } else if (round >= 1 && Math.random() < 0.45) {
        fakeOne(Kit.rand(600, wait - 700), 550);
      }
      later(() => {
        if (phase !== 'wait' && phase !== 'grace') return;
        phase = 'open';
        setFace(OPEN); setBg('go');
        msg.textContent = '지금!!';
        sub.textContent = '';
        openAt = performance.now();
        Sound.pop();
        face.animate([{ transform: 'scale(.82)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 160, easing: 'ease-out' });
        // 1초 안에 못 누르면 너무 느림
        const lim = HARD ? 600 : PENALTY;
        later(() => { if (phase === 'open') record(PENALTY, '너무 느려… 🐢', HARD ? '하드는 0.6초 안에!' : '1초가 지났어요'); }, lim);
      }, wait);
    }

    function record(ms, title, note) {
      clearAll();
      phase = 'show';
      ms = Math.round(ms);
      results.push(ms);
      const dot = dots[results.length - 1];
      dot.textContent = ms >= PENALTY ? '✕' : ms;
      dot.className = ms >= PENALTY ? 'bad' : ms < 250 ? 'great' : 'ok';
      const avg = Math.round(results.reduce((a, b) => a + b, 0) / results.length);
      elAvg.textContent = avg + 'ms';
      msg.textContent = title;
      sub.textContent = note || '';
      if (ms >= PENALTY) { setBg('bad'); Kit.shake(wrap, true); Kit.vibrate(120); }
      else { setBg('good'); Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.42, ['⚡', '✨', '⭐'], ms < 250 ? 12 : 6); }
      if (results.length >= ROUNDS) later(finish, 1300);
      else later(startRound, 1300);
    }

    function tap() {
      if (phase === 'wait') {
        Sound.bad();
        setFace('squish_hands');
        record(PENALTY, '부정출발! 🚫', '입 벌리기 전에 눌렀어요');
      } else if (phase === 'fake') {
        Sound.bad();
        record(PENALTY, '속았지? 😝', '입 벌린 얼굴일 때만 눌러야 해요');
      } else if (phase === 'open') {
        const ms = performance.now() - openAt;
        Sound.good(); Kit.vibrate(15);
        const title = ms < 200 ? '번개!! ⚡' : ms < 260 ? '빠르다!' : ms < 350 ? '좋아!' : '조금 느려…';
        record(ms, `${Math.round(ms)}ms`, title);
      }
    }

    function onDown(e) {
      if (e.target.closest('.quit')) return;
      e.preventDefault();
      tap();
    }
    function onKey(e) {
      if (e.code === 'Space' && !e.repeat) { e.preventDefault(); tap(); }
    }
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    const cancelCd = Kit.countdown(root, () => startRound(), CALM, '입 벌리면 탭!');

    function finish() {
      if (ended) return;
      ended = true; phase = 'idle';
      const avg = Math.round(results.reduce((a, b) => a + b, 0) / results.length);
      msg.textContent = `평균 ${avg}ms`;
      sub.textContent = '';
      setFace(avg < 300 ? 'river_cheer' : OPEN);
      later(() => onEnd(avg), 700);
    }

    return function destroy() {
      destroyed = true;
      clearAll();
      cancelCd();
      wrap.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }

  Games.react = {
    id: 'react', title: '요셉 반응속도', short: '반응속도', unit: 'ms', thumb: 'cap_receipt',
    desc: '가만히 있던 요셉이 입을 벌리는 순간 탭!', endMsg: '측정 완료!', start
  };
})();

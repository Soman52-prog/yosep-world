// 요셉 깨우기: 10초 동안 최대한 많이 탭
(function () {
  const DURATION = 10;
  const STAGES = [
    { from: 0,  face: 'sleep_bus',      say: ['Zzz...', '쿨쿨…', '으음…', 'zZZ'] },
    { from: 20, face: 'sleep_closeup',  say: ['5분만…', '으음…', '…더 잘래', '엄마 5분만'] },
    { from: 45, face: 'night_squint',   say: ['아 왜…', '눈부셔…', '몇 시야…', '으으…'] },
    { from: 70, face: 'mouth_open',     say: ['아 왜!!', '일어났어!!', '으아아!!', '그만 때려!!'] }
  ];
  const FACES = STAGES.map((s) => s.face).concat(['hand_stop']);

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-wake">
        <div class="hud">
          <div class="hud-box">⏱ <b class="w-time">10.0</b></div>
          <div class="hud-box">👆 <b class="w-score">0</b></div>
        </div>
        <div class="wake-meter"><i></i><span>기상 게이지</span></div>
        <div class="wake-stage">
          <img class="wake-face" src="${Kit.face(FACES[0])}" alt="">
        </div>
        <div class="wake-hint">${HARD ? '✋ 멈춰! 나오면 손 떼! (누르면 −3)' : '화면을 마구 두드려!! <small>(PC: 스페이스바 연타)</small>'}</div>
        <div class="wake-stop" hidden>✋ 멈춰!!</div>
      </div>`;
    const wrap = root.querySelector('.g-wake');
    const face = root.querySelector('.wake-face');
    const stage = root.querySelector('.wake-stage');
    const elTime = root.querySelector('.w-time');
    const elScore = root.querySelector('.w-score');
    const meter = root.querySelector('.wake-meter i');
    Kit.images(FACES);
    paintBg(wrap, 0);

    const elStop = root.querySelector('.wake-stop');
    // 하드: '멈춰' 구간 (stopFrom~stopTo 초). 시작 0.15초는 반응 여유로 무시
    let stopFrom = -1, stopTo = -1, nextStop = 0;
    let taps = 0, playing = false, startAt = 0, stageIdx = 0, lastBubble = 0, stopLoop = null, ended = false;

    function paintBg(el, p) {
      const a = [27, 31, 75], b = [255, 226, 122];
      const c = a.map((v, i) => Math.round(v + (b[i] - v) * p));
      const d = [60, 40, 110].map((v, i) => Math.round(v + ([255, 170, 120][i] - v) * p));
      el.style.background = `linear-gradient(rgb(${c}), rgb(${d}))`;
    }

    function tap(x, y) {
      if (!playing) return;
      if (HARD && stopFrom >= 0) {
        const el = (performance.now() - startAt) / 1000;
        if (el >= stopFrom && el < stopTo) {
          if (el < stopFrom + 0.15) return;
          taps = Math.max(0, taps - 3); elScore.textContent = taps;
          Sound.bad(); Kit.vibrate(60); Kit.shake(wrap);
          const r = wrap.getBoundingClientRect();
          Kit.pop(wrap, x != null ? x - r.left : r.width / 2, (y != null ? y - r.top : r.height / 2) - 30, '−3', { color: '#ff5c5c', size: 30 });
          return;
        }
      }
      taps++;
      elScore.textContent = taps;
      let si = 0;
      STAGES.forEach((s, i) => { if (taps >= s.from) si = i; });
      if (si !== stageIdx) {
        stageIdx = si;
        face.src = Kit.face(STAGES[si].face);
        Sound.pop();
        Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.45, ['💥', '✨', '⭐'], 10);
      }
      const p = Math.min(1, taps / 80);
      meter.style.width = p * 100 + '%';
      paintBg(wrap, p);
      Sound.tap(stageIdx);
      Kit.vibrate(8);
      const rot = Kit.rand(-9, 9) * (1 + stageIdx * 0.25);
      face.animate([{ transform: `rotate(${rot}deg) scale(${1.06 + stageIdx * 0.02})` }, { transform: 'rotate(0) scale(1)' }], { duration: 130, easing: 'ease-out' });
      const now = performance.now();
      if (now - lastBubble > 110) {
        lastBubble = now;
        const r = wrap.getBoundingClientRect();
        const bx = (x != null ? x - r.left : r.width / 2) + Kit.rand(-40, 40);
        const by = (y != null ? y - r.top : r.height * 0.4) + Kit.rand(-60, -20);
        Kit.pop(wrap, Kit.clamp(bx, 50, r.width - 50), Kit.clamp(by, 90, r.height - 100), Kit.pick(STAGES[stageIdx].say), { size: 22 + stageIdx * 3 });
      }
    }

    function onDown(e) {
      if (e.target.closest('.quit')) return;
      e.preventDefault();
      if (!e.isTrusted) return;            // 스크립트로 만든 가짜 탭은 안 셈 (진짜 터치·클릭만)
      tap(e.clientX, e.clientY);
    }
    function onKey(e) {
      if (e.code === 'Space' && !e.repeat && e.isTrusted) { e.preventDefault(); tap(); }
    }
    wrap.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);

    const cancelCd = Kit.countdown(root, () => {
      playing = true;
      startAt = performance.now();
      stopLoop = Kit.loop(() => {
        const left = Math.max(0, DURATION - (performance.now() - startAt) / 1000);
        elTime.textContent = left.toFixed(1);
        if (HARD) {
          const el = DURATION - left;
          if (el >= nextStop && el > stopTo) {           // 다음 '멈춰' 구간 예약
            stopFrom = el + Kit.rand(1.0, 2.0); stopTo = stopFrom + Kit.rand(0.7, 1.1); nextStop = stopTo + 0.2;
          }
          const on = el >= stopFrom && el < stopTo;
          if (on !== !elStop.hidden) {
            elStop.hidden = !on; wrap.classList.toggle('stop', on);
            face.src = Kit.face(on ? 'hand_stop' : STAGES[stageIdx].face);
            if (on) Sound.miss();
          }
        }
        if (left <= 0 && !ended) finish();
      });
    });

    function finish() {
      ended = true; playing = false;
      elStop.hidden = true; wrap.classList.remove('stop');
      stopLoop && stopLoop();
      face.src = Kit.face('mouth_open');
      Kit.pop(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.3, '기상!!', { size: 56, dur: 900 });
      Kit.shake(wrap, true);
      setTimeout(() => !destroyed && onEnd(taps), 900);
    }

    let destroyed = false;
    return function destroy() {
      destroyed = true; playing = false;
      cancelCd();
      stopLoop && stopLoop();
      wrap.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }

  Games.wake = {
    id: 'wake', title: '요셉 깨우기', short: '깨우기', unit: '번', thumb: 'sleep_bus',
    desc: '10초 동안 미친 듯이 탭해서 요셉을 깨워라!', endMsg: '요셉 기상!', start
  };
})();

// 요셉 미션 러시: 짧은 미션 8개가 매번 랜덤 순서로 나옴. 전부 끝내는 데 걸린 시간이 기록(낮을수록 1등).
// 실수하면 +1초. 시간은 GO부터 마지막 미션 완료까지 계속 흐름.
// 미션 모양: { id, title, hint, run(stage, A) → 정리 함수 }
//   A.done()          미션 성공 (한 번만 유효)
//   A.penalty(e)      실수 +1초 (e = 포인터 이벤트, 위치에 '+1초' 표시)
//   A.pos(e)          stage 기준 좌표
(function () {
  // 보통 / 하드 설정 (start에서 C를 바꿈)
  const NORMAL = { tap: 20, grid: 4, order: 6, arrows: 5, hold: 1.6, balloons: 6, shots: 2, zw: 0.18, speed: 1.05, pen: 1000 };
  const HARDC  = { tap: 35, grid: 5, order: 8, arrows: 8, hold: 2.5, balloons: 9, shots: 3, zw: 0.12, speed: 1.35, pen: 2000 };
  let C = NORMAL;
  const FACE_POOL = ['sideeye_disgust', 'smug_filter', 'store_smile', 'cap_receipt', 'night_squint', 'dandelion', 'germany_smirk', 'closeup_down_1'];

  const MISSIONS = [
    {
      id: 'tap', title: '요셉 깨우기', hint: () => `${C.tap}번 탭!`,
      run(st, A) {
        st.innerHTML = `<div class="ms-center"><img class="ms-face big" src="${Kit.face('sleep_bus')}" alt=""><div class="ms-count">${C.tap}</div></div>`;
        const img = st.querySelector('img'), c = st.querySelector('.ms-count');
        const N0 = C.tap; let n = N0;
        const h = (e) => {
          e.preventDefault();
          if (n <= 0) return;
          n--; c.textContent = n;
          Sound.tap(Math.floor((N0 - n) / (N0 / 3.4))); Kit.vibrate(6);
          img.animate([{ transform: `scale(1.08) rotate(${Kit.rand(-7, 7)}deg)` }, { transform: 'none' }], { duration: 90 });
          if (n === Math.round(N0 * 0.6)) img.src = Kit.face('sleep_closeup');
          if (n === Math.round(N0 * 0.25)) img.src = Kit.face('night_squint');
          if (n === 0) { img.src = Kit.face('mouth_open'); A.done(); }
        };
        st.addEventListener('pointerdown', h);
        return () => st.removeEventListener('pointerdown', h);
      }
    },
    {
      id: 'odd', title: '혼자 다른 요셉', hint: '다른 사진 하나를 찾아!',
      run(st, A) {
        const pairs = [['closeup_down_1', 'closeup_smile'], ['cap_receipt', 'store_smile'], ['sleep_bus', 'sleep_closeup'], ['sideeye_disgust', 'night_squint'], ['germany_smirk', 'germany_ipad_thumb']];
        const [base, odd] = Kit.pick(pairs);
        const N = C.grid * C.grid, oi = Math.floor(Math.random() * N);
        st.innerHTML = `<div class="ms-grid g${C.grid}">${Array.from({ length: N }, (_, i) => `<img data-i="${i}" src="${Kit.face(i === oi ? odd : base)}" alt="">`).join('')}</div>`;
        const h = (e) => {
          const im = e.target.closest('img[data-i]');
          if (!im) return;
          e.preventDefault();
          if (+im.dataset.i === oi) { im.classList.add('right'); A.done(); }
          else if (!im.classList.contains('wrong')) { im.classList.add('wrong'); A.penalty(e); }
        };
        st.addEventListener('pointerdown', h);
        return () => st.removeEventListener('pointerdown', h);
      }
    },
    {
      id: 'order', title: '순서대로 콕콕', hint: () => `1부터 ${C.order}까지 차례로!`,
      run(st, A) {
        const r = st.getBoundingClientRect(), pts = [];
        const K = C.order, md = K > 6 ? 82 : 92;
        for (let i = 0; i < K; i++) {
          let p, t = 0;
          do { p = { x: Kit.rand(46, r.width - 46), y: Kit.rand(46, r.height - 60) }; t++; }
          while (t < 300 && pts.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < md));
          pts.push(p);
        }
        st.innerHTML = pts.map((p, i) => `<div class="ms-num" data-n="${i + 1}" style="left:${p.x}px;top:${p.y}px"><img src="${Kit.face(FACE_POOL[i % FACE_POOL.length])}" alt=""><b>${i + 1}</b></div>`).join('');
        let want = 1;
        const h = (e) => {
          const b = e.target.closest('.ms-num');
          if (!b || b.classList.contains('ok')) return;
          e.preventDefault();
          if (+b.dataset.n === want) { b.classList.add('ok'); Sound.pop(); want++; if (want > K) A.done(); }
          else A.penalty(e);
        };
        st.addEventListener('pointerdown', h);
        return () => st.removeEventListener('pointerdown', h);
      }
    },
    {
      id: 'feed', title: '과자 먹이기', hint: '🍪를 끌어서 입에 쏙!',
      run(st, A) {
        const r = st.getBoundingClientRect();
        const fx = Kit.rand(80, r.width - 80), fy = r.height * Kit.rand(0.16, 0.3);
        const cx = r.width / 2, cy = r.height * 0.8;
        st.innerHTML = `<img class="ms-face mid" src="${Kit.face('mouth_open')}" style="left:${fx}px;top:${fy}px" alt="">
          <div class="ms-cookie" style="left:${cx}px;top:${cy}px">🍪</div>`;
        const ck = st.querySelector('.ms-cookie');
        let drag = false, fin = false;
        const down = (e) => { if (e.target !== ck || fin) return; e.preventDefault(); drag = true; try { ck.setPointerCapture(e.pointerId); } catch (x) {} ck.classList.add('held'); };
        const move = (e) => {
          if (!drag || fin) return;
          const p = A.pos(e);
          ck.style.left = p.x + 'px'; ck.style.top = p.y + 'px';
          if (Math.hypot(p.x - fx, p.y - fy) < 58) { fin = true; drag = false; ck.remove(); Sound.chomp(); A.done(); }
        };
        const up = () => { drag = false; ck.classList.remove('held'); };
        st.addEventListener('pointerdown', down); st.addEventListener('pointermove', move);
        window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        return () => { st.removeEventListener('pointerdown', down); st.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
      }
    },
    {
      id: 'arrow', title: '요셉이 시키는 대로', hint: '화살표 순서대로 눌러!',
      run(st, A) {
        const D = { L: '⬅', R: '➡', U: '⬆', D: '⬇' };
        const seq = Array.from({ length: C.arrows }, () => Kit.pick(Object.keys(D)));
        st.innerHTML = `<div class="ms-center top"><img class="ms-face small" src="${Kit.face('filter_point')}" alt="">
          <div class="ms-seq${seq.length > 6 ? ' long' : ''}">${seq.map((d, i) => `<span data-i="${i}">${D[d]}</span>`).join('')}</div></div>
          <div class="ms-pad"><button data-d="U">⬆</button><div><button data-d="L">⬅</button><button data-d="D">⬇</button><button data-d="R">➡</button></div></div>`;
        const spans = [...st.querySelectorAll('.ms-seq span')];
        let k = 0;
        spans[0].classList.add('now');
        function press(d, e) {
          if (k >= seq.length) return;
          if (d === seq[k]) {
            spans[k].classList.remove('now'); spans[k].classList.add('ok'); k++; Sound.pop();
            if (k >= seq.length) A.done(); else spans[k].classList.add('now');
          } else A.penalty(e);
        }
        const h = (e) => { const b = e.target.closest('button[data-d]'); if (!b) return; e.preventDefault(); press(b.dataset.d, e); };
        const keys = { ArrowLeft: 'L', ArrowRight: 'R', ArrowUp: 'U', ArrowDown: 'D' };
        const kh = (e) => { if (keys[e.code] && !e.repeat) { e.preventDefault(); press(keys[e.code], null); } };
        st.addEventListener('pointerdown', h); window.addEventListener('keydown', kh);
        return () => { st.removeEventListener('pointerdown', h); window.removeEventListener('keydown', kh); };
      }
    },
    {
      id: 'hold', title: '요셉 재우기', hint: '요셉을 꾹~ 누르고 있어!',
      run(st, A) {
        st.innerHTML = `<div class="ms-center"><img class="ms-face big" src="${Kit.face('mouth_open')}" alt="">
          <div class="ms-bar"><i></i></div><div class="ms-sub">손 떼면 다시 깨요!</div></div>`;
        const img = st.querySelector('img'), bar = st.querySelector('.ms-bar i');
        let holding = false, prog = 0, fin = false, stage = 0;
        const HOLD = C.hold;
        const down = (e) => { e.preventDefault(); holding = true; };
        const up = () => { holding = false; };
        const kd = (e) => { if (e.code === 'Space') { e.preventDefault(); holding = true; } };
        const ku = (e) => { if (e.code === 'Space') holding = false; };
        st.addEventListener('pointerdown', down);
        window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
        window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
        const stop = Kit.loop((dt) => {
          if (fin) return;
          prog = holding ? prog + dt / HOLD : Math.max(0, prog - dt * 1.5);
          bar.style.width = Math.min(100, prog * 100) + '%';
          const s = prog > 0.66 ? 2 : prog > 0.33 ? 1 : 0;
          if (s !== stage) { stage = s; img.src = Kit.face(['mouth_open', 'night_squint', 'sleep_closeup'][s]); }
          if (prog >= 1) { fin = true; img.src = Kit.face('sleep_bus'); Kit.pop(st, st.clientWidth / 2, st.clientHeight * 0.25, 'Zzz…', { size: 30 }); A.done(); }
        });
        return () => { stop(); st.removeEventListener('pointerdown', down); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); };
      }
    },
    {
      id: 'pop', title: '요셉 풍선 터뜨리기', hint: () => `날아가는 요셉 ${C.balloons}개 탭!`,
      run(st, A) {
        const TOTAL = C.balloons;
        let spawned = 0, popped = 0;
        const bs = [];
        const W = () => st.clientWidth, H = () => st.clientHeight;
        function spawn() {
          if (spawned >= TOTAL) return;
          spawned++;
          const el = document.createElement('div');
          el.className = 'ms-balloon';
          el.innerHTML = `<img src="${Kit.face(Kit.pick(FACE_POOL))}" alt=""><i></i>`;
          st.appendChild(el);
          bs.push({ el, x: Kit.rand(50, W() - 50), y: H() - Kit.rand(10, 140), vy: Kit.rand(130, 190), ph: Math.random() * 6 });
        }
        for (let i = 0; i < 3; i++) spawn();
        const h = (e) => {
          const el = e.target.closest('.ms-balloon');
          if (!el) return;
          e.preventDefault();
          const i = bs.findIndex((b) => b.el === el);
          if (i < 0) return;
          const b = bs[i]; bs.splice(i, 1);
          Kit.burst(st, b.x, b.y, ['💥', '✨'], 6); Sound.pop();
          el.remove(); popped++;
          if (popped >= TOTAL) A.done(); else spawn();
        };
        st.addEventListener('pointerdown', h);
        const stop = Kit.loop((dt, t) => {
          for (const b of bs) {
            b.y -= b.vy * dt;
            if (b.y < -60) { b.y = H() + 50; b.x = Kit.rand(50, W() - 50); }
            const x = b.x + Math.sin(t / 400 + b.ph) * 18;
            b.el.style.transform = `translate(${x - 38}px, ${b.y - 38}px)`;
          }
        });
        return () => { stop(); st.removeEventListener('pointerdown', h); };
      }
    },
    {
      id: 'gauge', title: '딱 맞춰 슛!', hint: () => `바늘이 초록칸에 올 때 탭! (${C.shots}번)`,
      run(st, A) {
        st.innerHTML = `<div class="ms-center"><img class="ms-face mid2" src="${Kit.face('germany_smirk')}" alt="">
          <div class="ms-gauge"><div class="zone"></div><div class="needle"></div></div>
          <div class="ms-sub">남은 슛 <b>${C.shots}</b></div></div>`;
        const zone = st.querySelector('.zone'), needle = st.querySelector('.needle'), left = st.querySelector('.ms-sub b');
        const SHOTS = C.shots;
        let z0 = 0, hits = 0, p = 0, dir = 1, speed = C.speed;
        const ZW = C.zw;
        const place = () => { z0 = Kit.rand(0.05, 0.95 - ZW); zone.style.left = z0 * 100 + '%'; zone.style.width = ZW * 100 + '%'; };
        place();
        const h = (e) => {
          if (e.target.closest('.quit')) return;
          e.preventDefault();
          if (p >= z0 && p <= z0 + ZW) {
            hits++; left.textContent = SHOTS - hits; Sound.kick();
            Kit.burst(st, st.clientWidth / 2, st.clientHeight * 0.45, ['⚽', '✨'], 6);
            if (hits >= SHOTS) A.done(); else { place(); speed *= 1.25; }
          } else A.penalty(e);
        };
        st.addEventListener('pointerdown', h);
        const stop = Kit.loop((dt) => {
          p += dir * speed * dt;
          if (p > 1) { p = 1; dir = -1; } else if (p < 0) { p = 0; dir = 1; }
          needle.style.left = p * 100 + '%';
        });
        return () => { stop(); st.removeEventListener('pointerdown', h); };
      }
    }
  ];

  function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  function start(root, onEnd, opts) {
    C = opts && opts.hard ? HARDC : NORMAL;
    const PEN = C.pen;
    root.innerHTML = `
      <div class="g-ms">
        <div class="hud">
          <div class="hud-box">⏱ <b class="ms-time">0.00</b></div>
          <div class="hud-box">🎯 <b class="ms-n">0</b>/${MISSIONS.length}</div>
        </div>
        <div class="ms-title"><b>준비!</b><span>미션 ${MISSIONS.length}개를 최대한 빨리!</span></div>
        <div class="ms-stage"></div>
      </div>`;
    const wrap = root.querySelector('.g-ms');
    const stage = root.querySelector('.ms-stage');
    const title = root.querySelector('.ms-title');
    const tB = title.querySelector('b'), tS = title.querySelector('span');
    const elTime = root.querySelector('.ms-time'), elN = root.querySelector('.ms-n');
    Kit.images(FACE_POOL.concat(['sleep_bus', 'sleep_closeup', 'night_squint', 'mouth_open', 'closeup_smile', 'germany_ipad_thumb', 'filter_point']));

    const order = shuffle(MISSIONS.slice());
    let idx = -1, t0 = 0, pen = 0, running = false, cleanup = null, ended = false, destroyed = false;

    function next() {
      if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
      stage.innerHTML = '';
      idx++;
      elN.textContent = Math.min(idx, order.length);
      if (idx >= order.length) { finish(); return; }
      if (idx > 0) { Sound.good(); Kit.vibrate(20); }
      const m = order[idx];
      wrap.dataset.m = m.id;
      tB.textContent = `${idx + 1}. ${m.title}`;
      tS.textContent = typeof m.hint === 'function' ? m.hint() : m.hint;
      title.animate([{ transform: 'scale(1.2)', opacity: 0.4 }, { transform: 'scale(1)', opacity: 1 }], { duration: 220, easing: 'ease-out' });
      let fired = false;
      const A = {
        done() { if (fired || destroyed || ended) return; fired = true; Kit.pop(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.5, '✅', { size: 60, dur: 400 }); setTimeout(() => { if (!destroyed) next(); }, 160); },
        penalty(e) {
          if (fired) return;
          pen += PEN; Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(80);
          const p = e && e.clientX != null ? Kit.pos(wrap, e) : { x: wrap.clientWidth / 2, y: wrap.clientHeight / 2 };
          Kit.pop(wrap, p.x, p.y - 20, `+${PEN / 1000}초`, { color: '#ff5c5c', size: 32 });
        },
        pos: (e) => Kit.pos(stage, e)
      };
      cleanup = m.run(stage, A) || null;
    }

    function finish() {
      if (ended) return;
      ended = true; running = false;
      const total = Math.round(performance.now() - t0 + pen);
      elTime.textContent = (total / 1000).toFixed(2);
      tB.textContent = '미션 클리어!';
      tS.textContent = `${(total / 1000).toFixed(2)}초${pen ? ` (실수 +${pen / 1000}초 포함)` : ''}`;
      stage.innerHTML = `<div class="ms-center"><img class="ms-face big" src="${Kit.face('river_cheer')}" alt=""></div>`;
      Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.5, ['🎉', '⭐', '✨'], 16);
      setTimeout(() => { if (!destroyed) onEnd(total); }, 900);
    }

    const stopLoop = Kit.loop(() => {
      if (running) elTime.textContent = ((performance.now() - t0 + pen) / 1000).toFixed(2);
    });
    const cancelCd = Kit.countdown(root, () => { running = true; t0 = performance.now(); next(); }, 'filter_point', '미션 8개 랜덤!');

    return function destroy() {
      destroyed = true; running = false;
      cancelCd(); stopLoop();
      if (cleanup) { try { cleanup(); } catch (e) {} }
    };
  }

  Games.mission = {
    id: 'mission', title: '요셉 미션 러시', short: '미션', unit: '초', thumb: 'filter_point',
    desc: '랜덤 미션 8개를 최대한 빨리 클리어!', endMsg: '미션 클리어!', start,
    // 기록은 ms로 저장, 화면엔 초로
    show: (v) => ({ n: (v / 1000).toFixed(2), u: '초' })
  };
})();

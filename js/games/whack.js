// 요셉 잡기: 3x3 구멍에서 튀어나오는 요셉을 잡기. 🙂(다른 사람)을 3번 누르면 탈락, 갈수록 빨라짐
(function () {
  const MAX_LIVES = 3;
  const RAMP = 70;   // 이 시간(초)에 걸쳐 최고 난이도까지 올라감
  const NORMAL = ['sideeye_disgust', 'lying_lips_1', 'lying_lips_2', 'closeup_down_1', 'closeup_down_2', 'closeup_smile'];
  const GOLD = 'smug_filter';
  const OUCH = ['아야!', '왜 때려', '아 진짜?', '으악!', '아프다고!', '내 얼굴…'];

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-whack">
        <div class="hud">
          <div class="hud-box hearts k-lives">❤️❤️❤️</div>
          <div class="hud-box">🔨 <b class="k-score">0</b></div>
        </div>
        <div class="whack-grid">${'<div class="hole"><div class="mole-wrap"><div class="mole"></div></div><div class="mound"></div></div>'.repeat(9)}</div>
        <div class="whack-hint">요셉은 잡고 🙂은 건드리지 마!<br><small>🙂 3번 누르면 탈락 · 황금 요셉 = +50</small></div>
      </div>`;
    const wrap = root.querySelector('.g-whack');
    const grid = root.querySelector('.whack-grid');
    const elLives = root.querySelector('.k-lives');
    const elScore = root.querySelector('.k-score');
    const holes = [...root.querySelectorAll('.hole')].map((el) => ({ el, mole: el.querySelector('.mole'), state: 'idle', type: null, hideAt: 0 }));
    Kit.images(NORMAL.concat(GOLD));

    let score = 0, t = 0, lives = MAX_LIVES, nextSpawn = 0.4, playing = false, ended = false, stopLoop = null, destroyed = false;
    const prog = () => Math.min(1, (HARD ? 0.55 : 0) + t / RAMP);
    const setLives = () => { elLives.textContent = '❤️'.repeat(lives) + '🖤'.repeat(MAX_LIVES - lives); };

    function setMole(h, type) {
      h.type = type;
      if (type === 'gold') {
        h.mole.innerHTML = `<img src="${Kit.face(GOLD)}" alt=""><i class="shine">✨</i>`;
        h.mole.className = 'mole gold';
      } else if (type === 'other') {
        h.mole.innerHTML = `<div class="smile">🙂</div>`;
        h.mole.className = 'mole other';
      } else {
        h.mole.innerHTML = `<img src="${Kit.face(Kit.pick(NORMAL))}" alt="">`;
        h.mole.className = 'mole';
      }
    }

    function spawn() {
      const idle = holes.filter((h) => h.state === 'idle');
      if (!idle.length) return;
      const h = Kit.pick(idle);
      const r = Math.random();
      // 🙂 비율은 갈수록 늘어남 (18% → 38%)
      const otherRate = Kit.lerp(0.18, 0.38, prog()) + (HARD ? 0.07 : 0);
      const type = (t > 3 && r < 0.1) ? 'gold' : ((t > 2 || HARD) && r < 0.1 + otherRate) ? 'other' : 'normal';
      setMole(h, type);
      h.state = 'up';
      const stay = Kit.lerp(1.25, 0.5, prog()) * (type === 'gold' ? 0.8 : 1);
      h.hideAt = t + stay;
      h.el.classList.add('up');
    }

    function hide(h) {
      h.state = 'down';
      h.el.classList.remove('up');
      setTimeout(() => { h.state = 'idle'; h.el.classList.remove('hit'); }, 220);
    }

    function hit(h, x, y) {
      if (h.state !== 'up') return;
      h.state = 'hit';
      h.el.classList.add('hit');
      const r = wrap.getBoundingClientRect();
      const px = x - r.left, py = y - r.top;
      let delta, txt, color;
      if (h.type === 'gold') { delta = 50; txt = '+50 황금!'; color = '#ffd84d'; Sound.gold(); Kit.burst(wrap, px, py, ['⭐', '✨', '🌟'], 12); }
      else if (h.type === 'other') {
        delta = -20; color = '#ff5c5c';
        lives--; setLives();
        txt = lives > 0 ? `아님! 목숨 ${lives}개` : '탈락!';
        Sound.bad(); Kit.shake(wrap, true); Kit.burst(wrap, px, py, ['💦', '❓'], 6);
      }
      else { delta = 10; txt = '+10'; color = '#fff'; Sound.whack(); Kit.burst(wrap, px, py, ['💥', '⭐'], 7); }
      score = Math.max(0, score + delta);
      elScore.textContent = score;
      Kit.pop(wrap, px, py - 20, txt, { color, size: 30 });
      if (h.type !== 'other') Kit.pop(wrap, px + Kit.rand(-30, 30), py - 70, Kit.pick(OUCH), { size: 22, color: '#fff' });
      Kit.vibrate(h.type === 'other' ? 60 : 15);
      setTimeout(() => hide(h), 160);
      if (lives <= 0 && !ended) finish();
    }

    function onDown(e) {
      if (!playing) return;
      const target = document.elementFromPoint(e.clientX, e.clientY);
      const holeEl = target && target.closest && target.closest('.hole');
      if (!holeEl) return;
      const h = holes.find((x) => x.el === holeEl);
      if (h) { e.preventDefault(); hit(h, e.clientX, e.clientY); }
    }
    grid.addEventListener('pointerdown', onDown);

    const cancelCd = Kit.countdown(root, () => {
      playing = true;
      stopLoop = Kit.loop((dt) => {
        t += dt;
        holes.forEach((h) => { if (h.state === 'up' && t >= h.hideAt) hide(h); });
        if (t >= nextSpawn && !ended) {
          spawn();
          if ((t > 8 || HARD) && Math.random() < Kit.lerp(0.15, 0.55, prog())) spawn();   // 후반엔 동시에 여러 마리
          // 70초까지 0.85초 → 0.3초 간격, 이후에도 조금씩 더 빨라짐
          const gap = Kit.lerp(0.85, 0.3, prog()) * (t > RAMP ? Math.max(0.7, 1 - (t - RAMP) / 120) : 1);
          nextSpawn = t + gap * Kit.rand(0.8, 1.2);
        }
      });
    });

    function finish() {
      ended = true; playing = false;
      stopLoop && stopLoop();
      holes.forEach((h) => { if (h.state === 'up') hide(h); });
      Sound.over();
      Kit.pop(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.4, '탈락!', { size: 64, dur: 1000, color: '#ff5c5c' });
      setTimeout(() => !destroyed && onEnd(score), 1000);
    }

    return function destroy() {
      destroyed = true; playing = false;
      cancelCd();
      stopLoop && stopLoop();
      grid.removeEventListener('pointerdown', onDown);
    };
  }

  Games.whack = {
    id: 'whack', title: '요셉 잡기', short: '잡기', unit: '점', thumb: 'sideeye_disgust',
    desc: '튀어나오는 요셉만 잡아라! 🙂 3번 누르면 탈락!', endMsg: '탈락!', start
  };
})();

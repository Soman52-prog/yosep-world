// 요셉 기억력: 요셉 사진 버튼이 빛나는 순서를 기억해서 똑같이 누르기. 단계마다 새 순서, 하나씩 길어지고 빨라짐.
// 틀리면 끝. 8단계부터 버튼이 6개로 늘어남. 기록 = 성공한 단계 수.
(function () {
  const FACES = ['flower_crown', 'baby_hanbok', 'mango_hoodie', 'filter_talk', 'hand_stop', 'overhead_look'];
  const SIX_AT = 8;

  function start(root, onEnd, opts) {
    const HARD = !!(opts && opts.hard);
    root.innerHTML = `
      <div class="g-mem">
        <div class="hud"><div class="hud-box">🧠 <b class="m-lv">0</b>단계</div></div>
        <div class="mem-msg">잘 봐!</div>
        <div class="mem-grid"></div>
        <div class="mem-sub"></div>
      </div>`;
    const wrap = root.querySelector('.g-mem');
    const grid = root.querySelector('.mem-grid');
    const msg = root.querySelector('.mem-msg');
    const sub = root.querySelector('.mem-sub');
    const elLv = root.querySelector('.m-lv');
    Kit.images(FACES.concat(['sideeye_disgust', 'river_cheer']));

    let seq = [], step = 0, phase = 'show', cleared = 0, nBtn = 0, timers = [], destroyed = false, ended = false;
    const later = (fn, ms) => { const id = setTimeout(() => { if (!destroyed) fn(); }, ms); timers.push(id); };

    function build(n) {
      if (n === nBtn) return;
      nBtn = n;
      grid.className = 'mem-grid n' + n;
      grid.innerHTML = FACES.slice(0, n).map((f, i) => `<button class="mem-btn" data-i="${i}"><img src="${Kit.face(f)}" alt=""></button>`).join('');
    }
    const btn = (i) => grid.querySelector(`[data-i="${i}"]`);

    function flash(i, ms) {
      const b = btn(i);
      if (!b) return;
      b.classList.add('lit');
      Sound.note(i);
      later(() => b.classList.remove('lit'), ms);
    }

    function nextRound() {
      const n = HARD || cleared + 1 >= SIX_AT ? 6 : 4;
      if (n !== nBtn && nBtn) { Kit.pop(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.14, '요셉 2명 추가!', { size: 30, color: '#ffd84d', dur: 1100 }); }
      build(n);
      // 매 단계 완전히 새로운 순서 (길이는 단계 + 1)
      seq = Array.from({ length: cleared + (HARD ? 3 : 1) }, () => Math.floor(Math.random() * n));
      step = 0; phase = 'show';
      wrap.classList.remove('your-turn');
      msg.textContent = '잘 봐!';
      sub.textContent = `${seq.length}개 순서`;
      // 뒤로 갈수록 빨리 깜빡임
      const on = HARD ? Math.max(130, 340 - cleared * 26) : Math.max(150, 520 - cleared * 32);
      const off = HARD ? Math.max(45, 120 - cleared * 9) : Math.max(55, 180 - cleared * 11);
      if (cleared > 0 && cleared % 3 === 0) Kit.pop(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.2, '더 빨라진다! ⚡', { size: 28, color: '#7cf08a', dur: 1000 });
      seq.forEach((i, k) => later(() => flash(i, on), 700 + k * (on + off)));
      later(() => {
        phase = 'input';
        wrap.classList.add('your-turn');
        msg.textContent = '따라 해!';
        sub.textContent = `0 / ${seq.length}`;
      }, 700 + seq.length * (on + off));
    }

    function press(i) {
      if (phase !== 'input') return;
      if (i === seq[step]) {
        flash(i, 180);
        step++;
        sub.textContent = `${step} / ${seq.length}`;
        if (step >= seq.length) {
          phase = 'wait';
          cleared++; elLv.textContent = cleared;
          msg.textContent = cleared % 5 === 0 ? `${cleared}단계 돌파! 🔥` : '좋아!';
          Sound.good(); Kit.burst(wrap, wrap.clientWidth / 2, wrap.clientHeight * 0.5, ['✨', '⭐'], 8);
          later(nextRound, 750);
        }
      } else {
        phase = 'over';
        Sound.bad(); Kit.shake(wrap, true); Kit.vibrate(150);
        const b = btn(i); if (b) b.classList.add('wrong');
        const right = btn(seq[step]); if (right) right.classList.add('answer');
        msg.textContent = '땡!';
        sub.textContent = `정답은 깜빡이는 요셉이었어요`;
        later(() => { if (!ended) { ended = true; onEnd(cleared); } }, 1500);
      }
    }

    const down = (e) => {
      const b = e.target.closest('.mem-btn');
      if (!b) return;
      e.preventDefault();
      press(+b.dataset.i);
    };
    wrap.addEventListener('pointerdown', down);
    const keys = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3, Digit5: 4, Digit6: 5 };
    const key = (e) => { if (e.code in keys && !e.repeat && keys[e.code] < nBtn) press(keys[e.code]); };
    window.addEventListener('keydown', key);

    build(HARD ? 6 : 4);
    const cancelCd = Kit.countdown(root, nextRound, 'flower_crown', '빛나는 순서를 기억해!');

    return function destroy() {
      destroyed = true;
      timers.forEach(clearTimeout);
      cancelCd();
      wrap.removeEventListener('pointerdown', down);
      window.removeEventListener('keydown', key);
    };
  }

  Games.memory = {
    id: 'memory', title: '요셉 기억력', short: '기억력', unit: '단계', thumb: 'flower_crown',
    desc: '요셉이 빛나는 순서를 기억해서 따라 눌러라!', endMsg: '기억 끝!', start
  };
})();

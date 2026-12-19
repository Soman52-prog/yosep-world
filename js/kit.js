// 게임 공통 도구: 카운트다운, 팝업 글자, 파티클, 화면 흔들림, 게임 루프, 캔버스 맞춤, 이미지 로딩
(function () {
  const Kit = {};
  window.Games = window.Games || {};

  Kit.face = (name) => `assets/faces/${name}.webp`;   // 원본 PNG는 같은 폴더에 보관, 게임은 가벼운 WebP 사용
  Kit.rand = (a, b) => a + Math.random() * (b - a);
  Kit.pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  Kit.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  Kit.lerp = (a, b, t) => a + (b - a) * Kit.clamp(t, 0, 1);

  Kit.el = (tag, cls, html) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  };

  // 이미지 미리 불러오기 -> { name: HTMLImageElement }
  const imgCache = {};
  Kit.images = (names) => Promise.all(names.map((n) => new Promise((res) => {
    if (imgCache[n]) return res(imgCache[n]);
    const im = new Image();
    im.onload = () => { imgCache[n] = im; res(im); };
    im.onerror = () => res(im);
    im.src = Kit.face(n);
  }))).then((list) => { const o = {}; names.forEach((n, i) => (o[n] = list[i])); return o; });

  // 3-2-1 카운트다운. 취소 함수 반환. faceName을 주면 위에 얼굴을 보여줌
  Kit.countdown = (root, done, faceName, label) => {
    const ov = Kit.el('div', 'countdown');
    root.appendChild(ov);
    let n = 3, timer = 0, dead = false;
    const face = faceName ? `<img class="cd-face" src="${Kit.face(faceName)}" alt="">` : '';
    const lab = label ? `<div class="cd-label">${label}</div>` : '';
    function step() {
      if (dead) return;
      if (n > 0) {
        ov.innerHTML = `${face}${lab}<div class="cd-num">${n}</div>`;
        Sound.count(); Kit.vibrate(12);
        const num = ov.querySelector('.cd-num'); if (num) num.dataset.n = n;
        n--;
        timer = setTimeout(step, 700);
      } else {
        ov.innerHTML = `<div class="cd-num go">GO!</div>`;
        Sound.go(); Kit.vibrate(35);
        timer = setTimeout(() => { ov.remove(); if (!dead) done(); }, 450);
      }
    }
    step();
    return () => { dead = true; clearTimeout(timer); ov.remove(); };
  };

  // 떠오르는 글자
  Kit.pop = (root, x, y, text, opt) => {
    opt = opt || {};
    const p = Kit.el('div', 'pop', text);
    p.style.left = x + 'px';
    p.style.top = y + 'px';
    if (opt.color) p.style.color = opt.color;
    if (opt.size) p.style.fontSize = opt.size + 'px';
    root.appendChild(p);
    setTimeout(() => p.remove(), opt.dur || 800);
  };

  // 파티클 (이모지/문자) 터뜨리기
  Kit.burst = (root, x, y, chars, n) => {
    chars = chars || ['✨'];
    for (let i = 0; i < (n || 8); i++) {
      const s = Kit.el('div', 'spark', Kit.pick(chars));
      const a = Math.random() * Math.PI * 2, d = Kit.rand(40, 110);
      s.style.left = x + 'px';
      s.style.top = y + 'px';
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d - 20 + 'px');
      root.appendChild(s);
      setTimeout(() => s.remove(), 650);
    }
  };

  // 화면 흔들림
  Kit.shake = (el, strong) => {
    el.classList.remove('shake', 'shake-strong');
    void el.offsetWidth;
    el.classList.add(strong ? 'shake-strong' : 'shake');
    clearTimeout(el._shk);
    el._shk = setTimeout(() => el.classList.remove('shake', 'shake-strong'), 380);
  };

  // 색종이 폭죽 (신기록 등)
  Kit.confetti = (root, n) => {
    const colors = ['#ff5c8a', '#3fb6f5', '#ffd84d', '#5fd068', '#8f6bff', '#ff9f1c'];
    for (let i = 0; i < (n || 46); i++) {
      const c = Kit.el('i', 'confetti');
      c.style.left = Kit.rand(0, 100) + '%';
      c.style.background = Kit.pick(colors);
      c.style.setProperty('--dx', Kit.rand(-80, 80) + 'px');
      c.style.setProperty('--rot', Kit.rand(360, 1080) + 'deg');
      c.style.animationDuration = Kit.rand(1.4, 2.4) + 's';
      c.style.animationDelay = Kit.rand(0, 0.35) + 's';
      c.style.width = Kit.rand(7, 12) + 'px'; c.style.height = Kit.rand(10, 18) + 'px';
      root.appendChild(c);
      setTimeout(() => c.remove(), 3000);
    }
  };

  Kit.vibrate = (ms) => { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) {} };

  // 게임 루프. 중지 함수 반환
  Kit.loop = (fn) => {
    let last = performance.now(), id = 0, on = true;
    function f(t) {
      if (!on) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      fn(dt, t);
      id = requestAnimationFrame(f);
    }
    id = requestAnimationFrame(f);
    return () => { on = false; cancelAnimationFrame(id); };
  };

  // 컨테이너를 꽉 채우는 캔버스 (DPR·리사이즈 대응). view.w / view.h = CSS 픽셀 크기
  Kit.canvas = (root, onResize) => {
    const canvas = Kit.el('canvas', 'game-canvas');
    root.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const view = { canvas, ctx, w: 0, h: 0, dpr: 1 };
    function fit() {
      const r = root.getBoundingClientRect();
      view.dpr = Math.min(2, window.devicePixelRatio || 1);
      view.w = Math.max(1, r.width);
      view.h = Math.max(1, r.height);
      canvas.width = Math.round(view.w * view.dpr);
      canvas.height = Math.round(view.h * view.dpr);
      ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
      if (onResize) onResize(view);
    }
    fit();
    window.addEventListener('resize', fit);
    const ro = window.ResizeObserver ? new ResizeObserver(fit) : null;
    if (ro) ro.observe(root);
    view.destroy = () => { window.removeEventListener('resize', fit); if (ro) ro.disconnect(); };
    return view;
  };

  // 포인터 좌표(root 기준)
  Kit.pos = (root, e) => {
    const r = root.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  // 원형 이미지 그리기
  Kit.drawFace = (ctx, img, x, y, size, rot) => {
    if (!img || !img.width) return;
    ctx.save();
    ctx.translate(x, y);
    if (rot) ctx.rotate(rot);
    ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  };

  window.Kit = Kit;
})();

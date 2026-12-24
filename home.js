// Home page only: loader, the hero ring, the Arcbot picture, the words that fill on scroll, the three steps.
(() => {
  const $ = id => document.getElementById(id);
  const { reduced, isLight, onTheme } = window.arcway;

  // Loader: shown once per visit.
  {
    const el = $('load'), n = $('ln');
    let seen = false; try { seen = sessionStorage.getItem('aw-l') === '1'; } catch (e) {}
    if (reduced || seen) el.remove();
    else {
      const t0 = performance.now(), dur = 1300;
      const tick = t => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        n.textContent = String(Math.round(e * 100)).padStart(3, '0');
        if (k < 1) return requestAnimationFrame(tick);
        setTimeout(() => { el.classList.add('done'); setTimeout(() => el.remove(), 1000); }, 180);
        try { sessionStorage.setItem('aw-l', '1'); } catch (e) {}
      };
      requestAnimationFrame(tick);
    }
  }

  // Hero: the A with one thick ring and a disc of dust. Stops drawing when off screen.
  {
    const cv = $('orbit'), cx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, mx = 0, my = 0, tx = 0, ty = 0, boost = 0, spin = 0, last = 0, visible = true;
    const gauss = () => { let u = 0; for (let i = 0; i < 4; i++) u += Math.random(); return Math.abs(u - 2); };
    const dust = Array.from({ length: 2400 }, (_, i) => {
      const out = Math.random() < .72, g = gauss();
      const d = out ? .12 + g * .17 : -(.12 + g * .1);
      const fall = Math.exp(-Math.abs(d) * (out ? 3.2 : 6));
      return { rf: Math.max(.52, 1 + d), a: Math.random() * Math.PI * 2, y: (Math.random() - .5) * .045,
        s: 1 + Math.random() * 1.4, al: (.35 + Math.random() * .45) * (.3 + fall * .7), hot: i % 4 === 0 };
    }).sort((p, q) => p.hot - q.hot);
    dust.forEach(p => { p.w = Math.pow(p.rf, -1.5); });
    const cut = dust.findIndex(p => p.hot);
    const draw = t => {
      const dt = Math.min(.05, (t - last) / 1000 || 0); last = t;
      tx += (mx - tx) * .05; ty += (my - ty) * .05; boost *= .97;
      spin += dt * (.16 + boost * 1.6);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, W, H);
      const wide = W > 900, lite = isLight();
      // On wide screens the ring sits beside the headline, level with it, and reaches the page's right margin.
      const edge = W - Math.max((W - 1680) / 2, 0) - Math.min(Math.max(W * .03, 16), 56);
      const R = wide ? Math.max(60, Math.min(W * .16, H * .3, (edge - text.right - 24) / 2.6)) : Math.min(W * .29, 132);
      const ox = wide ? edge - R * 1.3 : W * .5, oy = wide ? text.mid : 84 + R * 1.25;
      const asp = .31 + Math.sin(spin * .35) * .035 + ty * .22, roll = -.21 + Math.sin(spin * .22) * .05 + tx * .3;
      const lw = Math.max(R * .19, 11), n = wide ? dust.length : 1500;
      const specks = front => {
        for (let i = 0; i < n; i++) {
          const p = dust[i];
          if (i === 0) cx.fillStyle = lite ? '#6f4a3a' : '#ffe3d2';
          if (i === cut) cx.fillStyle = lite ? '#ff4f00' : '#ff7a3c';
          const a = p.a + spin * p.w, sn = Math.sin(a);
          if ((sn > 0) !== front) continue;
          cx.globalAlpha = p.al * (front ? 1 : .7);
          cx.fillRect(Math.cos(a) * R * p.rf, sn * R * p.rf * asp + p.y * R, p.s, p.s);
        }
        cx.globalAlpha = 1;
      };
      const ring = () => { cx.beginPath(); cx.ellipse(0, 0, R, Math.abs(R * asp), 0, 0, Math.PI * 2); cx.lineWidth = lw; cx.strokeStyle = '#ff4f00'; cx.stroke(); };
      // Back half: dust, then the whole ring.
      cx.save(); cx.translate(ox, oy); cx.rotate(roll); specks(false); ring(); cx.restore();
      // The A.
      const A = R * .9;
      cx.save(); cx.translate(ox, oy);
      cx.lineCap = 'round'; cx.lineJoin = 'round'; cx.lineWidth = lw; cx.strokeStyle = lite ? '#101113' : '#ffffff';
      cx.beginPath(); cx.moveTo(-A * .56, A * .64); cx.lineTo(0, -A * .72); cx.lineTo(A * .56, A * .64); cx.stroke();
      cx.restore();
      // Front half only, so the dust and ring pass in front of the A.
      cx.save(); cx.translate(ox, oy); cx.rotate(roll);
      cx.beginPath(); cx.rect(-R * 3, 0, R * 6, R * 3); cx.clip();
      specks(true); ring(); cx.restore();
      if (!reduced && visible) requestAnimationFrame(draw);
    };
    const text = { right: 0, mid: 0 };
    const size = () => {
      dpr = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr;
      const c = cv.getBoundingClientRect(), b = $('htext').getBoundingClientRect(), h = document.querySelector('.hero h1').getBoundingClientRect();
      text.right = Math.max(b.left, h.right) - c.left; text.mid = (b.top + b.bottom) / 2 - c.top;
      if (reduced) requestAnimationFrame(draw);
    };
    addEventListener('pointermove', e => { const b = cv.getBoundingClientRect(); if (e.clientY > b.bottom) return; mx = e.clientX / W - .5; my = (e.clientY - b.top) / H - .5; });
    cv.parentElement.addEventListener('click', e => { if (!e.target.closest('a,button')) boost = 1; });
    new IntersectionObserver(es => { const was = visible; visible = es[0].isIntersecting; if (visible && !was && !reduced) requestAnimationFrame(draw); }).observe(cv);
    new ResizeObserver(size).observe(cv); size();
    if (document.fonts) document.fonts.ready.then(size);
    onTheme(() => { if (reduced) requestAnimationFrame(draw); });
    requestAnimationFrame(draw);
  }

  // Section 01 picture: three Arcbots carry four tools into one board, then it starts again.
  {
    const svg = $('sys'), NS = 'http://www.w3.org/2000/svg';
    const el = (tag, attrs, parent = svg) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
    const names = ['Email', 'Customers', 'Jobs', 'Invoices'], CW = 168, CH = 46;
    const home = i => ({ x: 22, y: 74 + i * 86 }), slot = i => ({ x: 610, y: 142 + i * 64 });
    names.forEach((_, i) => el('rect', { class: 'sy-ghost', x: home(i).x, y: home(i).y, width: CW, height: CH, rx: 10 }));
    el('rect', { class: 'sy-board', x: 594, y: 74, width: CW + 32, height: 344, rx: 16 });
    el('text', { class: 'sy-title', x: 612, y: 114 }).textContent = 'One system';
    names.forEach((_, i) => el('rect', { class: 'sy-slot', x: slot(i).x, y: slot(i).y, width: CW, height: CH, rx: 10 }));
    const bots = [[448, .74], [474, .8], [500, .86]].map(([floor, sc], i) => {
      const lane = el('g', { transform: `translate(0,${floor}) scale(${sc})` });
      return { bot: ArcBot.create(lane, { floor: 0, color: ArcBot.COLORS[i], phase: i * 2 }), floor, sc, rest: [330, 420, 372][i] };
    });
    const chips = names.map((name, i) => {
      const g = el('g', {});
      el('rect', { class: 'sy-chip', width: CW, height: CH, rx: 10 }, g);
      el('text', { class: 'sy-name', x: 16, y: 30 }, g).textContent = name;
      return g;
    });
    const dots = names.map((_, i) => el('circle', { class: 'sy-dot', cx: slot(i).x + CW - 18, cy: slot(i).y + CH / 2, r: 6 }));
    // One trip: roll to the tool, pick it up, carry it across, set it down, roll back. Times in seconds.
    const GO = 1.1, PICK = .35, CARRY = 1.6, DROP = .4, BACK = 1.2, LOOP = 12, PICKX = 250, DROPX = 548;
    const trips = [{ chip: 0, bot: 0, at: .5 }, { chip: 1, bot: 1, at: 1.7 }, { chip: 2, bot: 2, at: 2.9 }, { chip: 3, bot: 0, at: 5.3 }];
    const ease = k => k * k * (3 - 2 * k), mix = (a, b, k) => a + (b - a) * k;
    const pose = (s, a, b, k) => { for (const key of ['a1', 'a2', 'b1', 'b2']) s[key] = mix(a[key], b[key], k); };
    const frame = (t, ms) => {
      const P = ArcBot.POSES, held = {};
      bots.forEach((o, i) => {
        const s = o.bot.s, trip = trips.filter(tr => tr.bot === i && t >= tr.at).pop();
        let u = trip ? t - trip.at : -1;
        s.lean = 0; s.face = 1; s.x = o.rest / o.sc; pose(s, P.idle, P.idle, 0);
        if (trip && u < GO + PICK + CARRY + DROP + BACK) {
          const px = (PICKX + i * 10) / o.sc, dx = (DROPX - i * 10) / o.sc, rx = o.rest / o.sc;
          if (u < GO) { s.x = mix(rx, px, ease(u / GO)); s.face = -1; s.lean = 5; }
          else if ((u -= GO) < PICK) { s.x = px; s.face = -1; pose(s, P.idle, P.carry, ease(u / PICK)); held[trip.chip] = { from: home(trip.chip), k: ease(u / PICK), o }; }
          else if ((u -= PICK) < CARRY) { s.x = mix(px, dx, ease(u / CARRY)); s.lean = 5; pose(s, P.carry, P.carry, 0); held[trip.chip] = { k: 1, o }; }
          else if ((u -= CARRY) < DROP) { s.x = dx; pose(s, P.carry, P.idle, ease(u / DROP)); held[trip.chip] = { to: slot(trip.chip), k: ease(u / DROP), o }; }
          else { u -= DROP; s.x = mix(dx, rx, ease(u / BACK)); s.face = u < BACK - .25 ? -1 : 1; s.lean = 5; }
        }
        o.bot.render(ms);
      });
      const fade = t < .5 ? t / .5 : t > LOOP - 1 ? Math.max(0, (LOOP - .4 - t) / .6) : 1;
      chips.forEach((g, i) => {
        const tr = trips.find(x => x.chip === i), done = t >= tr.at + GO + PICK + CARRY + DROP, h = held[i];
        let p = done ? slot(i) : home(i);
        if (h) {
          const hand = h.o.bot.hand(), at = { x: hand.x * h.o.sc - CW / 2, y: h.o.floor + hand.y * h.o.sc - CH / 2 };
          p = h.from ? { x: mix(h.from.x, at.x, h.k), y: mix(h.from.y, at.y, h.k) } : h.to ? { x: mix(at.x, h.to.x, h.k), y: mix(at.y, h.to.y, h.k) } : at;
        }
        g.setAttribute('transform', `translate(${p.x.toFixed(1)},${p.y.toFixed(1)})`);
        g.setAttribute('opacity', fade);
        dots[i].setAttribute('opacity', done ? fade : 0);
      });
    };
    if (reduced) frame(LOOP - 1.5, 0);
    else {
      let visible = false, t0 = 0;
      const tick = ms => { if (!visible) return; if (!t0) t0 = ms; frame((ms - t0) / 1000 % LOOP, ms); requestAnimationFrame(tick); };
      frame(0, 0);
      new IntersectionObserver(es => { const was = visible; visible = es[0].isIntersecting; if (visible && !was) requestAnimationFrame(tick); }, { threshold: .25 }).observe(svg);
    }
  }

  // Statement: words fill in as you scroll. Steps: Discover lights as the row enters the screen, Build and Support as it rises.
  const mani = $('mani');
  mani.innerHTML = mani.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
  const words = [...mani.querySelectorAll('.w')];
  const row = $('steps'), steps = [...row.children], fills = steps.map(li => li.querySelector('.bar b'));
  const clamp = k => Math.min(1, Math.max(0, k));
  const update = () => {
    const vh = innerHeight, m = mani.getBoundingClientRect();
    // Each row lights left to right as it rises, and is fully lit once its bottom edge is 86% of the way down the screen.
    words.forEach(w => {
      const r = w.getBoundingClientRect();
      w.classList.toggle('on', reduced || r.bottom + (r.left - m.left) / m.width * vh * .1 < vh * .96);
    });
    const stacked = innerWidth <= 900, top = row.getBoundingClientRect().top;
    steps.forEach((li, i) => {
      // Side by side: one sweep across the three. Stacked on a phone: each step fills as it comes up the screen.
      const k = reduced ? 1 : stacked ? (vh * .9 - li.getBoundingClientRect().top) / (vh * .3) : (vh * .95 - top) / (vh * .55) * steps.length - i;
      li.classList.toggle('on', k > 0);
      fills[i].style.width = clamp(k) * 100 + '%';
    });
  };
  let ticking = false;
  const onScroll = () => { if (ticking) return; ticking = true; requestAnimationFrame(() => { update(); ticking = false; }); };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  update();

  // "Request capability statement" fills in the contact form.
  $('reqcs').addEventListener('click', () => {
    $('kind').value = 'Capability statement request';
    if (!$('msg').value.trim()) $('msg').value = 'Please send the Arcway capability statement.\n\nAgency or company: \nRole: \nWhat it is for: ';
  });
})();

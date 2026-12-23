/*
 Arcbot: Arcway's small one-wheeled office robot, drawn in SVG. It stands for an AI agent.
 This is the one shared drawing file for the website demos and the videos. No dependencies.
 The antenna is the Arcway mark: an A with a halo ring that keeps spinning (faster while working).

 Usage:
   const bot = ArcBot.create(svgGroupElement, {floor: 420});   // floor = y of the ground line
   const blue = ArcBot.create(group, {floor: 420, color: '#2f8cff'});   // a second Arcbot in its own colour
   ArcBot.COLORS  // the three team colours: orange, blue, green
   bot.s.x = 300;            // change any state value, then
   bot.render(timeMs);       // call once per frame

 State (bot.s):
   x      position along the floor (scene units)
   face   1 faces right, -1 faces left
   lean   forward tilt in degrees while rolling
   sit    lowers the body a few units (working at a desk)
   a1,a2  front arm: shoulder and elbow angles. 0 hangs straight down, negative swings forward
   b1,b2  back arm, same idea
   tilt   head tilt in degrees (positive looks down)
   scan   true while reading: the eyes sweep side to side
   typing true while typing: both arms tap
   light  0..1 chest light brightness
 bot.hand() returns the front hand position in scene units: {x, y}.

 Colours come from CSS variables on the page: --ink (body), --night (visor and outlines), --acc (orange).
 The color option overrides --acc for one Arcbot (eyes, chest light, halo, wheel hub).
*/
(function () {
  const NS = 'http://www.w3.org/2000/svg';
  const D = Math.PI / 180;
  const SH = { fx: 8, bx: -6, y: -92, up: 26, fore: 24 }; // shoulders and arm lengths

  const CSS = `
.ab-body{fill:var(--ink,#ecedef)}
.ab-dark{fill:var(--night,#0e0f11)}
.ab-acc{fill:var(--acc,#ff4f00)}
.ab-shadow{fill:#000;opacity:.22}
.ab-limb{stroke:var(--ink,#ecedef);stroke-width:7;stroke-linecap:round;fill:none}
.ab-edge{stroke:var(--night,#0e0f11);stroke-width:12;stroke-linecap:round;fill:none}
.ab-back .ab-limb{stroke:var(--ab-back,#9a9da3)}
.ab-back .ab-hand{fill:var(--ab-back,#9a9da3)}
.ab-hand{fill:var(--ink,#ecedef);stroke:var(--night,#0e0f11);stroke-width:2.5}
.ab-wheel{fill:var(--night,#0e0f11);stroke:var(--ink,#ecedef);stroke-width:5}
.ab-spoke{stroke:var(--ink,#ecedef);stroke-width:3;stroke-linecap:round}
.ab-ant{stroke:var(--ink,#ecedef);stroke-width:4.2;stroke-linecap:round;stroke-linejoin:round;fill:none}
.ab-halo{stroke:var(--acc,#ff4f00);stroke-width:4.2;stroke-linecap:round;fill:none}
`;

  const arm = (cls, sx) => `
  <g class="${cls}" data-arm transform="translate(${sx},${SH.y})">
    <line class="ab-edge" x1="0" y1="0" x2="0" y2="${SH.up}"/>
    <g data-fore transform="translate(0,${SH.up})">
      <line class="ab-edge" x1="0" y1="0" x2="0" y2="${SH.fore}"/>
      <line class="ab-limb" x1="0" y1="0" x2="0" y2="${SH.fore}"/>
      <circle class="ab-hand" cx="0" cy="${SH.fore}" r="6"/>
    </g>
    <line class="ab-limb" x1="0" y1="0" x2="0" y2="${SH.up}"/>
  </g>`;

  const MARKUP = `
  <ellipse class="ab-shadow" cx="0" cy="1" rx="34" ry="4"/>
  <g data-lean>
    ${arm('ab-back', SH.bx)}
    <rect class="ab-body" x="-5" y="-44" width="10" height="30" rx="4"/>
    <rect class="ab-body" x="-25" y="-108" width="50" height="70" rx="15"/>
    <rect class="ab-dark" x="-13" y="-62" width="26" height="12" rx="6"/>
    <circle class="ab-acc" data-light cx="5" cy="-56" r="3.4"/>
    <g data-head>
      <g data-halo transform="translate(1,-176)"><path class="ab-halo" data-hb d=""/></g>
      <path class="ab-ant" d="M-11.5-161 1-189 13.5-161"/>
      <g data-halo transform="translate(1,-176)"><path class="ab-halo" data-hf d=""/></g>
      <rect class="ab-body" x="-29" y="-162" width="60" height="48" rx="16"/>
      <rect class="ab-dark" x="-12" y="-152" width="38" height="26" rx="11"/>
      <g data-eyes>
        <rect class="ab-acc" data-eye x="-0.5" y="-144.500" width="7" height="11" rx="3.5"/>
        <rect class="ab-acc" data-eye x="13.5" y="-144.500" width="7" height="11" rx="3.5"/>
      </g>
    </g>
    ${arm('ab-front', SH.fx)}
  </g>
  <g>
    <circle class="ab-wheel" cx="0" cy="-17" r="15"/>
    <g data-spin><line class="ab-spoke" x1="-9" y1="-17" x2="9" y2="-17"/><line class="ab-spoke" x1="0" y1="-26" x2="0" y2="-8"/></g>
    <circle class="ab-acc" cx="0" cy="-17" r="3.5"/>
  </g>`;

  const POSES = {
    idle:  { a1: 6,    a2: -16,  b1: 10,  b2: -14 },
    carry: { a1: -28,  a2: -84,  b1: 6,   b2: -12 },
    reach: { a1: -72,  a2: -16,  b1: 8,   b2: -12 },
    read:  { a1: -70,  a2: -100, b1: -40, b2: -95 },
    type:  { a1: -42,  a2: -52,  b1: -36, b2: -56 },
    high:  { a1: -118, a2: -22,  b1: 8,   b2: -12 },
    mid:   { a1: -86,  a2: -22,  b1: 8,   b2: -12 },
    low:   { a1: -48,  a2: -40,  b1: 8,   b2: -12 }
  };

  function create(parent, opt) {
    opt = opt || {};
    const floor = opt.floor == null ? 420 : opt.floor;
    if (!document.getElementById('ab-css')) {
      const st = document.createElement('style'); st.id = 'ab-css'; st.textContent = CSS; document.head.appendChild(st);
    }
    const g = document.createElementNS(NS, 'g');
    g.innerHTML = MARKUP;
    parent.appendChild(g);
    const q = s => g.querySelector(s);
    const lean = q('[data-lean]'), head = q('[data-head]'), eyes = q('[data-eyes]'), spin = q('[data-spin]'), light = q('[data-light]');
    const eyeEls = g.querySelectorAll('[data-eye]');
    const arms = [...g.querySelectorAll('[data-arm]')].map(a => ({ a, f: a.querySelector('[data-fore]') }));
    const s = Object.assign({ x: 0, face: 1, lean: 0, sit: 0, tilt: 0, scan: false, typing: false, light: 1 }, POSES.idle, opt.state || {});
    if (opt.color) g.style.setProperty('--acc', opt.color);
    const halos = g.querySelectorAll('[data-halo]'), hb = q('[data-hb]'), hf = q('[data-hf]');
    let nextBlink = 1500, blinkEnd = 0, ph = opt.phase || 0, lastT = 0;

    function render(t) {
      t = t || 0;
      const bob = Math.sin(t / 620) * 1.2;
      g.setAttribute('transform', `translate(${s.x},${floor}) scale(${s.face},1)`);
      lean.setAttribute('transform', `rotate(${s.lean} 0 -17) translate(0,${s.sit + bob})`);
      head.setAttribute('transform', `rotate(${s.tilt} 0 -114)`);
      spin.setAttribute('transform', `rotate(${(s.x / 15) / D * s.face} 0 -17)`);
      const tap = s.typing ? Math.sin(t / 55) * 7 : 0;
      const set = (o, sx, u, e) => { o.a.setAttribute('transform', `translate(${sx},${SH.y}) rotate(${u})`); o.f.setAttribute('transform', `translate(0,${SH.up}) rotate(${e})`); };
      set(arms[0], SH.bx, s.b1, s.b2 - tap);
      set(arms[1], SH.fx, s.a1, s.a2 + tap);
      eyes.setAttribute('transform', `translate(${s.scan ? Math.sin(t / 170) * 4 : 0},0)`);
      if (t > nextBlink) { blinkEnd = t + 110; nextBlink = t + 2200 + Math.random() * 2600; }
      const shut = t < blinkEnd;
      eyeEls.forEach(e => { e.setAttribute('height', shut ? 2 : 11); e.setAttribute('y', shut ? -140 : -144.5); });
      // halo: a tilted ring spinning around the A, behind it at the top and in front at the bottom
      const dt = Math.min(64, Math.max(0, t - lastT)); lastT = t;
      ph += dt / (s.typing || s.scan ? 150 : 330);
      const rot = (-13 * Math.cos(ph)).toFixed(2), ry = (5.9 + 2.3 * Math.sin(ph)).toFixed(2);
      halos.forEach(h => h.setAttribute('transform', `translate(1,-176) rotate(${rot})`));
      hb.setAttribute('d', `M-18.5 0A18.5 ${ry} 0 0 1 18.5 0`);
      hf.setAttribute('d', `M-18.5 0A18.5 ${ry} 0 0 0 18.5 0`);
      light.setAttribute('opacity', .25 + .75 * s.light * (s.typing || s.scan ? .6 + .4 * Math.sin(t / 90) : 1));
    }

    // front hand position in scene units
    function hand() {
      const A = s.a1 * D, B = (s.a1 + s.a2) * D;
      let x = SH.fx - SH.up * Math.sin(A) - SH.fore * Math.sin(B);
      let y = SH.y + s.sit + SH.up * Math.cos(A) + SH.fore * Math.cos(B);
      const L = s.lean * D, dx = x, dy = y + 17;
      x = dx * Math.cos(L) - dy * Math.sin(L);
      y = dx * Math.sin(L) + dy * Math.cos(L) - 17;
      return { x: s.x + s.face * x, y: floor + y };
    }

    render(0);
    return { el: g, s, render, hand, POSES };
  }

  window.ArcBot = { create, POSES, COLORS: ['#ff4f00', '#2f8cff', '#1fb37a'] };
})();

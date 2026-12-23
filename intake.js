/* Arcway website request form.
   Saves each request to the Arcway client list, then thanks the visitor.
   If saving fails for any reason, it falls back to opening the visitor's email app,
   so a request is never lost. Load this after the page's own script:
     <script src="intake.js" defer></script>
   The key below is a publishable key. It can only add a request. It cannot read,
   change or delete anything. */
(function () {
  var URL = 'https://fspgxgprpixjmfbuvuwk.supabase.co/rest/v1/clients';
  var KEY = 'sb_publishable_93FT7hIHH-1GOzqJ0DyOdg_H2T1G9Nk';
  var MAIL = 'systems.arcway@gmail.com';

  var form = document.getElementById('f');
  if (!form) return;
  var out = document.getElementById('sent');
  var btn = form.querySelector('button[type="submit"]');
  var get = function (id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; };
  var say = function (t) { if (out) out.textContent = t; };

  if (btn) btn.innerHTML = 'Send request <span>\u2192</span>';
  say('We reply within one business day.');

  /* A field people never see. Automated form fillers complete it, real visitors do not. */
  var trap = document.createElement('input');
  trap.type = 'text'; trap.name = 'website'; trap.id = 'hp'; trap.tabIndex = -1; trap.autocomplete = 'off';
  trap.setAttribute('aria-hidden', 'true');
  trap.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0';
  form.appendChild(trap);

  function emailInstead() {
    var body = get('msg') + '\n\nName: ' + get('nm') + '\nOrganization: ' + (get('org') || '-') + '\nEmail: ' + get('em');
    location.href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent('Inquiry: ' + get('kind')) + '&body=' + encodeURIComponent(body);
    say('We could not save your request here, so we opened your email app instead. You can also write to ' + MAIL + '.');
  }

  /* ---- "Request sent" moment: a ring and tick draw themselves, with a soft two-note chime ---- */
  var css = document.createElement('style');
  css.textContent =
    '#f{position:relative}' +
    '#f .ok{position:absolute;inset:0;z-index:2;display:grid;place-content:center;justify-items:center;gap:14px;padding:24px;text-align:center;' +
    'background:var(--card,#fff);color:var(--ink,#101113);border-radius:inherit;opacity:0;transition:opacity .35s}' +
    '#f .ok.on{opacity:1}' +
    '#f .ok svg{width:112px;height:112px;overflow:visible}' +
    '#f .ok .ring{fill:none;stroke:var(--acc,#ff4f00);stroke-width:9;stroke-linecap:round;stroke-dasharray:302;stroke-dashoffset:302;transform:rotate(-90deg);transform-origin:56px 56px}' +
    '#f .ok .tick{fill:none;stroke:currentColor;stroke-width:9;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:70;stroke-dashoffset:70}' +
    '#f .ok.on .ring{animation:okring .7s cubic-bezier(.6,0,.2,1) .1s forwards}' +
    '#f .ok.on .tick{animation:oktick .35s ease-out .7s forwards}' +
    '#f .ok.on svg{animation:okpop .45s cubic-bezier(.3,1.6,.5,1) .95s}' +
    '#f .ok h3{margin:6px 0 0;font:inherit;font-size:clamp(24px,2.4vw,32px);font-weight:700;line-height:1.1;text-transform:none;letter-spacing:0}' +
    '#f .ok p{margin:0;max-width:34ch;font-size:16px;line-height:1.45;color:var(--soft,#5a5d63);text-transform:none}' +
    '#f .ok button{margin-top:8px;background:none;border:0;padding:8px 4px;font:inherit;font-size:15px;font-weight:600;color:inherit;text-decoration:underline;text-underline-offset:4px;cursor:pointer}' +
    '@keyframes okring{to{stroke-dashoffset:0}}@keyframes oktick{to{stroke-dashoffset:0}}' +
    '@keyframes okpop{50%{transform:scale(1.08)}}' +
    '@media (prefers-reduced-motion:reduce){#f .ok,#f .ok *{animation:none!important;transition:none!important}#f .ok .ring,#f .ok .tick{stroke-dashoffset:0}}';
  document.head.appendChild(css);

  function chime() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      var ac = new AC(), t = ac.currentTime + 0.05;
      [[659.25, 0], [987.77, 0.14]].forEach(function (n) {
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'sine'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t + n[1]);
        g.gain.exponentialRampToValueAtTime(0.07, t + n[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.55);
        o.connect(g); g.connect(ac.destination); o.start(t + n[1]); o.stop(t + n[1] + 0.6);
      });
      setTimeout(function () { ac.close(); }, 1500);
    } catch (e) {}
  }

  function celebrate(first, email) {
    var old = form.querySelector('.ok'); if (old) old.remove();
    var box = document.createElement('div'); box.className = 'ok'; box.setAttribute('role', 'status'); box.tabIndex = -1;
    box.innerHTML = '<svg viewBox="0 0 112 112" aria-hidden="true"><circle class="ring" cx="56" cy="56" r="48"/><path class="tick" d="M35 58l15 15 28-32"/></svg><h3></h3><p></p><button type="button">Send another request</button>';
    box.querySelector('h3').textContent = 'Request sent';
    box.querySelector('p').textContent = 'Thank you' + (first ? ', ' + first : '') + '. We will reply to ' + email + ' within one business day.';
    box.querySelector('button').addEventListener('click', function () { box.classList.remove('on'); setTimeout(function () { box.remove(); }, 350); });
    form.appendChild(box);
    requestAnimationFrame(function () { requestAnimationFrame(function () { box.classList.add('on'); }); });
    box.focus({ preventScroll: true });
    chime();
  }

  var sending = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (sending) return;
    var name = get('nm'), email = get('em'), msg = get('msg');
    if (!name || !email || !msg) { say('Please add your name, email and a short description.'); return; }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { say('That email address does not look right. Please check it.'); return; }
    if (trap.value) { form.reset(); say('Thank you. We have your request and will reply within one business day.'); return; }

    sending = true; if (btn) btn.disabled = true; say('Sending\u2026');
    var done = function () { sending = false; if (btn) btn.disabled = false; };
    var ctl = typeof AbortController === 'function' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);

    fetch(URL, {
      method: 'POST',
      headers: { apikey: KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        name: name.slice(0, 120),
        organization: get('org').slice(0, 160) || null,
        email: email.slice(0, 200),
        kind: get('kind').slice(0, 80) || null,
        message: msg.slice(0, 4000),
        page: (location.pathname.split('/').pop() || 'home').slice(0, 200)
      }),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      clearTimeout(timer); done();
      if (r.ok) {
        form.reset();
        say('We reply within one business day.');
        celebrate(name.split(' ')[0], email);
        return;
      }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (j && j.code === 'P0001' && j.message) say(j.message); else emailInstead();
      });
    }).catch(function () { clearTimeout(timer); done(); emailInstead(); });
  }, true);
})();

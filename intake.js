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
        say('Thank you, ' + name.split(' ')[0] + '. We have your request and will reply within one business day.');
        return;
      }
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (j && j.code === 'P0001' && j.message) say(j.message); else emailInstead();
      });
    }).catch(function () { clearTimeout(timer); done(); emailInstead(); });
  }, true);
})();

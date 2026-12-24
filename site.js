// Shared by every page: theme switch, footer year, reveal on scroll.
(() => {
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const themeListeners = [];
  // Small hook for home.js, so the ring can follow the theme.
  window.arcway = { reduced, isLight: () => root.dataset.theme === 'light', onTheme: fn => themeListeners.push(fn) };
  document.body.classList.remove('no-js');

  // Theme: follows the visitor's device setting (light when there is none) until they use the switch.
  const mode = $('mode');
  const label = () => mode.setAttribute('aria-label', arcway.isLight() ? 'Switch to dark mode' : 'Switch to light mode');
  label();
  mode.addEventListener('click', () => {
    root.dataset.theme = arcway.isLight() ? 'dark' : 'light';
    label();
    try { localStorage.setItem('aw-mode', root.dataset.theme); } catch (e) {}
    themeListeners.forEach(fn => fn());
  });

  // Cookie choice: the bar shows until the visitor picks. Visit statistics load only after "Accept".
  const ck = $('ck');
  const choose = v => { try { localStorage.setItem('aw-cookies', v); } catch (e) {} ck.classList.remove('on'); if (v === 'yes') window.awStats(); };
  let choice; try { choice = localStorage.getItem('aw-cookies'); } catch (e) {}
  if (!choice && !navigator.globalPrivacyControl) ck.classList.add('on');
  $('ckyes').addEventListener('click', () => choose('yes'));
  $('ckno').addEventListener('click', () => choose('no'));
  const again = $('ckagain');
  if (again) again.addEventListener('click', () => ck.classList.add('on'));

  // Offering video: use the light or dark cut to match the page. A video already started keeps its place when the theme changes.
  const video = $('ov');
  if (video) {
    const cut = () => {
      const base = video.dataset.base + (arcway.isLight() ? '-light' : '-dark');
      if (video.getAttribute('src') === base + '.mp4') return;
      const at = video.currentTime, playing = !video.paused && !video.ended;
      video.poster = base + '.jpg'; video.src = base + '.mp4';
      if (at > 0) {
        video.addEventListener('loadedmetadata', () => { video.currentTime = at; if (playing) video.play().catch(() => {}); }, { once: true });
        video.load();
      }
    };
    cut(); themeListeners.push(cut);
  }

  // The year in the footer.
  $('yr').textContent = new Date().getFullYear();

  // Fade sections in as they enter the screen.
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.rv').forEach(el => io.observe(el));
})();

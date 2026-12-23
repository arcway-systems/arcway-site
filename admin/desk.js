/* Arcway client desk, sign-in version.
   LIVE false: preview with made-up clients kept only in this tab. Nothing is sent anywhere.
   LIVE true: signs in against the Arcway database. The key below is the public one that the
   request form already uses; on its own it can only add a request. Reading or changing
   anything needs the owner's password and authenticator code, and the database checks both. */
const LIVE = true;
const BASE = 'https://fspgxgprpixjmfbuvuwk.supabase.co';
const KEY = 'sb_publishable_93FT7hIHH-1GOzqJ0DyOdg_H2T1G9Nk';
const IDLE_MS = 20 * 60 * 1000;
const STAY_MS = 10 * 60 * 1000;   // a refresh within this long of your last action keeps you signed in
const SKEY = 'arcway-desk-session';
const STAGES = [
  ['new', 'New request', 'Reply within one business day and book the discovery session.'],
  ['discovery', 'Discovery', 'Hold the session and write down what they need.'],
  ['proposal', 'Proposal', 'Send the scope, price and contract. Follow up in three days.'],
  ['signed', 'Signed', 'Contract is signed. Collect the deposit and set a start date.'],
  ['active', 'Active', 'Work is under way or on a care plan.'],
];
const STAGE_NAME = Object.fromEntries(STAGES.map(s => [s[0], s[1]])); STAGE_NAME.closed = 'Closed';
const PAY = { invoice_sent: 'Invoice sent', deposit_paid: 'Deposit paid', paid: 'Paid', overdue: 'Payment overdue' };
const FIELDS = ['name', 'organization', 'email', 'phone', 'kind', 'message', 'next_step', 'next_step_due', 'discovery_at', 'est_value', 'monthly_value', 'closed_reason', 'payment_status', 'payment_link'];
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };


let clients = [], live = false, current = null, draftStage = 'new', busy = false, lastTry = null;
let session = null, idleTimer = null, pending = null;

/* ---------- sign-in and the database (live) ---------- */
class Refused extends Error { constructor(msg, status) { super(msg); this.status = status; } }
async function call(path, { method = 'GET', body, token, prefer } = {}) {
  const h = { apikey: KEY };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  if (prefer) h.Prefer = prefer;
  let r;
  try { r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' }); }
  catch (e) { throw new Refused('Could not reach the database. Check your connection and try again.', 0); }
  const text = await r.text(); let data = null;
  try { data = text ? JSON.parse(text) : null; } catch (e) {}
  if (!r.ok) throw new Refused((data && (data.msg || data.message || data.error_description)) || 'Request refused', r.status);
  return data;
}
const claims = t => { try { return JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (e) { return {}; } };
function keep(s) { session = { access: s.access_token, refresh: s.refresh_token, exp: Date.now() + (s.expires_in || 3600) * 1000 }; remember(); }
// Kept only in this tab, only once the code step has passed, and thrown away on sign-out or when the tab closes.
let lastSaved = 0;
function remember(force) {
  if (!LIVE || !session || claims(session.access).aal !== 'aal2') return;
  if (!force && Date.now() - lastSaved < 15000 && sessionStorage.getItem(SKEY)) { const o = recall(true); if (o && o.access === session.access) return; }
  lastSaved = Date.now(); try { sessionStorage.setItem(SKEY, JSON.stringify({ ...session, seen: lastSaved })); } catch (e) {}
}
function forget() { try { sessionStorage.removeItem(SKEY); } catch (e) {} }
function recall(raw) {
  try { const o = JSON.parse(sessionStorage.getItem(SKEY) || 'null'); if (!o || !o.access || !o.refresh) return null; if (raw) return o;
    if (Date.now() - o.seen > STAY_MS || claims(o.access).aal !== 'aal2') { forget(); return null; } return o; } catch (e) { forget(); return null; }
}
async function token() {
  if (!session) throw new Refused('Signed out', 401);
  if (session.exp - Date.now() < 90000) keep(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh } }));
  return session.access;
}
const rest = async (path, opt = {}) => call('/rest/v1/' + path, { ...opt, token: await token() });

const remote = {
  async signIn(email, password) {
    const s = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email, password } });
    keep(s);
    const f = ((s.user && s.user.factors) || []).find(x => x.factor_type === 'totp' && x.status === 'verified');
    if (f) return { step: 'code', factor: f.id };
    // First visit: drop any half-finished set-up, then start a fresh one.
    for (const old of ((s.user && s.user.factors) || [])) await call('/auth/v1/factors/' + old.id, { method: 'DELETE', token: session.access }).catch(() => {});
    const n = await call('/auth/v1/factors', { method: 'POST', token: session.access, body: { factor_type: 'totp', friendly_name: 'Arcway desk' } });
    return { step: 'enroll', factor: n.id, qr: n.totp.qr_code, secret: n.totp.secret };
  },
  async verify(factor, code) {
    const ch = await call('/auth/v1/factors/' + factor + '/challenge', { method: 'POST', token: session.access });
    keep(await call('/auth/v1/factors/' + factor + '/verify', { method: 'POST', token: session.access, body: { challenge_id: ch.id, code } }));
    if (claims(session.access).aal !== 'aal2') throw new Refused('Code not accepted', 401);
  },
  async signOut() { const t = session && session.access; session = null; forget(); if (t) await call('/auth/v1/logout?scope=global', { method: 'POST', token: t }).catch(() => {}); },
  load: () => rest('clients?select=*,notes:client_notes(*)&order=created_at.desc&notes.order=created_at.desc'),
  move: (id, stage) => rest('clients?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: { stage }, prefer: 'return=minimal' }),
  insert: v => rest('clients', { method: 'POST', body: { name: v.name, organization: v.organization, email: v.email, phone: v.phone, kind: v.kind, message: v.message, source: 'manual' }, prefer: 'return=minimal' }),
  update: (id, v) => rest('clients?id=eq.' + encodeURIComponent(id), { method: 'PATCH', body: v, prefer: 'return=minimal' }),
  addNote: (id, body) => rest('client_notes', { method: 'POST', body: { client_id: id, body }, prefer: 'return=minimal' }),
  remove: id => rest('clients?id=eq.' + encodeURIComponent(id), { method: 'DELETE', prefer: 'return=minimal' }),
};

/* ---------- the same calls against made-up clients (preview) ---------- */
const sample = (() => {
  const ago = d => new Date(Date.now() - d * 864e5).toISOString();
  const day = d => new Date(Date.now() + d * 864e5).toISOString().slice(0, 10);
  let n = 0; const id = () => 'sample-' + (++n);
  const base = { phone: null, page: '/', next_step: null, next_step_due: null, discovery_at: null, est_value: null, monthly_value: null, payment_status: 'none', payment_link: null, closed_reason: null };
  const rows = [
    { name: 'Dana Whitlock', organization: 'Whitlock Roofing', email: 'dana@example.com', kind: 'Front office system', message: 'We lose track of estimate requests that come in by email and text.', source: 'website', stage: 'new', created_at: ago(0.3) },
    { name: 'Sam Ortega', organization: null, email: 'sam@example.com', kind: 'Readiness check', message: 'Not sure where to start. Can someone look at how we work?', source: 'website', stage: 'new', created_at: ago(1.2) },
    { name: 'Marcus Lee', organization: 'Lee and Park CPAs', email: 'marcus@example.com', kind: 'Dashboards and reporting', message: 'Month-end reports take a week to put together.', source: 'website', stage: 'discovery', created_at: ago(6), stage_changed_at: ago(4), next_step: 'Discovery session', next_step_due: day(2) },
    { name: 'Priya Raman', organization: 'Northside Dental', email: 'priya@example.com', kind: 'Online presence', message: 'New patients say they could not find us online.', source: 'manual', stage: 'proposal', created_at: ago(14), stage_changed_at: ago(5), next_step: 'Follow up on proposal', next_step_due: day(-1), est_value: 750, monthly_value: 600 },
    { name: 'Joe Brandt', organization: 'Brandt Heating and Air', email: 'joe@example.com', kind: 'Front office system', message: 'Calls and texts pile up while the crew is out on jobs.', source: 'website', stage: 'signed', created_at: ago(30), stage_changed_at: ago(3), next_step: 'Collect deposit and set start date', next_step_due: day(4), est_value: 4500, monthly_value: 350, payment_status: 'invoice_sent' },
    { name: 'Alicia Fenn', organization: 'Fenn Property Care', email: 'alicia@example.com', kind: 'Connect and clean data', message: 'Customer lists live in three places and none of them match.', source: 'manual', stage: 'active', created_at: ago(60), stage_changed_at: ago(20), est_value: 3200, monthly_value: 450, payment_status: 'deposit_paid' },
  ];
  return rows.map(r => ({ ...base, id: id(), stage_changed_at: r.created_at, notes: [], ...r }));
})();
const pause = () => new Promise(r => setTimeout(r, 250));
const find = id => sample.find(c => c.id === id);
const local = {
  async signIn() { await pause(); return { step: 'code', factor: 'sample' }; },
  async verify(f, code) { await pause(); if (!/^\d{6}$/.test(code)) throw new Refused('Code not accepted', 401); },
  async signOut() {},
  async load() { await pause(); return JSON.parse(JSON.stringify(sample)); },
  async move(id, stage) { const c = find(id); if (c.stage !== stage) { c.notes.unshift({ kind: 'stage', created_at: new Date().toISOString(), body: 'Moved from ' + STAGE_NAME[c.stage] + ' to ' + STAGE_NAME[stage] }); c.stage = stage; c.stage_changed_at = new Date().toISOString(); } },
  async insert(v) { sample.unshift({ ...Object.fromEntries(FIELDS.map(f => [f, null])), payment_status: 'none', ...v, id: 'sample-' + Date.now(), source: 'manual', stage: 'new', page: null, created_at: new Date().toISOString(), stage_changed_at: new Date().toISOString(), notes: [] }); },
  async update(id, v) { const c = find(id), stage = v.stage; await this.move(id, stage); Object.assign(c, v); },
  async addNote(id, body) { find(id).notes.unshift({ kind: 'note', created_at: new Date().toISOString(), body }); },
  async remove(id) { sample.splice(sample.indexOf(find(id)), 1); },
};
const db = LIVE ? remote : local;

/* ---------- messages ---------- */
function explain(e) {
  const s = e && e.status;
  if (s === 0) return e.message;
  if (s === 401 || s === 403) return 'Your sign-in has ended. Sign out and sign in again.';
  if (s === 429) return 'Too many tries in a short time. Wait a few minutes and try again.';
  return 'The database refused that' + (e && e.message ? ': ' + String(e.message).slice(0, 160) : '.');
}
function note(text, bad, retry) {
  $('note').hidden = !text; $('note').className = bad ? 'bad' : ''; $('noteText').textContent = text || '';
  $('retry').hidden = !retry; lastTry = retry || null;
}
async function load() {
  $('refresh').disabled = true;
  try {
    clients = await db.load(); live = true; note('');
    $('stamp').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch (e) { note(explain(e), true, load); }
  $('refresh').disabled = false;
  render();
}

/* ---------- drawing ---------- */
const days = iso => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 864e5));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const shortDate = s => new Date(s.length === 10 ? s + 'T12:00:00' : s).toLocaleDateString([], { month: 'short', day: 'numeric' });
const money = n => '$' + Math.round(Number(n)).toLocaleString();

function cardFor(c) {
  const b = el('button', 'card' + (c.stage === 'new' && days(c.created_at) < 2 ? ' fresh' : '')); b.type = 'button';
  b.draggable = live; b.dataset.id = c.id;
  b.append(el('div', 'nm', c.name));
  if (c.organization) b.append(el('div', 'org', c.organization));
  const row = el('div', 'row');
  if (c.kind) row.append(el('span', 'tag', c.kind));
  const d = days(c.stage_changed_at || c.created_at);
  row.append(el('span', 'mono soft', d === 0 ? 'today' : d + 'd here'));
  b.append(row);
  if (c.payment_status && c.payment_status !== 'none') b.append(el('span', 'tag pay ' + c.payment_status, PAY[c.payment_status] || c.payment_status));
  if (c.next_step || c.next_step_due) {
    const n = el('div', 'next');
    if (c.next_step_due) { const late = c.next_step_due < today() && c.stage !== 'closed'; n.append(el('span', late ? 'late' : 'soft', (late ? 'Overdue ' : 'Due ') + shortDate(c.next_step_due) + (c.next_step ? ': ' : ''))); }
    if (c.next_step) n.append(document.createTextNode(c.next_step));
    b.append(n);
  }
  b.addEventListener('click', () => openClient(c));
  b.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', c.id); e.dataTransfer.effectAllowed = 'move'; });
  return b;
}
function render() {
  const board = $('board'); board.replaceChildren();
  for (const [key, title, hint] of STAGES) {
    const list = clients.filter(c => c.stage === key);
    const col = el('section', 'col'); col.dataset.stage = key;
    const h = el('h2', '', title); h.append(el('span', '', String(list.length))); col.append(h, el('p', 'hint', hint));
    const cards = el('div', 'cards');
    if (list.length) list.forEach(c => cards.append(cardFor(c))); else cards.append(el('div', 'empty', 'Nobody here yet'));
    col.append(cards);
    col.addEventListener('dragover', e => { if (live) { e.preventDefault(); col.classList.add('over'); } });
    col.addEventListener('dragleave', () => col.classList.remove('over'));
    col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('over'); const c = clients.find(x => x.id === e.dataTransfer.getData('text/plain')); if (c && c.stage !== key) move(c, key); });
    board.append(col);
  }
  const closed = clients.filter(c => c.stage === 'closed');
  $('closedBox').hidden = !closed.length; $('closedSum').textContent = 'Closed (' + closed.length + ')';
  $('closedCards').replaceChildren(...closed.map(cardFor));
  const open = clients.filter(c => c.stage !== 'closed');
  const due = open.filter(c => c.next_step_due && c.next_step_due <= today()).length;
  const pipe = open.filter(c => c.stage !== 'active').reduce((s, c) => s + Number(c.est_value || 0), 0);
  const mrr = clients.filter(c => c.stage === 'active' || c.stage === 'signed').reduce((s, c) => s + Number(c.monthly_value || 0), 0);
  const sum = $('sum'); sum.replaceChildren();
  const part = (n, label) => { const s = el('span'); s.append(el('b', '', n), document.createTextNode(' ' + label)); sum.append(s); };
  part(String(clients.filter(c => c.stage === 'new').length), 'new'); part(String(due), 'due today or late');
  part(money(pipe), 'in proposals and earlier'); part(money(mrr), 'a month signed');
  $('add').disabled = !live;
}

/* ---------- side sheet ---------- */
function drawStages() {
  $('stages').replaceChildren(...[...STAGES.map(s => [s[0], s[1]]), ['closed', 'Closed']].map(([k, t]) => {
    const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(k === draftStage));
    b.addEventListener('click', () => { draftStage = k; drawStages(); }); return b;
  }));
  $('reasonWrap').hidden = draftStage !== 'closed';
}
function drawLog(c) {
  $('log').replaceChildren(...(c.notes || []).map(n => {
    const d = el('div', n.kind === 'stage' ? 'stage' : '');
    d.append(el('time', '', new Date(n.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })), document.createTextNode(n.body));
    return d;
  }));
}
function openClient(c) {
  current = c; draftStage = c ? c.stage : 'new'; $('err').textContent = '';
  const isNew = !c;
  $('dName').textContent = isNew ? 'Add a client' : c.name;
  $('dMeta').textContent = isNew ? 'Someone you met in person, by phone or by referral.' : (c.source === 'website' ? 'Asked through the website' : 'Added by hand') + ' on ' + shortDate(c.created_at) + (c.page ? ', from ' + c.page : '');
  for (const f of FIELDS) {
    let v = c ? c[f] : '';
    if (v == null) v = '';
    if (f === 'discovery_at' && v) { const d = new Date(v); v = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); }
    if (f === 'payment_status' && !v) v = 'none';
    $('f_' + f).value = v;
  }
  $('f_note').value = '';
  $('saidWrap').hidden = isNew || !c.message; $('said').textContent = c ? c.message || '' : '';
  $('msgWrap').hidden = !isNew; $('stageWrap').hidden = isNew; $('workWrap').hidden = isNew; $('notesWrap').hidden = isNew;
  $('del').hidden = isNew || !live; $('del').textContent = 'Delete'; $('del').dataset.sure = '';
  $('save').disabled = !live; $('noteBtn').disabled = !live;
  $('save').textContent = isNew ? 'Add client' : 'Save';
  drawStages(); if (c) drawLog(c);
  if (!$('dlg').open) $('dlg').showModal();
}
function closeSheet() { if ($('dlg').open) $('dlg').close(); current = null; }


async function run(fn) {
  if (busy) return; busy = true; $('err').textContent = ''; $('save').disabled = true;
  try { await fn(); } catch (e) { $('err').textContent = explain(e); }
  busy = false; $('save').disabled = !live;
}
function formValues() {
  const o = {};
  for (const f of FIELDS) {
    let v = $('f_' + f).value.trim();
    if (v === '') v = null;
    else if (f === 'discovery_at') v = new Date(v).toISOString();
    else if (f === 'est_value' || f === 'monthly_value') v = Number(v);
    o[f] = v;
  }
  return o;
}

async function move(c, stage) {
  const was = c.stage; c.stage = stage; c.stage_changed_at = new Date().toISOString(); render();
  try { await db.move(c.id, stage); await load(); }
  catch (e) { c.stage = was; render(); note(explain(e), true, () => move(c, stage)); }
}
$('form').addEventListener('submit', e => {
  e.preventDefault();
  if (!live) return;
  const v = formValues();
  if (!v.name || !v.email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email)) { $('err').textContent = 'Add a name and a working email address.'; return; }
  run(async () => {
    if (!current) await db.insert(v);
    else { v.stage = draftStage; if (draftStage !== 'closed') v.closed_reason = null; await db.update(current.id, v); }
    closeSheet(); await load();
  });
});
$('noteBtn').addEventListener('click', () => {
  const body = $('f_note').value.trim(); if (!body || !current || !live) return;
  const c = current;
  run(async () => {
    await db.addNote(c.id, body);
    $('f_note').value = ''; await load();
    const again = clients.find(x => x.id === c.id); if (again && $('dlg').open) { current = again; drawLog(again); }
  });
});
$('del').addEventListener('click', () => {
  if (!current || !live) return;
  if (!$('del').dataset.sure) { $('del').dataset.sure = '1'; $('del').textContent = 'Press again to delete for good'; return; }
  const c = current;
  run(async () => { await db.remove(c.id); closeSheet(); await load(); });
});
$('close').addEventListener('click', closeSheet); $('cancel').addEventListener('click', closeSheet);
$('dlg').addEventListener('click', e => { if (e.target === $('dlg')) closeSheet(); });
$('add').addEventListener('click', () => openClient(null));
$('refresh').addEventListener('click', load);
$('retry').addEventListener('click', () => { if (lastTry) lastTry(); });
$('backup').addEventListener('click', () => {
  if (!live) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify({ exported_at: new Date().toISOString(), clients }, null, 1)], { type: 'application/json' }));
  a.download = 'arcway-clients-' + today() + '.json'; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  note('Backup of ' + clients.length + ' client records saved to your downloads. Keep the file somewhere private.', false);
});

/* ---------- the door ---------- */
const gerr = t => { $('gerr').textContent = t || ''; };
function show(step) {
  for (const k of ['g1', 'g2', 'g3']) $(k).hidden = k !== step;
  gerr('');
  const first = { g1: 'g_email', g2: 'g_code', g3: 'g_code2' }[step]; setTimeout(() => $(first).focus(), 30);
}
function lock(msg) {
  clearTimeout(idleTimer); db.signOut();
  clients = []; live = false; pending = null; closeSheet(); render();
  for (const k of ['g_email', 'g_pass', 'g_code', 'g_code2']) $(k).value = '';
  $('g_qr').removeAttribute('src'); $('g_secret').textContent = '';
  document.body.classList.add('locked'); show('g1'); gerr(msg || '');
}
function poke() { if (document.body.classList.contains('locked')) return; remember(); clearTimeout(idleTimer); idleTimer = setTimeout(() => lock('Signed out after 20 minutes without use.'), IDLE_MS); }
async function enter() { document.body.classList.remove('locked'); poke(); await load(); }
async function gate(btnForm, fn) {
  const b = btnForm.querySelector('button[type=submit]'); if (b.disabled) return;
  b.disabled = true; gerr('');
  try { await fn(); }
  catch (e) {
    const s = e && e.status;
    gerr(s === 0 ? e.message : s === 429 ? 'Too many tries. Wait a few minutes and try again.'
      : btnForm.id === 'g1' ? 'That email or password is not right.' : 'That code did not match. Wait for a new code and try again.');
  }
  b.disabled = false;
}
$('g1').addEventListener('submit', e => {
  e.preventDefault();
  const email = $('g_email').value.trim(), pass = $('g_pass').value;
  if (!email || !pass) { gerr('Type your email and password.'); return; }
  gate($('g1'), async () => {
    pending = await db.signIn(email, pass); $('g_pass').value = '';
    if (pending.step === 'enroll') { const q = String(pending.qr || ''), at = q.indexOf('<svg'); $('g_qr').src = at >= 0 ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(q.slice(at)) : q; $('g_secret').textContent = pending.secret; show('g3'); } else show('g2');
  });
});
for (const [form, input] of [['g2', 'g_code'], ['g3', 'g_code2']]) {
  $(form).addEventListener('submit', e => {
    e.preventDefault();
    const code = $(input).value.replace(/\D/g, '');
    if (code.length !== 6 || !pending) { gerr('Type the 6 digits from your authenticator app.'); return; }
    gate($(form), async () => { await db.verify(pending.factor, code); pending = null; $(input).value = ''; await enter(); });
  });
}
$('gBack').addEventListener('click', () => lock(''));
$('out').addEventListener('click', () => lock('You are signed out.'));
for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, poke, { passive: true });

/* ---------- start ---------- */
$('pvNote').hidden = LIVE; $('pvTag').hidden = LIVE; $('backup').hidden = !LIVE;
if (LIVE && self.top !== self) { document.body.replaceChildren(); }   // never run inside another page's frame
else {
  render(); show('g1');
  const back = LIVE && recall();
  if (back) (async () => { session = { access: back.access, refresh: back.refresh, exp: back.exp }; try { await token(); await enter(); } catch (e) {} if (!live) lock('Please sign in again.'); })();
}

'use strict';
/* Tatjana Miza · admin aplikacija (brez ogrodij) */

const S = { me: null, view: 'pregled', date: today(), minute: null, day: null, sel: null, selTable: null, tab: 'plan', pv: 'plan', doneOpen: false, tlDays: 1, tl: null, tlFresh: true, dq: '', notes: { res: [], ord: [] }, opend: {} };
try { S.tlDays = [1, 3, 7].includes(+localStorage.getItem('tm_tl')) ? +localStorage.getItem('tm_tl') : 1; } catch { }
try { S.pv = localStorage.getItem('tm_pv') === 'time' ? 'time' : 'plan'; } catch { }
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = c => (c / 100).toLocaleString('sl-SI', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
const DAYS = ['', 'Ponedeljek', 'Torek', 'Sreda', 'Četrtek', 'Petek', 'Sobota', 'Nedelja'];
const ST_RES = { confirmed: 'Potrjena', seated: 'Za mizo', completed: 'Zaključena', no_show: 'Ni prišel', cancelled: 'Preklicana' };
const ST_ORD = { new: 'Nova', preparing: 'V pripravi', ready: 'Opravljeno', picked_up: 'Prevzeto', cancelled: 'Preklicano' };
const SRC = { tatjana: 'Tatjana', manual: 'Ročno', web: 'Splet' };

function today() { const d = new Date(); return ymd(d); }
function ymd(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function addDays(s, n) { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); }
function toMin(hm) { const [h, m] = hm.split(':').map(Number); return h * 60 + m; }
function fromMin(m) { m = Math.max(0, m); return String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }
function timeOf(dt) { return dt.slice(11, 16); }
function minOf(dt, baseDate) { let m = toMin(timeOf(dt)); if (dt.slice(0, 10) > baseDate) m += 1440; return m; }
function nowMin() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }
function dateLabel(s) { const d = new Date(s + 'T12:00:00'); return DAYS[d.getDay() || 7] + ', ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }

/* ---------------- brez povezave (PWA) ----------------
   Brez omrežja aplikacija samo bere: pokaže zadnje podatke, ki jih je ta naprava
   dobila od strežnika, in jasno pove, od kdaj so. Spreminjanje ni mogoče, ker bi
   Tatjana medtem isto mizo lahko oddala po telefonu. Shranjeni so samo odgovori
   za branje (ne nastavitve z API ključem); ob odjavi se pobrišejo. */
const BRANJE = new Set(['auth/me', 'day', 'tables', 'reservations/list', 'menu', 'orders']);
const OFF = 'tm_off:', OFF_MAX = 60;
const offKey = (route, data) => OFF + route + ':' + JSON.stringify(data);
function offKeys() { try { return Object.keys(localStorage).filter(k => k.startsWith(OFF)); } catch { return []; } }
function offLoad(route, data) { try { return JSON.parse(localStorage.getItem(offKey(route, data)) || 'null'); } catch { return null; } }
function offClear() { offKeys().forEach(k => { try { localStorage.removeItem(k); } catch { } }); }
function offTrim(keep) {
  const ks = offKeys(); if (ks.length <= keep) return;
  ks.map(k => { let t = 0; try { t = JSON.parse(localStorage.getItem(k)).t || 0; } catch { } return [k, t]; })
    .sort((a, b) => a[1] - b[1]).slice(0, ks.length - keep).forEach(([k]) => { try { localStorage.removeItem(k); } catch { } });
}
function offSave(route, data, j) {
  const v = JSON.stringify({ t: Date.now(), j });
  try { localStorage.setItem(offKey(route, data), v); offTrim(OFF_MAX); }
  catch { offTrim(Math.floor(OFF_MAX / 2)); try { localStorage.setItem(offKey(route, data), v); } catch { } }
}
/* Pas na vrhu zaslona. t = čas prikazanih podatkov (ms), true = čas ni znan, null = povezava je. */
function setOffline(t) {
  S.offlineAt = t;
  document.body.classList.toggle('offline', !!t);
  let b = $('#offbar');
  if (!t) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'offbar'; b.setAttribute('role', 'status'); document.body.prepend(b); }
  let kdaj = '';
  if (typeof t === 'number') { const d = new Date(t); kdaj = ' Prikazani podatki so od ' + (ymd(d) === today() ? '' : d.getDate() + '. ' + (d.getMonth() + 1) + '. ') + d.toTimeString().slice(0, 5) + '.'; }
  b.textContent = 'Brez povezave.' + kdaj + ' Spreminjanje ni mogoče, dokler se povezava ne vrne.';
  document.documentElement.style.setProperty('--offh', b.offsetHeight + 'px');
}
function brezPovezave(route, data) {
  const c = BRANJE.has(route) && offLoad(route, data);
  if (c) { setOffline(c.t); return Object.assign(c.j, { _iz: c.t }); }
  if (!S.offlineAt) setOffline(true);
  throw new Error(BRANJE.has(route) ? 'Brez povezave. Za ta pogled na tej napravi ni shranjenih podatkov.' : 'Brez povezave. Spreminjanje ni mogoče, dokler se povezava ne vrne.');
}

async function api(route, data = {}) {
  let r;
  try {
    // Brez časovne meje bi aplikacija ob slabem signalu čakala minuto, preden pokaže shranjeno.
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 10000);
    r = await fetch('api.php?r=' + route, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TM': '1' }, body: JSON.stringify(data), credentials: 'same-origin', signal: ctl.signal });
    clearTimeout(tm);
  } catch { return brezPovezave(route, data); }
  if (r.status >= 502 && r.status <= 504) return brezPovezave(route, data); // strežnik ali posrednik ne dosegljiv
  let j; try { j = await r.json(); } catch { j = { ok: false, message: 'Napaka strežnika' }; }
  if (r.status === 401 && route !== 'auth/login') { offClear(); S.me = null; renderLogin(); throw new Error('unauth'); }
  if (S.offlineAt) setOffline(null);
  if (!j.ok) { const e = new Error(j.message || 'Napaka'); e.data = j; throw e; }
  if (BRANJE.has(route)) offSave(route, data, j);
  return j;
}
/* Kratko sporočilo. Z undo dobi gumb "Razveljavi" in ostane 6 s; namesto
   potrditvenih oken za dejanja, ki jih je mogoče preklicati. */
function toast(msg, err = false, undo = null) {
  $$('.toast').forEach(x => x.remove());
  const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.setAttribute('role', 'status');
  t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">Razveljavi</button>' : ''}`;
  document.body.appendChild(t);
  const tm = setTimeout(() => t.remove(), undo ? 6000 : err ? 5000 : 3200);
  if (undo) $('button', t).onclick = () => { clearTimeout(tm); t.remove(); undo(); };
}
/* Telefonska številka za branje: +38641909101 -> 041 909 101 (shranjena oblika ostane). */
function fmtTel(p) {
  const s = String(p || '').replace(/[^\d+]/g, '');
  const loc = s.startsWith('+386') ? '0' + s.slice(4) : s.startsWith('00386') ? '0' + s.slice(5) : s;
  return /^0\d{8}$/.test(loc) ? loc.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1 $2 $3') : String(p || '');
}
const telHref = p => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
const fullTables = r => r.tables.map(t => t.name).join(' + ');

/* "Novo": Tatjanine rezervacije, ki jih na tej napravi še nihče ni odprl.
   Šteje se od prve namestitve te različice (tm_res_base), da stare niso vse nove. */
function resBase() { try { const v = localStorage.getItem('tm_res_base'); return v == null ? -1 : +v; } catch { return -1; } }
function openedSet() { try { return new Set(JSON.parse(localStorage.getItem('tm_res_open') || '[]')); } catch { return new Set(); } }
function markOpened(id) {
  const s = openedSet(); if (s.has(id)) return; s.add(id);
  try { localStorage.setItem('tm_res_open', JSON.stringify([...s].slice(-400))); } catch { }
  S.notes.res = S.notes.res.filter(r => r.id !== id); drawNotice();
}
const isNew = r => r.source === 'tatjana' && resBase() >= 0 && r.id > resBase() && r.status === 'confirmed' && !openedSet().has(r.id);

/* Pas obvestil pod vrhom: ostane, dokler ga nekdo ne odpre ali zapre. */
function notify(kind, item) {
  const l = S.notes[kind]; if (l.some(x => x.id === item.id)) return;
  l.push(item); drawNotice();
}
function drawNotice() {
  const el = $('#notice'); if (!el) return;
  const { res, ord } = S.notes, rows = [];
  if (res.length) {
    const r = res[0];
    const txt = res.length === 1 ? `Nova rezervacija (Tatjana): ${dateLabel(r.start_at.slice(0, 10))} ${timeOf(r.start_at)}, ${r.name}, ${r.party_size} os.` : `${res.length} nove rezervacije od Tatjane`;
    rows.push(`<div class="nrow" data-k="res">${ic('mic')}<span>${esc(txt)}</span><button class="btn ghost" data-open>${res.length === 1 ? 'Odpri' : 'Pokaži'}</button><button class="ib ghost" data-close aria-label="Zapri obvestilo">${ic('x')}</button></div>`);
  }
  if (ord.length && S.view !== 'narocila') {
    const o = ord[0];
    const txt = ord.length === 1 ? `Novo naročilo za prevzem${o.pickup_at ? ': ' + timeOf(o.pickup_at) + ', ' + o.name : ''}` : `${ord.length} nova naročila za prevzem`;
    rows.push(`<div class="nrow" data-k="ord">${ic('narocila')}<span>${esc(txt)}</span><button class="btn ghost" data-open>Odpri</button><button class="ib ghost" data-close aria-label="Zapri obvestilo">${ic('x')}</button></div>`);
  }
  el.innerHTML = rows.join('');
  el.hidden = !rows.length;
  document.documentElement.style.setProperty('--nh', el.offsetHeight + 'px'); // lepljive glave pod pasom
  $$('.nrow', el).forEach(row => {
    const k = row.dataset.k;
    $('[data-close]', row).onclick = () => { if (k === 'res') S.notes.res.forEach(r => markOpened(r.id)); S.notes[k] = []; drawNotice(); };
    $('[data-open]', row).onclick = () => {
      if (k === 'ord') { S.notes.ord = []; S.odate = today(); location.hash = 'narocila'; drawNotice(); return; }
      const l = S.notes.res; S.notes.res = []; drawNotice();
      if (l.length === 1) { const r = l[0]; markOpened(r.id); S.date = r.start_at.slice(0, 10); S.minute = null; S.tab = 'list'; S.sel = r.id; S.openRes = r.id; if (location.hash === '#pregled') route(); else location.hash = 'pregled'; }
      else { S.lf = { from: today(), to: addDays(today(), 60), q: '', open: false }; if (location.hash === '#rezervacije') route(); else location.hash = 'rezervacije'; }
    };
  });
}
/* Ikone: črtne, 24 px mreža, brez emojijev (na vsaki napravi izgledajo drugače). */
const ICONS = {
  pregled: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 9h18M8 2v4M16 2v4"/>',
  rezervacije: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  seznam: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  narocila: '<path d="M5 8h14l-1 13H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  tloris: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><circle cx="17.5" cy="6.5" r="3.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  mreza: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
  stol: '<path d="M6 21v-8h12v8M6 13V4h12v9M6 17h12"/>',
  ura: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5"/>',
  opozorilo: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
  uredi: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  meni: '<path d="M7 3v7M4 3v4a3 3 0 0 0 6 0V3M7 10v11"/><path d="M17 21V3c-2.6 1.1-4 4-4 8h4"/>',
  nastavitve: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  vec: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  odjava: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
  levo: '<path d="M15 6l-6 6 6 6"/>', desno: '<path d="M9 6l6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  isci: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  dol: '<path d="M6 9l6 6 6-6"/>',
  opomba: '<path d="M5 4h10l4 4v12H5z"/><path d="M9 13h6M9 17h4"/>',
  telefon: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
  zvok: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
  zvokOff: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4M4 4l16 16"/>',
};
const ic = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[n] || ''}</svg>`;
/* Znak: miza z štirimi stoli. */
const LOGO = '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="16" cy="16" r="6.5"/><path d="M16 3.5v3M16 25.5v3M3.5 16h3M25.5 16h3"/></svg>';

/* Okno. cls 'sheet': na telefonu spodnji list (podrobnosti), sicer čez cel zaslon. */
function modal(title, body, foot = '', cls = '') {
  $$('.modal-bg').forEach(x => x._close ? x._close() : x.remove());
  const bg = document.createElement('div'); bg.className = 'modal-bg ' + cls;
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="grab" aria-hidden="true"></div><div class="mh"><h2>${esc(title)}</h2><button class="ib ghost" data-x aria-label="Zapri">${ic('x')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
  document.body.appendChild(bg);
  const onKey = e => { if (e.key === 'Escape') close(); };
  const close = () => { document.removeEventListener('keydown', onKey); bg.remove(); };
  bg._close = close;
  document.addEventListener('keydown', onKey);
  bg.addEventListener('mousedown', e => { if (e.target === bg) close(); });
  $('[data-x]', bg).onclick = close;
  return { el: bg, close };
}
function debounce(fn, ms = 300) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

/* ---------------- prijava in ogrodje ---------------- */
async function boot() {
  let odjava = false; try { odjava = localStorage.getItem('tm_odjava') === '1'; } catch { }
  if (odjava) {
    // 401 pomeni, da seje na strežniku tako ali tako ni več: zastavica ni več potrebna.
    try { await api('auth/logout'); localStorage.removeItem('tm_odjava'); }
    catch (e) { if (e.message === 'unauth') try { localStorage.removeItem('tm_odjava'); } catch { } }
    return renderLogin();
  }
  try {
    const me = await api('auth/me'); S.me = me;
    window.removeEventListener('hashchange', route); window.addEventListener('hashchange', route); route();
    if (!me._iz) setTimeout(predpomni, 3000);
  }
  catch (e) { if (e.message !== 'unauth') renderLogin(); }
}
/* Ob zagonu z omrežjem naloži današnji dan, naročila, meni in mize, da ima
   naprava za branje brez povezave vse glavne poglede, ne samo tistega, ki je
   bil odprt. Rezervacije za naslednji teden pridejo zraven. */
async function predpomni() {
  const d = today();
  // Telesa morajo biti enaka kot v pogledih (ključ je pot + telo).
  const dnevi = [0, 1, 2, 3, 4, 5, 6].map(n => ['day', { date: addDays(d, n) }]); // časovnica do 7 dni
  for (const [r, b] of [['orders', { date: d }], ...dnevi, ['menu', {}], ['tables', {}], ['reservations/list', { from: d, to: addDays(d, 30), q: '' }]]) {
    if (offLoad(r, b) && Date.now() - offLoad(r, b).t < 60000) continue;
    try { await api(r, b); } catch { return; }
  }
}
function renderLogin() {
  stopPolling();
  $('#app').innerHTML = `<div class="auth-wrap"><div class="auth-band"><div class="clock">${new Date().toTimeString().slice(0, 5)}</div></div><form class="auth" id="lf">
    <div><div class="lbl">Prijava</div><h1>Tatjana Miza</h1><p class="mu" style="margin-top:var(--s2)">Rezervacije miz in naročila za prevzem</p></div>
    <label>E-naslov<input name="email" type="email" required autofocus autocomplete="username"></label>
    <label>Geslo<input name="password" type="password" required autocomplete="current-password" aria-describedby="lerr"></label>
    <div id="lerr" class="hint wn" role="alert"></div>
    <button class="btn primary">Prijava</button><p class="hint">Dostop dobite pri vodji lokala.</p></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    try { await api('auth/login', Object.fromEntries(new FormData(e.target))); try { localStorage.removeItem('tm_odjava'); } catch { } boot(); }
    catch (err) { $('#lerr').textContent = err.message + ' Poskusite znova.'; }
  };
}
/* [ključ, kratka oznaka, polno ime, v spodnji vrstici na telefonu] */
const NAV = [
  ['pregled', 'Dan', 'Pregled dneva', 1], ['rezervacije', 'Rezervacije', 'Rezervacije', 1], ['narocila', 'Naročila', 'Naročila za prevzem', 1],
  ['tloris', 'Tloris', 'Tloris miz', 0], ['meni', 'Meni', 'Meni', 0], ['nastavitve', 'Nastavitve', 'Nastavitve', 0],
];
async function doLogout() {
  // Shranjene podatke pobrišemo tudi, če strežnik ni dosegljiv: po odjavi na napravi ne sme ostati nič.
  // Sejo na strežniku pa zapremo ob prvi povezavi (zastavica), sicer bi bil po vrnitvi omrežja spet prijavljen.
  try { await api('auth/logout'); localStorage.removeItem('tm_odjava'); } catch { try { localStorage.setItem('tm_odjava', '1'); } catch { } }
  offClear(); S.me = null; location.hash = ''; renderLogin();
}
function shell() {
  if (!$('.shell')) {
    $('#app').innerHTML = `<div class="shell"><nav class="rail" aria-label="Glavna navigacija"><div class="brand">${esc(S.me.restaurant.name)}</div>
      ${NAV.map(([k, t, , main], i) => `${!main && NAV[i - 1][3] ? '<hr class="rail-sep">' : ''}<a class="ni ${main ? '' : 'alt'}" href="#${k}" data-nav="${k}">${ic(k)}<span>${t}</span>${k === 'narocila' ? '<span class="badge" id="obadge" hidden></span>' : ''}</a>`).join('')}
      <button class="ni more" id="morebtn" aria-label="Več">${ic('vec')}<span>Več</span></button>
      <div class="rail-foot"><button class="ni" id="sndbtn" aria-label="Zvok obvestil"></button><button class="ni" id="logout" title="${esc(S.me.user.email)}">${ic('odjava')}<span>Odjava</span></button></div>
    </nav>
    <div class="more-sheet" id="more" hidden>${NAV.filter(n => !n[3]).map(([k, , t]) => `<a href="#${k}" data-nav="${k}">${ic(k)}${t}</a>`).join('')}
      <button id="sndbtn2"></button>
      <button id="logout2">${ic('odjava')}Odjava<small>${esc(S.me.user.email)}</small></button></div>
    <div class="content"><div id="notice" class="notice" role="status" hidden></div><main class="main" id="main"></main></div></div>`;
    // Odhod s strani: zakasnjene spremembe (Opravljeno) pošlji takoj.
    window.addEventListener('pagehide', flushOrders);
    $('#logout').onclick = doLogout; $('#logout2').onclick = doLogout;
    $('#sndbtn').onclick = () => setSound(!soundOn()); $('#sndbtn2').onclick = () => setSound(!soundOn());
    document.addEventListener('pointerdown', () => { if (soundOn()) initAudio(); });
    drawSoundBtn();
    $('#morebtn').onclick = e => { e.stopPropagation(); $('#more').hidden = !$('#more').hidden; };
    document.addEventListener('click', e => { const m = $('#more'); if (m && !m.hidden && !e.target.closest('#more')) m.hidden = true; });
    document.addEventListener('keydown', e => { const m = $('#more'); if (e.key === 'Escape' && m) m.hidden = true; });
    window.addEventListener('resize', debounce(() => { if (S.view === 'pregled' && S.day && $('#plan')) { syncTabs(); drawPlan(); } }, 150));
  }
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === S.view));
  $('#morebtn')?.classList.toggle('on', !NAV.find(n => n[0] === S.view)[3]);
  const mo = $('#more'); if (mo) mo.hidden = true;
  drawNotice();
  return $('#main');
}
function route() {
  if (!S.me) return; // po odjavi sproži hashchange še en route()
  S.view = (location.hash.slice(1) || 'pregled');
  if (!NAV.find(n => n[0] === S.view)) S.view = 'pregled';
  if (S.view !== 'narocila') stopPolling();
  if (S.view === 'narocila') S.notes.ord = [];
  $$('.modal-bg').forEach(x => x._close ? x._close() : x.remove());
  window.scrollTo(0, 0);
  shell();
  const pogled = ({ pregled: viewDay, rezervacije: viewList, narocila: viewOrders, tloris: viewEditor, meni: viewMenu, nastavitve: viewSettings })[S.view];
  Promise.resolve().then(pogled).catch(e => {
    // Brez povezave pogled brez shranjenih podatkov (npr. Nastavitve) pove, zakaj je prazen.
    if (e.message === 'unauth') return;
    const m = $('#main'); if (m) m.innerHTML = `<div class="card pad stack"><h3>${esc(NAV.find(n => n[0] === S.view)[2])}</h3><div class="alert">${esc(e.message)}</div></div>`;
  });
  startBadgePoll();
}

/* ---------------- tloris (skupni izris) ---------------- */
function planSize(tables) {
  let w = 900, h = 520;
  tables.forEach(t => { w = Math.max(w, +t.x + +t.w + 80); h = Math.max(h, +t.y + +t.h + 80); });
  return [w, h];
}
const lateMin = (r, nm) => r.status === 'confirmed' && nm != null ? nm - minOf(r.start_at, r.start_at.slice(0, 10)) : 0;
function tableState(t, minute) {
  if (!S.day) return { cls: '', sub: '' };
  const rs = S.day.reservations.filter(r => ['confirmed', 'seated'].includes(r.status) && r.tables.some(x => +x.id === +t.id));
  const cur = rs.find(r => minOf(r.start_at, S.day.date) <= minute && minute < minOf(r.end_at, S.day.date));
  if (cur) {
    // Zamuda mora biti vidna tudi pri mizah, ne samo v seznamu.
    const late = S.day.date === today() ? lateMin(cur, nowMin()) : 0;
    return { cls: cur.status === 'seated' ? 'seated' : 'res' + (late > 10 ? ' late' : ''), late, sub: late > 10 ? `zamuja ${late} min` : `${esc(cur.name.split(' ')[0])} · ${cur.party_size}`, res: cur };
  }
  // Vsaka miza pove svojo naslednjo rezervacijo dneva; v uri pred njo je "kmalu".
  const ahead = rs.filter(r => minOf(r.start_at, S.day.date) > minute).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const next = ahead[0];
  if (!next) return { cls: '', sub: '' };
  const inMin = minOf(next.start_at, S.day.date) - minute;
  return { cls: inMin <= 60 ? 'soon' : 'later', sub: `${timeOf(next.start_at)} ${esc(next.name.split(' ')[0])} · ${next.party_size}`, next };
}
/* Ploščica mize v mreži: stanje nikoli samo barva (črta, vzorec ali beseda). */
function tileState(t, minute) {
  if (!+t.reservable) return { cls: 'na', st: 'Ni za rez.' };
  const s = tableState(t, minute);
  if (s.res) return s.res.status === 'seated' ? { cls: 'occ', st: 'Gostje', res: s.res } : s.late > 10 ? { cls: 'late', st: `Zamuja ${s.late}`, res: s.res } : { cls: 'res', st: timeOf(s.res.start_at), res: s.res };
  if (s.next) return { cls: s.cls === 'soon' ? 'soon' : 'res', st: timeOf(s.next.start_at), next: s.next };
  return { cls: '', st: 'Prosto' };
}
function tableHTML(t, extra = '', sub = '') {
  return `<div class="tbl ${t.shape === 'round' ? 'round' : ''} ${+t.reservable ? '' : 'off'} ${extra}" data-tid="${t.id ?? t._k}"
    style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"><b>${esc(t.name)}</b><span class="sub">${sub || (t.min_seats + ' do ' + t.max_seats + ' oseb')}</span><span class="rz"></span></div>`;
}
const wide = () => matchMedia('(min-width:1000px)').matches;
const phoneW = () => matchMedia('(max-width:699px)').matches;
const noPlan = () => matchMedia('(max-width:519px)').matches; // tloris tudi na tablici pokončno (600 px), na telefonu samo mreža
/* slovenska dvojina: 1 rezervacija, 2 rezervaciji, 3 rezervacije, 5 rezervacij */
function pl(n, [one, two, few, many]) { const k = n % 100; return `${n} ${k === 1 ? one : k === 2 ? two : k === 3 || k === 4 ? few : many}`; }
const plRez = n => pl(n, ['rezervacija', 'rezervaciji', 'rezervacije', 'rezervacij']);
const plGost = n => pl(n, ['gost', 'gosta', 'gostje', 'gostov']);
const plOseba = n => pl(n, ['osebo', 'osebi', 'osebe', 'oseb']);
const dayWord = d => d === today() ? 'Danes' : d === addDays(today(), 1) ? 'Jutri' : dateLabel(d);
const LEGEND = '<div class="legend"><span><i class="lgd"></i>Prosto</span><span><i class="lgd res"></i>Rezervirano</span><span><i class="lgd soon"></i>Kmalu</span><span><i class="lgd occ"></i>Gostje</span><span><i class="lgd late"></i>Zamuja</span><span><i class="lgd na"></i>Ni za rez.</span></div>';

/* Svetla glava strani čez celo širino. */
function pageHead(title, sub = '', right = '') {
  return `<div class="hd"><div class="top"><div class="ttl grow"><h1 class="h1">${esc(title)}</h1>${sub ? `<div class="sm mu">${sub}</div>` : ''}</div>${right}</div></div>`;
}
/* Datum: puščici, tap na datum odpre koledar, "Danes" samo, ko ni danes. */
function shortLabel(s) { const d = new Date(s + 'T12:00:00'); return DAYS[d.getDay() || 7].slice(0, 3) + ', ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }
function dateTitleHTML(date, cls = 'dtitle') {
  return `<span class="dpwrap"><button class="${cls}" data-dpick aria-label="Izberi datum, zdaj ${esc(dateLabel(date))}"><span class="dl-long">${dateLabel(date)}</span><span class="dl-short">${shortLabel(date)}</span></button><input type="date" class="dpick" value="${date}" tabindex="-1" aria-hidden="true"></span>`;
}
function wireDateNav(root, date, set) {
  $$('[data-dn]', root).forEach(b => b.onclick = () => set(addDays(date, +b.dataset.dn)));
  const inp = $('.dpick', root);
  inp.onchange = () => { if (inp.value) set(inp.value); };
  $('[data-dpick]', root).onclick = () => { try { inp.showPicker(); } catch { inp.focus(); inp.click(); } };
  $$('[data-dtoday]', root).forEach(t => t.onclick = () => set(today()));
}

/* Podrobnosti in obrazci: na računalniku v desni plošči pogleda Dan, sicer spodnji list. */
function host(title, body, foot = '', kind = 'detail') {
  const a = $('#aside');
  if (a && wide() && S.view === 'pregled') {
    a.innerHTML = `<div class="mh"><h2>${esc(title)}</h2><button class="ib ghost" data-x aria-label="Zapri">${ic('x')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}`;
    if (kind === 'form') S.aside = { kind: 'form' };
    const close = () => { S.aside = null; S.sel = null; drawAside(); drawList(); drawPlan(); };
    $('[data-x]', a).onclick = close; a.scrollTop = 0;
    return { el: a, close, panel: true };
  }
  return modal(title, body, foot, 'sheet');
}

/* ---------------- pregled dneva ---------------- */
async function viewDay() {
  const m = shell(), isT = S.date === today();
  if (!['list', 'plan', 'time'].includes(S.tab)) S.tab = 'plan'; // privzeto tloris (Luka, 29. 11.)
  if (S.tab === 'time' && phoneW()) S.tab = 'plan';
  try { S.mv = localStorage.getItem('tm_mv') === 'grid' ? 'grid' : 'plan'; } catch { S.mv = 'plan'; }
  S.aside = null;
  const posadi = id => isT ? `<button class="btn mut" id="${id}">${ic('stol')}Posadi</button>` : '';
  const isci = id => `<button class="ib" id="${id}" aria-label="Išči rezervacijo" aria-expanded="false">${ic('isci')}</button>`;
  m.innerHTML = `<div class="hd dayhd" id="dhead"><div class="top">
      <button class="ib" data-dn="-1" aria-label="Prejšnji dan">${ic('levo')}</button>
      <div class="ttl">${dateTitleHTML(S.date)}<div class="statline" id="stat"></div></div>
      <button class="ib" data-dn="1" aria-label="Naslednji dan">${ic('desno')}</button>
      ${isT ? '' : '<button class="btn sm" data-dtoday>Danes</button>'}
      <span class="grow wideonly"></span><span class="wideonly">${isci('dsearch2')}</span><span class="wideonly">${posadi('walkin2')}</span>
      <button class="btn primary fab mut" id="newres" aria-label="Nova rezervacija">${ic('plus')}<span class="fl">Nova rezervacija</span></button></div>
    <div class="sub"><div class="seg" id="dtabs" role="tablist"><button data-tab="plan">${ic('mreza')}Mize</button><button data-tab="list">${ic('seznam')}Seznam</button><button data-tab="time" class="tlonly">${ic('ura')}Časovnica</button></div>
      <span class="narrowonly">${isci('dsearch')}</span><span class="narrowonly">${posadi('walkin')}</span></div></div>
    <div class="dsearch" id="dsbox" hidden><input id="dq" type="search" placeholder="Ime, telefon ali koda" autocomplete="off" enterkeyhint="search" aria-label="Iskanje"><button class="btn" id="dqx">Zapri</button></div>
    <div class="alert" id="stale" hidden></div>
    <div class="dwrap"><div class="dmain day" data-tab="${S.tab}">
      <section class="view" data-v="list" id="rlist" aria-label="Rezervacije dneva"></section>
      <section class="view wide" data-v="plan" aria-label="Mize">${LEGEND}
        <div class="mtools"><span class="grow"></span><span class="rseg" id="mvseg"><button data-mv="plan">Tloris</button><button data-mv="grid">Mreža</button></span></div>
        <div id="mgrid"></div>
        <div id="mplan"><div class="plan-wrap"><div id="plan"></div></div>
          <div class="slider"><input type="range" id="tslider" step="15" aria-label="Čas na tlorisu"><b id="tlabel"></b>${isT ? '<button class="btn sm" id="tnow" hidden>Zdaj</button>' : ''}</div></div></section>
      <section class="view wide tl" data-v="time" aria-label="Časovnica">
        <div class="mtools"><span class="rseg" id="tlseg"><button data-r="1">Dan</button><button data-r="3">3 dni</button><button data-r="7">Teden</button></span><button class="btn sm" id="tlnow">Zdaj</button><span class="tlrange muted small" id="tlrange"></span></div>
        <div class="tlscroll" id="tlscroll"></div></section>
    </div><aside class="aside" id="aside" aria-label="Podrobnosti"></aside></div>`;
  wireDateNav($('#dhead'), S.date, d => { S.date = d; S.minute = null; S.sel = null; viewDay(); });
  $('#newres').onclick = () => resModal({ date: S.date, time: isT ? fromMin(Math.ceil((nowMin() + 15) / 30) * 30) : '19:00' });
  $$('#walkin,#walkin2').forEach(b => b.onclick = () => walkinModal());
  const sb = $('#dsbox'), sq = $('#dq');
  const openSearch = on => { sb.hidden = !on; $$('#dsearch,#dsearch2').forEach(b => b.setAttribute('aria-expanded', on)); if (on) { S.tab = 'list'; syncTabs(); sq.focus(); } else { S.dq = ''; sq.value = ''; drawList(); } };
  $$('#dsearch,#dsearch2').forEach(b => b.onclick = () => openSearch(sb.hidden));
  $('#dqx').onclick = () => openSearch(false);
  sq.oninput = () => { S.dq = sq.value.trim(); drawList(); };
  sq.onkeydown = e => { if (e.key === 'Escape') openSearch(false); };
  if (S.dq) { sb.hidden = false; sq.value = S.dq; }
  $$('#dtabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; syncTabs(); if (S.tab === 'plan') drawPlan(); if (S.tab === 'time') { S.tlFresh = true; drawTimeline(); } });
  $$('#mvseg button').forEach(b => b.onclick = () => { S.mv = b.dataset.mv; try { localStorage.setItem('tm_mv', S.mv); } catch { } syncTabs(); drawPlan(); });
  $$('#tlseg button').forEach(b => b.onclick = () => { S.tlDays = +b.dataset.r; S.tlFresh = true; try { localStorage.setItem('tm_tl', S.tlDays); } catch { } loadTimeline(); });
  $('#tlnow').onclick = () => { const sc = $('#tlscroll'); if (sc && S.tlNowX != null) sc.scrollTo({ left: Math.max(0, S.tlNowX - sc.clientWidth * .3), behavior: 'smooth' }); };
  S.tlFresh = true;
  syncTabs();
  if (window.ResizeObserver) {
    let lastW = 0;
    new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w && w !== lastW) { lastW = w; if (S.day && S.view === 'pregled' && S.mv === 'plan') drawPlan(); } }).observe($('#mplan'));
    let lastT = 0;
    new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w && w !== lastT) { lastT = w; if (S.tl && S.view === 'pregled') drawTimeline(); } }).observe($('#tlscroll'));
  }
  await loadDay();
  if (S.openRes) { const r = S.day.reservations.find(x => x.id === S.openRes); S.openRes = null; if (r) resDetail(r); }
}
function syncTabs() {
  const d = $('.day'); if (!d) return;
  d.setAttribute('data-tab', S.tab);
  $$('#dtabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === S.tab); b.setAttribute('aria-selected', b.dataset.tab === S.tab); });
  const mv = noPlan() ? 'grid' : S.mv;
  $$('#mvseg button').forEach(b => b.classList.toggle('on', b.dataset.mv === mv));
  if ($('#mgrid')) { $('#mgrid').hidden = mv !== 'grid'; $('#mplan').hidden = mv !== 'plan'; }
}
/* Desna plošča: prevzemi dneva, dokler ni izbrana rezervacija ali miza. */
function drawAside() {
  const a = $('#aside'); if (!a || !S.day || !wide()) return;
  if (S.aside?.kind === 'form') return; // ne prepiši obrazca, v katerega nekdo piše
  if (S.aside?.kind === 'res') { const r = S.day.reservations.find(x => x.id === S.aside.id); if (r) return resDetail(r); }
  if (S.aside?.kind === 'tbl') { const t = S.day.tables.find(x => +x.id === +S.aside.id); if (t) return tableTap(t.id); }
  S.aside = null;
  const now = new Date(), past = S.date < today();
  const os = S.day.orders.map(o => S.opend[o.id] ? { ...o, status: S.opend[o.id].status } : o).filter(o => !['picked_up', 'cancelled'].includes(o.status));
  a.innerHTML = `<div class="mh"><h2>Prevzemi</h2><span class="count">${os.length}</span></div><div class="mb">${os.map(o => ocardHTML(o, now, past)).join('') || '<p class="mu">Ni odprtih prevzemov.</p>'}</div>`;
  wireOrders(a, os, () => loadDay());
}
/* Posadi brez rezervacije: število oseb, proste mize, ki ustrezajo (najboljša izbrana), začetek zdaj. */
function walkinModal(pre = null) {
  if (!S.day || S.day.date !== today()) return toast('Goste brez rezervacije posadiš samo za danes.', true);
  const nm = nowMin();
  let party = 2, pick = pre, auto = !pre;
  const h = host('Posadi brez rezervacije', `
    <div><div class="flbl">Koliko oseb?</div><div class="chips" id="wparty">${[1, 2, 3, 4, 5, 6].map(n => `<button type="button" class="chip" data-p="${n}" style="min-width:52px">${n}</button>`).join('')}<button type="button" class="chip" data-p="7" style="min-width:52px">7+</button></div>
      <div class="frow" id="wmorebox" hidden style="margin-top:8px"><label class="grow">Število oseb<input type="number" min="7" inputmode="numeric" id="wmore" value="7"></label></div></div>
    <div><div class="flbl" id="wlbl"></div><div class="zone" id="wgrid"></div><p class="hint" id="whint"></p></div>
    <label>Ime (neobvezno)<input name="name" autocomplete="off" placeholder="Npr. Gregor"></label>`,
    `<button class="btn primary lg mut" data-save disabled>Posadi</button>`, 'form');
  const el = h.el;
  const draw = () => {
    const info = S.day.tables.filter(t => +t.reservable).map(t => { const st = tableState(t, nm); return { t, st, busy: ['res', 'seated'].includes(st.cls.split(' ')[0]), fits: party <= +t.max_seats }; });
    const free = info.filter(i => !i.busy);
    const fit = free.filter(i => i.fits);
    const best = fit.filter(i => i.st.cls !== 'soon').sort((a, b) => a.t.max_seats - b.t.max_seats)[0] || fit.sort((a, b) => a.t.max_seats - b.t.max_seats)[0];
    if (auto) pick = best ? best.t.id : null;
    const show = (fit.length ? fit : free).sort((a, b) => String(a.t.name).localeCompare(String(b.t.name), 'sl', { numeric: true }));
    $('#wlbl', el).textContent = fit.length ? `Proste mize za ${plOseba(party)}` : `Ni proste mize za ${plOseba(party)}. Proste manjše mize:`;
    $('#wgrid', el).innerHTML = show.map(({ t, st, fits }) => `<button type="button" class="mt ${+pick === +t.id ? 'pick' : ''} ${st.cls === 'soon' ? 'soon' : ''}" data-t="${t.id}" aria-pressed="${+pick === +t.id}"><span class="no">${esc(t.name)}</span><span class="st">${st.next ? 'do ' + timeOf(st.next.start_at) : 'Prosto'}</span><span class="cap">${t.min_seats}–${t.max_seats} os.${fits ? '' : ' · premajhna'}${best && best.t === t ? ' · predlog' : ''}</span></button>`).join('') || '<p class="mu">Zdaj ni proste mize.</p>';
    const it = info.find(i => +i.t.id === +pick);
    const busyN = info.length - free.length;
    $('#whint', el).textContent = it && it.st.next ? `Miza ${it.t.name} je prosta do ${timeOf(it.st.next.start_at)} (rezervacija ${it.st.next.name}).` : busyN ? `${busyN} zasedenih miz ni prikazanih.` : '';
    $$('#wparty [data-p]', el).forEach(b => b.classList.toggle('on', +b.dataset.p === Math.min(party, 7)));
    $$('#wgrid [data-t]', el).forEach(b => b.onclick = () => { pick = +b.dataset.t; auto = false; draw(); });
    const btn = $('[data-save]', el); btn.disabled = !it; btn.textContent = it ? `Posadi za mizo ${it.t.name}` : 'Izberi mizo';
  };
  $$('#wparty [data-p]', el).forEach(b => b.onclick = () => { party = +b.dataset.p; $('#wmorebox', el).hidden = party < 7; if (party >= 7) party = Math.max(7, +$('#wmore', el).value || 7); draw(); });
  $('#wmore', el).oninput = e => { if (+e.target.value > 0) { party = +e.target.value; draw(); } };
  draw();
  $('[data-save]', el).onclick = async () => {
    if (!pick) return;
    const btn = $('[data-save]', el); btn.disabled = true;
    try {
      const r = await api('reservations/create', { date: today(), time: fromMin(nowMin()), party_size: party, name: $('[name=name]', el).value.trim() || 'Gost brez rezervacije', notes: 'Brez rezervacije', table_ids: [pick] });
      await api('reservations/status', { id: r.reservation.id, status: 'seated' });
      const t = S.day.tables.find(x => +x.id === +pick);
      h.close();
      toast(`Gostje za mizo ${t ? t.name : ''}`, false, async () => { try { await api('reservations/status', { id: r.reservation.id, status: 'cancelled' }); toast('Razveljavljeno'); refreshCurrent(); } catch (e) { toast(e.message, true); } });
      refreshCurrent();
    } catch (e) { btn.disabled = false; toast(e.message, true); }
  };
}
async function loadDay() {
  S.day = await api('day', { date: S.date });
  S.dayAt = S.day._iz ? new Date(S.day._iz) : new Date();
  markSeen(S.day.reservations);
  startDayPoll();
  const hrs = S.day.hours.length ? S.day.hours : [['12:00', '22:00']];
  const lo = toMin(hrs[0][0]), hi = Math.max(...hrs.map(h => { let c = toMin(h[1]); if (c <= toMin(h[0])) c += 1440; return c; }));
  S.range = [lo, hi];
  const nowSlot = () => Math.min(hi, Math.max(lo, Math.round(nowMin() / 15) * 15));
  if (S.minute == null) S.minute = S.date === today() ? nowSlot() : Math.min(hi, lo + 7 * 60);
  const sl = $('#tslider'); if (!sl) return;
  sl.min = lo; sl.max = hi; sl.value = S.minute;
  const tn = $('#tnow');
  const syncNow = () => { if (tn) tn.hidden = S.minute === nowSlot(); };
  sl.oninput = e => { S.minute = +e.target.value; syncNow(); drawPlan(); };
  if (tn) tn.onclick = () => { S.minute = nowSlot(); sl.value = S.minute; syncNow(); drawPlan(); };
  syncNow();
  drawPlan(); drawList(); drawAside(); loadTimeline();
}
function drawPlan() {
  if (!$('#mgrid') || !S.day) return;
  const tables = S.day.tables, sel = S.sel ? S.day.reservations.find(r => r.id === S.sel)?.tables.map(t => +t.id) || [] : [];
  const selT = S.aside?.kind === 'tbl' ? +S.aside.id : null;
  // mreža po conah (privzeto, na telefonu vedno)
  const zs = S.me.settings.zones || [], byZone = new Map();
  sortedTables(tables).forEach(t => { const z = t.zone || 'Brez cone'; if (!byZone.has(z)) byZone.set(z, []); byZone.get(z).push(t); });
  const zname = z => z === 'Notri' ? 'Notranjost' : z;
  $('#mgrid').innerHTML = [...byZone].map(([z, ts]) => `<div class="sec"><span class="lbl">${esc(zname(z))}</span></div><div class="zone">${ts.map(t => {
    const s = tileState(t, S.minute), on = sel.includes(+t.id) || selT === +t.id;
    return `<button class="mt ${s.cls} ${on ? 'sel' : ''}" data-tid="${t.id}" aria-label="Miza ${esc(t.name)}, ${esc(s.st)}"><span class="no">${esc(t.name)}</span><span class="st">${esc(s.st)}</span><span class="cap">${t.min_seats}–${t.max_seats} os.</span></button>`;
  }).join('')}</div>`).join('') + (zs.length ? '' : '');
  $$('#mgrid [data-tid]').forEach(el => el.onclick = () => tableTap(el.dataset.tid));
  // tloris (prostorska postavitev iz urejevalnika), od 520 px; pomanjša se postavitev, ne besedilo in robovi
  if (S.mv !== 'plan' || noPlan()) return;
  const [w, h] = planSize(tables);
  $('#tlabel').textContent = fromMin(S.minute);
  const avail = $('#plan').clientWidth, s = avail > 0 ? Math.max(.5, Math.min(1, avail / w)) : 1;
  $('#plan').innerHTML = `<div class="plan-fit" style="width:${Math.round(w * s)}px;height:${Math.round(h * s)}px"><div class="plan" style="width:${Math.round(w * s)}px;height:${Math.round(h * s)}px">${tables.map(t => {
    const st = tableState(t, S.minute);
    const tw = Math.max(44, t.w * s), th = Math.max(44, t.h * s);
    return tableHTML({ ...t, x: t.x * s, y: t.y * s, w: tw, h: th }, st.cls + (sel.includes(+t.id) || selT === +t.id ? ' sel' : ''), tw < 90 ? (st.late > 10 ? `+${st.late} min` : tileState(t, S.minute).st) : st.sub); // majhna miza: samo ura, zamuda ali stanje
  }).join('')}</div></div>`;
  $$('#plan [data-tid]').forEach(el => el.onclick = () => tableTap(el.dataset.tid));
}
/* Miza: kdo je za njo zdaj in kdo pride še danes; dejanja za to mizo. */
function tableTap(tid) {
  const t = S.day.tables.find(x => +x.id === +tid); if (!t) return;
  const isT = S.date === today(), nm = isT ? nowMin() : null, st = tableState(t, S.minute);
  const rs = S.day.reservations.filter(r => ['confirmed', 'seated'].includes(r.status) && r.tables.some(x => +x.id === +t.id)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const cur = st.res, ahead = rs.filter(r => r !== cur && minOf(r.start_at, S.date) > S.minute);
  const atNow = isT && Math.abs(S.minute - nm) <= 15;
  const body = `<p class="mu">${t.min_seats}–${t.max_seats} os.${t.features ? ' · ' + esc(t.features) : ''}</p>
    ${cur ? `<div class="rl-box">${resRow(cur, { nm, act: isT })}</div>` : `<p><b>Prosto</b> ${ahead.length ? `do ${timeOf(ahead[0].start_at)}` : 'do konca dneva'}${atNow ? '' : ` <span class="mu">(ob ${fromMin(S.minute)})</span>`}</p>`}
    <div><div class="lbl">Še ${isT ? 'danes' : 'ta dan'}</div>${ahead.length ? `<div class="rl-box">${ahead.slice(0, 5).map(r => resRow(r, { nm, act: false })).join('')}</div>` : '<p class="mu">Ni drugih rezervacij.</p>'}</div>`;
  let foot = '';
  if (cur && cur.status === 'confirmed' && isT) foot += `<button class="btn primary lg mut" data-a="seated">Posadi: ${esc(cur.name)}</button>${cur.phone ? `<a class="btn lg" href="${telHref(cur.phone)}">${ic('telefon')}Pokliči</a>` : ''}<button class="btn dng lg mut" data-a="no_show">Ni prišel</button>`;
  else if (cur && cur.status === 'seated' && isT) foot += `<button class="btn lg mut" data-a="completed">Odšli</button>`;
  else if (!cur && isT && atNow && +t.reservable) foot += `<button class="btn primary lg mut" data-walk>Posadi goste tu</button>`;
  foot += `<button class="btn lg mut" data-new>Nova rezervacija za to mizo</button>`;
  const zone = t.zone === 'Notri' ? 'Notranjost' : t.zone;
  const h = host(`Miza ${t.name}${zone ? ' · ' + zone : ''}`, body, foot);
  if (h.panel) { S.aside = { kind: 'tbl', id: +t.id }; drawPlan(); }
  wireRows(h.el, rs, () => { if (!h.panel) h.close(); });
  $$('[data-a]', h.el).forEach(b => b.onclick = () => { if (!h.panel) h.close(); setResStatus(cur, b.dataset.a); });
  const w = $('[data-walk]', h.el); if (w) w.onclick = () => walkinModal(+t.id);
  $('[data-new]', h.el).onclick = () => resModal({ date: S.date, time: fromMin(Math.max(S.minute, isT ? Math.ceil(nm / 30) * 30 : 0)), party_size: Math.min(2, t.max_seats), table_ids: [t.id], zone_pref: t.zone });
}
/* Samodejno osveževanje pregleda dneva.
   Rezervacijo, ki jo Tatjana naredi med klicem, mora osebje videti brez
   ponovnega nalaganja strani. Vsakih 20 s, samo ko je zavihek viden. */
let dayT = null;
const seenRes = new Set();
function markSeen(rs, announce = false) {
  rs.forEach(r => {
    if (!seenRes.has(r.id) && announce && r.source === 'tatjana' && r.status === 'confirmed') { notify('res', r); beep(); }
    seenRes.add(r.id);
  });
}
function startDayPoll() {
  if (dayT) return;
  dayT = setInterval(async () => {
    if (S.view !== 'pregled') { clearInterval(dayT); dayT = null; return; }
    if (document.hidden) return;
    try {
      const d = await api('day', { date: S.date });
      if (S.view !== 'pregled' || d.date !== S.date) return;
      markSeen(d.reservations);
      S.day = d; S.dayAt = d._iz ? new Date(d._iz) : new Date();
      drawPlan(); drawList(); drawAside(); loadTimeline(); drawStale(!!d._iz);
    } catch (e) { if (e.message !== 'unauth') drawStale(true); }
  }, 20000);
}
function drawStale(stale) {
  const el = $('#stale'); if (!el) return;
  el.hidden = !stale || !!S.offlineAt; // brez povezave to pove pas na vrhu (#offbar)
  if (stale && S.dayAt) el.textContent = `Ni povezave. Prikazano stanje je od ${S.dayAt.toTimeString().slice(0, 5)}.`;
}
/* Časovnica: vrstice so mize, vodoravna os je čas. Za več dni so dnevi v isti osi
   (vsak dan ima svoj delovni čas, zaprt dan je ozek). Imena miz in dnevi so lepljivi,
   da se ob drsenju vedno vidi, katera miza in kateri dan je to. */
const TL = { NAME: 78, ROW: 44, CLOSED: 84 };
const LIVE = d => d.reservations.filter(r => !['cancelled', 'no_show'].includes(r.status));
function dayRange(d) {
  let lo = null, hi = null;
  (d.hours || []).forEach(([o, c]) => { const a = toMin(o); let b = toMin(c); if (b <= a) b += 1440; lo = lo == null ? a : Math.min(lo, a); hi = hi == null ? b : Math.max(hi, b); });
  LIVE(d).forEach(r => { const a = minOf(r.start_at, d.date), b = minOf(r.end_at, d.date); lo = lo == null ? a : Math.min(lo, a); hi = hi == null ? b : Math.max(hi, b); });
  return lo == null ? null : [Math.floor(lo / 60) * 60, Math.ceil(hi / 60) * 60];
}
function sortedTables(ts) {
  const zs = (S.me.settings.zones || []), zi = z => { const i = zs.indexOf(z); return i < 0 ? 99 : i; };
  return [...ts].sort((a, b) => zi(a.zone) - zi(b.zone) || String(a.name).localeCompare(String(b.name), 'sl', { numeric: true }));
}
async function loadTimeline() {
  const n = S.tlDays, dates = Array.from({ length: n }, (_, i) => addDays(S.date, i));
  try {
    const days = await Promise.all(dates.map(dt => S.day && S.day.date === dt ? S.day : api('day', { date: dt })));
    if (dates[0] !== S.date || n !== S.tlDays || S.view !== 'pregled') return;
    S.tl = days; drawTimeline();
  } catch (e) { if (e.message !== 'unauth') drawStale(true); }
}
function drawTimeline() {
  const sc = $('#tlscroll'); if (!sc || !S.tl || !S.day) return;
  const { NAME, CLOSED } = TL, days = S.tl, n = days.length, isToday = d => d.date === today();
  const ranges = days.map(dayRange);
  const hoursTotal = ranges.reduce((s, r) => s + (r ? (r[1] - r[0]) / 60 : 0), 0) || 1;
  const closed = ranges.filter(r => !r).length;
  const avail = (sc.clientWidth || 720) - NAME - 2;
  const pph = Math.max({ 1: 56, 3: 48, 7: 40 }[n] || 40, (avail - closed * CLOSED) / hoursTotal);   // px na uro
  const ppm = pph / 60, nm = nowMin(), step = pph >= 48 ? 1 : 2;
  let x = 0;
  const geo = ranges.map(r => { const w = r ? (r[1] - r[0]) * ppm : CLOSED; const g = { x, w }; x += w; return g; });
  const total = Math.round(x);

  const lbl = $('#tlrange');
  if (lbl) { lbl.textContent = n === 1 ? '' : `${dateLabel(days[0].date)} do ${dateLabel(days[n - 1].date)}`; lbl.hidden = n === 1; }
  $$('#tlseg button').forEach(b => b.classList.toggle('on', +b.dataset.r === n));
  const tn = $('#tlnow'); if (tn) tn.disabled = !days.some(isToday);

  const head = days.map((d, i) => {
    const g = geo[i], r0 = ranges[i], dt = new Date(d.date + 'T12:00:00');
    const act = d.reservations.filter(r => ['confirmed', 'seated'].includes(r.status));
    const gu = act.reduce((s, r) => s + r.party_size, 0);
    let ticks = '';
    if (r0) for (let m = r0[0]; m < r0[1]; m += 60 * step) ticks += `<span style="left:${(m - r0[0]) * ppm}px">${fromMin(m)}</span>`;
    return `<div class="tld${isToday(d) ? ' today' : ''}" data-date="${d.date}" style="width:${g.w}px" title="Odpri ${esc(dateLabel(d.date))}"><div class="tld-h"><b>${DAYS[dt.getDay() || 7].slice(0, 3)} ${dt.getDate()}. ${dt.getMonth() + 1}.</b><span>${r0 ? `${act.length} rez. · ${gu} os.` : 'zaprto'}</span></div><div class="tld-t">${ticks}</div></div>`;
  }).join('');

  let gl = '';
  days.forEach((d, i) => {
    const g = geo[i], r0 = ranges[i];
    gl += `<i class="day" style="left:${g.x}px"></i>`;
    if (!r0) { gl += `<i class="closed" style="left:${g.x}px;width:${g.w}px"></i>`; return; }
    for (let m = r0[0] + 60; m < r0[1]; m += 60) gl += `<i style="left:${g.x + (m - r0[0]) * ppm}px"></i>`;
    if (isToday(d) && nm >= r0[0] && nm <= r0[1]) gl += `<i class="now" style="left:${g.x + (nm - r0[0]) * ppm}px"></i>`;
  });

  const tables = sortedTables(S.day.tables), zones = new Set(tables.map(t => t.zone || ''));
  let rows = '', lastZone = null;
  tables.forEach(t => {
    if (zones.size > 1 && (t.zone || '') !== lastZone) { lastZone = t.zone || ''; rows += `<div class="tlz" style="width:${NAME + total}px"><span>${esc(lastZone || 'Brez cone')}</span></div>`; }
    const blocks = days.map((d, i) => {
      const g = geo[i], r0 = ranges[i]; if (!r0) return '';
      return LIVE(d).filter(r => r.tables.some(y => +y.id === +t.id)).map(r => {
        const a = Math.max(r0[0], minOf(r.start_at, d.date)), b = Math.min(r0[1], minOf(r.end_at, d.date));
        const w = Math.max(16, (b - a) * ppm - 2);
        const late = isToday(d) && r.status === 'confirmed' && nm - minOf(r.start_at, d.date) > 10;
        const txt = w >= 120 ? `<b>${timeOf(r.start_at)}</b> ${esc(r.name)} · ${r.party_size}` : w >= 56 ? `${esc(r.name.split(' ')[0])} · ${r.party_size}` : `${r.party_size}`;
        const tip = `${timeOf(r.start_at)} ${r.name}, ${r.party_size} os.${r.notes ? ' · ' + r.notes : ''}`;
        return `<div class="blk ${r.status}${late ? ' late' : ''}${S.sel === r.id ? ' sel' : ''}" data-rid="${r.id}" data-d="${i}" style="left:${g.x + (a - r0[0]) * ppm}px;width:${w}px" title="${esc(tip)}">${txt}${r.notes ? '<i class="nd"></i>' : ''}</div>`;
      }).join('');
    }).join('');
    rows += `<div class="tlr"><div class="tln"><b>${esc(t.name)}</b><small>${t.min_seats}–${t.max_seats}</small></div><div class="tll" data-tid="${t.id}" style="width:${total}px">${blocks}</div></div>`;
  });

  const keepL = sc.scrollLeft, keepT = sc.scrollTop;
  sc.innerHTML = `<div class="tlin" style="width:${NAME + total}px"><div class="tlhead"><div class="tlcorner"></div>${head}</div><div class="tlbody"><div class="tlgl" style="width:${total}px">${gl}</div>${rows}</div></div>`;
  const ti = days.findIndex(isToday), r0 = ti >= 0 ? ranges[ti] : null;
  if (S.tlFresh && sc.clientWidth) {
    // Prvi izris: drsnik na "zdaj" (če je danes v obdobju), sicer na začetek.
    sc.scrollLeft = r0 && nm >= r0[0] && nm <= r0[1] ? Math.max(0, geo[ti].x + (nm - r0[0]) * ppm - sc.clientWidth * .3) : 0;
    S.tlFresh = false;
  } else { sc.scrollLeft = keepL; sc.scrollTop = keepT; }
  S.tlNowX = r0 && nm >= r0[0] && nm <= r0[1] ? geo[ti].x + (nm - r0[0]) * ppm : null;

  $$('#tlscroll .blk').forEach(b => b.onclick = e => { e.stopPropagation(); resDetail(days[+b.dataset.d].reservations.find(y => y.id === +b.dataset.rid)); });
  $$('#tlscroll .tll').forEach(l => l.onclick = e => {
    const t = S.day.tables.find(y => +y.id === +l.dataset.tid), px = e.clientX - l.getBoundingClientRect().left;
    const i = geo.findIndex((g, k) => ranges[k] && px >= g.x && px < g.x + g.w); if (i < 0) return;
    const m = Math.round((ranges[i][0] + (px - geo[i].x) / ppm) / 15) * 15;
    resModal({ date: days[i].date, time: fromMin(m % 1440), party_size: Math.min(2, t.max_seats), table_ids: [t.id], zone_pref: t.zone });
  });
  $$('#tlscroll .tld').forEach(h => h.onclick = () => { S.date = h.dataset.date; S.minute = null; S.tlFresh = true; viewDay(); });
}

/* ---------------- vrstica rezervacije (Dan, Rezervacije, miza) ----------------
   Ura | ime + "3 os. · miza 6 · Zamuja 40 min" | eno dejanje. Vse ostalo je v podrobnostih. */
const DONE = ['completed', 'no_show', 'cancelled'];
const DONE_LBL = { completed: 'Odšli', no_show: 'Ni prišel', cancelled: 'Preklicano' };
function mainAct(r, nm) {
  if (nm == null) return null;
  // Po 30 min brez prihoda je glavno dejanje "Ni prišel" (rdeča obroba); miza se sicer drži do konca termina.
  if (r.status === 'confirmed') return lateMin(r, nm) >= 30 ? ['no_show', 'Ni prišel', 'dng'] : ['seated', 'Prišli', ''];
  if (r.status === 'seated') return ['completed', 'Odšli', 'ghost'];
  return null;
}
function resRow(r, { nm = null, act = true, status = false, chev = false } = {}) {
  const late = lateMin(r, nm), a = act ? mainAct(r, nm) : null, meta = [`${r.party_size} os.`];
  meta.push(r.tables.length ? `miza ${esc(fullTables(r))}` : 'brez mize');
  if (late > 10) meta.push(`<span class="tag wn">Zamuja ${late} min</span>`);
  if (status && r.status === 'seated') meta.push('za mizo');
  const time = DONE.includes(r.status) ? `<div class="rtime off">${DONE_LBL[r.status]}</div>` : r.status === 'seated' && nm != null ? '<div class="rtime off">Pri mizi</div>' : `<div class="rtime">${timeOf(r.start_at)}</div>`;
  return `<div class="ritem ${r.status}${late > 10 ? ' late' : ''}${S.sel === r.id ? ' sel' : ''}" data-rid="${r.id}" tabindex="0" role="button" aria-label="${esc(timeOf(r.start_at) + ' ' + r.name + ', ' + r.party_size + ' oseb')}">
    ${time}
    <div class="rmain"><div class="rname">${esc(r.name)}${isNew(r) ? '<span class="newtag">Novo</span>' : ''}</div>
      <div class="rmeta">${meta.join(' · ')}</div>${r.notes ? `<div class="rmeta note">${esc(r.notes)}</div>` : ''}</div>
    ${a ? `<div class="ract"><button class="btn ${a[2]} mut" data-act="${a[0]}">${a[1]}</button></div>` : chev ? `<span class="chev">${ic('desno')}</span>` : ''}
  </div>`;
}
/* Tap na vrstico odpre podrobnosti; gumb v vrstici izvede glavno dejanje. */
function wireRows(root, list, after = () => { }) {
  $$('.ritem[data-rid]', root).forEach(el => {
    const r = list.find(x => x.id === +el.dataset.rid); if (!r) return;
    const open = () => { after(); S.sel = r.id; if (S.view === 'pregled' && S.day) { drawPlan(); $$('#rlist .ritem.sel').forEach(x => x.classList.remove('sel')); $(`#rlist .ritem[data-rid="${r.id}"]`)?.classList.add('sel'); } resDetail(r); };
    el.onclick = e => {
      if (e.target.closest('a')) return;
      const btn = e.target.closest('[data-act]');
      if (!btn) return open();
      e.stopPropagation(); after(); setResStatus(r, btn.dataset.act);
    };
    el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); open(); } };
  });
}
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
/* Telefon je shranjen kot +38641…, osebje pa vpiše 041 …: primerjamo brez 0 / 386 na začetku. */
const telCore = s => String(s || '').replace(/\D/g, '').replace(/^(00)?386/, '').replace(/^0/, '');
const isTelQuery = q => /^[\d\s+\/().-]{3,}$/.test(q);
function matchRes(r, q) {
  const d = telCore(q);
  return norm(r.name).includes(norm(q)) || (d.length >= 3 && telCore(r.phone).includes(d)) || String(r.code || '').toUpperCase() === q.toUpperCase();
}
/* Seznam dneva po tem, kaj je treba narediti zdaj: zamuja, prihaja v naslednji uri,
   za mizo, kasneje; zaključeno je zloženo. */
function drawList() {
  if (!$('#rlist') || !S.day) return;
  const rs = [...S.day.reservations].sort((a, b) => a.start_at.localeCompare(b.start_at));
  const active = rs.filter(r => ['confirmed', 'seated'].includes(r.status));
  const isToday = S.date === today(), nm = isToday ? nowMin() : null;
  const g = { late: [], soon: [], seated: [], later: [], done: [] };
  rs.forEach(r => {
    if (DONE.includes(r.status)) return g.done.push(r);
    if (r.status === 'seated') return g.seated.push(r);
    if (!isToday) return g.later.push(r);
    const d = minOf(r.start_at, S.date) - nm;
    (d < -10 ? g.late : d <= 60 ? g.soon : g.later).push(r);
  });
  const sec = (t, n, cls = '') => `<div class="sec ${cls}"><span class="lbl">${t}</span><span class="count">${n}</span></div>`;
  const rows = l => l.map(r => resRow(r, { nm })).join('');
  let h = '';
  if (S.dq) {
    const hits = rs.filter(r => matchRes(r, S.dq));
    h = sec('Zadetki', hits.length) + (hits.length ? hits.map(r => resRow(r, { nm, status: true })).join('') : `<p class="quiet">Za »${esc(S.dq)}« na ta dan ni rezervacije.</p>`);
  } else {
    if (g.late.length) h += sec('Zamuja', g.late.length, 'bad') + rows(g.late);
    if (isToday) h += sec('Prihaja v naslednji uri', g.soon.length) + (g.soon.length ? rows(g.soon) : '<p class="quiet">V naslednji uri ni prihodov.</p>');
    if (g.seated.length) h += sec('Za mizo', g.seated.length) + rows(g.seated);
    if (g.later.length) h += sec(isToday ? 'Kasneje' : 'Rezervacije', g.later.length) + rows(g.later);
    if (!active.length && !g.done.length) h = `<div class="empty"><p>Ta dan ni rezervacij.</p><button class="btn primary mut" data-new>Nova rezervacija</button></div>`;
    if (g.done.length) h += `<details class="done" ${S.doneOpen ? 'open' : ''}><summary class="sec"><span class="lbl">Zaključeno</span><span class="count">${g.done.length}</span><span class="tog"></span></summary>${g.done.map(r => resRow(r, { nm })).join('')}</details>`;
  }
  $('#rlist').innerHTML = h;
  const ords = S.day.orders.filter(o => o.status !== 'cancelled').length;
  $('#stat').innerHTML = `${plRez(active.length)}${ords ? `<span class="wl"> · ${pl(ords, ['prevzem', 'prevzema', 'prevzemi', 'prevzemov'])}</span>` : ''}`;
  $('#rlist details.done')?.addEventListener('toggle', e => { S.doneOpen = e.target.open; });
  $('#rlist [data-new]')?.addEventListener('click', () => $('#newres').click());
  wireRows($('#rlist'), rs);
}
function scrollToRes(id) { const el = $(`.ritem[data-rid="${id}"]`); el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
/* Sprememba stanja brez potrditvenega okna: sporočilo z "Razveljavi".
   "Odšli" na strežniku skrajša konec na zdaj; razveljavitev vrne prvotno trajanje na isti mizi. */
async function setResStatus(r, status) {
  const prev = r.status, tids = r.tables.map(t => +t.id);
  const dur = Math.round((new Date(r.end_at.replace(' ', 'T')) - new Date(r.start_at.replace(' ', 'T'))) / 60000);
  const lbl = { seated: `${r.name}: prišli`, completed: `${r.name}: odšli`, no_show: `${r.name} označen kot »Ni prišel«.`, cancelled: `Rezervacija ${r.name} preklicana.`, confirmed: `Rezervacija ${r.name} obnovljena.` }[status];
  try {
    await api('reservations/status', { id: r.id, status });
    markOpened(r.id);
    if (S.aside?.kind === 'res' && S.aside.id === r.id && ['completed', 'no_show', 'cancelled'].includes(status)) S.aside = null;
    refreshCurrent();
    toast(lbl, false, async () => {
      try {
        await api('reservations/status', { id: r.id, status: prev });
        if (status === 'completed' && tids.length) await api('reservations/update', { id: r.id, table_ids: tids, duration_minutes: dur });
        toast('Razveljavljeno'); refreshCurrent();
      } catch (e) { toast(e.message, true); refreshCurrent(); }
    });
  } catch (e) { toast(e.message, true); }
}
function refreshCurrent() { if (S.view === 'pregled') loadDay(); else if (S.view === 'rezervacije') (S.reloadList || viewList)(); }

/* Jezik SMS: izbran (Tatjana pošlje jezik klica) ali samodejno po številki, kot v lib/sms.php. */
const LANGS = { sl: 'Slovenščina', en: 'English', it: 'Italiano' };
const autoLang = p => { const t = String(p || '').replace(/[^\d+]/g, '').replace(/^00/, '+'); return !t || t.startsWith('0') || t.startsWith('+386') ? 'sl' : t.startsWith('+39') ? 'it' : 'en'; };
const langLabel = (lang, phone) => LANGS[lang] || `${LANGS[autoLang(phone)]} (po številki)`;
const langOptions = cur => `<option value="">Samodejno (po številki)</option>${Object.entries(LANGS).map(([k, l]) => `<option value="${k}" ${cur === k ? 'selected' : ''}>${l}</option>`).join('')}`;
/* SMS gostom: stanja iz lib/sms.php v besedah za osebje. */
const SMS_ST = { queued: 'V vrsti', sending: 'Pošiljam', sent: 'Poslano', delivered: 'Dostavljeno', logged: 'Zapisano, ne poslano (ponudnik ni nastavljen)', disabled: 'Ne pošiljamo (izklopljeno v Nastavitvah)', skipped: 'Ni poslano', blocked: 'Ni poslano', failed: 'Napaka' };
const smsTime = m => (m.sent_at || m.created_at || '').slice(11, 16);
const smsBad = m => ['failed', 'skipped', 'blocked'].includes(m.status);
function smsRowHTML(m) {
  return `<div class="kv"><span>${esc(smsTime(m))} · ${esc(m.label)} · ${esc(fmtTel(m.recipient))}</span><b class="${smsBad(m) ? 'wn' : ''}">${esc(SMS_ST[m.status] || m.status)}${m.error ? `<span class="hint" style="display:block;font-weight:400">${esc(m.error)}</span>` : ''}</b></div>`;
}
/* Podrobnosti: vrstica "SMS" se naloži naknadno (ne zadrži odpiranja). */
async function smsInto(el, refType, refId) {
  const box = $('[data-sms]', el); if (!box) return;
  try {
    const j = await api('sms/for', { ref_type: refType, ref_id: refId });
    if (!box.isConnected) return;
    box.innerHTML = j.sms.length ? j.sms.map(m => `<span class="${smsBad(m) ? 'wn' : ''}">${esc(m.label)}: ${esc(SMS_ST[m.status] || m.status)}${m.status === 'sent' || m.status === 'delivered' ? ' ' + esc(smsTime(m)) : ''}${m.error ? ' · ' + esc(m.error) : ''}</span>`).join('<br>') : 'ni poslan';
  } catch { box.textContent = '?'; }
}

/* Podrobnosti rezervacije: vsi podatki in vsa dejanja na enem mestu. */
function resDetail(r) {
  markOpened(r.id);
  const date = r.start_at.slice(0, 10), isT = date === today(), nm = isT ? nowMin() : null, late = lateMin(r, nm);
  const live = ['confirmed', 'seated'].includes(r.status);
  const zone = r.tables[0]?.zone === 'Notri' ? 'Notranjost' : r.tables[0]?.zone;
  const kv = (k, v, cls = '') => `<div class="kv ${cls}"><span>${k}</span><b>${v}</b></div>`;
  const body = `<div class="dhead"><div class="h2">${esc(r.name)}</div><div class="mu">${esc(dayWord(date))} ob ${timeOf(r.start_at)}${late > 10 ? ` · <span class="tag wn">Zamuja ${late} min</span>` : ''}${r.status !== 'confirmed' ? ` · <b>${ST_RES[r.status]}</b>` : ''}</div></div>
    <div>${kv('Osebe', r.party_size)}${kv('Miza', r.tables.length ? esc(fullTables(r)) + (zone ? ' · ' + esc(zone) : '') : 'brez mize')}
      ${r.phone ? kv('Telefon', `<a href="${telHref(r.phone)}">${esc(fmtTel(r.phone))}</a>`) : ''}
      ${r.notes ? kv('Opomba', esc(r.notes), 'note') : ''}${r.email ? kv('E-pošta', esc(r.email)) : ''}
      ${kv('Čas', `${timeOf(r.start_at)}–${timeOf(r.end_at)}`)}${kv('Vir', `${esc(SRC[r.source] || r.source)} · koda ${esc(r.code)}`)}
      ${r.phone ? `<div class="kv"><span>SMS</span><b data-sms>…</b></div>${kv('Jezik SMS', esc(langLabel(r.lang, r.phone)))}` : ''}</div>`;
  let foot = '';
  if (r.status === 'confirmed' && isT) foot += `<button class="btn primary lg mut" data-act="seated">Prišli</button>`;
  if (r.status === 'seated') foot += `<button class="btn primary lg mut" data-act="completed">Odšli</button>`;
  if (DONE.includes(r.status)) foot += `<button class="btn primary lg mut" data-act="confirmed">Obnovi</button>`;
  foot += `<div class="pair">${r.phone ? `<a class="btn lg" href="${telHref(r.phone)}">${ic('telefon')}Pokliči</a>` : ''}${live ? `<button class="btn lg mut" data-edit>${ic('uredi')}Uredi</button>` : ''}</div>`;
  if (r.status === 'confirmed' && isT) foot += `<button class="btn ghost danger mut" data-act="no_show">Ni prišel</button>`;
  if (live) foot += `<button class="btn ghost danger mut" data-cancel>Prekliči rezervacijo</button>`;
  const h = host('Rezervacija', body, foot);
  if (h.panel) S.aside = { kind: 'res', id: r.id };
  if (r.phone) smsInto(h.el, 'reservation', r.id);
  $$('[data-act]', h.el).forEach(b => b.onclick = () => { if (!h.panel) h.close(); setResStatus(r, b.dataset.act); });
  const ed = $('[data-edit]', h.el); if (ed) ed.onclick = async () => { await ensureTables(); resModal(r); };
  const ca = $('[data-cancel]', h.el); if (ca) ca.onclick = () => { if (!h.panel) h.close(); setResStatus(r, 'cancelled'); };
}

/* ---------------- obrazec rezervacije ----------------
   Ime, telefon, osebe, datum, ura (proste ure kot gumbi, polne prečrtane), miza, opomba.
   Cona, trajanje in e-pošta so pod "Več možnosti". */
function resModal(r = {}) {
  const isEdit = !!r.id;
  const v = {
    date: r.start_at ? r.start_at.slice(0, 10) : (r.date || S.date),
    time: r.start_at ? timeOf(r.start_at) : (r.time || '19:00'),
    party_size: r.party_size || 2, name: r.name || '', phone: r.phone || '', email: r.email || '', notes: r.notes || '',
    zone_pref: r.zone_pref || '', table_ids: r.table_ids || [],
  };
  const tables = (S.day && S.day.tables) || S.tablesCache || [];
  const zones = S.me.settings.zones || [];
  const dur = isEdit ? Math.round((new Date(r.end_at.replace(' ', 'T')) - new Date(r.start_at.replace(' ', 'T'))) / 60000) : '';
  let tsel = isEdit ? (r.tables.length > 1 ? 'keep' : r.tables[0] ? +r.tables[0].id : '') : (v.table_ids[0] ? +v.table_ids[0] : '');
  const curTables = isEdit ? r.tables.map(t => +t.id) : v.table_ids.map(Number);
  const h = host(isEdit ? 'Uredi rezervacijo' : 'Nova rezervacija', `
    <label>Ime in priimek<input name="name" value="${esc(v.name)}" required autocomplete="off" placeholder="Npr. Marjeta Kovač"></label>
    <label>Telefon<input name="phone" type="tel" inputmode="tel" value="${esc(v.phone)}" autocomplete="off"></label>
    <div class="frow"><div><div class="flbl">Osebe</div><div class="stp"><button type="button" data-step="-1" aria-label="Ena oseba manj">−</button><input type="number" name="party_size" min="1" inputmode="numeric" value="${v.party_size}" aria-label="Število oseb"><button type="button" data-step="1" aria-label="Ena oseba več">+</button></div></div>
      <label class="grow">Datum<input type="date" name="date" value="${v.date}"></label></div>
    <div><div class="flbl">Ura</div><div class="slots" id="slots"><span class="mu sm">Nalagam proste ure …</span></div>
      <div class="row" style="margin-top:8px"><span class="hint grow">Prečrtane ure so polne.</span><label class="row" style="flex-direction:row;align-items:center;font-weight:500">Druga ura <input type="time" name="time" step="900" value="${v.time}" style="width:120px"></label></div></div>
    <div><div class="flbl">Miza</div><div class="chips" id="tchips"></div></div>
    <label>Opomba<textarea name="notes" rows="2" placeholder="Alergije, otroški stol, praznovanje">${esc(v.notes)}</textarea></label>
    <details class="moreopt" ${v.zone_pref || dur ? 'open' : ''}><summary>Več možnosti <span class="muted">cona, trajanje, e-pošta</span></summary>
      <div class="grid2"><label>Cona<select name="zone_pref"><option value="">Vseeno</option>${zones.map(z => `<option ${z === v.zone_pref ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
      <label>Trajanje (min)<input type="number" name="duration_minutes" min="15" step="15" value="${dur}" placeholder="privzeto"></label>
      <label>E-pošta<input name="email" type="email" value="${esc(v.email)}"></label>
      <label>Jezik SMS<select name="lang">${langOptions(r.lang)}</select></label></div></details>
    <div class="avail" id="avail">Preverjam …</div>`,
    `<div class="pair"><button class="btn lg" data-x2>Zapri</button><button class="btn primary lg mut" data-save>${isEdit ? 'Shrani' : 'Rezerviraj'}</button></div>${isEdit ? '<button class="btn ghost danger mut" data-del>Prekliči rezervacijo</button>' : ''}`, 'form');
  const el = h.el, f = n => $(`[name=${n}]`, el);
  const party = () => Math.max(1, +f('party_size').value || 1);
  const drawTables = () => {
    const p = party();
    const list = [...tables].filter(t => +t.max_seats >= p || curTables.includes(+t.id)).sort((a, b) => a.max_seats - b.max_seats || String(a.name).localeCompare(String(b.name), 'sl', { numeric: true }));
    $('#tchips', el).innerHTML = `<button type="button" class="chip ${tsel === '' ? 'on' : ''}" data-t="">Samodejno</button>${curTables.length > 1 ? `<button type="button" class="chip ${tsel === 'keep' ? 'on' : ''}" data-t="keep">${esc(r.tables.map(t => t.name).join(' + '))}</button>` : ''}${list.map(t => `<button type="button" class="chip ${+tsel === +t.id ? 'on' : ''}" data-t="${t.id}">${esc(t.name)}</button>`).join('')}`;
    $$('#tchips [data-t]', el).forEach(b => b.onclick = () => { tsel = b.dataset.t === '' || b.dataset.t === 'keep' ? b.dataset.t : +b.dataset.t; drawTables(); check(); });
  };
  const data = () => {
    const d = { date: f('date').value, time: f('time').value, party_size: party(), name: f('name').value.trim(), phone: f('phone').value.trim(), email: f('email').value.trim(), notes: f('notes').value.trim(), zone_pref: f('zone_pref').value || null, lang: f('lang').value };
    if (tsel === 'keep') d.table_ids = curTables; else if (tsel) d.table_ids = [+tsel];
    if (f('duration_minutes').value) d.duration_minutes = +f('duration_minutes').value;
    return d;
  };
  // Proste ure za izbrani dan: termini na 30 min v delovnem času, vsak preverjen na strežniku.
  S.hoursCache = S.hoursCache || {};
  let slotRun = 0;
  const drawSlots = debounce(async () => {
    const run = ++slotRun, d = f('date').value, p = party(), box = $('#slots', el);
    if (!d) return;
    try {
      let hours = S.day && S.day.date === d ? S.day.hours : S.hoursCache[d];
      if (!hours) { hours = (await api('day', { date: d })).hours; S.hoursCache[d] = hours; }
      if (run !== slotRun) return;
      if (!hours.length) { box.innerHTML = '<span class="hint wn">Ta dan je zaprto. Uro vpiši ročno.</span>'; return; }
      const from = d === today() ? Math.ceil((nowMin() + 15) / 30) * 30 : 0;
      const times = [];
      hours.forEach(([o, c]) => { let a = toMin(o), b = toMin(c); if (b <= a) b += 1440; for (let m = a; m <= b - 60; m += 30) if (m >= from) times.push(fromMin(m)); });
      const cur = f('time').value;
      if (isEdit && cur && !times.includes(cur)) times.push(cur); // obstoječa ura ostane izbirna samo pri urejanju
      times.sort();
      const res = await Promise.all(times.map(t => api('availability', { date: d, time: t, party_size: p, zone: f('zone_pref').value || null, exclude_id: r.id }).then(a => a.available).catch(() => true)));
      if (run !== slotRun) return;
      // nova rezervacija: privzeta ura izven delovnega časa ali polna -> prva prosta ura
      if (!isEdit && !times.some((t, i) => t === f('time').value && res[i])) { const i = res.findIndex(Boolean); if (i >= 0) { f('time').value = times[i]; check(); } }
      box.innerHTML = times.length ? times.map((t, i) => `<button type="button" class="chip ${t === f('time').value ? 'on' : ''} ${res[i] ? '' : 'x'}" data-time="${t}" ${res[i] || t === cur ? '' : 'disabled'}>${t}</button>`).join('') : '<span class="hint">Danes ni več prostih terminov. Uro vpiši ročno.</span>';
      $$('#slots [data-time]', el).forEach(b => b.onclick = () => { f('time').value = b.dataset.time; $$('#slots .chip', el).forEach(x => x.classList.toggle('on', x === b)); check(); });
    } catch (e) { box.innerHTML = `<span class="hint">${esc(e.message)}</span>`; }
  }, 350);
  let checkRun = 0;
  const check = debounce(async () => {
    const d = data(), box = $('#avail', el), run = ++checkRun;
    if (!d.date || !d.time || !d.party_size) return;
    if (d.table_ids) {
      const t = tables.filter(x => d.table_ids.includes(+x.id));
      const cap = t.reduce((s, x) => s + +x.max_seats, 0);
      box.className = 'avail' + (cap < d.party_size ? ' no' : '');
      box.textContent = cap < d.party_size ? `Izbrana miza ima samo ${cap} mest.` : `Miza ${t.map(x => x.name).join(' + ')} ob ${d.time}. Zasedenost se preveri ob shranjevanju.`;
      return;
    }
    try {
      const a = await api('availability', { date: d.date, time: d.time, party_size: d.party_size, zone: d.zone_pref, exclude_id: r.id });
      if (run !== checkRun) return; // prišel je novejši odgovor
      box.className = 'avail ' + (a.available ? 'yes' : 'no');
      box.textContent = a.available ? `Prosto ob ${d.time}: miza ${a.tables.map(t => t.name).join(' + ')} · ${a.duration_minutes} min` : a.message;
    } catch (e) { box.className = 'avail no'; box.textContent = e.message; }
  });
  $$('[data-step]', el).forEach(b => b.onclick = () => { f('party_size').value = Math.max(1, party() + +b.dataset.step); drawTables(); drawSlots(); check(); });
  f('party_size').addEventListener('input', () => { drawTables(); drawSlots(); check(); });
  ['date', 'zone_pref'].forEach(n => f(n).addEventListener('input', () => { drawSlots(); check(); }));
  f('time').addEventListener('input', () => { $$('#slots .chip', el).forEach(x => x.classList.toggle('on', x.dataset.time === f('time').value)); check(); });
  f('duration_minutes').addEventListener('input', check);
  drawTables(); drawSlots(); check();
  const close = () => { h.close(); };
  $('[data-x2]', el).onclick = close;
  if (isEdit) $('[data-del]', el).onclick = () => { close(); setResStatus(r, 'cancelled'); };
  const save = async (force = false) => {
    const d = data(); if (!d.name) { f('name').focus(); return toast('Vpiši ime.', true); }
    if (force) d.force = 1;
    const btn = $('[data-save]', el); btn.disabled = true;
    try {
      const j = isEdit ? await api('reservations/update', { id: r.id, ...d }) : await api('reservations/create', d);
      S.aside = null; close();
      if (!isEdit) markOpened(j.reservation.id);
      toast(isEdit ? 'Shranjeno' : `Rezervirano: ${dayWord(d.date)} ${d.time}, ${d.name}`);
      if (S.view === 'pregled' && d.date !== S.date) { S.date = d.date; S.minute = toMin(d.time); viewDay(); } else refreshCurrent();
    } catch (e) {
      btn.disabled = false;
      // Dvojna zasedba ni razveljavljivo dejanje, zato ostane potrditev.
      if (e.data?.error === 'table_busy' && confirm(e.message + ' Vseeno shranim (dvojna zasedba)?')) return save(true);
      const alts = e.data?.alternatives?.length ? ' Prosto: ' + e.data.alternatives.map(a => (a.date !== d.date ? a.date + ' ' : '') + a.time).join(', ') : '';
      toast(e.message + alts, true);
    }
  };
  $('[data-save]', el).onclick = () => save();
}

/* ---------------- seznam rezervacij ----------------
   Iskanje je prvo polje; rezervacije po dnevih; filtri kot čipi. */
async function viewList() {
  const m = shell();
  S.lf = S.lf || { from: today(), to: addDays(today(), 30), q: '', open: false };
  m.innerHTML = `${pageHead('Rezervacije', 'Prihodnji dnevi', `<button class="btn primary fab mut" id="newres" aria-label="Nova rezervacija">${ic('plus')}<span class="fl">Nova rezervacija</span></button>`)}
    <div class="narrow"><div class="sfield">${ic('isci')}<input id="lq" type="search" placeholder="Išči po imenu, telefonu ali kodi" value="${esc(S.lf.q)}" autocomplete="off" enterkeyhint="search" aria-label="Iskanje"></div>
    <div class="chips" style="margin-top:var(--s3)"><button class="chip" id="lper" aria-expanded="${!!S.lf.open}"></button><button class="chip ${S.lf.big ? 'on' : ''}" id="lbig" aria-pressed="${!!S.lf.big}">Večje skupine</button></div>
    <div class="lrange" id="lrange" ${S.lf.open ? '' : 'hidden'}><label>Od<input type="date" id="lfrom" value="${S.lf.from}"></label><label>Do<input type="date" id="lto" value="${S.lf.to}"></label></div>
    <div id="ltbl"><p class="quiet">Nalagam …</p></div></div>`;
  const perLbl = () => { const def = S.lf.from === today() && S.lf.to === addDays(today(), 30); $('#lper').textContent = def ? 'Naslednjih 30 dni' : `${+S.lf.from.slice(8)}. ${+S.lf.from.slice(5, 7)}.–${+S.lf.to.slice(8)}. ${+S.lf.to.slice(5, 7)}.`; $('#lper').classList.toggle('on', !!S.lf.open || !def); };
  perLbl();
  const load = async () => {
    const j = await api('reservations/list', { from: S.lf.from, to: S.lf.to, q: isTelQuery(S.lf.q) ? telCore(S.lf.q) : S.lf.q });
    if (S.view !== 'rezervacije') return;
    // Strežnik išče po imenu, kodi in telefonu; tu še enkrat filtriramo, da se ime ujema tudi brez šumnikov (kovac = Kovač).
    let rs = S.lf.q ? j.reservations.filter(r => matchRes(r, S.lf.q)) : j.reservations;
    if (S.lf.big) rs = rs.filter(r => r.party_size >= 6);
    const byDay = new Map();
    rs.forEach(r => { const d = r.start_at.slice(0, 10); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); });
    $('#ltbl').innerHTML = rs.length ? [...byDay].map(([d, l]) => {
      const act = l.filter(r => ['confirmed', 'seated'].includes(r.status));
      return `<div class="sec"><span class="lbl grow">${esc(d === today() || d === addDays(today(), 1) ? dayWord(d) + ' · ' + dateLabel(d).toLowerCase() : dateLabel(d))}</span><span class="count">${plRez(act.length)} · ${plGost(act.reduce((s, r) => s + r.party_size, 0))}</span></div>${l.map(r => resRow(r, { act: false, status: true, chev: true })).join('')}`;
    }).join('') : `<div class="empty">${S.lf.q ? `Za »${esc(S.lf.q)}« v tem obdobju ni rezervacije.` : 'V tem obdobju ni rezervacij.'}</div>`;
    wireRows($('#ltbl'), rs);
  };
  S.reloadList = load;
  const upd = debounce(() => { S.lf = { ...S.lf, from: $('#lfrom').value || today(), to: $('#lto').value || addDays(today(), 30), q: $('#lq').value.trim() }; perLbl(); load(); });
  ['#lfrom', '#lto', '#lq'].forEach(s => $(s).addEventListener('input', upd));
  $('#lper').onclick = () => { S.lf.open = !S.lf.open; $('#lrange').hidden = !S.lf.open; $('#lper').setAttribute('aria-expanded', S.lf.open); perLbl(); };
  [['#lbig', 'big']].forEach(([s, k]) => $(s).onclick = () => { S.lf[k] = !S.lf[k]; $(s).classList.toggle('on', S.lf[k]); $(s).setAttribute('aria-pressed', S.lf[k]); load(); });
  $('#newres').onclick = async () => { await ensureTables(); resModal({ date: today() }); };
  if (wide()) $('#lq').focus();
  await load();
}
async function ensureTables() { if (S.view !== 'pregled' || !S.day) { if (!S.tablesCache) S.tablesCache = (await api('tables')).tables; if (S.view !== 'pregled') S.day = null; } }

/* ---------------- urejevalnik tlorisa ---------------- */
async function viewEditor() {
  const m = shell();
  // Vlečenje miz s prstom na ozkem zaslonu ni uporabno.
  if (matchMedia('(max-width:699px)').matches) {
    m.innerHTML = `${pageHead('Tloris miz')}<div class="card empty"><p>Tloris uredi na tablici ali računalniku.</p><p class="muted">Na telefonu vidiš mize v pogledu Dan, zavihek Mize.</p><a class="btn" href="#pregled">Na Dan</a></div>`;
    return;
  }
  const j = await api('tables');
  S.ed = { tables: j.tables.map(t => ({ ...t })), sel: null, dirty: false, k: 1 };
  m.innerHTML = `${pageHead('Tloris miz', 'Postavitev miz za pogled Mize › Tloris', `<span class="muted small" id="dirty"></span><button class="btn primary mut" id="esave">Shrani tloris</button>`)}
    <div class="editor"><div class="card plan-wrap"><div class="toolbar">
      <button class="btn sm" data-add="square">+ Kvadratna miza</button><button class="btn sm" data-add="round">+ Okrogla miza</button><button class="btn sm" data-add="rect">+ Podolgovata miza</button>
      <span class="muted small" style="align-self:center">Povleci mizo za premik, kvadratek v kotu za velikost.</span></div><div id="eplan"></div></div>
    <div class="card pad" id="eprops"></div></div>`;
  $$('[data-add]').forEach(b => b.onclick = () => {
    const shape = b.dataset.add, n = S.ed.tables.length + 1;
    const t = { _k: 'n' + (S.ed.k++), name: String(n), min_seats: shape === 'rect' ? 4 : 1, max_seats: shape === 'rect' ? 6 : shape === 'round' ? 2 : 4, zone: S.me.settings.zones[0] || '', shape, x: 40, y: 40, w: shape === 'rect' ? 160 : shape === 'round' ? 70 : 90, h: shape === 'rect' ? 80 : shape === 'round' ? 70 : 90, combine_group: '', reservable: 1, features: '', priority: 0 };
    S.ed.tables.push(t); S.ed.sel = key(t); markDirty(); drawEditor();
  });
  $('#esave').onclick = saveEditor;
  window.onbeforeunload = () => S.ed?.dirty ? 'Neshranjene spremembe' : undefined;
  drawEditor();
}
const key = t => String(t.id ?? t._k);
function markDirty() { S.ed.dirty = true; $('#dirty').textContent = 'Neshranjene spremembe'; }
function drawEditor() {
  const [w, h] = planSize(S.ed.tables);
  $('#eplan').innerHTML = `<div class="plan edit" style="width:${w}px;height:${h}px">${S.ed.tables.map(t => tableHTML(t, key(t) === S.ed.sel ? 'sel' : '', (t.zone ? esc(t.zone) + ' · ' : '') + t.min_seats + ' do ' + t.max_seats)).join('')}</div>`;
  const plan = $('#eplan .plan');
  $$('.tbl', plan).forEach(el => {
    el.onpointerdown = e => {
      const t = S.ed.tables.find(x => key(x) === el.dataset.tid);
      const resize = e.target.classList.contains('rz');
      if (S.ed.sel !== key(t)) { S.ed.sel = key(t); drawEditor(); drawProps(); const nel = $(`#eplan .tbl[data-tid="${key(t)}"]`); return startDrag(nel, t, e, resize); }
      startDrag(el, t, e, resize);
    };
  });
  plan.onpointerdown = e => { if (e.target === plan) { S.ed.sel = null; drawEditor(); } };
  drawProps();
}
function startDrag(el, t, e, resize) {
  e.preventDefault();
  const sx = e.clientX, sy = e.clientY, ox = +t.x, oy = +t.y, ow = +t.w, oh = +t.h, snap = v => Math.round(v / 10) * 10;
  let moved = false;
  const mv = ev => {
    const dx = ev.clientX - sx, dy = ev.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
    if (resize) { t.w = Math.max(40, snap(ow + dx)); t.h = Math.max(40, snap(oh + dy)); if (t.shape === 'round') t.h = t.w; el.style.width = t.w + 'px'; el.style.height = t.h + 'px'; }
    else { t.x = Math.max(0, snap(ox + dx)); t.y = Math.max(0, snap(oy + dy)); el.style.left = t.x + 'px'; el.style.top = t.y + 'px'; }
  };
  const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moved) { markDirty(); drawEditor(); } };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
}
function drawProps() {
  const box = $('#eprops'); if (!box) return;
  const t = S.ed.tables.find(x => key(x) === S.ed.sel);
  const total = S.ed.tables.reduce((s, x) => s + +x.max_seats, 0);
  if (!t) { box.innerHTML = `<h3>Lastnosti mize</h3><p class="muted">Izberi mizo na tlorisu ali dodaj novo.</p><p class="small muted">${S.ed.tables.length} miz · skupaj ${total} sedežev</p>
    <p class="small muted"><b>Skupina združevanja</b>: mize z isto oznako (npr. A) lahko sistem združi za večjo skupino.</p>`; return; }
  const zones = S.me.settings.zones || [];
  box.innerHTML = `<div class="stack"><h3>Miza ${esc(t.name)}</h3>
    <label>Ime ali številka<input data-p="name" value="${esc(t.name)}"></label>
    <div class="grid2"><label>Najmanj oseb<input type="number" min="1" data-p="min_seats" value="${t.min_seats}"></label><label>Največ oseb<input type="number" min="1" data-p="max_seats" value="${t.max_seats}"></label></div>
    <label>Cona<select data-p="zone"><option value="">(brez)</option>${zones.map(z => `<option ${z === t.zone ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
    <label>Oblika<select data-p="shape">${[['square', 'Kvadratna'], ['round', 'Okrogla'], ['rect', 'Podolgovata']].map(([k, l]) => `<option value="${k}" ${k === t.shape ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
    <label>Skupina združevanja<input data-p="combine_group" value="${esc(t.combine_group || '')}" placeholder="npr. A"></label>
    <label>Posebnosti<input data-p="features" value="${esc(t.features || '')}" placeholder="ob oknu, separe, dostop z vozičkom"></label>
    <label>Prednost pri dodelitvi<input type="number" data-p="priority" value="${t.priority || 0}"></label>
    <label class="check"><input type="checkbox" data-p="reservable" ${+t.reservable ? 'checked' : ''}> Na voljo za rezervacije (Tatjana)</label>
    <button class="btn danger" id="edel">Odstrani mizo</button></div>`;
  $$('[data-p]', box).forEach(i => i.oninput = () => {
    const p = i.dataset.p; t[p] = i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.type === 'number' ? +i.value : i.value;
    if (p === 'shape' && t.shape === 'round') t.h = t.w;
    markDirty(); const sel = S.ed.sel; drawEditorPlanOnly(sel);
  });
  $('#edel').onclick = () => { S.ed.tables = S.ed.tables.filter(x => x !== t); S.ed.sel = null; markDirty(); drawEditor(); };
}
function drawEditorPlanOnly() {
  // osveži samo tloris, da polje v lastnostih ne izgubi fokusa
  const props = $('#eprops'), keep = props.innerHTML;
  const f = document.activeElement?.dataset?.p;
  drawEditor();
  if (f) { const el = $(`[data-p="${f}"]`, props); if (el) { el.focus(); if (el.setSelectionRange && el.type === 'text') el.setSelectionRange(el.value.length, el.value.length); } }
}
async function saveEditor() {
  const bad = S.ed.tables.find(t => +t.min_seats > +t.max_seats);
  if (bad) return toast(`Miza ${bad.name}: najmanj oseb je več kot največ.`, true);
  try {
    const j = await api('tables/save', { tables: S.ed.tables });
    S.ed.tables = j.tables; S.ed.dirty = false; S.ed.sel = null; S.tablesCache = null; $('#dirty').textContent = ''; drawEditor(); toast('Tloris shranjen');
  } catch (e) { toast(e.message, true); }
}

/* ---------------- naročila ---------------- */
let pollT = null, badgeT = null;
function stopPolling() { clearInterval(pollT); pollT = null; window.onbeforeunload = null; }
function startBadgePoll() {
  if (badgeT) return;
  const tick = async () => {
    try {
      const j = await api('orders', { date: today() });
      const n = j.orders.filter(o => o.status === 'new').length;
      const b = $('#obadge'); if (b) { b.hidden = !n; b.textContent = n; }
      if (S.lastOrderId != null && j.latest_id > S.lastOrderId) {
        beep();
        const fresh = j.orders.filter(o => o.id > S.lastOrderId);
        if (S.view !== 'narocila') (fresh.length ? fresh : [{ id: j.latest_id }]).forEach(o => notify('ord', o));
      }
      S.lastOrderId = j.latest_id;
      // Nove rezervacije za kateri koli dan (Tatjana rezervira večinoma vnaprej).
      const rn = await api('reservations/new', S.lastResId != null ? { after_id: S.lastResId } : {});
      // Prvi zagon te različice: od tu naprej so Tatjanine rezervacije "Novo".
      try { if (!localStorage.getItem('tm_res_base')) localStorage.setItem('tm_res_base', String(rn.max_id || 0)); } catch { }
      if (S.lastResId != null) {
        markSeen(rn.reservations, true);
        if (rn.reservations.length && S.view === 'pregled' && rn.reservations.some(r => r.start_at.slice(0, 10) === S.date)) loadDay();
        if (rn.reservations.length && S.view === 'rezervacije') (S.reloadList || viewList)();
      }
      S.lastResId = rn.max_id;
    } catch { }
  };
  tick(); badgeT = setInterval(tick, 15000);
}
/* Zvok obvestil: izbira velja za to napravo (localStorage). Brskalnik dovoli zvok
   šele po prvem dotiku, zato se AudioContext ustvari ob prvem dotiku po nalaganju. */
let actx = null;
function soundOn() { try { return localStorage.getItem('tm_snd') === '1'; } catch { return false; } }
function initAudio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return; } }
  if (actx.state === 'suspended') actx.resume();
}
function setSound(on) {
  try { localStorage.setItem('tm_snd', on ? '1' : '0'); } catch { }
  if (on) { initAudio(); beep(); }
  drawSoundBtn();
}
function drawSoundBtn() {
  const on = soundOn();
  const a = $('#sndbtn'); if (a) { a.innerHTML = ic(on ? 'zvok' : 'zvokOff') + `<span>${on ? 'Zvok' : 'Tiho'}</span>`; a.classList.toggle('muted-s', !on); a.title = on ? 'Zvok obvestil je vklopljen' : 'Zvok obvestil je izklopljen'; }
  const b = $('#sndbtn2'); if (b) b.innerHTML = ic(on ? 'zvok' : 'zvokOff') + (on ? 'Zvok obvestil: vklopljen' : 'Zvok obvestil: izklopljen');
}
function beep() {
  if (!soundOn() || !actx) return;
  [0, .18].forEach(d => { const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; o.connect(g); g.connect(actx.destination); g.gain.setValueAtTime(.25, actx.currentTime + d); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + d + .15); o.start(actx.currentTime + d); o.stop(actx.currentTime + d + .16); });
}
/* "Opravljeno" pošlje gostu SMS, zato gre na strežnik šele po 6 s (dokler je mogoče
   razveljaviti). Do takrat je kartica že v stolpcu Opravljeno (S.opend). */
const ORD_DELAY = 6000;
function sendOrderStatus(id, status, keepalive = false) {
  return fetch('api.php?r=orders/status', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-TM': '1' }, body: JSON.stringify({ id, status }), credentials: 'same-origin', keepalive });
}
function flushOrders() {
  Object.entries(S.opend).forEach(([id, p]) => { clearTimeout(p.t); sendOrderStatus(+id, p.status, true).catch(() => { }); });
  S.opend = {};
}
function relTime(at, now) {
  const d = Math.round((new Date(at.replace(' ', 'T')) - now) / 60000);
  if (d > 90) return '';
  if (d > 0) return `čez ${d} min`;
  if (d === 0) return 'zdaj';
  return `zamuja ${-d} min`;
}
/* Kartica naročila: ura, ime, jedi, stanje; opomba (alergija) z opozorilom; vir in telefon
   ostaneta na kartici (PLAN-NAROCILA.md, faza B), "Prekliči" je tih gumb levo. */
const NEXT_ORD = { new: ['preparing', 'Predano kuhinji'], preparing: ['ready', 'Opravljeno'], ready: ['picked_up', 'Prevzeto'] };
function ocardHTML(o, now, past, fresh = false) {
  const open = !['picked_up', 'cancelled'].includes(o.status);
  const rel = open && !past ? relTime(o.pickup_at, now) : '';
  const late = rel.startsWith('zamuja');
  const items = o.items.map(i => `${i.qty}× ${esc(i.name)}${i.options_text ? ` <small>(${esc(i.options_text)})</small>` : ''}${i.notes ? ` <small>· ${esc(i.notes)}</small>` : ''}`).join(' · ');
  const src = [rel ? `<span class="rel ${late ? 'bad' : ''}">Prevzem ${rel}</span>` : '', esc(SRC[o.source] || o.source), o.phone ? `<a href="${telHref(o.phone)}">${esc(fmtTel(o.phone))}</a>` : ''].filter(Boolean).join(' · ');
  return `<article class="ocard ${o.status} ${late ? 'late' : ''} ${fresh ? 'fresh' : ''}" data-oid="${o.id}">
    <div class="h"><div class="otime">${timeOf(o.pickup_at)}</div><div class="grow"><div class="oname">${esc(o.name)}</div><div class="oitems">${items}</div></div><span class="st-pill ${o.status}">${ST_ORD[o.status]}</span></div>
    ${o.notes ? `<div class="tag wn">${ic('opozorilo')}${esc(o.notes)}</div>` : ''}
    <div class="osrc">${src}</div>
    ${o.status === 'ready' ? `<div class="row"><span class="ocode">#${esc(o.code)}</span><span class="grow"></span><span class="price">${eur(o.total_cents)}</span></div>` : ''}
    ${open ? `<div class="ofoot"><button class="btn ghost danger sm mut" data-st="cancelled">Prekliči</button>${NEXT_ORD[o.status] ? `<button class="btn mut" data-st="${NEXT_ORD[o.status][0]}">${NEXT_ORD[o.status][1]}</button>` : ''}</div>` : `<div class="ofoot"><span class="mu sm">${o.status === 'picked_up' ? 'Prevzeto' : 'Preklicano'}</span><span class="grow"></span><span class="price">${eur(o.total_cents)}</span></div>`}</article>`;
}
function wireOrders(root, os, reload) {
  $$('[data-st]', root).forEach(b => b.onclick = () => {
    const o = os.find(x => x.id === +b.closest('[data-oid]').dataset.oid); if (!o) return;
    setOrderStatus(o, o.status, b.dataset.st, reload);
  });
}
async function viewOrders() {
  const m = shell();
  S.odate = S.odate || today();
  m.innerHTML = `<div class="hd" id="ohead"><div class="top"><button class="ib" data-dn="-1" aria-label="Prejšnji dan">${ic('levo')}</button>
      <div class="ttl"><h1 class="h1">Naročila za prevzem</h1><div class="sm mu">${dateTitleHTML(S.odate, 'dsub')}</div></div>
      <button class="ib" data-dn="1" aria-label="Naslednji dan">${ic('desno')}</button>${S.odate !== today() ? '<button class="btn sm" data-dtoday>Danes</button>' : ''}<span class="grow"></span>
      <button class="btn primary fab mut" id="neword" aria-label="Novo naročilo">${ic('plus')}<span class="fl">Novo naročilo</span></button></div></div>
    <nav class="chips ochips" id="ochips" aria-label="Stanja naročil"></nav><div id="kb"></div>`;
  wireDateNav($('#ohead'), S.odate, d => { S.odate = d; viewOrders(); });
  $('#neword').onclick = orderModal;
  const seen = new Set(S.seenOrders || []);
  const load = async () => {
    const j = await api('orders', { date: S.odate });
    if (S.view !== 'narocila') return;
    const now = new Date(), past = S.odate < today();
    const os = j.orders.map(o => S.opend[o.id] ? { ...o, status: S.opend[o.id].status } : o);
    const fresh = os.filter(o => S.seenOrders && !seen.has(o.id)).map(o => o.id);
    os.forEach(o => seen.add(o.id)); S.seenOrders = [...seen];
    const by = k => os.filter(o => o.status === k).sort((a, b) => a.pickup_at.localeCompare(b.pickup_at));
    // Vsa stanja hkrati: na računalniku štirje stolpci, na tablici 2 × 2, na telefonu razdelki
    // z vrstico števcev na vrhu (tap skoči na razdelek).
    const COLS = [['new', 'Nova'], ['preparing', 'V pripravi'], ['ready', 'Opravljeno · čaka na prevzem'], ['picked_up', 'Prevzeto']];
    const canc = by('cancelled');
    $('#ochips').innerHTML = COLS.map(([k, l]) => `<a class="chip ${k === 'new' && by(k).length ? 'on' : ''}" href="#o-${k}" data-jump="${k}">${l.split(' · ')[0]} · ${by(k).length}</a>`).join('');
    $$('#ochips [data-jump]').forEach(a => a.onclick = e => { e.preventDefault(); $('#o-' + a.dataset.jump)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
    const card = o => ocardHTML(o, now, past, fresh.includes(o.id));
    let h = os.length ? `<div class="kanban">${COLS.map(([k, l]) => { const l2 = by(k); return `<section class="col" id="o-${k}"><div class="sec"><span class="lbl">${l}</span><span class="count">${l2.length}</span></div>${l2.map(card).join('') || '<p class="quiet">Prazno.</p>'}</section>`; }).join('')}</div>`
      : `<div class="empty"><p>${S.odate === today() ? 'Danes še ni naročil za prevzem.' : 'Ta dan ni naročil za prevzem.'}</p><button class="btn primary mut" id="neword2">Novo naročilo</button></div>`;
    if (canc.length) h += `<details class="done"><summary class="sec"><span class="lbl">Preklicano</span><span class="count">${canc.length}</span><span class="tog"></span></summary><div class="olist">${canc.map(card).join('')}</div></details>`;
    $('#kb').innerHTML = h;
    $('#neword2')?.addEventListener('click', orderModal);
    wireOrders($('#kb'), os, load);
    if (fresh.length) beep();
  };
  S.reloadOrders = load;
  await load();
  stopPolling(); pollT = setInterval(() => { if (S.view === 'narocila' && !document.hidden) load(); }, 10000);
}
async function setOrderStatus(o, prev, st, load) {
  if (S.opend[o.id]) { clearTimeout(S.opend[o.id].t); delete S.opend[o.id]; }
  const lbl = { preparing: 'predano kuhinji', ready: 'opravljeno', picked_up: 'prevzeto', cancelled: 'preklicano' }[st];
  if (st === 'ready') {
    // zakasnjen klic: SMS gostu se pošlje šele, ko razveljavitve ni več
    S.opend[o.id] = { status: st, t: setTimeout(async () => { const p = S.opend[o.id]; if (!p) return; delete S.opend[o.id]; try { await api('orders/status', { id: o.id, status: st }); } catch (e) { toast(e.message, true); } load(); }, ORD_DELAY) };
    load();
    return toast(`Naročilo ${o.name}: ${lbl}.`, false, () => { const p = S.opend[o.id]; if (p) clearTimeout(p.t); delete S.opend[o.id]; load(); });
  }
  try {
    await api('orders/status', { id: o.id, status: st }); load();
    toast(`Naročilo ${o.name}: ${lbl}.`, false, async () => { try { await api('orders/status', { id: o.id, status: prev }); toast('Razveljavljeno'); } catch (e) { toast(e.message, true); } load(); });
  } catch (e) { toast(e.message, true); }
}
async function orderModal() {
  const menu = (await api('menu')).menu;
  const items = menu.flatMap(c => c.items.filter(i => i.available && i.pickup).map(i => ({ ...i, cat: c.name })));
  const cart = [];
  const md = modal('Novo naročilo za prevzem', `
    <div class="grid2"><label>Ime<input name="name"></label><label>Telefon<input name="phone"></label></div>
    <div class="grid2"><label>Datum prevzema<input type="date" name="pdate" value="${S.odate || today()}"></label><label>Ura prevzema<input type="time" name="ptime" step="300"></label></div>
    <label>Jezik SMS<select name="olang">${langOptions('')}</select></label>
    <label>Iskanje jedi<input id="isearch" placeholder="npr. pica"></label>
    <div class="pick" id="ipick"></div>
    <h3>Košarica</h3><div id="cart" class="stack"></div>
    <label>Opombe<textarea name="notes" rows="2"></textarea></label>
    <div class="avail" id="otot">Dodaj jedi.</div>`,
    `<button class="btn" data-x2>Zapri</button><button class="btn primary" data-save>Ustvari naročilo</button>`);
  const drawPick = () => {
    const q = $('#isearch', md.el).value.toLowerCase();
    $('#ipick', md.el).innerHTML = items.filter(i => !q || i.name.toLowerCase().includes(q) || i.cat.toLowerCase().includes(q)).map(i => `<div class="pi"><div><b>${esc(i.name)}</b> <span class="muted small">${esc(i.cat)}</span></div><span class="price">${eur(i.price_cents)}</span><button class="btn sm" data-add="${i.id}">Dodaj</button></div>`).join('') || '<div class="empty">Ni zadetkov.</div>';
    $$('[data-add]', md.el).forEach(b => b.onclick = () => { const it = items.find(i => i.id === +b.dataset.add); cart.push({ it, qty: 1, opts: new Set(), notes: '' }); drawCart(); });
  };
  const lineCents = l => (l.it.price_cents + l.it.option_groups.flatMap(g => g.options).filter(o => l.opts.has(+o.id)).reduce((s, o) => s + +o.price_cents, 0)) * l.qty;
  const drawCart = () => {
    $('#cart', md.el).innerHTML = cart.map((l, idx) => `<div class="og" data-i="${idx}"><div class="row"><b style="flex:1">${esc(l.it.name)}</b>
      <div class="qty"><button data-q="-1">−</button><b>${l.qty}</b><button data-q="1">+</button></div><span class="price">${eur(lineCents(l))}</span><button class="btn sm ghost danger" data-rm>${ic('x')}</button></div>
      ${l.it.option_groups.map(g => `<div class="small"><b>${esc(g.name)}</b>${+g.required ? ' (obvezno)' : ''}${+g.max_select > 1 ? ` · največ ${g.max_select}` : ''}<div class="row">${g.options.map(o => `<label class="check"><input type="${+g.max_select === 1 ? 'radio' : 'checkbox'}" name="g${idx}_${g.id}" value="${o.id}" ${l.opts.has(+o.id) ? 'checked' : ''}> ${esc(o.name)}${+o.price_cents ? ' +' + eur(o.price_cents) : ''}</label>`).join('')}</div></div>`).join('')}
      <input placeholder="Opomba k jedi" data-n value="${esc(l.notes)}"></div>`).join('') || '<div class="muted small">Košarica je prazna.</div>';
    $$('#cart .og', md.el).forEach(el => {
      const l = cart[+el.dataset.i];
      $$('[data-q]', el).forEach(b => b.onclick = () => { l.qty = Math.max(1, l.qty + +b.dataset.q); drawCart(); });
      $('[data-rm]', el).onclick = () => { cart.splice(+el.dataset.i, 1); drawCart(); };
      $('[data-n]', el).oninput = e => l.notes = e.target.value;
      $$('input[type=radio],input[type=checkbox]', el).forEach(inp => inp.onchange = () => {
        const g = l.it.option_groups.find(g => inp.name.endsWith('_' + g.id));
        if (inp.type === 'radio') g.options.forEach(o => l.opts.delete(+o.id));
        if (inp.checked) l.opts.add(+inp.value); else l.opts.delete(+inp.value);
        drawCart();
      });
    });
    const tot = cart.reduce((s, l) => s + lineCents(l), 0);
    $('#otot', md.el).textContent = cart.length ? 'Skupaj: ' + eur(tot) : 'Dodaj jedi.';
  };
  $('#isearch', md.el).oninput = drawPick; drawPick(); drawCart();
  const d = new Date(Date.now() + (S.me.settings.pickup_prep_minutes || 20) * 60000);
  $('[name=ptime]', md.el).value = fromMin(Math.ceil((d.getHours() * 60 + d.getMinutes()) / 5) * 5);
  $('[data-x2]', md.el).onclick = md.close;
  $('[data-save]', md.el).onclick = async () => {
    const f = n => $(`[name=${n}]`, md.el).value.trim();
    if (!f('name')) return toast('Vpiši ime.', true);
    if (!cart.length) return toast('Košarica je prazna.', true);
    try {
      await api('orders/create', { name: f('name'), phone: f('phone'), notes: f('notes'), lang: f('olang'), pickup_time: f('pdate') + ' ' + f('ptime'), items: cart.map(l => ({ item_id: l.it.id, qty: l.qty, options: [...l.opts], notes: l.notes })) });
      toast('Naročilo ustvarjeno'); md.close(); S.reloadOrders && S.reloadOrders();
    } catch (e) { toast(e.message, true); }
  };
}

/* ---------------- meni ----------------
   Najpogostejše dejanje osebja: jed zmanjka, izklopi jo. Vrstica: ime, cena, stikalo;
   tap na vrstico odpre urejanje. Kategorijo uredi tap na njeno ime. */
async function viewMenu() {
  const m = shell();
  const menu = (await api('menu')).menu;
  S.menu = menu;
  m.innerHTML = `${pageHead('Meni', 'Ko jed zmanjka, jo izklopi. Tatjana je potem ne ponuja več.', `<button class="btn mut" id="addcat">${ic('plus')}Kategorija</button><button class="btn primary mut" id="additem">${ic('plus')}Jed</button>`)}<div class="menuwrap">
    ${menu.map(c => `<section class="panel mcat"><h2 class="sec">${c.id ? `<button class="catbtn" data-ecat="${c.id}" aria-label="Uredi kategorijo ${esc(c.name)}">${esc(c.name)}</button>` : `<span>${esc(c.name)}</span>`}<span class="n">${c.items.filter(i => i.available).length}/${c.items.length}</span></h2>
      ${c.items.map(i => `<div class="mitem ${i.available ? '' : 'na'}" data-edit="${i.id}" tabindex="0" role="button" aria-label="Uredi ${esc(i.name)}"><div class="mname"><b>${esc(i.name)}</b>${i.pickup ? '' : ' <span class="mtag">samo v lokalu</span>'}${i.available ? '' : ' <span class="mtag off">zmanjkalo</span>'}
          <div class="mdesc">${[esc(i.description || ''), i.allergens ? 'Alergeni: ' + esc(i.allergens) : ''].filter(Boolean).join(' · ')}</div></div>
        <span class="price">${eur(i.price_cents)}</span><button class="switch ${i.available ? 'on' : ''} mut" data-tog="${i.id}" role="switch" aria-checked="${!!i.available}" aria-label="${esc(i.name)} na voljo"></button></div>`).join('') || '<div class="quiet">V tej kategoriji ni jedi.</div>'}</section>`).join('') || '<div class="panel empty"><p>Meni je prazen.</p><p class="muted">Dodaj kategorijo, nato jedi.</p></div>'}</div>`;
  $('#addcat').onclick = () => catModal();
  $('#additem').onclick = () => itemModal({});
  $$('[data-ecat]').forEach(b => b.onclick = () => catModal(menu.find(c => c.id === +b.dataset.ecat)));
  $$('[data-tog]').forEach(b => b.onclick = async e => {
    e.stopPropagation();
    const on = !b.classList.contains('on'); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.closest('.mitem').classList.toggle('na', !on);
    try { await api('menu/toggle', { id: +b.dataset.tog }); toast(on ? 'Jed je spet na voljo' : 'Jed izklopljena'); viewMenu(); } catch (err) { toast(err.message, true); viewMenu(); }
  });
  $$('[data-edit]').forEach(el => {
    const open = () => itemModal(menu.flatMap(c => c.items).find(i => i.id === +el.dataset.edit));
    el.onclick = e => { if (!e.target.closest('[data-tog]')) open(); };
    el.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); open(); } };
  });
}
function catModal(c = {}) {
  const md = modal(c.id ? 'Kategorija' : 'Nova kategorija', `<label>Ime<input name="name" value="${esc(c.name || '')}"></label><label>Vrstni red<input type="number" name="sort" value="${c.sort ?? S.menu.length}"></label>`,
    `${c.id ? '<button class="btn ghost danger mut" data-del>Izbriši kategorijo</button>' : ''}<button class="btn primary mut grow" data-save>Shrani</button>`);
  $('[data-save]', md.el).onclick = async () => { try { await api('menu/category', { id: c.id, name: $('[name=name]', md.el).value, sort: +$('[name=sort]', md.el).value }); md.close(); viewMenu(); } catch (e) { toast(e.message, true); } };
  // Brisanja ni mogoče razveljaviti, zato ostane potrditev.
  if (c.id) $('[data-del]', md.el).onclick = async () => { if (confirm(`Izbrišem kategorijo ${c.name}? Jedi ostanejo pod "Ostalo".`)) { await api('menu/category', { id: c.id, delete: 1 }); md.close(); viewMenu(); } };
}
function itemModal(i) {
  const cats = S.menu.filter(c => c.id);
  const groups = JSON.parse(JSON.stringify(i.option_groups || []));
  const md = modal(i.id ? 'Uredi jed' : 'Nova jed', `
    <div class="grid2"><label>Ime<input name="name" value="${esc(i.name || '')}"></label><label>Kategorija<select name="category_id">${cats.map(c => `<option value="${c.id}" ${c.id === i.category_id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label></div>
    <label>Opis<textarea name="description" rows="2">${esc(i.description || '')}</textarea></label>
    <div class="grid3"><label>Cena (€)<input name="price_eur" value="${i.price_cents != null ? (i.price_cents / 100).toFixed(2).replace('.', ',') : ''}"></label><label>Priprava (min)<input type="number" name="prep_minutes" value="${i.prep_minutes ?? ''}" placeholder="privzeto"></label><label>Vrstni red<input type="number" name="sort" value="${i.sort ?? 0}"></label></div>
    <label>Alergeni<input name="allergens" value="${esc(i.allergens || '')}" placeholder="gluten, mleko, jajca"></label>
    <div class="row"><label class="check"><input type="checkbox" name="available" ${i.available !== 0 ? 'checked' : ''}> Na voljo</label><label class="check"><input type="checkbox" name="pickup" ${i.pickup !== 0 ? 'checked' : ''}> Tudi za prevzem</label></div>
    <div class="row"><h3 style="flex:1">Izbire in dodatki</h3><button class="btn sm" id="addg">+ Skupina</button></div><div id="groups" class="stack"></div>`,
    `${i.id ? '<button class="btn ghost danger mut" data-del>Izbriši jed</button>' : ''}<button class="btn primary mut grow" data-save>Shrani</button>`);
  const drawG = () => {
    $('#groups', md.el).innerHTML = groups.map((g, gi) => `<div class="og" data-g="${gi}"><div class="grid3"><input data-gf="name" placeholder="npr. Velikost" value="${esc(g.name)}"><label class="check"><input type="checkbox" data-gf="required" ${+g.required ? 'checked' : ''}> Obvezno</label><label class="check">Največ <input type="number" min="1" style="width:60px" data-gf="max_select" value="${g.max_select || 1}"></label></div>
      ${(g.options || []).map((o, oi) => `<div class="opt" data-o="${oi}"><input data-of="name" placeholder="Možnost" value="${esc(o.name)}"><input data-of="price_eur" placeholder="+ €" value="${o.price_eur ?? (o.price_cents ? (o.price_cents / 100).toFixed(2).replace('.', ',') : '')}"><button class="btn sm ghost danger" data-orm>${ic('x')}</button></div>`).join('')}
      <div class="row"><button class="btn sm" data-oadd>+ Možnost</button><button class="btn sm ghost danger" data-grm>Odstrani skupino</button></div></div>`).join('') || '<div class="muted small">Npr. velikost pice, pečenost, dodatki z doplačilom.</div>';
    $$('[data-g]', md.el).forEach(el => {
      const g = groups[+el.dataset.g];
      $$('[data-gf]', el).forEach(inp => inp.oninput = () => g[inp.dataset.gf] = inp.type === 'checkbox' ? (inp.checked ? 1 : 0) : inp.value);
      $$('[data-o]', el).forEach(oel => { const o = g.options[+oel.dataset.o]; $$('[data-of]', oel).forEach(inp => inp.oninput = () => o[inp.dataset.of] = inp.value); $('[data-orm]', oel).onclick = () => { g.options.splice(+oel.dataset.o, 1); drawG(); }; });
      $('[data-oadd]', el).onclick = () => { (g.options = g.options || []).push({ name: '', price_eur: '' }); drawG(); };
      $('[data-grm]', el).onclick = () => { groups.splice(+el.dataset.g, 1); drawG(); };
    });
  };
  $('#addg', md.el).onclick = () => { groups.push({ name: '', required: 0, max_select: 1, options: [{ name: '', price_eur: '' }] }); drawG(); };
  drawG();
  if (i.id) $('[data-del]', md.el).onclick = async () => { if (confirm('Izbrišem jed?')) { await api('menu/item', { id: i.id, delete: 1 }); md.close(); viewMenu(); } };
  $('[data-save]', md.el).onclick = async () => {
    const f = n => $(`[name=${n}]`, md.el);
    const og = groups.map(g => ({ ...g, options: (g.options || []).map(o => ({ name: o.name, price_eur: o.price_eur ?? (o.price_cents ? o.price_cents / 100 : 0) })) }));
    try {
      await api('menu/item', { id: i.id, name: f('name').value, category_id: +f('category_id').value || null, description: f('description').value, price_eur: f('price_eur').value, prep_minutes: f('prep_minutes').value, sort: +f('sort').value, allergens: f('allergens').value, available: f('available').checked ? 1 : 0, pickup: f('pickup').checked ? 1 : 0, option_groups: og });
      md.close(); viewMenu(); toast('Shranjeno');
    } catch (e) { toast(e.message, true); }
  };
}

/* ---------------- nastavitve ---------------- */
async function viewSettings() {
  const m = shell();
  const j = await api('settings');
  const st = j.settings, hours = j.hours, sp = j.special_days;
  const apiBase = location.href.replace(/[#?].*$/, '').replace(/index\.php$/, '').replace(/\/?$/, '/') + 'api.php?r=ai/';
  const appCard = namestitevHTML();
  const hourRows = kind => [1, 2, 3, 4, 5, 6, 7].map(d => {
    const hs = hours.filter(h => h.kind === kind && +h.weekday === d);
    return `<tr data-kind="${kind}" data-day="${d}"><td><b>${DAYS[d]}</b></td><td class="ints">${hs.map(h => intHTML(kind, h)).join('') || '<span class="muted small closed">Zaprto</span>'}</td><td><button class="btn sm" data-addint>+ Interval</button></td></tr>`;
  }).join('');
  m.innerHTML = `${pageHead('Nastavitve')}
  <div class="savebar" id="savebar" hidden><span>Neshranjene spremembe</span><button class="btn primary mut" id="ssave">Shrani</button></div>
  <div class="stack settings">
    ${appCard}
    <div class="card pad stack"><h3>Restavracija</h3><div class="grid3"><label>Ime<input id="r_name" value="${esc(j.restaurant.name)}"></label><label>Telefon<input id="r_phone" value="${esc(j.restaurant.phone || '')}"></label><label>Naslov<input id="r_address" value="${esc(j.restaurant.address || '')}"></label></div></div>
    <div class="stack">
      <div class="card pad stack"><h3>Delovni čas za goste</h3><p class="muted small">Zadnja rezervacija: najkasnejša ura, ko Tatjana še sprejme rezervacijo.</p><table class="simple">${hourRows('dine')}</table></div>
      <div class="card pad stack"><h3>Ure prevzema</h3><p class="muted small">Kdaj je mogoče prevzeti naročeno hrano.</p><table class="simple">${hourRows('pickup')}</table></div>
    </div>
    <div class="card pad stack"><h3>Pravila rezervacij</h3>
      <div class="grid4"><label>Korak termina (min)<input type="number" data-s="slot_minutes" value="${st.slot_minutes}"></label><label>Čas za pospravljanje (min)<input type="number" data-s="buffer_minutes" value="${st.buffer_minutes}"></label><label>Največ prihodov na termin (0 = brez)<input type="number" data-s="max_covers_per_slot" value="${st.max_covers_per_slot}"></label><label>Največja skupina za Tatjano<input type="number" data-s="max_party_online" value="${st.max_party_online}"></label>
      <label>Najmanj vnaprej (min)<input type="number" data-s="min_notice_minutes" value="${st.min_notice_minutes}"></label><label>Največ dni vnaprej<input type="number" data-s="days_ahead" value="${st.days_ahead}"></label><label style="grid-column:span 2">Cone (ločene z vejico)<input id="zones" value="${esc(st.zones.join(', '))}"></label></div>
      <h3>Povprečen čas obiska</h3><table class="simple" id="durs"><tr><th>Do oseb</th><th>Minut</th><th></th></tr>${st.durations.map(d => durRow(d)).join('')}</table><div><button class="btn sm" id="adddur">+ Pravilo</button></div></div>
    <div class="card pad stack"><h3>Prevzem hrane</h3><div class="grid4"><label class="check"><input type="checkbox" data-s="pickup_enabled" ${st.pickup_enabled ? 'checked' : ''}> Sprejemamo naročila za prevzem</label><label>Privzeti čas priprave (min)<input type="number" data-s="pickup_prep_minutes" value="${st.pickup_prep_minutes}"></label><label>Termin kuhinje (min)<input type="number" data-s="pickup_slot_minutes" value="${st.pickup_slot_minutes}"></label><label>Največ naročil na termin<input type="number" data-s="max_orders_per_slot" value="${st.max_orders_per_slot}"></label></div></div>
    <div class="card pad stack"><h3>Zaprti in posebni dnevi</h3><table class="simple" id="spd"><tr><th>Datum</th><th>Zaprto</th><th>Opomba</th><th></th></tr>${sp.map(spRow).join('')}</table><div><button class="btn sm" id="addsp">+ Dan</button></div></div>
    <div class="card pad stack" id="smscard"><h3>SMS gostom</h3>
      <p class="muted small">Potrditev rezervacije, potrditev naročila, naročilo pripravljeno in opomnik dan prej. Sporočila so brez šumnikov (en SMS namesto dveh). Ponudnik: <b id="smsprov">…</b></p>
      <label class="check"><input type="checkbox" data-s="sms_enabled" ${st.sms_enabled ? 'checked' : ''}> Pošiljaj SMS gostom</label>
      <label class="check"><input type="checkbox" data-s="sms_reminders" ${st.sms_reminders ? 'checked' : ''}> Opomnik dan pred rezervacijo</label>
      <div class="grid2"><label>Ime pošiljatelja<input data-s="sms_sender" id="smssender" maxlength="11" value="${esc(st.sms_sender || '')}" placeholder="npr. PriTatjani" autocomplete="off"><span class="hint">2 do 11 črk ali številk brez presledkov, točno kot je odobreno pri DIDWW.</span></label></div>
      <div class="frow"><label class="grow">Testni SMS na številko<input id="smstel" type="tel" inputmode="tel" placeholder="041 123 456" autocomplete="off"></label><button class="btn mut" id="smstest">Pošlji test</button></div>
      <div id="smslog"></div></div>
    <div class="card pad stack"><h3>Tatjana</h3>
      <label>Pozdrav na začetku klica<input data-s="ai_greeting" value="${esc(st.ai_greeting)}"></label>
      <details class="moreopt"><summary>Povezava s Tatjano <span class="muted">naslov API in ključ, za tehnika</span></summary><div class="stack">
      <div><div class="small muted">Naslov API</div><code class="key">${esc(apiBase)}</code></div>
      <div><div class="small muted">API ključ (glava X-Api-Key)</div><code class="key" id="akey">${esc(j.restaurant.api_key)}</code></div>
      <div class="row"><button class="btn sm" id="copyk">Kopiraj ključ</button><button class="btn sm ghost danger mut" id="newk">Ustvari nov ključ</button></div></div></details></div>
  </div>`;
  wireNamestitev();
  // Gumb Shrani se pokaže, ko je kaj spremenjeno (Uporabniki se shranjujejo sami).
  const dirty = e => { if (!e.target.closest('#users-card, #appcard, .moreopt summary, #smstel')) $('#savebar').hidden = false; };
  // SMS: ponudnik, zadnja sporočila, testni SMS
  const smsLog = async () => {
    try {
      const j = await api('sms/log');
      $('#smsprov').textContent = j.provider;
      $('#smslog').innerHTML = j.sms.length ? `<div class="lbl">Zadnja sporočila</div>${j.sms.slice(0, 8).map(smsRowHTML).join('')}` : '<p class="hint">Še ni poslanih sporočil.</p>';
    } catch (e) { $('#smsprov').textContent = '?'; }
  };
  smsLog();
  $('#smstest').onclick = async () => {
    const btn = $('#smstest'); btn.disabled = true;
    try { const j = await api('sms/test', { phone: $('#smstel').value }); toast(`Testni SMS: ${SMS_ST[j.sms.status] || j.sms.status}${j.sms.error ? ' · ' + j.sms.error : ''}`, j.sms.status === 'failed'); smsLog(); }
    catch (e) { toast(e.message, true); }
    btn.disabled = false;
  };
  m.addEventListener('input', dirty); m.addEventListener('click', e => { if (e.target.closest('[data-addint],[data-rmint],[data-rmrow],#adddur,#addsp')) dirty(e); });
  const wire = () => {
    $$('[data-addint]').forEach(b => b.onclick = () => { const tr = b.closest('tr'); $('.closed', tr)?.remove(); $('.ints', tr).insertAdjacentHTML('beforeend', intHTML(tr.dataset.kind, { open_time: '12:00', close_time: '22:00', last_booking: tr.dataset.kind === 'dine' ? '20:30' : '' })); wire(); });
    $$('[data-rmint]').forEach(b => b.onclick = () => { b.closest('.int').remove(); });
    $$('[data-rmrow]').forEach(b => b.onclick = () => b.closest('tr').remove());
  };
  $('#adddur').onclick = () => { $('#durs').insertAdjacentHTML('beforeend', durRow({ max_party: 8, minutes: 120 })); wire(); };
  $('#addsp').onclick = () => { $('#spd').insertAdjacentHTML('beforeend', spRow({ day: today(), closed: 1, note: '' })); wire(); };
  $('#copyk').onclick = () => { navigator.clipboard.writeText($('#akey').textContent); toast('Ključ kopiran'); };
  $('#newk').onclick = async () => { if (!confirm('Star ključ bo prenehal delovati. Tatjano boš moral posodobiti. Nadaljujem?')) return; const r = await api('settings/new_key'); $('#akey').textContent = r.api_key; toast('Nov ključ ustvarjen'); };
  wire();
  $('#ssave').onclick = async () => {
    const settings = {};
    $$('[data-s]').forEach(i => settings[i.dataset.s] = i.type === 'checkbox' ? i.checked : i.type === 'number' ? +i.value : i.value);
    settings.zones = $('#zones').value.split(',').map(s => s.trim()).filter(Boolean);
    settings.sms_sender = settings.sms_sender.trim();
    if (settings.sms_sender && !/^(?=.*[A-Za-z])[A-Za-z0-9]{2,11}$/.test(settings.sms_sender) && !/^\+?\d{8,15}$/.test(settings.sms_sender)) { $('#smssender').focus(); return toast('Ime pošiljatelja: 2 do 11 črk ali številk, brez presledkov in šumnikov.', true); }
    settings.durations = $$('#durs tr[data-dur]').map(tr => ({ max_party: +$('[data-k=max_party]', tr).value, minutes: +$('[data-k=minutes]', tr).value })).filter(d => d.max_party > 0 && d.minutes > 0);
    if (!settings.durations.length) return toast('Dodaj vsaj eno pravilo za čas obiska.', true);
    const hrs = $$('.int').map(el => ({ kind: el.dataset.kind, weekday: +el.closest('tr').dataset.day, open_time: $('[data-k=open]', el).value, close_time: $('[data-k=close]', el).value, last_booking: $('[data-k=last]', el)?.value || null }));
    const special = $$('#spd tr[data-sp]').map(tr => ({ day: $('[data-k=day]', tr).value, closed: $('[data-k=closed]', tr).checked ? 1 : 0, note: $('[data-k=note]', tr).value }));
    try {
      await api('settings/save', { restaurant: { name: $('#r_name').value, phone: $('#r_phone').value, address: $('#r_address').value }, settings, hours: hrs, special_days: special });
      S.me = await api('auth/me'); toast('Nastavitve shranjene'); $('#savebar').hidden = true;
    } catch (e) { toast(e.message, true); }
  };
}
function intHTML(kind, h) {
  return `<div class="int row" data-kind="${kind}" style="margin:3px 0"><input type="time" data-k="open" value="${h.open_time}" style="width:110px"> do <input type="time" data-k="close" value="${h.close_time}" style="width:110px">${kind === 'dine' ? ` <span class="small muted">zadnja</span> <input type="time" data-k="last" value="${h.last_booking || ''}" style="width:110px">` : ''}<button class="btn sm ghost danger" data-rmint>${ic('x')}</button></div>`;
}
function durRow(d) { return `<tr data-dur><td><input type="number" data-k="max_party" value="${d.max_party}" style="width:90px"></td><td><input type="number" data-k="minutes" step="15" value="${d.minutes}" style="width:90px"></td><td><button class="btn sm ghost danger" data-rmrow>${ic('x')}</button></td></tr>`; }
/* ---------------- namestitev kot aplikacija (PWA) ---------------- */
let namestitev = null; // dogodek brskalnika (Android, Chrome, Edge) za gumb Namesti
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); namestitev = e; if ($('#appcard')) $('#appcard').outerHTML = namestitevHTML(), wireNamestitev(); });
window.addEventListener('appinstalled', () => { namestitev = null; toast('Aplikacija je nameščena'); });
const jeNamescena = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const jeIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function namestitevHTML() {
  let h;
  // Nameščena aplikacija kartice ne potrebuje.
  if (jeNamescena()) return '<div id="appcard" hidden></div>';
  if (namestitev) h = '<p class="muted small">Namesti Tatjana Miza na to napravo: odpira se kot aplikacija, z ikono na začetnem zaslonu.</p><div><button class="btn primary" id="appinst">Namesti aplikacijo</button></div>';
  else if (jeIOS()) h = '<p class="muted small">Na iPhonu ali iPadu odpri to stran v <b>Safariju</b>, tapni <b>Deli</b> (kvadrat s puščico) in izberi <b>Dodaj na začetni zaslon</b>.</p>';
  else h = '<p class="muted small">V meniju brskalnika izberi <b>Namesti aplikacijo</b> ali <b>Dodaj na začetni zaslon</b>. Na Androidu deluje v Chromu.</p>';
  return `<div class="card pad stack" id="appcard"><h3>Aplikacija na tablici ali telefonu</h3>${h}</div>`;
}
function wireNamestitev() {
  const b = $('#appinst'); if (!b) return;
  b.onclick = async () => { const p = namestitev; namestitev = null; await p.prompt(); try { await p.userChoice; } catch { } if ($('#appcard')) $('#appcard').outerHTML = namestitevHTML(); };
}
/* Lupina aplikacije za odpiranje brez omrežja (sw.js). Brskalnik zahteva HTTPS ali localhost. */
if ('serviceWorker' in navigator && (location.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(location.hostname))) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
window.addEventListener('offline', () => { if (!S.offlineAt) setOffline(true); });
window.addEventListener('online', () => { if (S.me) route(); else boot(); });

function spRow(d) { return `<tr data-sp><td><input type="date" data-k="day" value="${d.day}"></td><td><input type="checkbox" data-k="closed" ${+d.closed ? 'checked' : ''}></td><td><input data-k="note" value="${esc(d.note || '')}" placeholder="npr. božič"></td><td><button class="btn sm ghost danger" data-rmrow>${ic('x')}</button></td></tr>`; }

boot();

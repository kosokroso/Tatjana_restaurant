'use strict';
/* Tatjana Miza · admin aplikacija (brez ogrodij) */

const S = { me: null, view: 'pregled', date: today(), minute: null, day: null, sel: null, selTable: null, tab: 'list', pv: 'plan', doneOpen: false, tlDays: 1, tl: null, tlFresh: true, dq: '', notes: { res: [], ord: [] }, opend: {} };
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
    rows.push(`<div class="nrow" data-k="res"><span>${esc(txt)}</span><button class="btn sm" data-open>${res.length === 1 ? 'Odpri' : 'Pokaži'}</button><button class="ib ghost" data-close aria-label="Zapri obvestilo">${ic('x')}</button></div>`);
  }
  if (ord.length && S.view !== 'narocila') {
    const o = ord[0];
    const txt = ord.length === 1 ? `Novo naročilo za prevzem${o.pickup_at ? ': ' + timeOf(o.pickup_at) + ', ' + o.name : ''}` : `${ord.length} nova naročila za prevzem`;
    rows.push(`<div class="nrow" data-k="ord"><span>${esc(txt)}</span><button class="btn sm" data-open>Odpri</button><button class="ib ghost" data-close aria-label="Zapri obvestilo">${ic('x')}</button></div>`);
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
  pregled: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  rezervacije: '<path d="M8 6h13M8 12h13M8 18h13"/><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  narocila: '<path d="M6 8h12l1 12H5z"/><path d="M9 8a3 3 0 0 1 6 0"/>',
  tloris: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><circle cx="17.5" cy="6.5" r="3.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  meni: '<path d="M7 3v7M4 3v4a3 3 0 0 0 6 0V3M7 10v11"/><path d="M17 21V3c-2.6 1.1-4 4-4 8h4"/>',
  nastavitve: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  vec: '<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>',
  odjava: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
  levo: '<path d="M15 6l-6 6 6 6"/>', desno: '<path d="M9 6l6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  isci: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
  dol: '<path d="M6 9l6 6 6-6"/>',
  opomba: '<path d="M5 4h10l4 4v12H5z"/><path d="M9 13h6M9 17h4"/>',
  telefon: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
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
  bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="mh"><h2>${esc(title)}</h2><button class="ib ghost" data-x aria-label="Zapri">${ic('x')}</button></div><div class="mb">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ''}</div>`;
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
  $('#app').innerHTML = `<div class="auth-wrap"><form class="auth" id="lf">
    <div class="logo">${LOGO}</div>
    <h1>Tatjana Miza</h1><p class="muted">Rezervacije in naročila za prevzem</p>
    <div id="lerr"></div>
    <label>E-naslov<input name="email" type="email" required autofocus autocomplete="username"></label>
    <label>Geslo<input name="password" type="password" required autocomplete="current-password"></label>
    <button class="btn primary">Prijava</button></form></div>`;
  $('#lf').onsubmit = async e => {
    e.preventDefault();
    try { await api('auth/login', Object.fromEntries(new FormData(e.target))); try { localStorage.removeItem('tm_odjava'); } catch { } boot(); }
    catch (err) { $('#lerr').innerHTML = `<div class="alert">${esc(err.message)}</div>`; }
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
    $('#app').innerHTML = `<div class="shell"><nav class="rail" aria-label="Glavna navigacija"><div class="brand" title="${esc(S.me.restaurant.name)}">${LOGO}</div>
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
    window.addEventListener('resize', debounce(() => { if (S.view === 'pregled' && S.day && $('#plan')) drawPlan(); }, 150));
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
    // Zamuda mora biti vidna tudi na tlorisu, ne samo v seznamu.
    const late = S.day.date === today() ? lateMin(cur, nowMin()) : 0;
    return { cls: cur.status === 'seated' ? 'seated' : 'res' + (late > 10 ? ' late' : ''), sub: late > 10 ? `zamuja ${late} min` : `${esc(cur.name.split(' ')[0])} · ${cur.party_size}`, res: cur };
  }
  // Vsaka miza pove svojo naslednjo rezervacijo dneva; v uri pred njo je "kmalu",
  // da je natakar ne odda gostu brez rezervacije.
  const ahead = rs.filter(r => minOf(r.start_at, S.day.date) > minute).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const next = ahead[0];
  if (!next) return { cls: '', sub: '' };
  const inMin = minOf(next.start_at, S.day.date) - minute;
  return { cls: inMin <= 60 ? 'soon' : 'later', sub: `${timeOf(next.start_at)} ${esc(next.name.split(' ')[0])} · ${next.party_size}`, next };
}
function tableHTML(t, extra = '', sub = '') {
  return `<div class="tbl ${t.shape === 'round' ? 'round' : ''} ${+t.reservable ? '' : 'off'} ${extra}" data-tid="${t.id ?? t._k}"
    style="left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px"><b>${esc(t.name)}</b><span class="sub">${sub || (t.min_seats + ' do ' + t.max_seats + ' oseb')}</span><span class="rz"></span></div>`;
}
const wide = () => matchMedia('(min-width:1000px)').matches;

/* Glava z datumom: puščici, tap na datum odpre koledar, "Danes" samo, ko ni danes. */
function shortLabel(s) { const d = new Date(s + 'T12:00:00'); return DAYS[d.getDay() || 7].slice(0, 3) + ', ' + d.getDate() + '. ' + (d.getMonth() + 1) + '.'; }
function dateNavHTML(date) {
  return `<div class="dnav"><button class="ib" data-dn="-1" aria-label="Prejšnji dan">${ic('levo')}</button>
    <span class="dpwrap"><button class="dtitle" data-dpick aria-label="Izberi datum, zdaj ${esc(dateLabel(date))}"><span class="dl-long">${dateLabel(date)}</span><span class="dl-short">${shortLabel(date)}</span></button><input type="date" class="dpick" value="${date}" tabindex="-1" aria-hidden="true"></span>
    <button class="ib" data-dn="1" aria-label="Naslednji dan">${ic('desno')}</button>
    ${date !== today() ? '<button class="btn sm" data-dtoday>Danes</button>' : ''}</div>`;
}
function wireDateNav(root, date, set) {
  $$('[data-dn]', root).forEach(b => b.onclick = () => set(addDays(date, +b.dataset.dn)));
  const inp = $('.dpick', root);
  inp.onchange = () => { if (inp.value) set(inp.value); };
  $('[data-dpick]', root).onclick = () => { try { inp.showPicker(); } catch { inp.focus(); inp.click(); } };
  const t = $('[data-dtoday]', root); if (t) t.onclick = () => set(today());
}

/* ---------------- pregled dneva ---------------- */
async function viewDay() {
  const m = shell(), isT = S.date === today();
  if (S.tab !== 'plan') S.tab = 'list';
  m.innerHTML = `<div class="phead dayhead" id="dhead">${dateNavHTML(S.date)}<div class="statline" id="stat"></div><span class="grow"></span>
      <button class="ib" id="dsearch" aria-label="Išči rezervacijo" aria-expanded="false">${ic('isci')}</button>
      ${isT ? '<button class="btn mut" id="walkin">Posadi<span class="lg"> goste</span></button>' : ''}
      <button class="btn primary fab mut" id="newres" aria-label="Nova rezervacija">${ic('plus')}<span class="lbl">Nova rezervacija</span></button></div>
    <div class="dsearch" id="dsbox" hidden><input id="dq" type="search" placeholder="Ime, telefon ali koda" autocomplete="off" enterkeyhint="search"><button class="btn" id="dqx">Zapri</button></div>
    <div class="alert" id="stale" hidden></div>
    <div class="seg" id="dtabs" role="tablist"><button data-tab="list">Seznam</button><button data-tab="plan">Mize</button></div>
    <div class="day" data-tab="${S.tab}" data-pv="${S.pv}">
      <section class="panel list pane pane-list" id="rlist" aria-label="Rezervacije dneva"></section>
      <section class="panel pane pane-plan mize" aria-label="Mize">
        <div class="pvbar"><span class="rseg" id="pvseg"><button data-pv="plan">Tloris</button><button data-pv="time">Časovnica</button></span>
          <span class="grow"></span><span class="rseg pv-time-only" id="tlseg"><button data-r="1">Dan</button><button data-r="3">3 dni</button><button data-r="7">Teden</button></span>
          <button class="btn sm pv-time-only" id="tlnow">Zdaj</button></div>
        <div class="pv-plan"><div class="plan-wrap"><div id="plan"></div></div>
          <div class="slider"><input type="range" id="tslider" step="15" aria-label="Čas na tlorisu"><b id="tlabel"></b>${isT ? '<button class="btn sm" id="tnow" hidden>Zdaj</button>' : ''}</div>
          <div class="legend"><span><i></i>Prosto</span><span><i class="s-res"></i>Rezervirano</span><span><i class="s-seated"></i>Za mizo</span><span><i class="s-late"></i>Zamuja</span></div></div>
        <div class="pv-time tl"><div class="tlrange muted small" id="tlrange"></div><div class="tlscroll" id="tlscroll"></div></div>
      </section></div>`;
  wireDateNav($('#dhead'), S.date, d => { S.date = d; S.minute = null; S.sel = null; viewDay(); });
  $('#newres').onclick = () => resModal({ date: S.date, time: isT ? fromMin(Math.ceil((nowMin() + 15) / 15) * 15) : '19:00' });
  if ($('#walkin')) $('#walkin').onclick = () => walkinModal();
  const sb = $('#dsbox'), sq = $('#dq');
  const openSearch = on => { sb.hidden = !on; $('#dsearch').setAttribute('aria-expanded', on); if (on) { S.tab = 'list'; syncTabs(); sq.focus(); } else { S.dq = ''; sq.value = ''; drawList(); } };
  $('#dsearch').onclick = () => openSearch(sb.hidden);
  $('#dqx').onclick = () => openSearch(false);
  sq.oninput = () => { S.dq = sq.value.trim(); drawList(); };
  sq.onkeydown = e => { if (e.key === 'Escape') openSearch(false); };
  if (S.dq) { sb.hidden = false; sq.value = S.dq; }
  $$('#dtabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; syncTabs(); if (S.tab === 'plan' && S.day) { drawPlan(); if (S.pv === 'time') drawTimeline(); } });
  $$('#pvseg button').forEach(b => b.onclick = () => { S.pv = b.dataset.pv; try { localStorage.setItem('tm_pv', S.pv); } catch { } syncTabs(); if (S.pv === 'time') { S.tlFresh = true; drawTimeline(); } else drawPlan(); });
  $$('#tlseg button').forEach(b => b.onclick = () => { S.tlDays = +b.dataset.r; S.tlFresh = true; try { localStorage.setItem('tm_tl', S.tlDays); } catch { } loadTimeline(); });
  $('#tlnow').onclick = () => { const sc = $('#tlscroll'); if (sc && S.tlNowX != null) sc.scrollTo({ left: Math.max(0, S.tlNowX - sc.clientWidth * .3), behavior: 'smooth' }); };
  S.tlFresh = true;
  syncTabs();
  // Tloris in časovnica se prilagodita širini, ko se spremeni (vrtenje tablice, zavihek).
  if (window.ResizeObserver) {
    let lastW = 0;
    new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w && w !== lastW) { lastW = w; if (S.day && S.view === 'pregled') drawPlan(); } }).observe($('#plan'));
    let lastT = 0;
    new ResizeObserver(es => { const w = Math.round(es[0].contentRect.width); if (w && w !== lastT) { lastT = w; if (S.tl && S.view === 'pregled') drawTimeline(); } }).observe($('#tlscroll'));
  }
  await loadDay();
  if (S.openRes) { const r = S.day.reservations.find(x => x.id === S.openRes); S.openRes = null; if (r) resDetail(r); }
}
function syncTabs() {
  const d = $('.day'); if (!d) return;
  d.setAttribute('data-tab', S.tab); d.setAttribute('data-pv', S.pv);
  $$('#dtabs button').forEach(b => { b.classList.toggle('on', b.dataset.tab === S.tab); b.setAttribute('aria-selected', b.dataset.tab === S.tab); });
  $$('#pvseg button').forEach(b => b.classList.toggle('on', b.dataset.pv === S.pv));
}
/* Gost brez rezervacije: število oseb, miza (najboljša prosta je izbrana takoj), začetek je zdaj,
   status takoj "Za mizo". Zasedene mize se ne prikažejo, ker jih ni mogoče izbrati. */
function walkinModal(pre = null) {
  if (!S.day || S.day.date !== today()) return toast('Goste brez rezervacije posadiš samo za danes.', true);
  const nm = nowMin();
  let party = 2, pick = pre, auto = !pre;
  const md = modal('Posadi goste', `
    <div><div class="flbl">Število oseb</div><div class="pgrid" id="wparty">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<button type="button" data-p="${n}">${n}</button>`).join('')}<input type="number" min="1" inputmode="numeric" id="wmore" placeholder="več" aria-label="Več kot 8 oseb"></div></div>
    <div><div class="flbl">Miza</div><div class="wgrid" id="wgrid"></div><p class="small muted" id="whid"></p></div>
    <div class="avail" id="wavail" hidden></div>
    <label>Ime (neobvezno)<input name="name" autocomplete="off"></label>`,
    `<button class="btn primary mut grow" data-save disabled>Posadi</button>`);
  const draw = () => {
    const info = S.day.tables.map(t => { const st = tableState(t, nm); return { t, st, busy: ['res', 'seated'].includes(st.cls.split(' ')[0]), fits: party <= +t.max_seats }; });
    const free = info.filter(i => !i.busy);
    const best = free.filter(i => i.fits && i.st.cls !== 'soon').sort((a, b) => a.t.max_seats - b.t.max_seats)[0]
      || free.filter(i => i.fits).sort((a, b) => a.t.max_seats - b.t.max_seats)[0];
    if (auto) pick = best ? best.t.id : null;
    free.sort((a, b) => (!a.fits - !b.fits) || (a.st.cls === 'soon') - (b.st.cls === 'soon') || String(a.t.name).localeCompare(String(b.t.name), 'sl', { numeric: true }));
    $('#wgrid', md.el).innerHTML = free.map(({ t, st, fits }) => `<button type="button" class="chip ${+pick === +t.id ? 'sel' : ''} ${st.cls === 'soon' ? 'soon' : ''} ${fits ? '' : 'small-t'}" data-t="${t.id}" aria-pressed="${+pick === +t.id}"><b>${esc(t.name)}</b><span class="sub">${st.next ? 'prosta do ' + timeOf(st.next.start_at) : 'prosta'}</span><i>${best && best.t === t ? 'predlog · ' : ''}${t.min_seats}–${t.max_seats} os.${fits ? '' : ' · premajhna'}</i></button>`).join('') || '<p class="muted">Zdaj ni proste mize.</p>';
    const busyN = info.length - free.length;
    $('#whid', md.el).textContent = busyN ? `${busyN} zasedenih miz ni prikazanih.` : '';
    $$('#wparty [data-p]', md.el).forEach(b => b.classList.toggle('on', +b.dataset.p === party && !$('#wmore', md.el).value));
    $$('#wgrid [data-t]', md.el).forEach(b => b.onclick = () => { pick = +b.dataset.t; auto = false; draw(); });
    const it = info.find(i => +i.t.id === +pick), box = $('#wavail', md.el), btn = $('[data-save]', md.el);
    box.hidden = true;
    if (it && !it.fits) { box.hidden = false; box.className = 'avail no'; box.textContent = `Miza ${it.t.name} ima največ ${it.t.max_seats} mest, gostov je ${party}.`; }
    else if (it && it.st.next) { box.hidden = false; box.className = 'avail'; box.textContent = `Rezervacija ob ${timeOf(it.st.next.start_at)} (${it.st.next.name}): gostje morajo oditi do takrat.`; }
    btn.disabled = !it; btn.textContent = it ? `Posadi za mizo ${it.t.name}` : 'Izberi mizo';
  };
  $$('#wparty [data-p]', md.el).forEach(b => b.onclick = () => { party = +b.dataset.p; $('#wmore', md.el).value = ''; draw(); });
  $('#wmore', md.el).oninput = e => { if (+e.target.value > 0) { party = +e.target.value; draw(); } };
  draw();
  $('[data-save]', md.el).onclick = async () => {
    if (!pick) return;
    const btn = $('[data-save]', md.el); btn.disabled = true;
    try {
      const r = await api('reservations/create', { date: today(), time: fromMin(nowMin()), party_size: party, name: $('[name=name]', md.el).value.trim() || 'Gost brez rezervacije', notes: 'Brez rezervacije', table_ids: [pick] });
      await api('reservations/status', { id: r.reservation.id, status: 'seated' });
      const t = S.day.tables.find(x => +x.id === +pick);
      md.close();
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
  drawPlan(); drawList(); loadTimeline();
}
function drawPlan() {
  if (!$('#plan') || !S.day) return;
  const tables = S.day.tables, [w, h] = planSize(tables);
  $('#tlabel').textContent = fromMin(S.minute);
  const highlight = S.sel ? S.day.reservations.find(r => r.id === S.sel)?.tables.map(t => +t.id) || [] : [];
  // Tloris se prilagodi širini (najmanj 50 %), da ni vodoravnega drsenja.
  const avail = $('#plan').clientWidth, s = avail > 0 ? Math.max(.5, Math.min(1, avail / w)) : 1;
  const grid = [...tables].sort((a, b) => String(a.name).localeCompare(String(b.name), 'sl', { numeric: true }));
  $('#plan').innerHTML = `<div class="plan-fit" style="width:${Math.round(w * s)}px;height:${Math.round(h * s)}px"><div class="plan" style="width:${w}px;height:${h}px;transform:scale(${s})">${tables.map(t => {
    const st = tableState(t, S.minute);
    return tableHTML(t, st.cls + (highlight.includes(+t.id) ? ' sel' : ''), st.sub);
  }).join('')}</div></div>
    <div class="tgrid">${grid.map(t => {
      const st = tableState(t, S.minute), off = !+t.reservable;
      return `<button class="chip ${off ? 'off' : st.cls} ${highlight.includes(+t.id) ? 'sel' : ''}" data-tid="${t.id}"><b>${esc(t.name)}</b><span class="sub">${off ? 'ni za rezervacije' : st.sub || 'prosta'}</span><i>${t.min_seats}–${t.max_seats} os.</i></button>`;
    }).join('')}</div>`;
  $$('#plan [data-tid]').forEach(el => el.onclick = () => tableTap(el.dataset.tid));
}
/* Tap na mizo: kaj je na njej ob izbranem času in kaj pride naslednje.
   Prosta miza ponudi "Posadi goste tu" (danes) in novo rezervacijo zanjo. */
function tableTap(tid) {
  const t = S.day.tables.find(x => +x.id === +tid); if (!t) return;
  const isT = S.date === today(), nm = isT ? nowMin() : null, st = tableState(t, S.minute);
  const rs = S.day.reservations.filter(r => ['confirmed', 'seated'].includes(r.status) && r.tables.some(x => +x.id === +t.id)).sort((a, b) => a.start_at.localeCompare(b.start_at));
  const cur = st.res, ahead = rs.filter(r => r !== cur && minOf(r.start_at, S.date) > S.minute);
  const atNow = isT && Math.abs(S.minute - nm) <= 15;
  const head = cur ? '' : `<p class="tstate"><b>Prosta</b> ${ahead.length ? `do ${timeOf(ahead[0].start_at)}` : 'do konca dneva'}${atNow ? '' : ` <span class="muted">(ob ${fromMin(S.minute)})</span>`}</p>`;
  const body = `${t.features ? `<p class="muted small">${esc(t.features)}</p>` : ''}${head}
    ${cur ? `<div class="flbl">${cur.status === 'seated' ? 'Za mizo' : 'Rezervacija'}</div><div class="rl-box" data-l="cur">${resRow(cur, { nm, act: isT })}</div>` : ''}
    ${ahead.length ? `<div class="flbl">Kasneje</div><div class="rl-box" data-l="next">${ahead.slice(0, 4).map(r => resRow(r, { nm, act: false })).join('')}</div>` : ''}`;
  const foot = `${!cur && isT && atNow && +t.reservable ? '<button class="btn primary mut" data-walk>Posadi goste tu</button>' : ''}<button class="btn mut" data-new>Nova rezervacija za to mizo</button>`;
  const md = modal(`Miza ${t.name} · ${t.min_seats}–${t.max_seats} oseb`, body, foot, 'sheet');
  wireRows(md.el, rs, () => md.close());
  const w = $('[data-walk]', md.el); if (w) w.onclick = () => walkinModal(+t.id);
  $('[data-new]', md.el).onclick = () => resModal({ date: S.date, time: fromMin(Math.max(S.minute, isT ? Math.ceil(nm / 15) * 15 : 0)), party_size: Math.min(2, t.max_seats), table_ids: [t.id], zone_pref: t.zone });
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
      drawPlan(); drawList(); loadTimeline(); drawStale(!!d._iz);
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
   Ura, ime, osebe, miza; pod tem ena siva vrstica (zamuda, opomba); desno eno
   glavno dejanje. Vse ostalo (telefon, koda, vir, uredi, prekliči) je v podrobnostih. */
const DONE = ['completed', 'no_show', 'cancelled'];
function mainAct(r, nm) {
  if (nm == null) return null;
  // Zelen je samo gumb za goste, ki pridejo v naslednji uri ali zamujajo; kasnejši so tihi.
  if (r.status === 'confirmed') { const l = lateMin(r, nm); return l >= 30 ? ['no_show', 'Ni prišel', 'warn'] : ['seated', 'Prišli', l >= -60 ? 'primary' : '']; }
  if (r.status === 'seated') return ['completed', 'Odšli', ''];
  return null;
}
function resRow(r, { nm = null, act = true, status = false } = {}) {
  const late = lateMin(r, nm), a = act ? mainAct(r, nm) : null, meta = [];
  if (r.tables.length) meta.push(`<span class="tno">miza <b>${esc(fullTables(r))}</b></span>`);
  if (late > 10) meta.push(`<span class="late-tag">zamuja ${late} min</span>`);
  if (status && r.status !== 'confirmed') meta.push(`<span class="st ${r.status}">${ST_RES[r.status]}</span>`);
  if (r.notes) meta.push(`<span class="note">${esc(r.notes)}</span>`);
  const call = late > 10 && r.phone ? `<a class="ib call" href="${telHref(r.phone)}" aria-label="Pokliči: ${esc(r.name)}">${ic('telefon')}</a>` : '';
  return `<div class="ritem ${r.status}${late > 10 ? ' late' : ''}${S.sel === r.id ? ' sel' : ''}" data-rid="${r.id}" tabindex="0" role="button" aria-label="${esc(timeOf(r.start_at) + ' ' + r.name + ', ' + r.party_size + ' oseb')}">
    <div class="rtime">${timeOf(r.start_at)}</div>
    <div class="rmain"><div class="rl1"><span class="rname">${esc(r.name)}</span><span class="rparty">${r.party_size}<small> os.</small></span>${isNew(r) ? '<span class="newtag">Novo</span>' : ''}</div>
      ${meta.length ? `<div class="rl2">${meta.join('')}</div>` : ''}</div>
    ${call || a ? `<div class="ract">${call}${a ? `<button class="btn ${a[2]} mut" data-act="${a[0]}">${a[1]}</button>` : ''}</div>` : ''}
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
/* Seznam dneva je razdeljen po tem, kaj mora natakar narediti zdaj (danes):
   zamuja, prihaja v 60 min, za mizo, kasneje; zaključeno je zloženo. */
function drawList() {
  if (!$('#rlist') || !S.day) return;
  const rs = [...S.day.reservations].sort((a, b) => a.start_at.localeCompare(b.start_at));
  const active = rs.filter(r => ['confirmed', 'seated'].includes(r.status));
  const guests = active.reduce((s, r) => s + r.party_size, 0);
  const isToday = S.date === today(), nm = isToday ? nowMin() : null;
  const g = { late: [], soon: [], seated: [], later: [], done: [] };
  rs.forEach(r => {
    if (DONE.includes(r.status)) return g.done.push(r);
    if (r.status === 'seated') return g.seated.push(r);
    if (!isToday) return g.later.push(r);
    const d = minOf(r.start_at, S.date) - nm;
    (d < -10 ? g.late : d <= 60 ? g.soon : g.later).push(r);
  });
  const sec = (t, n, cls = '') => `<div class="sec ${cls}"><span>${t}</span><span class="n">${n}</span></div>`;
  const rows = l => l.map(r => resRow(r, { nm })).join('');
  let h = '';
  if (S.dq) {
    const hits = rs.filter(r => matchRes(r, S.dq));
    h = sec('Zadetki', hits.length) + (hits.length ? hits.map(r => resRow(r, { nm, status: true })).join('') : `<div class="quiet">Za »${esc(S.dq)}« na ta dan ni rezervacije.</div>`);
  } else {
    if (g.late.length) h += sec('Zamuja', g.late.length, 'bad') + rows(g.late);
    if (isToday) h += sec('Prihaja v 60 min', g.soon.length) + (g.soon.length ? rows(g.soon) : '<div class="quiet">Naslednjih 60 minut ni prihodov.</div>');
    if (g.seated.length) h += sec('Za mizo', g.seated.length) + rows(g.seated);
    if (g.later.length) h += sec(isToday ? 'Kasneje' : 'Rezervacije', g.later.length) + rows(g.later);
    if (!active.length && !g.done.length) h = `<div class="empty"><p>Ta dan ni rezervacij.</p><button class="btn primary mut" data-new>Nova rezervacija</button></div>`;
    if (g.done.length) h += `<details class="done" ${S.doneOpen ? 'open' : ''}><summary class="sec"><span>Zaključeno in preklicano</span><span class="n">${g.done.length}</span></summary>${g.done.map(r => resRow(r, { nm, status: true })).join('')}</details>`;
  }
  $('#rlist').innerHTML = h;
  $('#stat').innerHTML = active.length ? `<b>${active.length}</b> rez. · <b>${guests}</b> gostov${isToday && g.seated.length ? ` · <b>${g.seated.length}</b> za mizo` : ''}` : '';
  $('#rlist details.done')?.addEventListener('toggle', e => { S.doneOpen = e.target.open; });
  $('#rlist [data-new]')?.addEventListener('click', () => $('#newres').click());
  wireRows($('#rlist'), rs);
}
function scrollToRes(id) { const el = $(`.ritem[data-rid="${id}"]`); el && el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
/* Sprememba stanja brez potrditvenega okna: obvestilo z "Razveljavi".
   "Odšli" na strežniku skrajša konec na zdaj; razveljavitev vrne prvotno trajanje na isti mizi. */
async function setResStatus(r, status) {
  const prev = r.status, tids = r.tables.map(t => +t.id);
  const dur = Math.round((new Date(r.end_at.replace(' ', 'T')) - new Date(r.start_at.replace(' ', 'T'))) / 60000);
  const lbl = { seated: 'Prišli', completed: 'Odšli', no_show: 'Ni prišel', cancelled: 'Preklicano', confirmed: 'Obnovljeno' }[status] || ST_RES[status];
  try {
    await api('reservations/status', { id: r.id, status });
    markOpened(r.id);
    refreshCurrent();
    toast(`${lbl}: ${r.name}`, false, async () => {
      try {
        await api('reservations/status', { id: r.id, status: prev });
        if (status === 'completed' && tids.length) await api('reservations/update', { id: r.id, table_ids: tids, duration_minutes: dur });
        toast('Razveljavljeno'); refreshCurrent();
      } catch (e) { toast(e.message, true); refreshCurrent(); }
    });
  } catch (e) { toast(e.message, true); }
}
function refreshCurrent() { if (S.view === 'pregled') loadDay(); else if (S.view === 'rezervacije') (S.reloadList || viewList)(); }

/* Podrobnosti rezervacije: vsi podatki in vsa dejanja na enem mestu. */
function resDetail(r) {
  markOpened(r.id);
  const date = r.start_at.slice(0, 10), isT = date === today(), nm = isT ? nowMin() : null, late = lateMin(r, nm);
  const live = ['confirmed', 'seated'].includes(r.status), a = mainAct(r, nm), acts = [];
  if (a) acts.push([a[0], a[1], a[2] || 'primary']);
  if (r.status === 'confirmed' && isT) acts.push(a && a[0] === 'no_show' ? ['seated', 'Prišli', ''] : ['no_show', 'Ni prišel', '']);
  if (DONE.includes(r.status)) acts.push(['confirmed', 'Obnovi', '']);
  const body = `<p class="dsum"><b>${timeOf(r.start_at)}</b> · ${esc(dateLabel(date))} · ${r.party_size} os.${r.tables.length ? ' · miza ' + esc(fullTables(r)) : ''}</p>
    ${late > 10 ? `<p class="late-tag">Zamuja ${late} min</p>` : ''}${r.status !== 'confirmed' ? `<p><span class="st ${r.status}">${ST_RES[r.status]}</span></p>` : ''}
    <dl class="kv">${r.notes ? `<dt>Opomba</dt><dd class="note">${esc(r.notes)}</dd>` : ''}
      ${r.phone ? `<dt>Telefon</dt><dd><a href="${telHref(r.phone)}">${esc(fmtTel(r.phone))}</a></dd>` : ''}
      ${r.email ? `<dt>E-pošta</dt><dd>${esc(r.email)}</dd>` : ''}
      <dt>Čas</dt><dd class="mono">${timeOf(r.start_at)}–${timeOf(r.end_at)}</dd>
      <dt>Vir</dt><dd>${esc(SRC[r.source] || r.source)} · koda <span class="mono">${esc(r.code)}</span></dd></dl>`;
  const foot = acts.map(([k, l, c]) => `<button class="btn ${c} mut" data-act="${k}">${l}</button>`).join('')
    + (r.phone ? `<a class="btn" href="${telHref(r.phone)}">Pokliči</a>` : '')
    + (live ? '<button class="btn mut" data-edit>Uredi</button><button class="btn ghost danger mut" data-cancel>Prekliči rezervacijo</button>' : '');
  const md = modal(r.name, body, foot, 'sheet');
  $$('[data-act]', md.el).forEach(b => b.onclick = () => { md.close(); setResStatus(r, b.dataset.act); });
  const ed = $('[data-edit]', md.el); if (ed) ed.onclick = async () => { await ensureTables(); resModal(r); };
  const ca = $('[data-cancel]', md.el); if (ca) ca.onclick = () => { md.close(); setResStatus(r, 'cancelled'); };
}

/* ---------------- obrazec rezervacije ----------------
   Vidna so samo polja, ki so potrebna skoraj vedno; cona, miza, trajanje in
   e-pošta so pod "Več možnosti" (pri urejanju odprto). */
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
  const curTables = isEdit ? r.tables.map(t => +t.id) : v.table_ids.map(Number);
  const more = isEdit || curTables.length || v.zone_pref;
  const md = modal(isEdit ? 'Uredi rezervacijo' : 'Nova rezervacija', `
    <div><div class="flbl">Dan</div><div class="row dayq"><button type="button" class="btn" data-day="${today()}">Danes</button><button type="button" class="btn" data-day="${addDays(today(), 1)}">Jutri</button><input type="date" name="date" value="${v.date}" aria-label="Datum"></div></div>
    <div class="grid2"><label>Ura<input type="time" name="time" step="900" value="${v.time}"></label>
      <div><div class="flbl">Osebe</div><div class="stepper"><button type="button" class="ib" data-step="-1" aria-label="Ena oseba manj">−</button><input type="number" name="party_size" min="1" inputmode="numeric" value="${v.party_size}" aria-label="Število oseb"><button type="button" class="ib" data-step="1" aria-label="Ena oseba več">+</button></div></div></div>
    <label>Ime<input name="name" value="${esc(v.name)}" required autocomplete="off"></label>
    <label>Telefon<input name="phone" type="tel" value="${esc(v.phone)}" autocomplete="off"></label>
    <label>Opombe<textarea name="notes" rows="2" placeholder="alergije, rojstni dan, voziček">${esc(v.notes)}</textarea></label>
    <details class="moreopt" ${more ? 'open' : ''}><summary>Več možnosti <span class="muted">cona, miza, trajanje, e-pošta</span></summary>
      <div class="grid2"><label>Cona<select name="zone_pref"><option value="">Vseeno</option>${zones.map(z => `<option ${z === v.zone_pref ? 'selected' : ''}>${esc(z)}</option>`).join('')}</select></label>
      <label>Miza<select name="table" ${tables.length ? '' : 'disabled'}><option value="">Samodejno</option>${tables.map(t => `<option value="${t.id}" ${curTables.length === 1 && curTables[0] === +t.id ? 'selected' : ''}>${esc(t.name)} (${t.min_seats} do ${t.max_seats})</option>`).join('')}${curTables.length > 1 ? `<option value="keep" selected>${r.tables.map(t => esc(t.name)).join(' + ')}</option>` : ''}</select></label>
      <label>Trajanje (min)<input type="number" name="duration_minutes" min="15" step="15" value="${dur}" placeholder="privzeto"></label>
      <label>E-pošta<input name="email" type="email" value="${esc(v.email)}"></label></div></details>
    <div class="avail" id="avail">Preverjam …</div>`,
    `${isEdit ? '<button class="btn ghost danger mut" data-del>Prekliči rezervacijo</button>' : ''}<button class="btn primary mut grow" data-save>${isEdit ? 'Shrani' : 'Rezerviraj'}</button>`);
  const f = n => $(`[name=${n}]`, md.el);
  const syncDay = () => $$('[data-day]', md.el).forEach(b => b.classList.toggle('on', b.dataset.day === f('date').value));
  $$('[data-day]', md.el).forEach(b => b.onclick = () => { f('date').value = b.dataset.day; syncDay(); check(); });
  $$('[data-step]', md.el).forEach(b => b.onclick = () => { f('party_size').value = Math.max(1, (+f('party_size').value || 1) + +b.dataset.step); check(); });
  syncDay();
  const data = () => {
    const d = { date: f('date').value, time: f('time').value, party_size: +f('party_size').value, name: f('name').value.trim(), phone: f('phone').value.trim(), email: f('email').value.trim(), notes: f('notes').value.trim(), zone_pref: f('zone_pref').value || null };
    const tv = f('table').value;
    if (tv === 'keep') d.table_ids = curTables; else if (tv) d.table_ids = [+tv];
    if (f('duration_minutes').value) d.duration_minutes = +f('duration_minutes').value;
    return d;
  };
  const check = debounce(async () => {
    const d = data(); const box = $('#avail', md.el);
    if (!d.date || !d.time || !d.party_size) return;
    if (d.table_ids) {
      const t = tables.filter(x => d.table_ids.includes(+x.id));
      const cap = t.reduce((s, x) => s + +x.max_seats, 0);
      box.className = 'avail' + (cap < d.party_size ? ' no' : '');
      box.textContent = cap < d.party_size ? `Izbrana miza ima samo ${cap} mest.` : `Miza ${t.map(x => x.name).join(' + ')}. Zasedenost se preveri ob shranjevanju.`;
      return;
    }
    try {
      const a = await api('availability', { date: d.date, time: d.time, party_size: d.party_size, zone: d.zone_pref, exclude_id: r.id });
      box.className = 'avail ' + (a.available ? 'yes' : 'no');
      box.textContent = a.available ? `Prosto: miza ${a.tables.map(t => t.name).join(' + ')} · ${a.duration_minutes} min` : a.message;
    } catch (e) { box.className = 'avail no'; box.textContent = e.message; }
  });
  $$('input,select', md.el).forEach(i => i.addEventListener('input', () => { if (i.name === 'date') syncDay(); check(); })); check();
  if (isEdit) $('[data-del]', md.el).onclick = () => { md.close(); setResStatus(r, 'cancelled'); };
  const save = async (force = false) => {
    const d = data(); if (!d.name) { f('name').focus(); return toast('Vpiši ime.', true); }
    if (force) d.force = 1;
    const btn = $('[data-save]', md.el); btn.disabled = true;
    try {
      const j = isEdit ? await api('reservations/update', { id: r.id, ...d }) : await api('reservations/create', d);
      md.close();
      if (!isEdit) markOpened(j.reservation.id);
      toast(isEdit ? 'Shranjeno' : `Rezervirano: ${dateLabel(d.date)} ${d.time}, ${d.name}`);
      if (S.view === 'pregled' && d.date !== S.date) { S.date = d.date; S.minute = toMin(d.time); viewDay(); } else refreshCurrent();
    } catch (e) {
      btn.disabled = false;
      // Dvojna zasedba ni razveljavljivo dejanje, zato ostane potrditev.
      if (e.data?.error === 'table_busy' && confirm(e.message + ' Vseeno shranim (dvojna zasedba)?')) return save(true);
      const alts = e.data?.alternatives?.length ? ' Prosto: ' + e.data.alternatives.map(a => (a.date !== d.date ? a.date + ' ' : '') + a.time).join(', ') : '';
      toast(e.message + alts, true);
    }
  };
  $('[data-save]', md.el).onclick = () => save();
}

/* ---------------- seznam rezervacij ----------------
   Iskanje je prvo polje. Rezervacije so razvrščene po dnevih; obdobje je skrito
   pod "Obdobje" (privzeto naslednjih 30 dni). */
async function viewList() {
  const m = shell();
  S.lf = S.lf || { from: today(), to: addDays(today(), 30), q: '', open: false };
  m.innerHTML = `<div class="narrow"><div class="phead"><h1 class="ptitle grow">Rezervacije</h1><button class="btn primary fab mut" id="newres" aria-label="Nova rezervacija">${ic('plus')}<span class="lbl">Nova rezervacija</span></button></div>
    <div class="lbar"><div class="sfield">${ic('isci')}<input id="lq" type="search" placeholder="Ime, telefon ali koda" value="${esc(S.lf.q)}" autocomplete="off" enterkeyhint="search" aria-label="Iskanje"></div>
      <button class="btn" id="lper" aria-expanded="${S.lf.open}">${ic('dol')}<span id="lperl"></span></button></div>
    <div class="lrange" id="lrange" ${S.lf.open ? '' : 'hidden'}><label>Od<input type="date" id="lfrom" value="${S.lf.from}"></label><label>Do<input type="date" id="lto" value="${S.lf.to}"></label></div>
    <div class="panel list rlist" id="ltbl"><div class="empty">Nalagam …</div></div></div>`;
  const perLbl = () => { $('#lperl').innerHTML = S.lf.from === today() && S.lf.to === addDays(today(), 30) ? '<span class="lg">Naslednjih </span>30 dni' : `${+S.lf.from.slice(8)}. ${+S.lf.from.slice(5, 7)}.–${+S.lf.to.slice(8)}. ${+S.lf.to.slice(5, 7)}.`; };
  perLbl();
  const load = async () => {
    const j = await api('reservations/list', { from: S.lf.from, to: S.lf.to, q: isTelQuery(S.lf.q) ? telCore(S.lf.q) : S.lf.q });
    if (S.view !== 'rezervacije') return;
    // Strežnik išče po imenu, kodi in telefonu; tu še enkrat filtriramo, da se ime ujema tudi brez šumnikov (kovac = Kovač).
    const rs = S.lf.q ? j.reservations.filter(r => matchRes(r, S.lf.q)) : j.reservations, byDay = new Map();
    rs.forEach(r => { const d = r.start_at.slice(0, 10); if (!byDay.has(d)) byDay.set(d, []); byDay.get(d).push(r); });
    const dname = d => d === today() ? 'Danes · ' + dateLabel(d).toLowerCase() : d === addDays(today(), 1) ? 'Jutri · ' + dateLabel(d).toLowerCase() : dateLabel(d);
    $('#ltbl').innerHTML = rs.length ? [...byDay].map(([d, l]) => {
      const act = l.filter(r => ['confirmed', 'seated'].includes(r.status));
      return `<div class="sec"><span>${esc(dname(d))}</span><span class="n">${act.length} rez. · ${act.reduce((s, r) => s + r.party_size, 0)} os.</span></div>${l.map(r => resRow(r, { act: false, status: true })).join('')}`;
    }).join('') : `<div class="empty">${S.lf.q ? `Za »${esc(S.lf.q)}« v tem obdobju ni rezervacije.` : 'V tem obdobju ni rezervacij.'}</div>`;
    wireRows($('#ltbl'), rs);
  };
  S.reloadList = load;
  const upd = debounce(() => { S.lf = { ...S.lf, from: $('#lfrom').value || today(), to: $('#lto').value || addDays(today(), 30), q: $('#lq').value.trim() }; perLbl(); load(); });
  ['#lfrom', '#lto', '#lq'].forEach(s => $(s).addEventListener('input', upd));
  $('#lper').onclick = () => { S.lf.open = !S.lf.open; $('#lrange').hidden = !S.lf.open; $('#lper').setAttribute('aria-expanded', S.lf.open); };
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
    m.innerHTML = `<div class="phead"><h1 class="ptitle">Tloris miz</h1></div><div class="panel empty"><p>Tloris uredi na tablici ali računalniku.</p><p class="muted">Na telefonu vidiš mize v pogledu Dan, zavihek Mize.</p><a class="btn" href="#pregled">Na Dan</a></div>`;
    return;
  }
  const j = await api('tables');
  S.ed = { tables: j.tables.map(t => ({ ...t })), sel: null, dirty: false, k: 1 };
  m.innerHTML = `<div class="phead"><h1 class="ptitle grow">Tloris miz</h1><span class="muted small" id="dirty"></span><button class="btn primary mut" id="esave">Shrani tloris</button></div>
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
async function viewOrders() {
  const m = shell();
  S.odate = S.odate || today();
  m.innerHTML = `<div class="phead" id="ohead"><h1 class="ptitle">Naročila</h1>${dateNavHTML(S.odate)}<span class="grow"></span>
    <button class="btn primary fab mut" id="neword" aria-label="Novo naročilo">${ic('plus')}<span class="lbl">Novo naročilo</span></button></div><div id="kb"></div>`;
  wireDateNav($('#ohead'), S.odate, d => { S.odate = d; viewOrders(); });
  $('#neword').onclick = orderModal;
  const seen = new Set(S.seenOrders || []);
  const load = async () => {
    const j = await api('orders', { date: S.odate });
    if (S.view !== 'narocila') return;
    const now = new Date();
    const os = j.orders.map(o => S.opend[o.id] ? { ...o, status: S.opend[o.id].status } : o);
    const fresh = os.filter(o => S.seenOrders && !seen.has(o.id)).map(o => o.id);
    os.forEach(o => seen.add(o.id)); S.seenOrders = [...seen];
    const past = S.odate < today();
    const next = { new: ['preparing', 'Predano kuhinji'], preparing: ['ready', 'Opravljeno'], ready: ['picked_up', 'Prevzeto'] };
    const card = o => {
      const open = !['picked_up', 'cancelled'].includes(o.status);
      const rel = open && !past ? relTime(o.pickup_at, now) : '';
      const late = rel.startsWith('zamuja');
      const src = [SRC[o.source] || o.source, o.phone ? `<a href="${telHref(o.phone)}">${esc(fmtTel(o.phone))}</a>` : ''].filter(Boolean).join(' · ');
      return `<article class="ocard ${o.status} ${late ? 'late' : ''} ${fresh.includes(o.id) ? 'fresh' : ''}" data-oid="${o.id}">
        <div class="h"><b class="otime">${timeOf(o.pickup_at)}</b>${rel ? `<span class="rel ${late ? 'bad' : ''}">${rel}</span>` : ''}<span class="grow"></span>${o.status === 'ready' ? `<span class="ocode">#${esc(o.code)}</span>` : ''}</div>
        <div class="oname">${esc(o.name)}</div><div class="osrc">${src}</div>
        <ul>${o.items.map(i => `<li><b>${i.qty}×</b> ${esc(i.name)}${i.options_text ? ` <small>(${esc(i.options_text)})</small>` : ''}${i.notes ? ` <em>${esc(i.notes)}</em>` : ''}</li>`).join('')}</ul>
        ${o.notes ? `<div class="note">${esc(o.notes)}</div>` : ''}
        ${open ? `<div class="ofoot"><button class="btn ghost danger sm mut" data-st="cancelled">Prekliči</button><span class="grow"></span>${o.status === 'ready' ? `<span class="price">${eur(o.total_cents)}</span>` : ''}${next[o.status] ? `<button class="btn primary mut" data-st="${next[o.status][0]}">${next[o.status][1]}</button>` : ''}</div>` : `<div class="ofoot muted small"><span class="grow"></span><span class="price">${eur(o.total_cents)}</span></div>`}</article>`;
    };
    const cols = [['new', 'Nova'], ['preparing', 'V pripravi'], ['ready', 'Opravljeno · čaka na prevzem']];
    const done = os.filter(o => o.status === 'picked_up'), canc = os.filter(o => o.status === 'cancelled');
    const total = os.length;
    $('#kb').innerHTML = total ? `<div class="kanban">${cols.map(([k, l]) => { const list = os.filter(o => o.status === k); return `<section class="col"><h2 class="sec"><span>${l}</span><span class="n">${list.length}</span></h2>${list.map(card).join('') || `<p class="cempty">${k === 'new' ? 'Ni novih naročil.' : 'Prazno.'}</p>`}</section>`; }).join('')}</div>
      ${done.length ? `<details class="done panel"><summary class="sec"><span>Prevzeto</span><span class="n">${done.length}</span></summary><div class="dgrid">${done.map(card).join('')}</div></details>` : ''}
      ${canc.length ? `<details class="done panel"><summary class="sec"><span>Preklicano</span><span class="n">${canc.length}</span></summary><div class="dgrid">${canc.map(card).join('')}</div></details>` : ''}`
      : `<div class="panel empty"><p>${S.odate === today() ? 'Danes še ni naročil za prevzem.' : 'Ta dan ni naročil za prevzem.'}</p><button class="btn primary mut" id="neword2">Novo naročilo</button></div>`;
    $('#neword2')?.addEventListener('click', orderModal);
    $$('#kb [data-st]').forEach(b => b.onclick = () => {
      const id = +b.closest('[data-oid]').dataset.oid, o = os.find(x => x.id === id), st = b.dataset.st, prev = o.status;
      setOrderStatus(o, prev, st, load);
    });
    if (fresh.length) beep();
  };
  S.reloadOrders = load;
  await load();
  stopPolling(); pollT = setInterval(() => { if (S.view === 'narocila' && !document.hidden) load(); }, 10000);
}
async function setOrderStatus(o, prev, st, load) {
  if (S.opend[o.id]) { clearTimeout(S.opend[o.id].t); delete S.opend[o.id]; }
  const lbl = { preparing: 'Predano kuhinji', ready: 'Opravljeno', picked_up: 'Prevzeto', cancelled: 'Preklicano' }[st];
  if (st === 'ready') {
    // zakasnjen klic: SMS gostu se pošlje šele, ko razveljavitve ni več
    S.opend[o.id] = { status: st, t: setTimeout(async () => { const p = S.opend[o.id]; if (!p) return; delete S.opend[o.id]; try { await api('orders/status', { id: o.id, status: st }); } catch (e) { toast(e.message, true); } load(); }, ORD_DELAY) };
    load();
    return toast(`${lbl}: ${o.name}`, false, () => { const p = S.opend[o.id]; if (p) clearTimeout(p.t); delete S.opend[o.id]; load(); });
  }
  try {
    await api('orders/status', { id: o.id, status: st }); load();
    toast(`${lbl}: ${o.name}`, false, async () => { try { await api('orders/status', { id: o.id, status: prev }); toast('Razveljavljeno'); } catch (e) { toast(e.message, true); } load(); });
  } catch (e) { toast(e.message, true); }
}
async function orderModal() {
  const menu = (await api('menu')).menu;
  const items = menu.flatMap(c => c.items.filter(i => i.available && i.pickup).map(i => ({ ...i, cat: c.name })));
  const cart = [];
  const md = modal('Novo naročilo za prevzem', `
    <div class="grid2"><label>Ime<input name="name"></label><label>Telefon<input name="phone"></label></div>
    <div class="grid2"><label>Datum prevzema<input type="date" name="pdate" value="${S.odate || today()}"></label><label>Ura prevzema<input type="time" name="ptime" step="300"></label></div>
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
      await api('orders/create', { name: f('name'), phone: f('phone'), notes: f('notes'), pickup_time: f('pdate') + ' ' + f('ptime'), items: cart.map(l => ({ item_id: l.it.id, qty: l.qty, options: [...l.opts], notes: l.notes })) });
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
  m.innerHTML = `<div class="menuwrap"><div class="phead"><h1 class="ptitle grow">Meni</h1><button class="btn mut" id="addcat">${ic('plus')}Kategorija</button><button class="btn primary mut" id="additem">${ic('plus')}Jed</button></div>
    <p class="lead">Ko jed zmanjka, jo izklopi. Tatjana je potem ne ponuja več.</p>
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
  m.innerHTML = `<div class="phead"><h1 class="ptitle">Nastavitve</h1></div>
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
    <div class="card pad stack"><h3>Tatjana</h3>
      <label>Pozdrav na začetku klica<input data-s="ai_greeting" value="${esc(st.ai_greeting)}"></label>
      <label class="check"><input type="checkbox" data-s="sms_enabled" ${st.sms_enabled ? 'checked' : ''}> Pošiljaj SMS potrditve (ko je ponudnik SMS povezan)</label>
      <details class="moreopt"><summary>Povezava s Tatjano <span class="muted">naslov API in ključ, za tehnika</span></summary><div class="stack">
      <div><div class="small muted">Naslov API</div><code class="key">${esc(apiBase)}</code></div>
      <div><div class="small muted">API ključ (glava X-Api-Key)</div><code class="key" id="akey">${esc(j.restaurant.api_key)}</code></div>
      <div class="row"><button class="btn sm" id="copyk">Kopiraj ključ</button><button class="btn sm ghost danger mut" id="newk">Ustvari nov ključ</button></div></div></details></div>
  </div>`;
  wireNamestitev();
  // Gumb Shrani se pokaže, ko je kaj spremenjeno (Uporabniki se shranjujejo sami).
  const dirty = e => { if (!e.target.closest('#users-card, #appcard, .moreopt summary')) $('#savebar').hidden = false; };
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

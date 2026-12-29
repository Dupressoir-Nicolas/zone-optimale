{
'use strict';
const Z = ZO;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v, d) => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fr1 = n => String(Math.round(n * 10) / 10).replace('.', ',');
const frInt = n => Math.round(n).toLocaleString('fr-FR');
const f1 = n => Math.round(n * 10) / 10;
const CATN = { end: 'Endurance', tempo: 'Tempo', seuil: 'Seuil', pma: 'PMA', recup: 'Récupération', test: 'Test étalon', lthr: 'Test FC seuil', libre: 'Zone libre' };
const ZTXT = z => (z === 1 || z === 4 ? 'var(--noir)' : '#fff');
const SHORTN = { end: 'Endu\u00adrance', tempo: 'Tempo', seuil: 'Seuil', pma: 'PMA', recup: 'Récupé\u00adration', test: 'Test éta\u00adlon', lthr: 'Test FC seuil', libre: 'Zone libre' };

/* ================= État et sauvegarde (uniquement sur l'appareil) ================= */
const APP_VERSION = '__VERSION__';
const st = { sa: SALLE.norm({}), mu: MU.norm({}), muType: null, profile: Z.normProfile({}), log: new Map(), well: new Map(), note: '', view: 'aujourdhui', light: {}, plan: [], imp: null, endFit: null, dirty: false, updateReady: null, installEvt: null };
const plain = o => JSON.parse(JSON.stringify(o));
const LS = 'zone-optimale:v1';
function lsLoad() {
  try {
    const o = JSON.parse(localStorage.getItem(LS) || 'null');
    if (!o) return;
    if (o.profile) st.profile = Z.normProfile(o.profile);
    if (o.muscu) st.mu = MU.norm(o.muscu);
    if (o.salle) st.sa = SALLE.norm(o.salle);
    (o.log || []).forEach(e => { if (e && e.id) st.log.set(e.id, e); });
    (o.well || []).forEach(w => { if (w && w.date) st.well.set(w.date, w); });
  } catch (e) { /* stockage indisponible */ }
}
function lsSave() { try { localStorage.setItem(LS, JSON.stringify({ profile: st.profile, muscu: st.mu, salle: st.sa, log: [...st.log.values()], well: [...st.well.values()] })); } catch (e) { /* ignoré */ } }
const idb = (() => {
  let dbp = null;
  function open() {
    if (!dbp) dbp = new Promise((res, rej) => {
      if (typeof indexedDB === 'undefined') { rej(new Error('IndexedDB indisponible')); return; }
      const r = indexedDB.open('zone-optimale', 1);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv');
        if (!d.objectStoreNames.contains('log')) d.createObjectStore('log', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('well')) d.createObjectStore('well', { keyPath: 'date' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('Base bloquée'));
    });
    return dbp;
  }
  async function run(name, mode, fn) {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(name, mode), req = fn(t.objectStore(name));
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = () => rej(t.error);
      t.onabort = () => rej(t.error);
    });
  }
  return {
    all: async () => {
      const [profile, log, well, muscu, salle] = await Promise.all([run('kv', 'readonly', x => x.get('profile')), run('log', 'readonly', x => x.getAll()), run('well', 'readonly', x => x.getAll()), run('kv', 'readonly', x => x.get('muscu')), run('kv', 'readonly', x => x.get('salle'))]);
      return { profile, log, well, muscu, salle };
    },
    get: (name, key) => run(name, 'readonly', x => x.get(key)),
    put: (name, v, key) => run(name, 'readwrite', x => (key ? x.put(v, key) : x.put(v))),
    del: (name, key) => run(name, 'readwrite', x => x.delete(key))
  };
})();
let useIdb = true;
function idbFailed() {
  if (!useIdb) return;
  useIdb = false;
  st.note = 'Stockage avancé indisponible : tes données sont gardées par le navigateur, sur cet appareil.';
  renderStatus();
}
async function persist(name, v, key) {
  if (useIdb) {
    try { await idb.put(name, plain(v), key); return; } catch (e) { idbFailed(); }
  }
  lsSave();
}
async function saveProfile(msg) {
  if (!st.profile.startDate) st.profile.startDate = startDate();
  await persist('kv', st.profile, 'profile');
  if (msg) toast(msg);
}
async function saveEntry(e) {
  st.log.set(e.id, e);
  if (!st.profile.startDate) await saveProfile();
  await persist('log', e);
}
async function deleteEntry(id) {
  st.log.delete(id);
  if (useIdb) {
    try { await idb.del('log', id); return; } catch (e) { idbFailed(); }
  }
  lsSave();
}
async function saveWell(w) { st.well.set(w.date, w); await persist('well', w); }
async function initStore() {
  try {
    const o = await idb.all();
    if (o.profile) st.profile = Z.normProfile(o.profile);
    if (o.muscu) st.mu = MU.norm(o.muscu);
    if (o.salle) st.sa = SALLE.norm(o.salle);
    (o.log || []).forEach(e => { if (e && e.id) st.log.set(e.id, e); });
    (o.well || []).forEach(w => { if (w && w.date) st.well.set(w.date, w); });
  } catch (e) { idbFailed(); lsLoad(); }
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) { /* ignoré */ }
}

/* ================= Voix et fichiers ================= */
let frVoice = null;
function pickVoice() {
  try {
    const vs = speechSynthesis.getVoices();
    frVoice = vs.find(v => /^fr/i.test(v.lang) && /google/i.test(v.name)) || vs.find(v => /^fr/i.test(v.lang)) || null;
  } catch (e) { frVoice = null; }
}
if ('speechSynthesis' in window) {
  pickVoice();
  try { speechSynthesis.addEventListener('voiceschanged', pickVoice); } catch (e) { /* ignoré */ }
}
function speak(text) {
  if (!st.profile.voice || !text || !('speechSynthesis' in window)) return;
  try {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'fr-FR'; u.rate = 1.05;
    if (frVoice) u.voice = frVoice;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  } catch (e) { /* voix indisponible */ }
}
async function saveFile(filename, data) {
  try {
    const blob = data instanceof Blob ? data : new Blob([data], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; a.rel = 'noopener';
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 4000);
    toast('Fichier enregistré dans tes téléchargements : ' + filename);
    return true;
  } catch (e) { toast('Téléchargement impossible.'); return false; }
}

/* ================= Ceinture cardio Bluetooth ================= */
const BT = { dev: null, ch: null, hr: null, at: 0, state: 'off', name: '', contact: null, loop: false };
const btSupported = () => typeof navigator !== 'undefined' && !!navigator.bluetooth;
const btLive = () => BT.state === 'on' && BT.hr != null && Date.now() - BT.at < 4000;
const HEART = '<svg class="hrt" width="17" height="17" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/></svg>';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function btConnect() {
  if (!btSupported()) { openBtHelp(); return; }
  let dev;
  try {
    dev = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
  } catch (e) {
    /* Seule la fermeture de la liste par l'utilisateur reste silencieuse */
    if (e && e.name === 'NotFoundError' && /cancel/i.test(String(e.message || ''))) return;
    await btFail(e);
    return;
  }
  if (BT.dev && BT.dev !== dev) btForget();
  BT.dev = dev; BT.name = dev.name || 'Ceinture cardio';
  dev.removeEventListener('gattserverdisconnected', btLost);
  dev.addEventListener('gattserverdisconnected', btLost);
  try {
    await btAttach();
    toast('Ceinture connectée : ' + BT.name);
  } catch (e) {
    BT.state = 'off'; renderBt();
    await btFail(e);
  }
}
let btLastErr = '';
async function btFail(e) {
  btLastErr = ((e && e.name) || 'Erreur') + ' : ' + String((e && e.message) || e || '').slice(0, 160);
  let avail = null;
  try { if (navigator.bluetooth && navigator.bluetooth.getAvailability) avail = await navigator.bluetooth.getAvailability(); } catch (x) { /* ignoré */ }
  if (avail === false) btLastErr += ' (Bluetooth indisponible pour Chrome)';
  openBtHelp(btErrorText(e, avail));
}
async function btAttach() {
  BT.state = 'connecting'; renderBt();
  const server = await BT.dev.gatt.connect();
  const svc = await server.getPrimaryService('heart_rate');
  const ch = await svc.getCharacteristic('heart_rate_measurement');
  if (BT.ch) BT.ch.removeEventListener('characteristicvaluechanged', btData);
  BT.ch = ch;
  ch.addEventListener('characteristicvaluechanged', btData);
  await ch.startNotifications();
  BT.state = 'on'; renderBt();
}
function btData(ev) {
  const v = ev.target && ev.target.value;
  if (!v || v.byteLength < 2) return;
  const flags = v.getUint8(0);
  const hr = flags & 1 ? (v.byteLength >= 3 ? v.getUint16(1, true) : 0) : v.getUint8(1);
  BT.contact = flags & 4 ? !!(flags & 2) : null;
  if (hr > 25 && hr < 250) { BT.hr = hr; BT.at = Date.now(); }
  renderBtLive();
}
async function btLost() {
  if (!BT.dev || BT.loop) return;
  BT.loop = true;
  BT.state = 'lost'; renderBt();
  for (let n = 1; n <= 6 && BT.dev; n++) {
    await sleep(1500 * n);
    if (!BT.dev) break;
    try { await btAttach(); BT.loop = false; toast('Ceinture reconnectée.'); return; } catch (e) { if (BT.dev) { BT.state = 'lost'; renderBt(); } }
  }
  BT.loop = false;
  if (BT.dev) { BT.state = 'off'; renderBt(); toast('Ceinture perdue : touche « Connecter la ceinture » pour la retrouver.'); }
}
function btForget() {
  const d = BT.dev;
  BT.dev = null; BT.ch = null; BT.state = 'off'; BT.hr = null;
  try {
    if (d) {
      d.removeEventListener('gattserverdisconnected', btLost);
      if (d.gatt && d.gatt.connected) d.gatt.disconnect();
    }
  } catch (e) { /* ignoré */ }
  renderBt();
}
function btErrorText(e, avail) {
  const n = (e && e.name) || '', m = String((e && e.message) || '');
  if (/permission to scan|denied the browser permission/i.test(m)) return 'Chrome n’a pas l’autorisation « Position » du téléphone, et Android en a besoin pour chercher les capteurs Bluetooth. Va dans Paramètres du téléphone → Applications → Chrome → Autorisations → Position, choisis « Autoriser », puis réessaie.';
  if (navigator.brave && /globally disabled|locally disabled|disabled web bluetooth|has disabled/i.test(m)) return 'Brave bloque le Bluetooth des sites par défaut. Le plus simple : ouvre l’appli dans Chrome. Sinon, dans Brave : tape brave://flags dans la barre d’adresse, cherche « bluetooth », mets l’option Web Bluetooth sur « Enabled », puis relance Brave.';
  if (/globally disabled|locally disabled|disabled web bluetooth|has disabled/i.test(m)) return 'Le Bluetooth est bloqué pour les sites dans Chrome. Dans Chrome : ⋮ → Paramètres → Paramètres des sites → Bluetooth (ou « Appareils Bluetooth ») : autorise-le, et vérifie que ce site n’est pas dans les sites bloqués.';
  if (avail === false || /adapter|low energy|not available|unavailable|turned off/i.test(m)) return 'Chrome ne voit pas le Bluetooth du téléphone. Vérifie qu’il est activé, puis ferme complètement l’appli et Chrome (depuis les applis récentes) et rouvre-la.';
  if (n === 'SecurityError') return 'Chrome a refusé la demande Bluetooth. Rouvre l’appli installée et touche à nouveau « Connecter la ceinture ».';
  if (n === 'NetworkError') return 'Connexion impossible. La ceinture est peut-être déjà reliée en Bluetooth à autre chose (Strava sur le téléphone, l’Edge) : coupe ce lien et réessaie.';
  if (n === 'NotFoundError') return 'Aucune ceinture trouvée. Mets la sangle humidifiée, vérifie le Bluetooth et la localisation, puis réessaie.';
  return 'Connexion à la ceinture impossible.';
}
function btLabel() {
  if (BT.state === 'on') return btLive() ? HEART + '<span class="n">' + BT.hr + '</span> bpm' : HEART + ' Ceinture connectée';
  if (BT.state === 'connecting') return 'Connexion…';
  if (BT.state === 'lost') return 'Reconnexion…';
  return 'Connecter la ceinture';
}
function renderBt() {
  const hb = document.getElementById('btBtn');
  if (hb) {
    hb.innerHTML = '<i class="dot" aria-hidden="true"></i>' + btLabel();
    hb.dataset.s = BT.state;
    hb.setAttribute('aria-label', BT.state === 'on' ? 'Ceinture connectée' + (btLive() ? ', ' + BT.hr + ' battements par minute' : '') : 'Connecter la ceinture cardio');
  }
  /* Dans le lecteur : un simple témoin (le cardio en grand est juste en dessous) */
  const pb = document.getElementById('pl-bt');
  if (pb) {
    pb.hidden = BT.state === 'off';
    pb.dataset.s = BT.state;
    pb.innerHTML = BT.state === 'on' ? HEART + '<span class="n">Ceinture</span>' : '<i class="dot" aria-hidden="true"></i>' + (BT.state === 'lost' ? 'Reconnexion…' : 'Connexion…');
    pb.setAttribute('aria-label', BT.state === 'on' ? 'Ceinture connectée : afficher ou déconnecter' : 'Connexion de la ceinture en cours');
  }
  const h = document.getElementById('pl-livehint');
  if (h) h.hidden = BT.state !== 'off';
}
let btPaint = 0;
function renderBtLive() {
  const now = Date.now();
  if (now - btPaint < 700) return;
  btPaint = now;
  renderBt();
}
function openBtHelp(reason) {
  openDialog(`<div class="dh"><h2>Ceinture cardio</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
  <div class="db">
    ${reason ? `<div class="note" role="alert"><div><b>${esc(reason)}</b></div></div>` : ''}
    ${btSupported() ? '' : `<div class="note"><div>Ce navigateur ne donne pas accès au Bluetooth. Ouvre l’appli avec <b>Chrome</b> sur Android ou sur ordinateur (pas sur iPhone).${navigator.brave ? ' Dans Brave, le Bluetooth des sites s’active dans brave://flags (option Web Bluetooth).' : ''}</div></div>`}
    ${BT.state === 'on' ? `<p><b>${esc(BT.name)}</b> est connectée${btLive() ? ` : ${BT.hr} bpm` : ''}.${BT.contact === false ? ' Contact faible : humidifie les électrodes de la sangle.' : ''}</p>
      <div class="row"><button class="btn" data-act="btoff">Déconnecter</button><button class="btn quiet" data-act="close">Fermer</button></div>` : ''}
    <ul class="tips">
      <li>Mets la sangle et humidifie les électrodes : la ceinture ne s’allume qu’au contact de la peau.</li>
      <li>Active le Bluetooth et la localisation du téléphone : Android en a besoin pour trouver les capteurs.</li>
      <li>Si elle n’apparaît pas, coupe son lien Bluetooth avec l’appli Strava ou un autre appareil : certaines ceintures n’acceptent qu’une connexion Bluetooth à la fois.</li>
      <li>Ton Edge peut rester connecté en même temps s’il passe par l’ANT+.</li>
    </ul>
    ${btSupported() && BT.state !== 'on' ? '<div class="row"><button class="btn go" data-act="btgo">Chercher ma ceinture</button></div>' : ''}
    ${btLastErr && reason ? `<p class="small muted">Détail technique : ${esc(btLastErr)}</p>` : ''}
  </div>`);
}
let measuring = false;
async function measureHr(btn, input) {
  if (!btLive()) { toast('Connecte d’abord ta ceinture avec le bouton « Connecter la ceinture », en haut.'); return; }
  if (measuring) return;
  measuring = true;
  const label = btn.textContent, t0 = Date.now(), vals = [];
  btn.disabled = true;
  await new Promise(res => {
    const iv = setInterval(() => {
      const el = (Date.now() - t0) / 1000;
      if (btLive()) vals.push([el, BT.hr]);
      btn.textContent = 'Reste immobile… ' + Math.max(0, Math.ceil(60 - el)) + ' s';
      if (el >= 60) { clearInterval(iv); res(); }
    }, 1000);
  });
  btn.textContent = label; btn.disabled = false; measuring = false;
  const last = vals.filter(v => v[0] >= 30).map(v => v[1]);
  if (last.length < 10) { toast('Mesure impossible : le signal de la ceinture s’est perdu.'); return; }
  const avg = Math.round(last.reduce((a, b) => a + b, 0) / last.length);
  input.value = avg;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  toast('Mesuré : ' + avg + ' bpm. Pense à enregistrer.');
}

/* ================= Son ================= */
let actx = null;
function audio() {
  if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { actx = null; } }
  if (actx && actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
function beepAt(freq, dur, vol, t) {
  const a = actx;
  if (!a) return;
  const o = a.createOscillator(), g = a.createGain();
  o.type = 'sine'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t); o.stop(t + dur + 0.03);
}
function beep(freq, dur, vol, when) { if (!st.profile.beeps || !actx) return; beepAt(freq, dur || 0.12, vol || 0.25, actx.currentTime + (when || 0)); }

/* ================= Petits utilitaires d'interface ================= */
let toastT = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(toastT); toastT = setTimeout(() => { t.style.display = 'none'; }, 3800); }
const tip = () => $('#tip');
function showTip(x, y, html) {
  const t = tip(); t.innerHTML = html; t.style.display = 'block';
  const r = t.getBoundingClientRect();
  let left = x + 14, top = y + 14;
  if (left + r.width > innerWidth - 8) left = x - r.width - 14;
  if (top + r.height > innerHeight - 8) top = y - r.height - 14;
  t.style.left = Math.max(8, left) + 'px'; t.style.top = Math.max(8, top) + 'px';
}
function hideTip() { tip().style.display = 'none'; }
const observers = new WeakMap();
function observe(el, draw) {
  if (observers.has(el)) { observers.get(el).draw = draw; return; }
  const rec = { draw, w: el.clientWidth };
  const resizeObs = new ResizeObserver(() => { const w = el.clientWidth; if (Math.abs(w - rec.w) > 2) { rec.w = w; rec.draw(); } });
  resizeObs.observe(el);
  observers.set(el, rec);
}
function zoneBadge(z) { return `<span class="zb z${z || 0}">${z ? 'Z' + z : '–'}</span>`; }
function ZT() { return Z.zoneTable(st.profile); }
function rangeTxt(s, zt) {
  if (s.kind === 'stop') return 'Arrêt';
  if (s.kind === 'test') return s.cad ? 'Charge fixe, ' + s.cad + ' tr/min' : 'À fond, régulier';
  if (s.short) return s.kind === 'work' ? 'Au ressenti, 9/10' : 'Souple';
  const r = Z.stepRange(s, zt);
  return r ? r[0] + '–' + r[1] + ' bpm' : 'Au ressenti';
}

/* ================= Plan ================= */
function defaultStart(p) {
  const t = Z.today(), mon = Z.mondayOf(t), days = Z.pickDays(p.perWeek, p.days);
  return Z.dow(t) <= days[0] ? mon : Z.addDays(mon, 7);
}
function startDate() { return st.profile.startDate || defaultStart(st.profile); }
function computePlan() {
  const p = Object.assign({}, st.profile, { startDate: startDate() });
  const byKey = {};
  for (const e of st.log.values()) if (e.key && e.key.indexOf('c' + p.cycle + 'w') === 0) byKey[e.key] = e;
  return Z.buildPlan(p, byKey);
}
function sessW(s) { return st.light[s.key] && !s.done && !['test', 'lthr'].includes(s.cat) ? Z.lightVersion(s, st.profile) : s.w; }
function mainStep(w) {
  return w.steps.find(s => s.kind === 'work' && !s.short) || w.steps.find(s => s.short && s.kind === 'work') ||
    w.steps.filter(s => s.kind === 'steady').sort((a, b) => b.d - a.d)[0] || w.steps.find(s => s.kind === 'test') || w.steps[0];
}
function keyZoneTxt(w, zt) {
  const m = mainStep(w);
  if (w.cat === 'test') return 'Charge fixe';
  if (w.cat === 'lthr') return 'À fond, régulier';
  if (m.short) return 'Au ressenti';
  const r = Z.stepRange(m, zt);
  return r ? r[0] + '–' + r[1] + ' bpm' : 'Au ressenti';
}
function goalText(w) {
  if (w.cat === 'end') {
    if (w.variant === 'velo') return 'Endurance en zone 2 avec des accélérations de cadence pour gagner en souplesse de pédalage.';
    if (w.variant === 'longueT' && w.name.indexOf('tempo') > 0) return 'Une longue séance en zone 2 avec deux blocs de tempo au milieu.';
    if (w.variant === 'courte') return 'Une endurance courte et facile : la semaine est allégée.';
    return 'Rester en zone 2 du début à la fin, en ajustant la résistance d’un cran si tu sors de la zone.';
  }
  return {
    tempo: 'Tenir des blocs soutenus en zone 3 sans t’emballer.',
    seuil: 'Répétitions au seuil, en zone 4 : régulier, le cardio finit en haut de zone.',
    pma: w.variant === 'courte' ? 'Séries de 30 secondes fortes et 15 secondes souples, au ressenti.' : 'Répétitions de quelques minutes en zone 5 : la séance la plus dure de la semaine.',
    recup: 'Faire tourner les jambes en zone 1, rien de plus.',
    test: 'Mesurer ta forme : trois paliers à braquet et résistance fixes, le cardio est noté, pas visé.',
    lthr: 'Trouver ta FC seuil pour caler précisément tes zones.',
    libre: 'Rester dans la zone choisie du début à la fin.'
  }[w.cat] || '';
}
function weekOf(date) { const s = startDate(); return date < s ? 0 : Math.floor(Z.daysBetween(s, date) / 7) + 1; }

/* ================= Graphiques ================= */
const R1 = n => Math.round(n * 10) / 10;
function topRound(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h));
  return `M${R1(x)},${R1(y + h)}V${R1(y + r)}Q${R1(x)},${R1(y)} ${R1(x + r)},${R1(y)}H${R1(x + w - r)}Q${R1(x + w)},${R1(y)} ${R1(x + w)},${R1(y + r)}V${R1(y + h)}Z`;
}
const HF = [0, 0.2, 0.4, 0.6, 0.8, 1];
const profiles = {};
let profN = 0;
function profileLabels(steps, xs, base, ph, W) {
  const L = [];
  let i = 0;
  while (i < steps.length) {
    const s = steps[i];
    if (s.group) {
      let j = i;
      while (j + 1 < steps.length && steps[j + 1].group === s.group) j++;
      const n = steps.slice(i, j + 1).filter(t => t.kind === 'work').length;
      L.push({ x0: xs[i][0], x1: xs[j][0] + xs[j][1], txt: n + ' × 30/15', top: base - HF[5] * ph });
      i = j + 1; continue;
    }
    if (s.kind === 'work' || s.kind === 'test') {
      let j = i, n = 1;
      while (s.kind === 'work' && j + 2 < steps.length && steps[j + 1].kind === 'rest' && steps[j + 2].kind === 'work' && steps[j + 2].d === s.d && steps[j + 2].z === s.z && !steps[j + 2].group) { j += 2; n++; }
      const txt = s.kind === 'test' ? s.name.replace('Contre-la-montre', 'CLM') : (n > 1 ? n + ' × ' + Z.fmtPrime(s.d) : Z.fmtPrime(s.d));
      L.push({ x0: xs[i][0], x1: xs[j][0] + xs[j][1], txt, top: base - HF[s.z || 1] * ph });
      i = j + 1; continue;
    }
    if (s.kind === 'steady' && s.d >= 600) L.push({ x0: xs[i][0], x1: xs[i][0] + xs[i][1], txt: 'Z' + s.z + ' ' + Z.fmtPrime(s.d), top: base - HF[s.z || 1] * ph, soft: true });
    i++;
  }
  let lastEnd = -1e9, m = '';
  for (const l of L) {
    const tw = l.txt.length * 7.4 + 6, span = l.x1 - l.x0;
    if (l.soft && tw > span + 10) continue;
    const x = Math.max(tw / 2, Math.min(W - tw / 2, (l.x0 + l.x1) / 2));
    if (x - tw / 2 < lastEnd + 6) continue;
    m += `<text class="lab" x="${R1(x)}" y="${R1(l.top - 7)}" text-anchor="middle">${esc(l.txt)}</text>`;
    lastEnd = x + tw / 2;
  }
  return m;
}
function axisTicks(total, W, base, cls) {
  const min = total / 60, step = min <= 40 ? 5 : min <= 100 ? 10 : 15;
  let m = `<line x1="0" x2="${W}" y1="${base + 0.5}" y2="${base + 0.5}" stroke="var(--axis)"/>`;
  for (let t = 0; t <= min + 0.01; t += step) {
    const x = t * 60 / total * W;
    const anchor = t === 0 ? 'start' : (x > W - 24 ? 'end' : 'middle');
    m += `<text${cls ? ' class="' + cls + '"' : ''} x="${R1(x)}" y="${base + 15}" text-anchor="${anchor}">${t === 0 ? '0' : t + '′'}</text>`;
  }
  return m;
}
function profileMarkup(steps, W, H, o) {
  o = o || {};
  const total = steps.reduce((a, s) => a + s.d, 0) || 1;
  const top = o.labels ? 26 : 2, bot = o.axis ? 20 : 0, ph = Math.max(8, H - top - bot), base = top + ph;
  let x = 0, out = '';
  const xs = [];
  steps.forEach((s, i) => {
    const w = s.d / total * W, g = w > 6 ? 2 : (w > 3 ? 1 : 0), h = HF[s.z || 1] * ph, y = base - h;
    const bw = Math.max(0.6, w - g);
    xs.push([x, w]);
    out += `<path class="pb" data-i="${i}" fill="var(--z${s.z || 1})" d="${topRound(x + g / 2, y, bw, h, o.mini ? 1.5 : 4)}"/>`;
    x += w;
  });
  if (o.labels) out += profileLabels(steps, xs, base, ph, W);
  if (o.axis) out += axisTicks(total, W, base, o.axisCls);
  if (o.cursor) out += `<rect id="pl-done" x="0" y="0" width="0" height="${base}" fill="#101418" opacity=".6"/><line id="pl-cur" x1="0" x2="0" y1="0" y2="${base}" stroke="#ffd400" stroke-width="2"/>`;
  return `<svg viewBox="0 0 ${R1(W)} ${H}" ${o.mini ? 'preserveAspectRatio="none"' : `width="${R1(W)}" height="${H}"`} role="img" aria-label="${esc(o.aria || 'Profil de la séance')}">${out}</svg>`;
}
function mountProfile(el, steps, o) {
  const id = el.dataset.pid || ('p' + (++profN));
  el.dataset.pid = id; profiles[id] = steps;
  const draw = () => { const W = Math.max(160, el.clientWidth || 600), H = el.clientHeight || (o && o.h) || 200; el.innerHTML = profileMarkup(steps, W, H, o); };
  draw(); observe(el, draw);
}
function miniProfile(steps, label) {
  const id = 'm' + (++profN); profiles[id] = steps;
  return `<span class="mini" data-pid="${id}">${profileMarkup(steps, 200, 32, { mini: true, aria: label })}</span>`;
}
function niceScale(lo, hi, n) {
  if (hi - lo < 1e-9) { lo -= 5; hi += 5; }
  const raw = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(raw))), r = raw / mag;
  const step = (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  const a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = a; v <= b + step / 2; v += step) ticks.push(Math.round(v * 1000) / 1000);
  return { lo: a, hi: b, ticks };
}
function pickTicks(n, k) { if (n <= k) return [...Array(n).keys()]; const out = []; for (let i = 0; i < k; i++) out.push(Math.round(i * (n - 1) / (k - 1))); return [...new Set(out)]; }
function dataTable(head, rows) {
  return `<details class="data"><summary>Voir les données</summary><div class="scroll"><table><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ''}>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ''}>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></details>`;
}
/* Courbes : cfg = { xs, xLabel(i, long), series:[{name,color,vals}], h, fmt, fmtTip, aria, dots, endLabels, zero } */
function lineChart(el, cfg) {
  const draw = () => {
    const W = Math.max(280, el.clientWidth || 600), H = cfg.h || 240;
    const padL = 42, padR = cfg.endLabels ? 104 : 14, padT = 14, padB = 26;
    const all = cfg.series.flatMap(s => s.vals.filter(v => v != null));
    if (!all.length) { el.innerHTML = ''; return; }
    let lo = Math.min(...all), hi = Math.max(...all);
    if (cfg.zero) lo = Math.min(0, lo);
    const ns = niceScale(lo, hi, 4);
    const x0 = cfg.xs[0], x1 = cfg.xs.length > 1 && cfg.xs[cfg.xs.length - 1] !== x0 ? cfg.xs[cfg.xs.length - 1] : x0 + 1;
    const X = v => cfg.xs.length > 1 ? padL + (v - x0) / (x1 - x0) * (W - padL - padR) : padL + (W - padL - padR) / 2;
    const Y = v => padT + (1 - (v - ns.lo) / (ns.hi - ns.lo)) * (H - padT - padB);
    let m = '';
    for (const t of ns.ticks) m += `<line x1="${padL}" x2="${W - padR}" y1="${R1(Y(t))}" y2="${R1(Y(t))}" stroke="var(--grid)"/><text x="${padL - 6}" y="${R1(Y(t) + 4)}" text-anchor="end">${esc(cfg.fmt ? cfg.fmt(t) : t)}</text>`;
    for (const i of pickTicks(cfg.xs.length, 5)) m += `<text x="${R1(X(cfg.xs[i]))}" y="${H - 6}" text-anchor="${cfg.xs.length === 1 ? 'middle' : i === 0 ? 'start' : i === cfg.xs.length - 1 ? 'end' : 'middle'}">${esc(cfg.xLabel(i))}</text>`;
    cfg.series.forEach(s => {
      let d = '', pen = false;
      s.vals.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + R1(X(cfg.xs[i])) + ',' + R1(Y(v)); pen = true; });
      m += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      if (cfg.dots) s.vals.forEach((v, i) => { if (v != null) m += `<circle cx="${R1(X(cfg.xs[i]))}" cy="${R1(Y(v))}" r="4.5" fill="${s.color}" stroke="var(--bg)" stroke-width="2"/>`; });
    });
    if (cfg.endLabels) {
      const ends = cfg.series.map(s => { let i = s.vals.length - 1; while (i >= 0 && s.vals[i] == null) i--; return i < 0 ? null : { s, x: X(cfg.xs[i]), y: Y(s.vals[i]), v: s.vals[i] }; }).filter(Boolean).sort((a, b) => a.y - b.y);
      for (let k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].ly < 16) ends[k].ly = ends[k - 1].ly + 16; else ends[k].ly = ends[k].y;
      if (ends[0]) ends[0].ly = ends[0].ly == null ? ends[0].y : ends[0].ly;
      ends.forEach(e => { if (e.ly == null) e.ly = e.y; m += `<line x1="${R1(e.x + 6)}" x2="${R1(W - padR + 4)}" y1="${R1(e.y)}" y2="${R1(e.ly)}" stroke="var(--axis)"/><text class="el" x="${R1(W - padR + 8)}" y="${R1(e.ly + 4)}">${esc(e.s.name)} ${esc(cfg.fmtTip ? cfg.fmtTip(e.v) : e.v)}</text>`; });
    }
    m += `<line class="xh" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--ink2)" visibility="hidden"/><rect class="hit" x="${padL}" y="${padT}" width="${Math.max(1, W - padL - padR)}" height="${H - padT - padB}" fill="transparent"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(cfg.aria || '')}">${m}</svg>`;
    const svg = el.firstChild, hit = svg.querySelector('.hit'), xh = svg.querySelector('.xh');
    hit.addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * W / r.width;
      let bi = 0, bd = 1e9;
      cfg.xs.forEach((v, i) => { const dd = Math.abs(X(v) - px); if (dd < bd) { bd = dd; bi = i; } });
      xh.setAttribute('x1', X(cfg.xs[bi])); xh.setAttribute('x2', X(cfg.xs[bi])); xh.setAttribute('visibility', 'visible');
      showTip(ev.clientX, ev.clientY, `<b>${esc(cfg.xLabel(bi, true))}</b>` + cfg.series.map(s => s.vals[bi] == null ? '' : `<br><i style="display:inline-block;width:14px;height:3px;border-radius:2px;background:${s.color};vertical-align:middle;margin-right:6px"></i><b>${esc(cfg.fmtTip ? cfg.fmtTip(s.vals[bi]) : s.vals[bi])}</b> ${esc(s.name)}`).join(''));
    });
    hit.addEventListener('pointerleave', () => { xh.setAttribute('visibility', 'hidden'); hideTip(); });
  };
  draw(); observe(el, draw);
}
/* Colonnes : cfg = { labels, long, vals, color, h, fmt, aria } */
function columnChart(el, cfg) {
  const draw = () => {
    const W = Math.max(280, el.clientWidth || 600), H = cfg.h || 220, padL = 42, padR = 8, padT = 22, padB = 26;
    const n = cfg.vals.length, ns = niceScale(0, Math.max(10, ...cfg.vals), 4);
    const band = (W - padL - padR) / n, bw = Math.min(24, band * 0.62);
    const Y = v => padT + (1 - v / ns.hi) * (H - padT - padB);
    let m = '';
    for (const t of ns.ticks) m += `<line x1="${padL}" x2="${W - padR}" y1="${R1(Y(t))}" y2="${R1(Y(t))}" stroke="var(--grid)"/><text x="${padL - 6}" y="${R1(Y(t) + 4)}" text-anchor="end">${esc(cfg.fmt(t))}</text>`;
    const every = Math.ceil(n / 6);
    const maxI = cfg.vals.indexOf(Math.max(...cfg.vals));
    cfg.vals.forEach((v, i) => {
      const cx = padL + band * i + band / 2, y = Y(v), h = Y(0) - y;
      if (v > 0) m += `<path d="${topRound(cx - bw / 2, y, bw, h, 4)}" fill="${cfg.color}"/>`;
      if (v > 0 && (i === n - 1 || i === maxI)) m += `<text class="el" x="${R1(cx)}" y="${R1(y - 6)}" text-anchor="middle">${esc(cfg.fmt(v))}</text>`;
      if ((n - 1 - i) % every === 0) m += `<text x="${R1(cx)}" y="${H - 6}" text-anchor="middle">${esc(cfg.labels[i])}</text>`;
      m += `<rect class="bh" data-i="${i}" x="${R1(padL + band * i)}" y="${padT}" width="${R1(band)}" height="${H - padT - padB}" fill="transparent"/>`;
    });
    m += `<line x1="${padL}" x2="${W - padR}" y1="${R1(Y(0)) + 0.5}" y2="${R1(Y(0)) + 0.5}" stroke="var(--axis)"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="${esc(cfg.aria || '')}">${m}</svg>`;
    el.firstChild.addEventListener('pointermove', ev => { const b = ev.target.closest('.bh'); if (!b) { hideTip(); return; } const i = +b.dataset.i; showTip(ev.clientX, ev.clientY, `<b>${esc(cfg.fmt(cfg.vals[i]))}</b> ${esc(cfg.unit || '')}<br>${esc(cfg.long[i])}`); });
    el.firstChild.addEventListener('pointerleave', hideTip);
  };
  draw(); observe(el, draw);
}
function zoneBar(tz) {
  const tot = tz.reduce((a, b) => a + b, 0) || 1;
  const parts = tz.map((s, i) => {
    if (s <= 0) return '';
    const pc = s / tot * 100, z = i + 1;
    const lab = `Zone ${z} : ${Z.fmtMin(s)} (${Math.round(pc)} %)`;
    return `<span tabindex="0" aria-label="${esc(lab)}" data-tip="${esc(lab)}" style="flex:${s} 1 0;background:var(--z${z});color:${ZTXT(z)}">${pc >= 9 ? Math.round(pc) + ' %' : ''}</span>`;
  }).join('');
  return `<div class="segbar" role="img" aria-label="Temps passé par zone">${parts}</div><div class="legend">${tz.map((s, i) => s > 0 ? `<span><i class="sq" style="background:var(--z${i + 1})"></i>Z${i + 1} ${esc(Z.ZONES[i + 1].court)}</span>` : '').join('')}</div>`;
}
function hrChart(el, series, zt) {
  const draw = () => {
    const W = Math.max(280, el.clientWidth || 600), H = 230, padL = 42, padR = 10, padT = 10, padB = 24;
    if (!series || series.length < 2) { el.innerHTML = ''; return; }
    const hrs = series.map(p => p[1]);
    const lo = Math.min(zt.zones[0].lo, ...hrs) - 4, hi = Math.max(zt.zones[4].lo + 8, ...hrs) + 4;
    const tEnd = series[series.length - 1][0] || 1;
    const X = s => padL + s / tEnd * (W - padL - padR), Y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
    let m = '';
    zt.zones.forEach(zn => {
      const a = Math.max(lo, zn.lo), b = Math.min(hi, zn.hi + 1);
      if (b > a) m += `<rect x="${padL}" y="${R1(Y(b))}" width="${W - padL - padR}" height="${R1(Y(a) - Y(b))}" fill="var(--z${zn.z})" opacity=".12"/><text x="${W - padR - 4}" y="${R1(Y(b) + 13)}" text-anchor="end">Z${zn.z}</text>`;
    });
    for (const t of niceScale(lo, hi, 4).ticks) if (t > lo && t < hi) m += `<text x="${padL - 6}" y="${R1(Y(t) + 4)}" text-anchor="end">${t}</text>`;
    const stepMin = tEnd / 60 <= 40 ? 5 : tEnd / 60 <= 100 ? 10 : 15;
    for (let t = 0; t <= tEnd / 60; t += stepMin) m += `<text x="${R1(X(t * 60))}" y="${H - 6}" text-anchor="${t === 0 ? 'start' : 'middle'}">${t === 0 ? '0' : t + '′'}</text>`;
    m += `<path d="${series.map((p, i) => (i ? 'L' : 'M') + R1(X(p[0])) + ',' + R1(Y(p[1]))).join('')}" fill="none" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round"/>`;
    m += `<line class="xh" x1="0" x2="0" y1="${padT}" y2="${H - padB}" stroke="var(--ink2)" visibility="hidden"/><rect class="hit" x="${padL}" y="${padT}" width="${W - padL - padR}" height="${H - padT - padB}" fill="transparent"/>`;
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" height="${H}" role="img" aria-label="Courbe de fréquence cardiaque">${m}</svg>`;
    const svg = el.firstChild, hit = svg.querySelector('.hit'), xh = svg.querySelector('.xh');
    hit.addEventListener('pointermove', ev => {
      const r = svg.getBoundingClientRect(), s = ((ev.clientX - r.left) * W / r.width - padL) / (W - padL - padR) * tEnd;
      let bi = 0, bd = 1e9;
      series.forEach((p, i) => { const d = Math.abs(p[0] - s); if (d < bd) { bd = d; bi = i; } });
      const p = series[bi];
      xh.setAttribute('x1', X(p[0])); xh.setAttribute('x2', X(p[0])); xh.setAttribute('visibility', 'visible');
      showTip(ev.clientX, ev.clientY, `<b>${p[1]} bpm</b> zone ${Z.zoneOf(p[1], zt)}<br>à ${Z.fmtClock(p[0])}`);
    });
    hit.addEventListener('pointerleave', () => { xh.setAttribute('visibility', 'hidden'); hideTip(); });
  };
  draw(); observe(el, draw);
}

/* ================= Rendu ================= */
function safeRender() {
  const a = document.activeElement;
  if (a && a.closest && a.closest('#main') && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)) { st.dirty = true; return; }
  render();
}
function render() {
  st.dirty = false;
  st.plan = computePlan();
  const v = st.view;
  if (v === 'aujourdhui') renderToday();
  else if (v === 'plan') renderPlan();
  else if (v === 'zones') renderZones();
  else if (v === 'muscu') renderMuscu();
  else if (v === 'estonie') renderSalle();
  else renderProgress();
  renderStatus();
}
function renderStatus() {
  let f = $('#foot');
  if (!f) { f = document.createElement('footer'); f.id = 'foot'; f.className = 'wrap status'; f.style.padding = '18px 0 40px'; $('#main').after(f); }
  f.innerHTML = `${esc(st.note || 'Tes données restent uniquement sur cet appareil.')} Version ${esc(APP_VERSION)}. <button class="btn quiet sm" data-act="checkupdate">Rechercher une mise à jour</button>`;
  const u = $('#upd');
  if (u) u.hidden = !st.updateReady || PL.on;
  const ib = $('#installBtn');
  if (ib) ib.hidden = !st.installEvt;
}
function sampleNote() {
  if (!st.profile.sample) return '';
  return `<div class="note"><div>Tes zones utilisent des valeurs d’exemple (FC max ${st.profile.fcMax}, FC repos ${st.profile.fcRepos || '–'}). Entre tes vraies valeurs pour que les cibles soient justes. <a href="#zones">Régler mes zones</a></div></div>`;
}
function statsBlock(w, zt) {
  return `<div class="stats">
    <div class="stat"><b>${Z.fmtMin(w.dur)}</b><span>durée</span></div>
    <div class="stat"><b>${zoneBadge(w.keyZ)} ${esc(keyZoneTxt(w, zt))}</b><span>zone clé</span></div>
    <div class="stat"><b>${frInt(w.expRpe * w.dur / 60)}</b><span>charge prévue (RPE × min)</span></div>
    ${w.level ? `<div class="stat"><b>${fr1(w.level)} / 10</b><span>niveau ${esc(CATN[w.cat].toLowerCase())}</span></div>` : ''}
  </div>`;
}
function sessionActions(s, w) {
  const canLight = !s.done && !['test', 'lthr'].includes(s.cat);
  return `<div class="actions row">
    <button class="btn go" data-act="start" data-key="${esc(s.key)}">Démarrer la séance</button>
    <button class="btn" data-act="fit" data-key="${esc(s.key)}">Envoyer sur mon Edge</button>
    ${canLight ? `<button class="btn" data-act="light" data-key="${esc(s.key)}">${st.light[s.key] ? 'Revenir à la version normale' : 'Version allégée'}</button>` : ''}
    <button class="btn quiet" data-act="detail" data-key="${esc(s.key)}">Détail des étapes</button>
    <button class="btn quiet" data-act="manual" data-key="${esc(s.key)}">Je l’ai faite sans l’appli</button>
  </div>`;
}

function renderToday() {
  const el = $('#v-aujourdhui'), t = Z.today(), zt = ZT(), plan = st.plan, start = startDate();
  const wk = weekOf(t);
  const todayS = plan.find(s => s.date === t);
  const nextS = plan.find(s => s.date > t && s.status === 'todo');
  const missed = plan.filter(s => s.status === 'missed' && Z.daysBetween(s.date, t) <= 3);
  let kicker, s, extra = '';
  if (todayS && todayS.status !== 'done' && todayS.status !== 'skip') { s = todayS; kicker = 'Séance du jour'; }
  else if (todayS) { s = nextS; kicker = nextS ? 'Séance du jour terminée. Prochaine : ' + Z.frDate(nextS.date) : 'Séance du jour terminée'; extra = 'done'; }
  else if (t < start) { s = plan[0]; kicker = 'Ton plan commence le ' + Z.frDate(start) + '. Première séance : ' + Z.frDate(plan[0].date); }
  else if (wk > 8) { s = null; kicker = 'Cycle terminé'; }
  else { s = nextS || missed[0]; kicker = s ? (s.status === 'missed' ? 'Séance manquée du ' + Z.frDate(s.date) : 'Repos aujourd’hui. Prochaine séance : ' + Z.frDate(s.date)) : 'Repos'; }
  const w = s ? sessW(s) : null;
  const heroBody = s ? `
      <div><div class="muted" style="font-weight:600">${esc(kicker)}</div>
      <div class="htitle">${esc(w.title)}${st.light[s.key] && !s.done ? ' <span class="chip jaune" style="vertical-align:middle;font-size:15px">Allégée</span>' : ''}</div>
      <p class="goal">${esc(goalText(w))}</p></div>
      ${statsBlock(w, zt)}
      <div class="profwrap"><div class="prof" id="todayProf"></div></div>
      ${sessionActions(s, w)}`
    : `<div><div class="muted" style="font-weight:600">${esc(kicker)}</div><div class="htitle">Bravo, 8 semaines bouclées</div>
       <p class="goal">Lance le cycle suivant : tes niveaux de départ reprennent là où tu en es.</p></div>
       <div class="row"><button class="btn go" data-act="newcycle">Commencer le cycle ${st.profile.cycle + 1}</button></div>`;
  const wkLabel = wk >= 1 && wk <= 8 ? `<span class="chip">Semaine ${wk} sur 8</span><span class="chip">${esc(Z.WEEKS[wk].bloc)}</span>` : '';
  el.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="day"><h1>${esc(cap(Z.frDate(t)))}</h1>${wkLabel}</div>
    ${sampleNote()}
    ${heroBody}
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Ta semaine</h2>
    <p class="lead">${wk >= 1 && wk <= 8 ? esc(Z.BLOC_TXT[Z.WEEKS[wk].bloc]) : 'Les séances prévues de ta première semaine.'}</p>
    ${weekStrip(t)}
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div>
      <h2>Forme du jour</h2>
      <p class="lead">Quatre questions avant de rouler (questionnaire de Hooper). 1 = très bien, 7 = très mal.</p>
      ${hooperForm(t)}
    </div>
    ${s ? `<div class="why"><h2>Pourquoi cette séance</h2><p>${esc(Z.WHY[w.cat].txt)}</p>${srcList(Z.WHY[w.cat].src)}</div>` : '<div></div>'}
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div>
      <h2>Séance libre en zone optimale</h2>
      <p class="lead">Pas envie de suivre le plan ? Choisis une zone et une durée : l’appli te guide et vérifie avec toi que tu restes dedans.</p>
      ${libreForm(zt)}
    </div>
    <div><h2>Rester dans la bonne zone</h2>${tipsList()}</div>
  </div></div>`;
  if (s) mountProfile($('#todayProf'), w.steps, { labels: true, axis: true, aria: 'Profil de la séance ' + w.title });
}
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
function srcList(keys) {
  if (!keys || !keys.length) return '';
  return `<ul class="srcs">${keys.map(k => Z.SOURCES[k] ? `<li><a href="${esc(Z.SOURCES[k].u)}" target="_blank" rel="noopener">${esc(Z.SOURCES[k].t)}</a></li>` : '').join('')}</ul>`;
}
function tipsList() {
  return `<ul class="tips">
    <li>Ton cardio met 1 à 2 minutes à se stabiliser après un changement d’effort : ne corrige pas la résistance dans la première minute d’une étape. Les ceintures réagissent aussi avec un peu de retard aux changements brusques.</li>
    <li>Trop bas : monte d’un cran de résistance ou accélère de 5 tr/min. Trop haut : baisse d’un cran ou pédale plus souple.</li>
    <li>Mets un ventilateur face à toi : à cardio égal, tu produis plus de travail et la dérive de chaleur est moindre.</li>
    <li>Garde un bidon à portée de main et bois régulièrement, surtout au-delà de 45 minutes.</li>
    <li>Sur ton Edge, choisis le profil Intérieur (GPS coupé) pour que la sortie s’enregistre correctement.</li>
  </ul>${srcList(['kth', 'fan'])}`;
}
function hooperForm(t) {
  const w = st.well.get(t) || {};
  const q = [['sommeil', 'Sommeil'], ['fatigue', 'Fatigue'], ['courbatures', 'Courbatures'], ['stress', 'Stress']];
  const adv = w.sum ? Z.hooperAdvice(w, w.restHr, st.profile.fcRepos) : null;
  const todayS = st.plan.find(s => s.date === t && !s.done);
  return `<form class="hooper" id="hooper">
    ${q.map(([k, l]) => `<div class="hq"><label for="h-${k}">${l}</label><input id="h-${k}" name="${k}" type="range" min="1" max="7" step="1" value="${w[k] || 3}"><output for="h-${k}">${w[k] || 3}</output></div>`).join('')}
    <div class="hq"><span></span><div class="scale"><span>très bien</span><span>très mal</span></div></div>
    <div class="row"><label class="f" style="flex:1 1 180px">FC au réveil, facultatif <small>allongé, avant de te lever</small><input name="restHr" type="number" inputmode="numeric" min="30" max="120" value="${w.restHr || ''}" placeholder="bpm"></label>
    <button class="btn sm" type="button" data-act="measure" data-f="hooper" data-n="restHr">Mesurer avec la ceinture</button>
    <button class="btn" type="submit">Évaluer ma forme</button></div>
    ${adv ? `<div class="verdict v${adv.level}">${esc(adv.text)}${adv.dHr != null ? ` FC au réveil : ${adv.dHr >= 0 ? '+' : ''}${adv.dHr} bpm par rapport à ta FC de repos.` : ''}</div>
      ${adv.level && todayS && !['test', 'lthr'].includes(todayS.cat) ? `<div class="row">${adv.level === 1 && !st.light[todayS.key] ? `<button type="button" class="btn" data-act="light" data-key="${esc(todayS.key)}">Passer en version allégée</button>` : ''}${adv.level === 2 ? `<button type="button" class="btn" data-act="startrecup">Faire 30 min en zone 1</button>` : ''}</div>` : ''}` : ''}
  </form>`;
}
function weekStrip(t) {
  const plan = st.plan, start = startDate();
  const wk = weekOf(t);
  const mon = wk >= 1 && wk <= 8 ? Z.addDays(start, (wk - 1) * 7) : (t < start ? start : Z.mondayOf(t));
  let html = '<div class="week7">';
  for (let i = 0; i < 7; i++) {
    const d = Z.addDays(mon, i), ss = plan.filter(s => s.date === d);
    const s = ss[0];
    const stt = s ? ({ done: '<span class="st ok">Faite</span>', skip: '<span class="st">Sautée</span>', missed: '<span class="st">Manquée</span>', today: '<span class="st">Aujourd’hui</span>', todo: '' })[s.status] : '<span class="st">Repos</span>';
    html += `<${s ? 'button type="button" data-act="detail" data-key="' + esc(s.key) + '"' : 'div'} class="dayc${s ? ' has' : ''}${d === t ? ' today' : ''}">
      <span class="small muted">${esc(Z.frShort(d))}</span>
      ${s ? `<b>${esc(SHORTN[s.cat])}</b><span class="small">${esc(Z.fmtMin(sessW(s).dur))}</span>` : ''}${stt}
    </${s ? 'button' : 'div'}>`;
  }
  return html + '</div>';
}
function libreForm(zt) {
  const z = st.libreZ || 2, m = st.libreM || 45;
  return `<div class="row" style="gap:16px;align-items:flex-end">
    <div><div class="small muted" style="margin-bottom:6px">Zone</div><div class="zpick">${[1, 2, 3, 4].map(k => `<button type="button" data-act="lz" data-z="${k}" aria-pressed="${k === z}" style="background:var(--z${k});color:${ZTXT(k)}">Z${k}<br><small style="font:600 12px Barlow">${zt.zones[k - 1].lo}–${zt.zones[k - 1].hi}</small></button>`).join('')}</div></div>
    <label class="f" style="width:150px">Durée<select id="libreM">${[20, 30, 45, 60, 75, 90, 120].map(v => `<option value="${v}"${v === m ? ' selected' : ''}>${v} min</option>`).join('')}</select></label>
    <button class="btn go" data-act="startlibre">Démarrer</button>
    <button class="btn" data-act="fitlibre">Envoyer sur mon Edge</button>
  </div>
  <p class="small muted" style="margin-top:10px">${esc(Z.ZONES[z].nom)} : ${esc(Z.ZONES[z].role)} La zone 5 n’est pas proposée en continu : elle se travaille en intervalles dans le plan.</p>`;
}

function renderPlan() {
  const el = $('#v-plan'), p = st.profile, plan = st.plan, t = Z.today(), start = startDate();
  const curW = weekOf(t);
  const weeks = [];
  for (let w = 1; w <= 8; w++) weeks.push(plan.filter(s => s.week === w));
  el.innerHTML = `
  <div class="sec" style="padding-top:26px"><div class="wrap">
    <div class="row" style="justify-content:space-between"><h1>Ton plan sur 8 semaines</h1><span class="chip">Cycle ${p.cycle}, du ${esc(Z.frDay(start))} au ${esc(Z.frDay(Z.addDays(start, 55)))}</span></div>
    <p class="lead" style="margin-top:8px">Une séance intense par semaine au maximum (deux si tu roules quatre fois), le reste en endurance : c’est la répartition « polarisée ». Les séances s’adaptent à ton ressenti après chaque sortie.</p>
    <form class="plan-set" id="planset">
      <label class="f">Début du plan <small>toujours un lundi</small><input type="date" name="start" value="${esc(start)}"></label>
      <div class="f"><span style="font-weight:600;font-size:15px">Séances par semaine</span><div class="seg" role="group" aria-label="Séances par semaine">${[2, 3, 4].map(n => `<button type="button" data-act="perweek" data-n="${n}" aria-pressed="${p.perWeek === n}">${n}</button>`).join('')}</div></div>
      <div class="f"><span style="font-weight:600;font-size:15px">Jours d’entraînement</span><div class="days" role="group" aria-label="Jours">${Z.JOURS_C.map((d, i) => `<button type="button" data-act="day" data-d="${i + 1}" aria-pressed="${p.days.includes(i + 1)}">${d}</button>`).join('')}</div></div>
      <label class="f">Heure habituelle <small>pour l’agenda</small><input type="time" name="time" value="${esc(p.time)}"></label>
      <label class="f">Durée max d’une séance<select name="maxMin">${[45, 60, 75, 90, 105, 120].map(v => `<option value="${v}"${v === p.maxMin ? ' selected' : ''}>${v} min</option>`).join('')}</select></label>
      <label class="f">Niveau de départ <small>réinitialise tes niveaux</small><select name="level">${[['debutant', 'Débutant'], ['intermediaire', 'Intermédiaire'], ['confirme', 'Confirmé']].map(([k, l]) => `<option value="${k}"${p.level === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
    </form>
    <div class="row" style="margin-top:16px">
      <button class="btn" data-act="fitall">Toutes les séances pour l’Edge (.zip)</button>
      <button class="btn" data-act="ics">Ajouter à mon agenda (.ics)</button>
      <button class="btn quiet" data-act="newcycle">Commencer un nouveau cycle</button>
    </div>
    <div class="weeks">
      ${weeks.map((ss, i) => {
        const W = Z.WEEKS[i + 1], mins = ss.reduce((a, s) => a + sessW(s).dur, 0);
        return `<div class="wk">
          <div><h3>Semaine ${i + 1}${curW === i + 1 ? ' <span class="chip jaune" style="vertical-align:middle">Cette semaine</span>' : ''}</h3>
          <div class="bt"><b>${esc(W.bloc)}</b>, ${esc(Z.fmtMin(mins))} prévues</div></div>
          <div class="sessions">${ss.map(s => sessTile(s)).join('')}</div>
        </div>`;
      }).join('')}
    </div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Tes niveaux</h2>
    <p class="lead">Comme les niveaux de progression des grandes applis : chaque séance réussie fait monter le niveau de sa catégorie, une séance trop dure le fait baisser. Les séances suivantes s’ajustent toutes seules.</p>
    <div class="levels">${[['end', 2], ['tempo', 3], ['seuil', 4], ['pma', 5]].map(([c, z]) => `<div class="lvl"><div class="hd"><span>${zoneBadge(z)} ${esc(CATN[c])}</span><b>${fr1(p.levels[c])}</b></div><div class="meter" role="img" aria-label="Niveau ${fr1(p.levels[c])} sur 10"><i style="width:${p.levels[c] * 10}%;background:var(--z${z})"></i></div></div>`).join('')}</div>
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div><h2>Comment le plan est construit</h2>
      <p>Semaines 1 et 2 : on mesure ton point de départ (test étalon, test de FC seuil) et on installe l’endurance. Semaine 3 : première séance au seuil. Semaine 4 : on allège pour assimiler, puis test étalon. Semaines 5 à 7 : PMA et seuil en alternance. Semaine 8 : on allège et on refait le test pour mesurer tes progrès.</p>
      ${srcList(['neal13', 'oliveira24', 'seiler13'])}</div>
    <div><h2>Sur ton Garmin Edge</h2>
      <p>Chaque séance s’exporte en fichier d’entraînement Garmin avec tes cibles cardio en bpm : l’Edge t’affiche la plage à tenir et bipe si tu en sors.</p>
      <ul class="tips"><li>Dézippe le fichier téléchargé.</li><li>Sur le site Garmin Connect : Entraînement et planification, Entraînements, Importer, puis envoie la séance vers ton Edge.</li><li>Ou par câble : copie le .fit dans le dossier Garmin/NewFiles de l’Edge, éjecte, et retrouve la séance dans Entraînement, Entraînements. Si une seule apparaît, copie les fichiers un par un.</li><li>Réexporte après avoir changé tes zones.</li></ul>
    </div>
  </div></div>`;
}
function sessTile(s) {
  const w = sessW(s);
  const stt = { done: ['done', 'Faite'], skip: ['skip', 'Sautée'], missed: ['missed', 'Pas faite'], today: ['', 'Aujourd’hui'], todo: ['', ''] }[s.status];
  const extra = s.done && s.done.rpe != null && s.status === 'done' ? `, RPE ${s.done.rpe}` : '';
  return `<button type="button" class="sess" data-act="detail" data-key="${esc(s.key)}">
    <span class="top2"><span>${esc(Z.frShort(s.date))}</span><span>${esc(Z.fmtMin(w.dur))}</span></span>
    <span class="nm">${esc(w.title)}</span>
    ${miniProfile(w.steps, 'Profil ' + w.title)}
    <span class="stt ${stt[0]}">${esc([stt[1] + extra, st.light[s.key] && !s.done ? 'Version allégée' : ''].filter(Boolean).join(', '))}</span>
  </button>`;
}

function renderZones() {
  const el = $('#v-zones'), p = st.profile, zt = ZT();
  const lo = zt.zones[0].lo - 6, hi = zt.max + 2;
  const pos = v => ((v - lo) / (hi - lo) * 100).toFixed(1);
  el.innerHTML = `
  <div class="sec" style="padding-top:26px"><div class="wrap">
    <div class="row" style="justify-content:space-between"><h1>Tes zones cardio</h1><span class="chip">${esc(Z.METHODS[zt.method].nom)}</span></div>
    <p class="lead" style="margin-top:8px">La « zone optimale » dépend de la séance : l’appli t’indique à chaque étape la plage à tenir. En pratique, la majorité de ton temps se passe en zone 2.</p>
    ${sampleNote()}
    <div class="cols" style="margin-top:18px;align-items:start">
      <div class="ladder" role="list">
        ${[5, 4, 3, 2, 1].map(z => { const Zn = zt.zones[z - 1], I = Z.ZONES[z]; return `<div class="rung" role="listitem">
          <div class="zn z${z}">Z${z}</div>
          <div><div class="hd"><span class="nm">${esc(I.nom)}</span><span class="bpm">${z === 1 ? '&lt; ' + (Zn.hi + 1) : z === 5 ? '≥ ' + Zn.lo : Zn.lo + '–' + Zn.hi} <small>bpm</small></span></div>
          <div class="ds">${esc(zt.pctTxt[z - 1])} de ta ${esc(Z.METHODS[zt.method].base)}. Ressenti ${esc(I.rpe)} sur 10, ${esc(I.parole.toLowerCase())}. ${esc(I.role)}</div>
          <div class="track" aria-hidden="true"><i style="left:${pos(Math.max(lo, Zn.lo))}%;width:${(pos(Zn.hi + 1) - pos(Math.max(lo, Zn.lo))).toFixed(1)}%;background:var(--z${z})"></i></div></div>
        </div>`; }).join('')}
      </div>
      <div>
        <form id="zoneform" class="grid2">
          <label class="f">FC max <small>la plus haute vue à fond</small><input name="fcMax" type="number" inputmode="numeric" min="130" max="230" value="${p.fcMax}" required></label>
          <div style="display:grid;gap:6px"><label class="f">FC au repos <small>le matin, allongé</small><input name="fcRepos" type="number" inputmode="numeric" min="30" max="110" value="${p.fcRepos || ''}"></label><button class="btn sm" type="button" data-act="measure" data-f="zoneform" data-n="fcRepos">Mesurer avec la ceinture (1 min)</button></div>
          <label class="f">FC seuil <small>résultat du test 30 min</small><input name="lthr" type="number" inputmode="numeric" min="100" max="220" value="${p.lthr || ''}" placeholder="facultatif"></label>
          <label class="f">Méthode<select name="method">${[['auto', 'Automatique (la plus précise dispo)'], ['lthr', 'FC seuil (Friel)'], ['karvonen', 'Réserve cardiaque'], ['pct', '% de la FC max (Garmin par défaut)']].map(([k, l]) => `<option value="${k}"${p.method === k ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
          <label class="f">Âge <small>seulement pour estimer la FC max</small><input name="age" type="number" inputmode="numeric" min="12" max="90" value="${p.age || ''}"></label>
          <div class="f" style="align-content:end"><button type="button" class="btn" data-act="tanaka">Estimer ma FC max</button></div>
          <div class="row" style="grid-column:1/-1"><button class="btn go" type="submit">Enregistrer mes zones</button></div>
        </form>
        <p class="small muted" style="margin-top:12px">FC max : prends la plus haute valeur vue sur tes sorties Strava ou Garmin lors d’un effort à fond (fin de bosse, sprint). La formule 208 − 0,7 × âge n’est qu’une estimation, à une dizaine de battements près.</p>
        ${srcList(['tanaka'])}
      </div>
    </div>
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div><h2>Les mêmes zones sur ton Edge</h2>
      <p>Dans Garmin Connect : Paramètres utilisateur, Zones de fréquence cardiaque, Vélo. Choisis « bpm » et recopie ces bornes : ton Edge affichera les mêmes numéros de zone que l’appli.</p>
      <table class="garmin"><thead><tr><th>Zone</th><th class="n">De</th><th class="n">À</th></tr></thead><tbody>${zt.zones.map(zn => `<tr><td>${zoneBadge(zn.z)} ${esc(Z.ZONES[zn.z].nom)}</td><td class="n">${zn.lo}</td><td class="n">${zn.hi}</td></tr>`).join('')}</tbody></table>
    </div>
    <div><h2>Les deux tests du plan</h2>
      <p><b>Test étalon (semaines 1, 4 et 8).</b> Trois paliers à braquet, résistance et cadence fixes (métronome à 85 tr/min). Tu notes ton cardio en fin de palier et 60 s après l’arrêt. Si ta forme progresse, le cardio baisse sur les mêmes paliers. Garde exactement les mêmes réglages à chaque fois : même braquet, même cran de résistance, même pression de pneu, même ventilateur.</p>
      ${srcList(['lamberts11', 'hims', 'schimpchen'])}
      <p style="margin-top:12px"><b>Test FC seuil (semaine 2).</b> 30 minutes seul, à fond mais régulier. Ta FC moyenne des 20 dernières minutes devient ta FC seuil et tes zones passent en méthode Friel, la plus précise pour le vélo.</p>
      ${srcList(['friel'])}
    </div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Toutes les sources</h2>
    <p class="lead">Les choix de l’appli s’appuient sur ces études et références.</p>
    ${srcList(Object.keys(Z.SOURCES))}
  </div></div>`;
}

function renderProgress() {
  const el = $('#v-progres'), t = Z.today(), zt = ZT();
  const log = [...st.log.values()].filter(e => e.date).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ts || 0) - (b.ts || 0)));
  const done = log.filter(e => e.result !== 'skip');
  const totMin = done.reduce((a, e) => a + (e.doneMin || 0), 0);
  const from = log.length ? Z.addDays(log[0].date, -1) : Z.addDays(t, -30);
  const pmc = Z.pmcSeries(log, from, t);
  const last = pmc[pmc.length - 1] || { ctl: 0, atl: 0 };
  const fs = Z.formState(last.ctl, last.atl);
  const planned = st.plan.filter(s => s.date <= t);
  const reg = planned.length ? Math.round(planned.filter(s => s.status === 'done').length / planned.length * 100) : null;
  const month = t.slice(0, 7);
  const tests = done.filter(e => e.cat === 'test' && e.test && (e.test.p1 || e.test.p2 || e.test.p3));
  const lthrs = done.filter(e => e.lthr);
  el.innerHTML = `
  <div class="sec" style="padding-top:26px"><div class="wrap">
    <h1>Tes progrès</h1>
    <div class="tiles" style="margin-top:16px">
      <div class="tile"><span>Séances faites</span><b>${done.length}</b><small>${done.filter(e => e.date.slice(0, 7) === month).length} ce mois-ci</small></div>
      <div class="tile"><span>Temps sur le home trainer</span><b>${esc(Z.fmtMin(totMin * 60))}</b><small>au total</small></div>
      <div class="tile"><span>Forme</span><b>${fs.pct == null ? '–' : (fs.pct > 0 ? '+' : '') + Math.round(fs.pct) + ' %'}</b><small>${esc(fs.label)}</small></div>
      <div class="tile"><span>Régularité du cycle</span><b>${reg == null ? '–' : reg + ' %'}</b><small>des séances prévues jusqu’à aujourd’hui</small></div>
    </div>
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div><h2>Test étalon</h2>
      <p class="lead">À réglages identiques, un cardio plus bas sur un palier veut dire une meilleure forme.</p>
      ${tests.length ? `<div class="legend"><span><i style="background:var(--o1)"></i>Palier 1</span><span><i style="background:var(--o2)"></i>Palier 2</span><span><i style="background:var(--o3)"></i>Palier 3</span></div><div class="chart" id="cTest"></div>
        ${dataTable(['Date', 'Palier 1', 'Palier 2', 'Palier 3', 'Récup. 1 min'], tests.map(e => [Z.frDay(e.date), e.test.p1 || '–', e.test.p2 || '–', e.test.p3 || '–', e.test.hrr != null ? e.test.hrr : '–']))}
        ${testVerdict(tests)}`
        : `<div class="empty">Ton premier test étalon apparaîtra ici. ${nextOf('test')}</div>`}
    </div>
    <div><h2>FC seuil</h2>
      <p class="lead">Elle bouge peu ; ce qui change, c’est ce que tu produis à ce cardio.</p>
      ${lthrs.length ? `<table><thead><tr><th>Date</th><th class="n">FC seuil</th></tr></thead><tbody>${lthrs.map(e => `<tr><td>${esc(Z.frDay(e.date))}</td><td class="n">${e.lthr} bpm</td></tr>`).join('')}</tbody></table>` : `<div class="empty">Aucun test de FC seuil enregistré. ${nextOf('lthr')}</div>`}
    </div>
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div><h2>Charge par semaine</h2><p class="lead">Somme des « RPE × minutes » de chaque séance (méthode de Foster).</p><div class="chart" id="cLoad"></div>${srcList(['foster'])}</div>
    <div><h2>Condition et fatigue</h2><p class="lead">La condition suit ta charge sur 6 semaines, la fatigue sur 7 jours. La forme, c’est l’écart entre les deux.</p>
      ${pmc.some(d => d.load > 0) ? `<div class="chart" id="cPmc"></div>${dataTable(['Date', 'Charge', 'Condition', 'Fatigue'], pmc.filter((d, i) => i % 7 === 0 || i === pmc.length - 1).map(d => [Z.frDay(d.date), d.load, Math.round(d.ctl), Math.round(d.atl)]))}${srcList(['forme'])}` : '<div class="empty">Enregistre tes premières séances pour voir ces courbes.</div>'}
    </div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Importer une sortie de ton Edge</h2>
    <p class="lead">Dépose le fichier .fit de ta séance (ou le .zip « Exporter l’original » de Garmin Connect, ou l’original exporté depuis Strava) : temps dans chaque zone, dérive cardiaque, et paliers du test remplis tout seuls.</p>
    <label class="drop" id="drop"><input type="file" id="fitfile" accept=".fit,.zip,.gz,application/octet-stream" hidden><b>Choisir un fichier .fit ou .zip</b><span class="small muted">ou glisse-le ici</span></label>
    <div id="impres"></div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Historique</h2>
    ${log.length ? `<div class="scroll"><table class="stack hist"><thead><tr><th>Date</th><th>Séance</th><th class="n">Durée</th><th class="n">RPE</th><th class="n">Charge</th><th class="n">FC moy.</th><th>Résultat</th></tr></thead><tbody>
      ${log.slice().reverse().map(e => `<tr class="click" data-act="entry" data-id="${esc(e.id)}" tabindex="0"><td>${esc(Z.frDay(e.date))}</td><td>${esc(e.name || '')}</td><td class="n">${e.doneMin ? e.doneMin + ' min' : '–'}</td><td class="n">${e.rpe != null ? e.rpe : '–'}</td><td class="n">${e.load || '–'}</td><td class="n">${e.avgHr || '–'}</td><td>${esc(e.result === 'skip' ? 'Sautée' : (Z.RESULTS[e.result] || {}).txt || '')}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Aucune séance enregistrée pour l’instant.</div>'}
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Tes données</h2>
    <p class="lead">Tes séances sont enregistrées uniquement sur cet appareil : rien n’est envoyé ailleurs. Exporte une sauvegarde de temps en temps, c’est aussi comme ça que tu passes tes données sur un autre appareil.</p>
    <div class="row"><button class="btn" data-act="backup">Exporter une sauvegarde (.json)</button><label class="btn quiet" style="cursor:pointer">Restaurer une sauvegarde<input type="file" id="restore" accept=".json,application/json" hidden></label></div>
  </div></div>`;
  if (tests.length) {
    lineChart($('#cTest'), {
      xs: tests.map(e => Z.daysBetween(tests[0].date, e.date)), xLabel: (i, l) => l ? Z.frDate(tests[i].date) : Z.frDay(tests[i].date),
      series: [{ name: 'Palier 1', color: 'var(--o1)', vals: tests.map(e => e.test.p1 || null) }, { name: 'Palier 2', color: 'var(--o2)', vals: tests.map(e => e.test.p2 || null) }, { name: 'Palier 3', color: 'var(--o3)', vals: tests.map(e => e.test.p3 || null) }],
      h: 230, fmt: v => v, fmtTip: v => v + ' bpm', dots: true, endLabels: true, aria: 'Cardio en fin de chaque palier du test étalon, test après test'
    });
  }
  const wl = Z.weeklyLoads(log, 12, t);
  columnChart($('#cLoad'), { vals: wl.map(w => w.load), labels: wl.map(w => Z.frDay(w.week)), long: wl.map(w => 'Semaine du ' + Z.frDay(w.week) + ', ' + w.n + ' séance' + (w.n > 1 ? 's' : '')), color: 'var(--s1)', fmt: v => frInt(v), unit: 'points de charge', aria: 'Charge d’entraînement par semaine, 12 dernières semaines' });
  if (pmc.some(d => d.load > 0)) {
    const tail = pmc.slice(-84);
    lineChart($('#cPmc'), {
      xs: tail.map((d, i) => i), xLabel: (i, l) => l ? Z.frDate(tail[i].date) : Z.frDay(tail[i].date),
      series: [{ name: 'Condition', color: 'var(--s1)', vals: tail.map(d => Math.round(d.ctl)) }, { name: 'Fatigue', color: 'var(--s2)', vals: tail.map(d => Math.round(d.atl)) }],
      h: 230, fmt: v => v, fmtTip: v => v, endLabels: true, zero: true, aria: 'Condition et fatigue au fil des jours'
    });
  }
  renderImport();
}
function nextOf(cat) {
  const s = st.plan.find(x => x.cat === cat && x.status === 'todo');
  return s ? `Prévu le ${esc(Z.frDate(s.date))}. <a href="#plan" data-act="detail" data-key="${esc(s.key)}">Voir la séance</a>` : '';
}
function testVerdict(tests) {
  if (tests.length < 2) return '<p class="small muted" style="margin-top:8px">Il faudra au moins deux tests pour mesurer une évolution.</p>';
  const a = tests[0].test, b = tests[tests.length - 1].test;
  const parts = [];
  for (const k of ['p1', 'p2', 'p3']) if (a[k] && b[k]) parts.push(`palier ${k[1]} : ${b[k] - a[k] > 0 ? '+' : ''}${b[k] - a[k]} bpm`);
  const better = ['p2', 'p3'].filter(k => a[k] && b[k] && b[k] < a[k]).length;
  return `<p style="margin-top:10px"><b>${better ? 'Tu progresses' : 'Pas encore de baisse nette'}</b> depuis ton premier test : ${esc(parts.join(', '))}. Une différence de 1 à 3 bpm reste dans la marge de variation normale d’un jour à l’autre.</p>`;
}

/* ================= Import d'un fichier .fit ================= */
async function readFit(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  const fit = await Z.fitFromFile(file.name, u8);
  const act = Z.parseFit(fit);
  const a = Z.analyze(act, ZT(), st.profile.fcMax);
  if (a.error) throw new Error(a.error);
  return { act, a, name: file.name };
}
async function handleFit(file) {
  const box = $('#impres');
  if (box) box.innerHTML = '<p class="muted">Lecture du fichier…</p>';
  try { st.imp = await readFit(file); } catch (e) { st.imp = null; if (box) box.innerHTML = `<div class="note"><div>${esc(e.message || 'Fichier illisible.')}</div></div>`; return; }
  renderImport();
}
function candidates(date) {
  return st.plan.filter(s => Math.abs(Z.daysBetween(s.date, date)) <= 3 && s.status !== 'done');
}
function renderImport() {
  const box = $('#impres');
  if (!box || !st.imp) return;
  const { a } = st.imp, zt = ZT();
  const cands = candidates(a.date);
  const best = cands.slice().sort((x, y) => Math.abs(Z.daysBetween(x.date, a.date)) - Math.abs(Z.daysBetween(y.date, a.date)))[0];
  box.innerHTML = `<div style="margin-top:18px">
    <h3>Sortie du ${esc(Z.frDate(a.date))}</h3>
    <div class="kv"><div><span>Durée</span><b>${esc(Z.fmtMin(a.dur))}</b></div><div><span>FC moyenne</span><b>${a.avg} bpm</b></div><div><span>FC max</span><b>${a.max} bpm</b></div><div><span>TRIMP (Edwards)</span><b>${a.trimp}</b></div>${a.drift != null ? `<div><span>Dérive cardiaque</span><b>${a.drift > 0 ? '+' : ''}${fr1(a.drift)} %</b></div>` : ''}</div>
    ${a.max > st.profile.fcMax ? `<div class="note"><div>Nouvelle FC max observée : <b>${a.max} bpm</b> (ton profil : ${st.profile.fcMax}). <button class="btn sm" data-act="setmax" data-v="${a.max}">Mettre à jour ma FC max</button></div></div>` : ''}
    <div class="chart" id="cImpHr" style="margin-top:10px"></div>
    ${zoneBar(a.tz)}
    ${a.drift != null ? `<p class="small muted">Dérive : écart de FC moyenne entre la 1re et la 2e moitié de la séance. Sur une endurance à résistance constante, moins de 5 % est bon signe ; plus de 10 %, c’était trop dur ou trop chaud.</p>` : ''}
    <form id="impform" class="grid2" style="margin-top:12px">
      <label class="f" style="grid-column:1/-1">Associer à<select name="key">${cands.map(s => `<option value="${esc(s.key)}"${best && best.key === s.key ? ' selected' : ''}>${esc(Z.frDate(s.date))} : ${esc(sessW(s).title)}</option>`).join('')}<option value=""${best ? '' : ' selected'}>Séance hors plan</option></select></label>
      <label class="f">RPE de la séance (0 à 10)<input name="rpe" type="number" min="0" max="10" step="1" value="${suggestRpe(a)}" required></label>
      <label class="f">Résultat<select name="result">${Object.entries(Z.RESULTS).map(([k, v]) => `<option value="${k}"${k === 'ok' ? ' selected' : ''}>${v.txt}</option>`).join('')}</select></label>
      <div class="row" style="grid-column:1/-1"><button class="btn go" type="submit">Enregistrer cette sortie</button><button class="btn quiet" type="button" data-act="impcancel">Annuler</button></div>
    </form>
  </div>`;
  hrChart($('#cImpHr'), a.series, zt);
}
function suggestRpe(a) { const pc = a.avg / st.profile.fcMax; return pc >= 0.85 ? 7 : pc >= 0.78 ? 5 : pc >= 0.7 ? 4 : 3; }
async function saveImport(form) {
  const { act, a } = st.imp, fd = new FormData(form);
  const key = fd.get('key'), rpe = Z.clamp(num(fd.get('rpe'), 5), 0, 10), result = fd.get('result');
  const s = key ? st.plan.find(x => x.key === key) : null;
  const w = s ? sessW(s) : null;
  const min = Math.round(a.dur / 60);
  const e = {
    id: uid(), key: s ? s.key : null, slot: s ? s.slot : null, cat: s ? s.cat : 'libre', level: w ? w.level : 0, light: !!(s && st.light[s.key]),
    date: a.date, name: w ? w.title : 'Sortie importée', plannedMin: w ? Math.round(w.dur / 60) : null, doneMin: min, rpe, load: Z.sRPE(min, rpe), result,
    avgHr: a.avg, maxHr: a.max, fit: { tz: a.tz, trimp: a.trimp, drift: a.drift, series: a.series }, ts: Date.now()
  };
  if (w && (w.cat === 'test' || w.cat === 'lthr')) {
    const ex = Z.extractTest(act, w);
    if (ex && w.cat === 'test') e.test = ex;
    if (ex && w.cat === 'lthr' && ex.lthr && ex.lthr < st.profile.fcMax) { e.lthr = ex.lthr; st.profile.lthr = ex.lthr; st.profile.method = 'lthr'; st.profile.sample = false; await saveProfile(); }
  }
  if (s && s.cat in st.profile.levels) { st.profile.levels = Z.applyResult(st.profile.levels, s.cat, result); await saveProfile(); }
  await saveEntry(e);
  st.imp = null;
  toast(e.lthr ? 'Sortie enregistrée. Nouvelle FC seuil : ' + e.lthr + ' bpm, zones mises à jour.' : 'Sortie enregistrée.');
  render();
}

/* ================= Boîtes de dialogue ================= */
const dlg = () => $('#dlg');
function openDialog(html, onOpen) {
  $('#dlgc').innerHTML = html;
  const d = dlg();
  if (!d.open) { try { d.showModal(); } catch (e) { d.setAttribute('open', ''); } }
  if (onOpen) onOpen();
}
function closeDialog() { const d = dlg(); if (d.open) d.close(); hideTip(); }
function confirmBox(title, text, okLabel, onOk) {
  openDialog(`<div class="dh"><h2>${esc(title)}</h2><button class="x" data-act="close" aria-label="Fermer">×</button></div>
    <div class="db"><p>${esc(text)}</p><div class="row"><button class="btn go" data-act="confirm-ok">${esc(okLabel)}</button><button class="btn quiet" data-act="close">Annuler</button></div></div>`);
  st.confirmOk = onOk;
}
function stepsTable(w, zt) {
  const rows = [];
  for (const b of w.blocks) {
    if (b.rep) { rows.push(`<tr><td>${esc(b.name)}</td><td class="n">${b.rep} × 45 s</td><td>${zoneBadge(5)} / ${zoneBadge(1)}</td><td>${esc('30 s fort, 15 s souple, au ressenti')}</td></tr>`); continue; }
    rows.push(`<tr><td>${esc(b.name)}</td><td class="n">${esc(Z.fmtStep(b.d))}</td><td>${zoneBadge(b.z)}</td><td>${esc(rangeTxt(b, zt))}<br><span class="small muted">${esc(b.cue || '')}</span></td></tr>`);
  }
  return `<div class="scroll"><table class="steps stack"><thead><tr><th>Étape</th><th class="n">Durée</th><th>Zone</th><th>Cible et consigne</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function openDetail(key) {
  const s = st.plan.find(x => x.key === key);
  if (!s) return;
  const w = sessW(s), zt = ZT();
  const status = { done: 'Faite', skip: 'Sautée', missed: 'Pas faite', today: 'Aujourd’hui', todo: 'À venir' }[s.status];
  openDialog(`<div class="dh"><div><div class="row small muted"><span>${esc(cap(Z.frDate(s.date)))}</span><span class="chip">Semaine ${s.week}, ${esc(s.bloc)}</span><span class="chip">${esc(status)}</span></div><h2 style="margin-top:6px">${esc(w.title)}</h2></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>
    <div class="db">
      <p style="margin:0">${esc(goalText(w))}</p>
      ${statsBlock(w, zt)}
      <div class="prof" id="dlgProf" style="height:200px"></div>
      ${s.done && s.done.result !== 'skip' ? `<div class="note"><div>Faite le ${esc(Z.frDate(s.done.date))} : ${s.done.doneMin} min, RPE ${s.done.rpe}${s.done.avgHr ? ', FC moyenne ' + s.done.avgHr + ' bpm' : ''}. <a href="#progres" data-act="entry" data-id="${esc(s.done.id)}">Voir le détail</a></div></div>` : ''}
      <div class="row">${s.status !== 'done' ? `<button class="btn go" data-act="start" data-key="${esc(s.key)}">Démarrer</button>` : ''}
        <button class="btn" data-act="fit" data-key="${esc(s.key)}">Envoyer sur mon Edge</button>
        ${!s.done && !['test', 'lthr'].includes(s.cat) ? `<button class="btn" data-act="light" data-key="${esc(s.key)}">${st.light[s.key] ? 'Version normale' : 'Version allégée'}</button>` : ''}
        ${!s.done ? `<button class="btn quiet" data-act="manual" data-key="${esc(s.key)}">Je l’ai faite sans l’appli</button><button class="btn quiet" data-act="skip" data-key="${esc(s.key)}">Sauter</button>` : ''}</div>
      ${stepsTable(w, zt)}
      <div class="why"><h3>Pourquoi</h3><p>${esc(Z.WHY[w.cat].txt)}</p>${srcList(Z.WHY[w.cat].src)}</div>
    </div>`, () => mountProfile($('#dlgProf'), w.steps, { labels: true, axis: true, aria: 'Profil ' + w.title }));
}
function rpeField(v) {
  const L = ['Repos', 'Très très facile', 'Facile', 'Modéré', 'Un peu dur', 'Dur', 'Dur+', 'Très dur', 'Très dur+', 'Presque max', 'Maximal'];
  return `<label class="f">Effort de la séance (RPE) : <output id="rpeo">${v} sur 10, ${esc(L[v].toLowerCase())}</output>
    <input type="range" name="rpe" min="0" max="10" step="1" value="${v}" data-labels="${esc(JSON.stringify(L))}"></label>
    <div class="rpe-l"><span>0 repos</span><span>5 dur</span><span>10 maximal</span></div>`;
}
function openEnd(ctx) {
  /* ctx : { w, meta:{key,slot,cat,level,light,date}, doneMin, completed, checks } */
  st.endCtx = ctx; st.endFit = null;
  const w = ctx.w, isT = w.cat === 'test', isL = w.cat === 'lthr';
  const exp = w.expRpe, sugg = Z.suggestResult(exp, exp, ctx.completed);
  const ck = ctx.checks || [];
  const cnt = r => ck.filter(c => c.r === r).length;
  const su = st.profile.testSetup || {};
  const pre = {};
  let liveTxt = '';
  if (ctx.samples && ctx.samples.length >= 30) {
    const a = Z.analyzeSamples(ctx.samples, ZT(), st.profile.fcMax);
    if (!a.error) {
      st.endFit = { a, live: true };
      pre.avgHr = a.avg; pre.maxHr = a.max;
      const segs = ctx.segs && ctx.segs.length ? ctx.segs : [[0, 0]];
      const comp = Z.compliance(ctx.samples, w, segs, ZT());
      ctx.comp = comp;
      const tot = comp.low + comp.in + comp.high;
      liveTxt = `Cardio enregistré par la ceinture : moyenne <b>${a.avg}</b> bpm, max <b>${a.max}</b> bpm.` + (tot >= 60 ? ` Temps dans la zone visée : <b>${Math.round(comp.in / tot * 100)} %</b> (${Math.round(comp.low / tot * 100)} % en dessous, ${Math.round(comp.high / tot * 100)} % au-dessus).` : '');
      if (isT || isL) {
        const ex = Z.extractTestFromSamples(ctx.samples, w, segs, ctx.total);
        if (ex && isT) { pre.p1 = ex.p1; pre.p2 = ex.p2; pre.p3 = ex.p3; if (ex.hrr != null && ex.p3 != null) pre.hr60 = ex.p3 - ex.hrr; }
        if (ex && isL && ex.lthr != null) pre.lthr = ex.lthr;
      }
    }
  }
  const v = k => (pre[k] != null ? ` value="${pre[k]}"` : '');
  openDialog(`<div class="dh"><div><div class="small muted">${esc(ctx.completed ? 'Séance terminée' : 'Enregistrer la séance')}</div><h2>${esc(w.title)}</h2></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>
  <form class="db" id="endform">
    ${liveTxt ? `<p style="margin:0">${liveTxt}</p>` : ''}
    ${ck.length ? `<p style="margin:0">Vérifications de zone : <b>${cnt('in')}</b> dans la zone, ${cnt('low')} en dessous, ${cnt('high')} au-dessus.</p>` : ''}
    <div class="grid2">
      <label class="f">Durée réalisée (min)<input name="doneMin" type="number" min="1" max="400" value="${ctx.doneMin}" required></label>
      <label class="f">FC moyenne <small>${pre.avgHr ? 'mesurée par la ceinture' : 'lue sur l’Edge'}</small><input name="avgHr" type="number" min="40" max="230" placeholder="facultatif"${v('avgHr')}></label>
      <label class="f">FC max<input name="maxHr" type="number" min="40" max="240" placeholder="facultatif"${v('maxHr')}></label>
    </div>
    ${rpeField(exp)}
    <div class="f"><span style="font-weight:600;font-size:15px">Comment ça s’est passé ?</span><div class="radios" id="resRadios">${Object.entries(Z.RESULTS).map(([k, v]) => `<label><input type="radio" name="result" value="${k}"${k === sugg ? ' checked' : ''}>${v.txt}</label>`).join('')}</div>
      <small class="muted">Facile ou réussie fait monter ton niveau, très dure le garde, pas finie le baisse.</small></div>
    ${isT ? `<fieldset style="border:1px solid var(--line);border-radius:10px;padding:12px 14px"><legend style="font-weight:600;padding:0 6px">Test étalon</legend>
      <p class="small muted" style="margin-top:0">${pre.p1 ? 'Valeurs calculées à partir de la ceinture : vérifie-les.' : 'FC moyenne des 30 dernières secondes de chaque palier (sur l’Edge, un tour par étape), puis FC 60 s après l’arrêt.'}</p>
      <div class="grid2"><label class="f">Palier 1<input name="p1" type="number" min="60" max="230"${v('p1')}></label><label class="f">Palier 2<input name="p2" type="number" min="60" max="230"${v('p2')}></label><label class="f">Palier 3<input name="p3" type="number" min="60" max="230"${v('p3')}></label><label class="f">FC à 60 s de l’arrêt<input name="hr60" type="number" min="40" max="230"${v('hr60')}></label></div>
      <div class="grid2" style="margin-top:10px"><label class="f">Braquet A<input name="g1" type="text" value="${esc(su.p1)}" placeholder="ex. 50×19"></label><label class="f">Braquet B<input name="g2" type="text" value="${esc(su.p2)}" placeholder="ex. 50×17"></label><label class="f">Braquet C<input name="g3" type="text" value="${esc(su.p3)}" placeholder="ex. 50×15"></label><label class="f">Résistance<input name="res" type="text" value="${esc(su.resist)}" placeholder="ex. cran 3"></label></div>
    </fieldset>` : ''}
    ${isL ? `<fieldset style="border:1px solid var(--line);border-radius:10px;padding:12px 14px"><legend style="font-weight:600;padding:0 6px">Test FC seuil</legend>
      <label class="f">FC moyenne des 20 dernières minutes <small>${pre.lthr ? 'mesurée par la ceinture' : 'sur l’Edge : le tour « 10–30 min »'}</small><input name="lthr" type="number" min="100" max="220"${v('lthr')}></label>
      <label class="row small" style="margin-top:8px"><input type="checkbox" name="applyLthr" checked style="width:20px;height:20px"> Recalculer mes zones avec cette FC seuil</label>
    </fieldset>` : ''}
    <label class="f">Importer le .fit de l’Edge <small>facultatif : remplit les champs et ajoute la courbe</small><input type="file" id="endfit" accept=".fit,.zip,.gz"></label>
    <div id="endfitres" class="small"></div>
    <label class="f">Notes<textarea name="notes" placeholder="Sensations, réglages, chaleur…"></textarea></label>
    <div class="row"><button class="btn go" type="submit">Enregistrer</button><button class="btn quiet" type="button" data-act="close">Ne pas enregistrer</button></div>
  </form>`);
}
async function submitEnd(form) {
  const ctx = st.endCtx, fd = new FormData(form), w = ctx.w;
  const doneMin = Math.round(Z.clamp(num(fd.get('doneMin'), 1), 1, 400));
  const rpe = Z.clamp(Math.round(num(fd.get('rpe'), w.expRpe)), 0, 10);
  const result = fd.get('result') || 'ok';
  const m = ctx.meta || {};
  const e = {
    id: m.entryId || uid(), key: m.key || null, slot: m.slot || null, cat: w.cat, level: w.level || 0, light: !!m.light,
    date: m.date || Z.today(), name: w.title, plannedMin: Math.round(w.dur / 60), doneMin, rpe, load: Z.sRPE(doneMin, rpe), result,
    avgHr: num(fd.get('avgHr'), null), maxHr: num(fd.get('maxHr'), null), notes: String(fd.get('notes') || '').slice(0, 1000), ts: Date.now()
  };
  const ck = ctx.checks || [];
  if (ck.length) e.checks = { in: ck.filter(c => c.r === 'in').length, low: ck.filter(c => c.r === 'low').length, high: ck.filter(c => c.r === 'high').length };
  if (st.endFit) { const a = st.endFit.a; e.fit = { tz: a.tz, trimp: a.trimp, drift: a.drift, series: a.series, live: !!st.endFit.live }; if (!e.avgHr) e.avgHr = a.avg; if (!e.maxHr) e.maxHr = a.max; }
  if (ctx.comp && ctx.comp.low + ctx.comp.in + ctx.comp.high > 0) e.compliance = ctx.comp;
  if (w.cat === 'test') {
    const p1 = num(fd.get('p1'), null), p2 = num(fd.get('p2'), null), p3 = num(fd.get('p3'), null), hr60 = num(fd.get('hr60'), null);
    if (p1 || p2 || p3) e.test = { p1, p2, p3, hrr: p3 && hr60 ? p3 - hr60 : null };
    st.profile.testSetup = Object.assign({}, st.profile.testSetup, { p1: String(fd.get('g1') || '').slice(0, 30), p2: String(fd.get('g2') || '').slice(0, 30), p3: String(fd.get('g3') || '').slice(0, 30), resist: String(fd.get('res') || '').slice(0, 30) });
  }
  let msg = 'Séance enregistrée.';
  if (w.cat === 'lthr') {
    const l = num(fd.get('lthr'), null);
    if (l && l > 90 && l < st.profile.fcMax) { e.lthr = Math.round(l); if (fd.get('applyLthr')) { st.profile.lthr = e.lthr; st.profile.method = 'lthr'; st.profile.sample = false; msg = 'Séance enregistrée. Zones recalculées avec ta FC seuil de ' + e.lthr + ' bpm.'; } }
  }
  if (e.maxHr && e.maxHr > st.profile.fcMax) msg += ' FC max plus haute que ton profil : pense à la mettre à jour dans Zones.';
  if (w.cat in st.profile.levels) {
    const before = st.profile.levels[w.cat];
    st.profile.levels = Z.applyResult(st.profile.levels, w.cat, result);
    const after = st.profile.levels[w.cat];
    if (after !== before) msg += ' Niveau ' + CATN[w.cat].toLowerCase() + ' : ' + fr1(before) + ' → ' + fr1(after) + '.';
  }
  await saveProfile();
  await saveEntry(e);
  if (m.key) delete st.light[m.key];
  closeDialog(); toast(msg); render();
}
function openEntry(id) {
  const e = st.log.get(id);
  if (!e) return;
  const zt = ZT();
  openDialog(`<div class="dh"><div><div class="small muted">${esc(cap(Z.frDate(e.date)))}</div><h2>${esc(e.name || 'Séance')}</h2></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>
  <div class="db">
    <div class="kv"><div><span>Durée</span><b>${e.doneMin || '–'} min</b></div><div><span>RPE</span><b>${e.rpe != null ? e.rpe : '–'}</b></div><div><span>Charge</span><b>${e.load || 0}</b></div><div><span>FC moy. / max</span><b>${e.avgHr || '–'} / ${e.maxHr || '–'}</b></div>${e.fit && e.fit.drift != null ? `<div><span>Dérive</span><b>${e.fit.drift > 0 ? '+' : ''}${fr1(e.fit.drift)} %</b></div>` : ''}${e.fit ? `<div><span>TRIMP</span><b>${e.fit.trimp}</b></div>` : ''}</div>
    ${e.test ? `<p>Test étalon : palier 1 <b>${e.test.p1 || '–'}</b>, palier 2 <b>${e.test.p2 || '–'}</b>, palier 3 <b>${e.test.p3 || '–'}</b> bpm${e.test.hrr != null ? `, récupération en 1 min <b>${e.test.hrr}</b> bpm` : ''}.</p>` : ''}
    ${e.lthr ? `<p>FC seuil mesurée : <b>${e.lthr} bpm</b>.</p>` : ''}
    ${e.checks ? `<p>Vérifications de zone : ${e.checks.in} dans la zone, ${e.checks.low} en dessous, ${e.checks.high} au-dessus.</p>` : ''}
    ${e.fit && e.fit.series ? `<div class="chart" id="entHr"></div>${zoneBar(e.fit.tz)}` : ''}
    ${e.notes ? `<p><b>Notes :</b> ${esc(e.notes)}</p>` : ''}
    <form id="entform" class="grid2" data-id="${esc(e.id)}">
      <label class="f">RPE<input name="rpe" type="number" min="0" max="10" value="${e.rpe != null ? e.rpe : ''}"></label>
      <label class="f">Durée (min)<input name="doneMin" type="number" min="1" max="400" value="${e.doneMin || ''}"></label>
      <div class="row" style="grid-column:1/-1"><button class="btn" type="submit">Corriger</button><button class="btn quiet" type="button" data-act="delentry" data-id="${esc(e.id)}">Supprimer cette séance</button></div>
    </form>
  </div>`, () => { if (e.fit && e.fit.series) hrChart($('#entHr'), e.fit.series, zt); });
}

/* ================= Lecteur de séance ================= */
const PL = { on: false };
let plTimer = 0, wakeLock = null;
const ICON = {
  pause: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><rect x="3" y="2" width="4" height="14" rx="1" fill="currentColor"/><rect x="11" y="2" width="4" height="14" rx="1" fill="currentColor"/></svg>',
  play: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M4 2l12 7-12 7z" fill="currentColor"/></svg>',
  next: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M2 2l9 7-9 7zM12 2h3v14h-3z" fill="currentColor"/></svg>',
  prev: '<svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M16 2l-9 7 9 7zM3 2h3v14H3z" fill="currentColor"/></svg>'
};
function openPlayer(w, meta) {
  audio();
  Object.assign(PL, { on: true, w, meta: meta || {}, steps: w.steps, i: 0, el: 0, total: 0, running: true, last: performance.now(), checks: [], checkAt: null, prompt: false, promptUntil: 0, fb: '', fbUntil: 0, said: {}, metroNext: 0, beepKey: '', endArm: 0, samples: [], lastSec: -1, segs: [], outDir: null, outSince: 0, alertAt: -1e9, alerted: false });
  renderStatus();
  const p = $('#player');
  p.innerHTML = `
  <div class="pl-top"><h2>${esc(w.title)}</h2><span class="tt" id="pl-tt"></span><span class="sp"></span><button class="btn sm bt" data-act="bt" id="pl-bt"></button><button class="btn sm" data-act="pl-end" id="pl-endb">Terminer</button></div>
  <div class="pl-main">
    <div class="pl-zone" id="pl-zone"><div class="zl" id="pl-zl"></div><div class="bpm" id="pl-bpm"></div><div class="zn2" id="pl-zn"></div></div>
    <div class="pl-info"><div class="pl-live" id="pl-live" hidden><span class="lv" id="pl-lv"></span><span class="ls" id="pl-ls" data-s="none"></span></div><p class="pl-livehint" id="pl-livehint">Sans ceinture : suis ton cardio sur l’Edge. <button class="btn sm" data-act="bt">Connecter la ceinture</button></p><div class="pl-step" id="pl-step"></div><div class="pl-clock" id="pl-clock" aria-live="off"></div><div class="pl-cue" id="pl-cue"></div><div class="pl-next" id="pl-next"></div></div>
  </div>
  <div class="pl-check" id="pl-check" aria-live="polite"><strong>Ton cardio ?</strong><button class="lo" data-act="ck" data-r="low">Sous la zone</button><button class="in" data-act="ck" data-r="in">Dans la zone</button><button class="hi" data-act="ck" data-r="high">Au-dessus</button><input id="pl-hr" type="number" inputmode="numeric" min="40" max="230" placeholder="ou tape-le" aria-label="Ton cardio en bpm"><button class="btn sm" data-act="ck-hr">OK</button></div>
  <div class="pl-strip" id="pl-strip"></div>
  <div class="pl-ctl">
    <button class="btn go" data-act="pl-pause" id="pl-pp">${ICON.pause} Pause</button>
    <button class="btn" data-act="pl-prev" aria-label="Étape précédente">${ICON.prev}<span class="long"> Étape précédente</span><span class="short">Préc.</span></button>
    <button class="btn" data-act="pl-next" aria-label="Étape suivante">${ICON.next}<span class="long"> Étape suivante</span><span class="short">Suiv.</span></button>
    <button class="btn" data-act="pl-tog" data-k="voice" aria-pressed="${st.profile.voice}">Voix</button>
    <button class="btn" data-act="pl-tog" data-k="beeps" aria-pressed="${st.profile.beeps}">Bips</button>
    <button class="btn" data-act="pl-tog" data-k="checks" aria-pressed="${st.profile.checks}"><span class="long">Vérifs de zone</span><span class="short">Vérifs</span></button>
    <button class="btn" data-act="pl-tog" data-k="metronome" aria-pressed="${st.profile.metronome}">Métronome</button>
    <button class="btn" data-act="pl-fs">Plein écran</button>
  </div>
  <div class="pl-hint">Clavier : Espace pour la pause, N étape suivante, B étape précédente. Pendant une vérif : flèche bas (sous), Entrée (dans), flèche haut (au-dessus), ou tape ton cardio.</div>`;
  p.hidden = false;
  document.body.style.overflow = 'hidden';
  drawStrip();
  lockScreen();
  renderBt();
  stepStart(true, true);
  clearInterval(plTimer);
  plTimer = setInterval(plTick, 100);
  plDraw();
}
function lockScreen() {
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => { wakeLock = l; }).catch(() => {}); } catch (e) { /* ignoré */ }
}
document.addEventListener('visibilitychange', () => { if (PL.on && document.visibilityState === 'visible') lockScreen(); });
function drawStrip() {
  const el = $('#pl-strip');
  const W = Math.max(300, el.clientWidth - 2);
  el.innerHTML = profileMarkup(PL.steps, W, 84, { axis: true, cursor: true, aria: 'Avancement de la séance' });
  PL.stripW = W;
}
function stepSpeech(s, zt) {
  const dur = s.d >= 60 ? (Math.floor(s.d / 60) + (Math.floor(s.d / 60) > 1 ? ' minutes' : ' minute') + (s.d % 60 ? ' ' + (s.d % 60) : '')) : s.d + ' secondes';
  let z;
  if (s.kind === 'stop') z = 'Arrête de pédaler et reste assis.';
  else if (s.kind === 'test') z = s.cad ? 'Charge fixe, cadence ' + s.cad + '.' : 'À fond et régulier.';
  else { const r = Z.stepRange(s, zt); z = r ? 'Zone ' + s.z + ', de ' + r[0] + ' à ' + r[1] + '.' : 'Au ressenti.'; }
  const cue = (s.cue || '').split(/[.:]/)[0];
  return s.name.replace('/', ' sur ') + ', ' + dur + '. ' + z + (cue ? ' ' + cue + '.' : '');
}
function firstCheck(s) {
  if (btLive()) return null;
  if (!st.profile.checks || s.d < 150 || s.short || !Z.stepRange(s, ZT()) || !(s.kind === 'work' || s.kind === 'steady')) return null;
  const t = s.kind === 'work' ? 120 : 150;
  return t <= s.d - 30 ? t : null;
}
function stepStart(live, first) {
  const s = PL.steps[PL.i];
  PL.segs.push([PL.i, Math.round(PL.total)]);
  PL.outDir = null; PL.alerted = false;
  hideCheck(false);
  PL.checkAt = firstCheck(s);
  PL.fb = ''; PL.metroNext = 0;
  if (live) {
    if (s.short) { if (s.kind === 'work') { beep(1046, 0.12, 0.3); beep(1046, 0.12, 0.3, 0.16); } else beep(523, 0.25, 0.22); }
    else { beep(880, 0.12, 0.26); beep(1175, 0.22, 0.28, 0.14); speak((first ? 'C’est parti. ' : '') + stepSpeech(s, ZT())); }
  }
  drawStatic();
}
function drawStatic() {
  const s = PL.steps[PL.i], zt = ZT(), nx = PL.steps[PL.i + 1];
  const zone = $('#pl-zone');
  let zl, bpm, zn, bg, fg;
  if (s.kind === 'stop') { zl = 'Arrêt'; bpm = 'Stop'; zn = 'Reste assis sans pédaler. Note ton cardio à 60 s.'; bg = '#2a3038'; fg = '#f2f4f6'; }
  else if (s.kind === 'test') { zl = s.cad ? 'Charge fixe' : 'Contre-la-montre'; bpm = s.cad ? s.cad + '<small> tr/min</small>' : 'À fond'; zn = s.cad ? 'Garde braquet, résistance et cadence. Note le cardio des 30 dernières secondes.' : 'Le plus fort possible sur 30 min, régulier.'; bg = '#2a3038'; fg = '#f2f4f6'; }
  else if (s.short) { zl = 'Au ressenti'; bpm = s.kind === 'work' ? '9<small> sur 10</small>' : 'Souple'; zn = s.kind === 'work' ? 'Fort, cadence haute, sans sprinter.' : 'Récupère sans arrêter de pédaler.'; bg = s.kind === 'work' ? 'var(--z5)' : 'var(--z1)'; fg = ZTXT(s.kind === 'work' ? 5 : 1); }
  else { const r = Z.stepRange(s, zt); zl = 'Zone ' + s.z + (s.part === 'bas' ? ', bas de zone' : s.part === 'haut' ? ', haut de zone' : ''); bpm = r ? r[0] + '–' + r[1] + '<small> bpm</small>' : '–'; zn = Z.ZONES[s.z].nom + '. ' + Z.ZONES[s.z].parole + '.'; bg = 'var(--z' + s.z + ')'; fg = ZTXT(s.z); }
  zone.style.background = bg; zone.style.color = fg;
  $('#pl-zl').textContent = zl; $('#pl-bpm').innerHTML = bpm; $('#pl-zn').textContent = zn;
  $('#pl-step').textContent = s.group ? s.group + ' : ' + s.name + ' (' + s.rep + ')' : s.name;
  $('#pl-next').innerHTML = nx ? `Ensuite : <b>${esc(nx.group ? nx.group + ', ' + nx.name : nx.name)}</b>, ${esc(Z.fmtStep(nx.d))}, ${esc(rangeTxt(nx, zt))}` : 'Dernière étape';
}
function plDraw() {
  if (!PL.on) return;
  const s = PL.steps[PL.i], rem = Math.max(0, s.d - PL.el);
  $('#pl-clock').textContent = Z.fmtClock(Math.ceil(rem - 0.001));
  const totalPlan = PL.w.dur;
  $('#pl-tt').textContent = Z.fmtClock(PL.total) + ' / ' + Z.fmtClock(totalPlan) + (PL.running ? '' : ' en pause');
  const now = performance.now();
  const cue = $('#pl-cue');
  if (PL.fb && now < PL.fbUntil) { cue.textContent = PL.fb; cue.classList.add('fb'); }
  else { cue.textContent = s.cue || ''; cue.classList.remove('fb'); }
  const x = (s.t0 + Math.min(PL.el, s.d)) / totalPlan * PL.stripW;
  const cur = $('#pl-cur'), done = $('#pl-done');
  if (cur) { cur.setAttribute('x1', R1(x)); cur.setAttribute('x2', R1(x)); }
  if (done) done.setAttribute('width', R1(x));
}
function plTick() {
  if (!PL.on) return;
  const now = performance.now(), dt = (now - PL.last) / 1000;
  PL.last = now;
  if (PL.running) { PL.el += dt; PL.total += dt; }
  while (PL.running && PL.el >= PL.steps[PL.i].d) {
    if (PL.i >= PL.steps.length - 1) { PL.el = PL.steps[PL.i].d; plDraw(); plFinish(true); return; }
    const over = PL.el - PL.steps[PL.i].d;
    PL.i++; PL.el = over;
    stepStart(over < 2, false);
  }
  const s = PL.steps[PL.i], rem = s.d - PL.el;
  const sec = Math.floor(PL.total);
  if (PL.running && sec !== PL.lastSec && btLive()) { PL.lastSec = sec; PL.samples.push([sec, BT.hr]); }
  liveCoach(s, now);
  if (PL.running && s.d >= 10) {
    const c = Math.ceil(rem);
    if (c >= 1 && c <= 3) { const k = PL.i + ':' + c; if (PL.beepKey !== k) { PL.beepKey = k; beep(660, 0.09, 0.2); } }
  }
  if (PL.running && s.kind === 'work' && !s.short && s.d >= 240 && rem <= 60 && !PL.said['lm' + PL.i]) { PL.said['lm' + PL.i] = 1; speak('Dernière minute.'); }
  if (PL.running && PL.checkAt != null && PL.el >= PL.checkAt) { showCheck(); PL.checkAt = PL.checkAt + 180 <= s.d - 30 ? PL.checkAt + 180 : null; }
  if (PL.prompt && now > PL.promptUntil) hideCheck(true);
  metro(s);
  if (PL.endArm && now > PL.endArm) { PL.endArm = 0; const b = $('#pl-endb'); if (b) b.textContent = 'Terminer'; }
  plDraw();
}
function liveCoach(s, now) {
  const box = $('#pl-live');
  if (!box) return;
  if (!btLive()) {
    PL.outDir = null;
    if (BT.state === 'off') { box.hidden = true; return; }
    box.hidden = false;
    const lv0 = $('#pl-lv'), ls0 = $('#pl-ls');
    if (lv0.textContent !== '––bpm') lv0.innerHTML = '––<small>bpm</small>';
    const t0 = BT.state === 'on' ? 'Pas de signal : humidifie la sangle' : (BT.state === 'lost' ? 'Reconnexion…' : 'Connexion…');
    if (ls0.textContent !== t0) { ls0.dataset.s = 'none'; ls0.textContent = t0; }
    return;
  }
  box.hidden = false;
  PL.checkAt = null;
  const r = (s.kind === 'work' || s.kind === 'steady') && !s.short ? Z.stepRange(s, ZT()) : null;
  const hr = BT.hr;
  const state = !r ? 'none' : hr < r[0] ? 'low' : hr > r[1] ? 'high' : 'in';
  const lv = $('#pl-lv'), txt = hr + '<small>bpm</small>';
  if (lv.innerHTML !== txt) lv.innerHTML = txt;
  const ls = $('#pl-ls');
  if (ls.dataset.s !== state) { ls.dataset.s = state; ls.textContent = { low: 'Trop bas', high: 'Trop haut', in: 'Dans la zone', none: 'Ton cardio' }[state]; }
  if (!PL.running || !r || PL.el < 90) { PL.outDir = null; return; }
  if (state === 'in') {
    PL.outDir = null;
    if (PL.alerted && now - PL.alertAt > 5000) { PL.alerted = false; speak('C’est bon, tu es dans la zone.'); PL.fb = 'Parfait, tu es revenu dans la zone.'; PL.fbUntil = now + 5000; }
    return;
  }
  if (PL.outDir !== state) { PL.outDir = state; PL.outSince = now; return; }
  if (now - PL.outSince >= (state === 'high' ? 15000 : 20000) && now - PL.alertAt >= 60000) {
    PL.alertAt = now; PL.alerted = true;
    const msg = state === 'low' ? (s.kind === 'work' ? 'Trop bas : ajoute un cran ou accélère un peu.' : 'Un peu bas : ajoute un cran de résistance.') : 'Trop haut : enlève un cran et pédale plus souple.';
    PL.fb = msg; PL.fbUntil = now + 8000;
    if (state === 'low') { beep(660, 0.14, 0.26); beep(880, 0.18, 0.26, 0.2); } else { beep(660, 0.14, 0.26); beep(440, 0.18, 0.26, 0.2); }
    speak(msg);
  }
}
function metro(s) {
  const a = actx;
  if (!a || !PL.running || !st.profile.metronome || !s.cad) { PL.metroNext = 0; return; }
  const period = 60 / s.cad;
  if (!PL.metroNext || PL.metroNext < a.currentTime) PL.metroNext = a.currentTime + 0.05;
  while (PL.metroNext < a.currentTime + 0.25) { beepAt(1600, 0.03, 0.16, PL.metroNext); PL.metroNext += period; }
}
function showCheck() {
  PL.prompt = true; PL.promptUntil = performance.now() + 20000;
  $('#pl-check').classList.add('on');
  beep(523, 0.08, 0.18); beep(523, 0.08, 0.18, 0.14);
}
function hideCheck() { PL.prompt = false; const c = $('#pl-check'); if (c) c.classList.remove('on'); const i = $('#pl-hr'); if (i) i.value = ''; }
function answer(r, hr) {
  const s = PL.steps[PL.i];
  PL.checks.push({ i: PL.i, s: Math.round(PL.el), r, hr: hr || null });
  const msg = { low: s.kind === 'work' ? 'Monte d’un cran de résistance ou accélère un peu la cadence.' : 'Ajoute un cran de résistance, sans forcer.', high: 'Baisse d’un cran ou pédale plus souple, et respire.', in: 'Parfait, garde exactement ça.' }[r];
  PL.fb = (hr ? hr + ' bpm : ' : '') + msg; PL.fbUntil = performance.now() + 7000;
  speak(msg);
  hideCheck();
  plDraw();
}
function answerHr() {
  const v = num($('#pl-hr').value, null);
  if (!v) return;
  const r = Z.stepRange(PL.steps[PL.i], ZT());
  answer(!r ? 'in' : v < r[0] ? 'low' : v > r[1] ? 'high' : 'in', Math.round(v));
}
function plPause() {
  PL.running = !PL.running; PL.last = performance.now();
  const b = $('#pl-pp');
  b.innerHTML = PL.running ? ICON.pause + ' Pause' : ICON.play + ' Reprendre';
  if (PL.running) audio();
  plDraw();
}
function plJump(d) {
  const ni = PL.i + d;
  if (ni < 0) { PL.el = 0; plDraw(); return; }
  if (ni >= PL.steps.length) { plFinish(true); return; }
  PL.i = ni; PL.el = 0; stepStart(true, false); plDraw();
}
function plClose() {
  PL.on = false; clearInterval(plTimer);
  try { if (wakeLock) wakeLock.release(); } catch (e) { /* ignoré */ }
  wakeLock = null;
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (e) { /* ignoré */ }
  try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* ignoré */ }
  $('#player').hidden = true; $('#player').innerHTML = '';
  document.body.style.overflow = '';
  renderStatus();
}
function plFinish(completed) {
  const ctx = { w: PL.w, meta: PL.meta, doneMin: Math.max(1, Math.round(PL.total / 60)), completed, checks: PL.checks.slice(), samples: PL.samples.slice(), segs: PL.segs.slice(), total: Math.round(PL.total) };
  if (completed) { beep(880, 0.15, 0.3); beep(1175, 0.15, 0.3, 0.18); beep(1568, 0.3, 0.3, 0.36); speak('Séance terminée. Bravo.'); }
  plClose();
  openEnd(ctx);
}

/* ================= Exports ================= */
const rand32 = () => (Math.floor(Math.random() * 0xFFFFFFF0) + 1) >>> 0;
const safe = s => Z.ascii(s).replace(/[^A-Za-z0-9 ._-]+/g, ' ').replace(/\s+/g, ' ').trim();
const LISEZ = d => '﻿Séances Zone Optimale pour Garmin Edge\r\n\r\n1. Dézippe ce dossier (le plus simple : sur ton PC).\r\n2. Garmin Connect (site web) : Entraînement et planification > Entraînements > Importer. Choisis un fichier .fit, puis envoie la séance vers ton Edge.\r\n   Ou par câble USB : branche l’Edge, ouvre Garmin > NewFiles et copies-y les fichiers .fit. Éjecte l’Edge : les séances apparaissent dans Entraînement > Entraînements. Si une seule apparaît, copie les fichiers un par un.\r\n3. Sur l’Edge, choisis le profil Intérieur (GPS coupé) avant de lancer la séance.\r\n\r\nLes cibles cardio correspondent à tes zones du ' + d + '. Réexporte les séances si tu changes tes zones.\r\n';
function fitFor(s, w, n) {
  const name = (s ? 'S' + s.week + ' ' : '') + w.short;
  return { file: safe((s ? 'S' + s.week + '-' + s.idx + ' ' : '') + w.short).replace(/ /g, '_') + '.fit', data: Z.encodeWorkoutFit(w, ZT(), { serial: rand32(), created: Z.fitNow() + (n || 0), number: n || 0, name }) };
}
async function exportOne(s, w) {
  const f = fitFor(s, w, 0);
  await saveFile(f.file, new Blob([f.data], { type: 'application/octet-stream' }));
}
async function exportAll() {
  const items = st.plan.filter(s => !s.done);
  if (!items.length) { toast('Aucune séance à venir dans ce cycle.'); return; }
  const files = items.map((s, i) => { const f = fitFor(s, sessW(s), i); return { name: f.file, data: f.data }; });
  files.push({ name: 'LISEZ-MOI.txt', data: new TextEncoder().encode(LISEZ(Z.frDate(Z.today()))) });
  await saveFile('Seances_cycle_' + st.profile.cycle + '.zip', Z.zipStore(files));
}
async function exportIcs() {
  const p = st.profile, zt = ZT();
  const ev = st.plan.map(s => {
    const w = sessW(s);
    const desc = w.steps.filter((x, i, a) => !x.short || i === a.findIndex(y => y.group === x.group)).map(x => '- ' + (x.group ? x.group + ' (30/15)' : x.name) + ' : ' + Z.fmtStep(x.d) + (x.group ? '' : ', ' + rangeTxt(x, zt))).join('\n');
    return { uid: s.key + '-' + st.profile.cycle + '@zone-optimale', start: Z.icsLocal(s.date, p.time), end: Z.icsLocal(s.date, p.time, Math.round(w.dur / 60)), title: 'Home trainer : ' + w.title, desc: goalText(w) + '\n\n' + desc };
  });
  await saveFile('Plan_home_trainer_cycle_' + p.cycle + '.ics', Z.icsCalendar(ev));
}
async function backup() {
  const data = JSON.stringify({ app: 'zone-optimale', version: 1, exported: new Date().toISOString(), profile: st.profile, muscu: st.mu, salle: st.sa, log: [...st.log.values()], well: [...st.well.values()] }, null, 1);
  await saveFile('Zone_Optimale_sauvegarde_' + Z.today() + '.json', data);
}
async function restore(file) {
  try {
    const o = JSON.parse(await file.text());
    if (!o || o.app !== 'zone-optimale') throw new Error();
    confirmBox('Restaurer cette sauvegarde ?', `Elle contient ${(o.log || []).length} séances de vélo${o.muscu && o.muscu.log ? ' et ' + o.muscu.log.length + ' séances de muscu' : ''}. Les séances déjà présentes avec le même identifiant seront remplacées.`, 'Restaurer', async () => {
      st.profile = Z.normProfile(o.profile); await saveProfile();
      if (o.muscu) { st.mu = MU.norm(o.muscu); await saveMu(); }
      if (o.salle) { st.sa = SALLE.norm(o.salle); await saveSalle(); }
      for (const e of o.log || []) if (e && e.id) await saveEntry(e);
      for (const w of o.well || []) if (w && w.date) await saveWell(w);
      toast('Sauvegarde restaurée.'); render();
    });
  } catch (e) { toast('Ce fichier n’est pas une sauvegarde Zone Optimale.'); }
}

/* ================= Événements ================= */
function planKey(k) { return st.plan.find(s => s.key === k); }
function startPlanned(s) {
  const w = sessW(s);
  closeDialog();
  openPlayer(w, { key: s.key, slot: s.slot, cat: s.cat, level: w.level, light: !!st.light[s.key], date: Z.today() });
}
document.addEventListener('click', async ev => {
  const a = ev.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act, key = a.dataset.key;
  if (a.tagName === 'A' && act !== 'entry' && act !== 'detail') return;
  switch (act) {
    case 'start': { const s = planKey(key); if (s) startPlanned(s); break; }
    case 'detail': ev.preventDefault(); openDetail(key); break;
    case 'close': closeDialog(); break;
    case 'confirm-ok': { const f = st.confirmOk; st.confirmOk = null; closeDialog(); if (f) await f(); break; }
    case 'light': { st.light[key] = !st.light[key]; if (dlg().open) openDetail(key); render(); break; }
    case 'fit': { const s = planKey(key); if (s) await exportOne(s, sessW(s)); break; }
    case 'manual': { const s = planKey(key); if (!s) break; const w = sessW(s); closeDialog(); openEnd({ w, meta: { key: s.key, slot: s.slot, cat: s.cat, level: w.level, light: !!st.light[s.key], date: s.date <= Z.today() ? s.date : Z.today() }, doneMin: Math.round(w.dur / 60), completed: true, checks: [] }); break; }
    case 'skip': { const s = planKey(key); if (!s) break; confirmBox('Sauter cette séance ?', 'Elle sera notée comme sautée, sans charge. Tes niveaux ne changent pas.', 'Sauter', async () => { await saveEntry({ id: uid(), key: s.key, slot: s.slot, cat: s.cat, level: s.w.level, date: s.date, name: s.w.title, result: 'skip', load: 0, doneMin: 0, ts: Date.now() }); render(); }); break; }
    case 'entry': ev.preventDefault(); openEntry(a.dataset.id); break;
    case 'delentry': { const id = a.dataset.id; confirmBox('Supprimer cette séance ?', 'Elle disparaît de ton historique et de tes courbes. Cette action est définitive.', 'Supprimer', async () => { await deleteEntry(id); toast('Séance supprimée.'); render(); }); break; }
    case 'startrecup': openPlayer(Z.wRecup(true), { cat: 'recup', date: Z.today() }); break;
    case 'lz': st.libreZ = +a.dataset.z; render(); break;
    case 'startlibre': { const m = +($('#libreM') || {}).value || 45; st.libreM = m; openPlayer(Z.wLibre(st.libreZ || 2, m), { cat: 'libre', date: Z.today() }); break; }
    case 'fitlibre': { const m = +($('#libreM') || {}).value || 45; await exportOne(null, Z.wLibre(st.libreZ || 2, m)); break; }
    case 'perweek': st.profile.perWeek = +a.dataset.n; st.profile.days = Z.pickDays(st.profile.perWeek, st.profile.days); await saveProfile('Plan mis à jour.'); render(); break;
    case 'day': {
      const d = +a.dataset.d, p = st.profile;
      let days = p.days.includes(d) ? p.days.filter(x => x !== d) : [...p.days, d];
      if (days.length > p.perWeek) days = days.slice(days.length - p.perWeek);
      if (days.length < p.perWeek) { toast('Choisis ' + p.perWeek + ' jours : ajoute un autre jour.'); p.days = days.sort((x, y) => x - y); render(); break; }
      p.days = days.sort((x, y) => x - y); await saveProfile('Jours mis à jour.'); render(); break;
    }
    case 'fitall': await exportAll(); break;
    case 'ics': await exportIcs(); break;
    case 'backup': await backup(); break;
    case 'newcycle': confirmBox('Commencer un nouveau cycle ?', 'Un nouveau plan de 8 semaines démarre lundi prochain, avec tes niveaux actuels. Ton historique est conservé.', 'Commencer', async () => { st.profile.cycle += 1; st.profile.startDate = Z.addDays(Z.mondayOf(Z.today()), 7); await saveProfile('Nouveau cycle prêt.'); render(); }); break;
    case 'tanaka': {
      const f = $('#zoneform'), age = num(f.age.value, null);
      if (!age) { toast('Indique ton âge pour estimer ta FC max.'); f.age.focus(); break; }
      f.fcMax.value = Math.round(208 - 0.7 * age); toast('Estimation : ' + f.fcMax.value + ' bpm, à une dizaine de battements près. Enregistre pour l’utiliser.'); break;
    }
    case 'setmax': st.profile.fcMax = +a.dataset.v; st.profile.sample = false; await saveProfile('FC max mise à jour : ' + st.profile.fcMax + ' bpm.'); render(); break;
    case 'impcancel': st.imp = null; $('#impres').innerHTML = ''; break;
    case 'pl-pause': plPause(); break;
    case 'pl-next': plJump(1); break;
    case 'pl-prev': plJump(PL.el > 5 ? 0 : -1); break;
    case 'pl-end':
      if (PL.endArm) { PL.endArm = 0; plFinish(false); }
      else { PL.endArm = performance.now() + 4000; a.textContent = 'Confirmer l’arrêt'; }
      break;
    case 'pl-tog': { const k = a.dataset.k; st.profile[k] = !st.profile[k]; a.setAttribute('aria-pressed', st.profile[k]); if (k === 'checks') { if (!st.profile.checks) hideCheck(); else PL.checkAt = firstCheck(PL.steps[PL.i]); } saveProfile(); break; }
    case 'pl-fs': { const el = $('#player'); try { if (document.fullscreenElement) await document.exitFullscreen(); else await el.requestFullscreen(); } catch (e) { toast('Le plein écran n’est pas autorisé ici.'); } break; }
    case 'ck': answer(a.dataset.r); break;
    case 'bt': if (BT.state === 'on' || !btSupported()) openBtHelp(); else btConnect(); break;
    case 'btgo': closeDialog(); btConnect(); break;
    case 'btoff': btForget(); closeDialog(); toast('Ceinture déconnectée.'); break;
    case 'measure': { const f = document.getElementById(a.dataset.f), inp = f && f.elements[a.dataset.n]; if (inp) measureHr(a, inp); break; }
    case 'install': if (st.installEvt) { const ie = st.installEvt; st.installEvt = null; renderStatus(); ie.prompt(); ie.userChoice.catch(() => {}); } break;
    case 'doupdate': if (st.updateReady) { st.updateReady.postMessage('skipWaiting'); toast('Mise à jour en cours…'); } break;
    case 'checkupdate': checkUpdate(); break;
    case 'ck-hr': answerHr(); break;
    case 'mu-type': { const t = a.dataset.t; if (st.mu.draft && st.mu.draft.type === t) break; const go = () => { st.muType = t; st.mu.draft = muNewDraft(t); saveMu(); render(); }; if (muStarted(st.mu.draft)) confirmBox('Changer de séance ?', 'Les séries déjà cochées de cette séance seront effacées.', 'Changer', go); else go(); break; }
    case 'mu-done': muToggleDone(a); break;
    case 'sa-eq': st.sa.eq[a.dataset.id] = !st.sa.eq[a.dataset.id]; render(); saveSalle(); break;
    case 'sa-days': { const n = +a.dataset.v; st.sa.days = n; st.sa.week = SALLE.DEFAULT_DAYS[n].slice(); render(); saveSalle(); break; }
    case 'sa-dur': st.sa.dur = +a.dataset.v; render(); saveSalle(); break;
    case 'sa-legs': st.sa.legs = a.dataset.v === 'oui'; render(); saveSalle(); break;
    case 'sa-add': { const nm = ($('#sa-cname').value || '').trim(); if (!nm) { toast('Écris le nom de la machine.'); break; } st.sa.custom.push({ name: nm.slice(0, 60), role: $('#sa-crole').value }); st.saName = ''; render(); saveSalle('Machine ajoutée.'); break; }
    case 'sa-delc': st.sa.custom.splice(+a.dataset.i, 1); render(); saveSalle(); break;
    case 'sa-goal': st.sa.goal = a.dataset.v; render(); saveSalle(); break;
    case 'sa-mic': saDictate(); break;
    case 'sa-read': saAnalyse(); break;
    case 'sa-clear': st.sa.notes = ''; st.saRes = null; render(); saveSalle(); break;
    case 'sa-share': await saShare(); break;
    case 'sa-delp': st.saPhotos = (st.saPhotos || []).filter(p => p.id !== a.dataset.id); render(); saSavePhotos(); break;
    case 'sa-delv': st.saVideos = (st.saVideos || []).filter(v => v.id !== a.dataset.id); render(); break;
    case 'mu-finish': await muFinish(); break;
    case 'mu-reset': confirmBox('Remettre les cibles à zéro ?', 'Les séries non enregistrées de cette séance sont effacées et les charges reprennent tes cibles actuelles.', 'Remettre à zéro', async () => { st.mu.draft = muNewDraft(st.mu.draft ? st.mu.draft.type : 'lourd'); await saveMu(); render(); }); break;
    case 'mu-rest': MUR.end = Math.max(MUR.end, Date.now()) + (+a.dataset.d || 30) * 1000; MUR.total += +a.dataset.d || 30; muArm(); break;
    case 'mu-reststop': muRestStop(); break;
    case 'mu-entry': ev.preventDefault(); muOpenEntry(a.dataset.id); break;
    case 'mu-del': { const id = a.dataset.id; confirmBox('Supprimer cette séance de muscu ?', 'Elle disparaît de ton historique et de tes courbes. Tes cibles actuelles ne changent pas.', 'Supprimer', async () => { st.mu.log = st.mu.log.filter(e => e.id !== id); await saveMu('Séance supprimée.'); render(); }); break; }
  }
});
document.addEventListener('submit', async ev => {
  const f = ev.target;
  ev.preventDefault();
  if (f.id === 'hooper') {
    const fd = new FormData(f), t = Z.today();
    const w = { date: t, sommeil: +fd.get('sommeil'), fatigue: +fd.get('fatigue'), courbatures: +fd.get('courbatures'), stress: +fd.get('stress'), restHr: num(fd.get('restHr'), null) };
    const adv = Z.hooperAdvice(w, w.restHr, st.profile.fcRepos);
    w.sum = adv.sum; w.level = adv.level;
    await saveWell(w); render();
  } else if (f.id === 'zoneform') {
    const fd = new FormData(f), p = st.profile;
    const max = num(fd.get('fcMax'), p.fcMax), rest = num(fd.get('fcRepos'), null), lthr = num(fd.get('lthr'), null);
    if (lthr && lthr >= max) { toast('La FC seuil doit être inférieure à la FC max.'); return; }
    if (rest && rest >= max - 40) { toast('Vérifie ta FC au repos : elle paraît trop haute.'); return; }
    Object.assign(p, { fcMax: Math.round(max), fcRepos: rest ? Math.round(rest) : null, lthr: lthr ? Math.round(lthr) : null, method: fd.get('method'), age: num(fd.get('age'), null), sample: false });
    st.profile = Z.normProfile(p);
    await saveProfile('Zones enregistrées.'); render();
  } else if (f.id === 'endform') {
    await submitEnd(f);
  } else if (f.id === 'impform') {
    await saveImport(f);
  } else if (f.id === 'muform') {
    await muSubmit(f);
  } else if (f.id === 'entform') {
    const e = st.log.get(f.dataset.id), fd = new FormData(f);
    if (!e) return;
    e.rpe = Z.clamp(Math.round(num(fd.get('rpe'), e.rpe || 0)), 0, 10);
    e.doneMin = Math.round(Z.clamp(num(fd.get('doneMin'), e.doneMin || 1), 1, 400));
    e.load = e.result === 'skip' ? 0 : Z.sRPE(e.doneMin, e.rpe);
    await saveEntry(e); closeDialog(); toast('Séance corrigée.'); render();
  }
});
document.addEventListener('input', ev => {
  const t = ev.target;
  if (t.matches('#hooper input[type=range]')) { const o = t.parentElement.querySelector('output'); if (o) o.textContent = t.value; }
  if (t.matches('#endform input[name=rpe]')) {
    const L = JSON.parse(t.dataset.labels), v = +t.value;
    $('#rpeo').textContent = v + ' sur 10, ' + L[v].toLowerCase();
    if (!st.endTouched && st.endCtx) { const sg = Z.suggestResult(st.endCtx.w.expRpe, v, st.endCtx.completed); const r = $(`#resRadios input[value="${sg}"]`); if (r) r.checked = true; }
  }
  if (t.matches('#resRadios input')) st.endTouched = true;
  if (t.id === 'sa-cname') st.saName = t.value;
  if (t.id === 'sa-notes') { st.sa.notes = t.value.slice(0, 4000); saveSalleSoon(); }
  if (t.matches('.sa-last')) { st.sa.last[t.dataset.id] = t.value.slice(0, 24); saveSalleSoon(); }
  if (t.matches('.sa-week')) { st.sa.week[+t.dataset.i] = +t.value; saveSalleSoon(); }
  if (t.matches('.muset [data-k]')) { const r = muSetFrom(t); if (r) { const k = t.dataset.k; r.s[k] = k === 'rir' ? (t.value === '' ? '' : +t.value) : num(t.value, r.s[k]); saveMuSoon(); } }
});
document.addEventListener('toggle', ev => { if (ev.target.classList && ev.target.classList.contains('saeq')) st.saEqOpen = ev.target.open; }, true);
document.addEventListener('change', async ev => {
  if (ev.target.id === 'sa-cam' || ev.target.id === 'sa-gal') { const fs = [...(ev.target.files || [])]; ev.target.value = ''; if (fs.length) await saAddFiles(fs); return; }
  const t = ev.target;
  if (t.id === 'fitfile' && t.files[0]) handleFit(t.files[0]);
  else if (t.id === 'restore' && t.files[0]) restore(t.files[0]);
  else if (t.id === 'endfit' && t.files[0]) {
    const box = $('#endfitres');
    box.textContent = 'Lecture…';
    try {
      const r = await readFit(t.files[0]);
      st.endFit = r;
      const f = $('#endform'), w = st.endCtx.w;
      f.avgHr.value = r.a.avg; f.maxHr.value = r.a.max;
      if (!st.endCtx.completed || Math.abs(+f.doneMin.value - Math.round(r.a.dur / 60)) > 3) f.doneMin.value = Math.round(r.a.dur / 60);
      const ex = (w.cat === 'test' || w.cat === 'lthr') ? Z.extractTest(r.act, w) : null;
      if (ex && w.cat === 'test') { if (ex.p1) f.p1.value = ex.p1; if (ex.p2) f.p2.value = ex.p2; if (ex.p3) f.p3.value = ex.p3; if (ex.hrr != null && ex.p3) f.hr60.value = ex.p3 - ex.hrr; }
      if (ex && w.cat === 'lthr' && ex.lthr) f.lthr.value = ex.lthr;
      box.textContent = `Fichier lu : ${Z.fmtMin(r.a.dur)}, FC moyenne ${r.a.avg} bpm, max ${r.a.max} bpm.` + (ex ? ' Valeurs du test remplies.' : '');
    } catch (e) { st.endFit = null; box.textContent = e.message || 'Fichier illisible.'; }
  } else if (t.closest && t.closest('#planset')) {
    const p = st.profile;
    if (t.name === 'start' && t.value) { p.startDate = Z.mondayOf(t.value); if (p.startDate !== t.value) toast('Début calé sur le lundi ' + Z.frDay(p.startDate) + '.'); }
    if (t.name === 'time') p.time = t.value || '18:00';
    if (t.name === 'maxMin') p.maxMin = +t.value;
    if (t.name === 'level') { p.level = t.value; p.levels = Object.assign({}, Z.START_LEVELS[t.value]); }
    await saveProfile('Plan mis à jour.'); render();
  }
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && MUR.end) { muNotifClear(); if (!MUR.rang) muRestTick(); } });
document.addEventListener('focusout', () => { setTimeout(() => { if (st.dirty) safeRender(); }, 0); });
document.addEventListener('keydown', ev => {
  if (PL.on) {
    const inInput = ev.target && ev.target.id === 'pl-hr';
    if (ev.key === ' ' && !inInput) { ev.preventDefault(); plPause(); }
    else if ((ev.key === 'n' || ev.key === 'N') && !inInput) plJump(1);
    else if ((ev.key === 'b' || ev.key === 'B') && !inInput) plJump(PL.el > 5 ? 0 : -1);
    else if (PL.prompt && ev.key === 'ArrowDown') { ev.preventDefault(); answer('low'); }
    else if (PL.prompt && ev.key === 'ArrowUp') { ev.preventDefault(); answer('high'); }
    else if (PL.prompt && ev.key === 'Enter') { ev.preventDefault(); if ($('#pl-hr').value) answerHr(); else answer('in'); }
    else if (/^[0-9]$/.test(ev.key) && !inInput && PL.prompt) { const i = $('#pl-hr'); i.focus(); }
    return;
  }
  if (ev.key === 'Enter' && ev.target.matches && ev.target.matches('tr.click')) { if (ev.target.dataset.act === 'mu-entry') muOpenEntry(ev.target.dataset.id); else openEntry(ev.target.dataset.id); }
});
document.addEventListener('pointermove', ev => {
  const pb = ev.target.closest && ev.target.closest('.pb');
  const dt = ev.target.closest && ev.target.closest('[data-tip]');
  if (dt) { showTip(ev.clientX, ev.clientY, esc(dt.dataset.tip)); return; }
  if (!pb) { if (!ev.target.closest('.hit') && !ev.target.closest('.bh')) hideTip(); return; }
  const host = pb.closest('[data-pid]');
  const steps = host && profiles[host.dataset.pid];
  if (!steps) return;
  const s = steps[+pb.dataset.i];
  if (s) showTip(ev.clientX, ev.clientY, `<b>${esc(s.group ? s.group + ', ' + s.name : s.name)}</b><br>${esc(Z.fmtStep(s.d))}<br>${s.z ? 'Zone ' + s.z + ', ' : ''}${esc(rangeTxt(s, ZT()))}`);
});
document.addEventListener('focusin', ev => { const dt = ev.target.closest && ev.target.closest('[data-tip]'); if (dt) { const r = dt.getBoundingClientRect(); showTip(r.left, r.bottom, esc(dt.dataset.tip)); } });
document.addEventListener('dragover', ev => { const d = ev.target.closest && ev.target.closest('#drop'); if (d) { ev.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', ev => { const d = ev.target.closest && ev.target.closest('#drop'); if (d) d.classList.remove('over'); });
document.addEventListener('drop', ev => { const d = ev.target.closest && ev.target.closest('#drop'); if (d) { ev.preventDefault(); d.classList.remove('over'); const f = ev.dataTransfer.files[0]; if (f) handleFit(f); } });
dlg().addEventListener('close', () => { st.endTouched = false; hideTip(); });
window.addEventListener('resize', () => { if (PL.on) { drawStrip(); plDraw(); } });

/* ================= Muscu (top set + backoffs) ================= */
const muFr = n => MU.fr(n);
const muKg = (id, kg) => (MU.EXERCISES[id].lest && !kg ? 'sans lest' : muFr(kg) + ' kg');
const SETN = { top: 'Top set', back: 'Backoff', vol: 'Série', acc: 'Série' };
let muSaveT = 0;
async function saveMu(msg) { await persist('kv', st.mu, 'muscu'); if (msg) toast(msg); }
function saveMuSoon() { clearTimeout(muSaveT); muSaveT = setTimeout(() => saveMu(), 400); }
function muNewDraft(type) {
  return { type, date: Z.today(), ex: MU.plan(st.mu, type).map(p => ({ id: p.id, warm: p.warm, sets: p.sets.map(s => Object.assign({}, s, { done: false, rir: '' })) })) };
}
const muStarted = d => !!d && d.ex.some(e => e.sets.some(s => s.done));
function muDraft() {
  const m = st.mu, t = Z.today();
  if (m.draft && (m.draft.date === t || muStarted(m.draft))) return m.draft;
  m.draft = muNewDraft(st.muType || MU.suggest(m, t, ((new Date().getDay() + 6) % 7) + 1, Z.mondayOf));
  return m.draft;
}
const MUR = { end: 0, timer: 0, total: 0 };
/* Fin du repos : le minuteur continue quand l'appli est en arrière-plan, et une notification sonne alors sur le téléphone */
function muNotifAsk() {
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {}); } catch (e) { /* ignoré */ }
}
/* Alarme de repos par l'appli Android ZO Minuteur : un lien zominuteur://timer lui demande de régler une vraie alarme.
   Elle sonne au volume « alarme », même quand tu es sur Instagram ou que ta musique tourne. */
const ZOM_APK = 'https://github.com/Dupressoir-Nicolas/zone-optimale/releases/latest/download/zo-minuteur.apk';
function muZom(action, sec, label) {
  let q = 'action=' + action;
  if (action === 'start') q += '&sec=' + Math.max(1, Math.round(sec)) + '&label=' + encodeURIComponent(label || 'Série suivante') + '&via=' + (st.mu.zomVia === 'alarm' ? 'alarm' : 'clock');
  const url = 'intent://timer?' + q + '#Intent;scheme=zominuteur;package=fr.dupressoir.zominuteur;end';
  window.__zomLast = url;
  try { location.href = url; } catch (e) { /* ignoré */ }
}
function muArm() {
  clearInterval(MUR.timer); clearTimeout(MUR.to);
  MUR.rang = false;
  MUR.timer = setInterval(muRestTick, 250);
  MUR.to = setTimeout(muRestTick, Math.max(0, MUR.end - Date.now()) + 50);
  if (st.mu.zom) muZom('start', (MUR.end - Date.now()) / 1000, MUR.label === 'Repos' ? 'Série suivante' : MUR.label);
  muRestTick();
}
function muRest(sec, label) {
  audio(); muNotifAsk();
  MUR.end = Date.now() + sec * 1000; MUR.total = sec; MUR.label = label || 'Repos';
  muArm();
}
const muClock = () => st.mu.zom && st.mu.zomVia !== 'alarm';
function muRestStop() { if (st.mu.zom && !muClock() && MUR.end > Date.now()) muZom('cancel'); clearInterval(MUR.timer); clearTimeout(MUR.to); MUR.end = 0; const b = $('#murest'); if (b) b.hidden = true; muNotifClear(); }
async function muNotify() {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !navigator.serviceWorker) return;
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.showNotification('Repos terminé', { body: MUR.label === 'Repos' ? 'Série suivante.' : MUR.label, tag: 'murest', renotify: true, requireInteraction: true, vibrate: [400, 150, 400, 150, 400], icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
  } catch (e) { /* ignoré */ }
}
async function muNotifClear() {
  try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) (await reg.getNotifications({ tag: 'murest' })).forEach(n => n.close()); } catch (e) { /* ignoré */ }
}
function muRestTick() {
  let b = $('#murest');
  if (!b) { b = document.createElement('div'); b.id = 'murest'; b.className = 'murest'; document.body.appendChild(b); }
  const left = Math.max(0, Math.ceil((MUR.end - Date.now()) / 1000));
  b.hidden = false;
  b.innerHTML = `<div><span>${esc(MUR.label)}</span><b>${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b></div><div class="row">${muClock() ? '' : '<button class="btn sm" data-act="mu-rest" data-d="30">+30 s</button>'}<button class="btn sm" data-act="mu-reststop">${left ? 'Passer' : 'Fermer'}</button></div><i style="width:${MUR.total ? (1 - left / MUR.total) * 100 : 100}%"></i>`;
  if (!left) {
    clearInterval(MUR.timer); clearTimeout(MUR.to);
    if (MUR.rang) return;
    MUR.rang = true;
    if (document.hidden) muNotify();
    b.classList.add('go');
    if (!st.mu.zom) { if (actx) for (let g = 0; g < 3; g++) for (let k = 0; k < 4; k++) beepAt(2730, 0.12, 1, actx.currentTime + g * 1.1 + k * 0.19); setTimeout(() => speak('Repos terminé. Série suivante.'), 3400); }
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) { /* ignoré */ }
  } else b.classList.remove('go');
}
function muSetRow(id, ei, si, s, type) {
  const rule = s.t === 'acc' ? 'jusqu’à l’échec' : s.t === 'top' ? 'RIR 1 à 2' : s.t === 'back' ? 'RIR 1 à 2' : s.last ? 'échec toléré' : 'pas d’échec';
  const n = s.label ? s.label : s.t === 'top' ? 'Top set' : s.t === 'back' ? 'Backoff ' + si : 'Série ' + (si + 1);
  return `<div class="muset${s.done ? ' done' : ''}${s.t === 'top' ? ' top' : ''}" data-e="${ei}" data-s="${si}">
    <div class="mulab"><b>${esc(n)}</b><small>${esc(rule)}</small></div>
    <label><span>${MU.EXERCISES[id].lest ? 'Lest kg' : 'kg / haltère'}</span><input type="number" inputmode="decimal" step="0.25" min="0" max="200" data-k="kg" value="${s.kg}"></label>
    <label><span>Reps</span><input type="number" inputmode="numeric" step="1" min="0" max="50" data-k="reps" value="${s.reps}"></label>
    <label><span>RIR</span><select data-k="rir"><option value=""${s.rir === '' || s.rir == null ? ' selected' : ''}>?</option>${[0, 1, 2, 3].map(v => `<option value="${v}"${String(s.rir) === String(v) ? ' selected' : ''}>${v === 0 ? '0 échec' : v === 3 ? '3+' : v}</option>`).join('')}</select></label>
    <button type="button" class="muok" data-act="mu-done" aria-pressed="${!!s.done}" aria-label="Série faite">${s.done ? '✓' : 'Fait'}</button>
  </div>`;
}
function renderMuscu() {
  const el = $('#v-muscu'), m = st.mu, d = muDraft(), type = d.type, T = MU.TYPES[type];
  const lourd = m.log.filter(e => e.type === 'lourd').length, vol = m.log.length - lourd;
  const log = m.log.slice().sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.ts - b.ts));
  el.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="day"><h1>Muscu</h1><span class="chip">Lundi lourd</span><span class="chip">Vendredi volume</span>${muStarted(d) && d.date !== Z.today() ? `<span class="chip jaune">Commencée le ${esc(Z.frDay(d.date))}</span>` : ''}</div>
    <div class="seg" role="group" aria-label="Type de séance">${Object.keys(MU.TYPES).map(k => `<button type="button" data-act="mu-type" data-t="${k}" aria-pressed="${k === type}">${esc(MU.TYPES[k].name)}</button>`).join('')}</div>
    <p class="goal">${esc(T.rule)} Tempo : 3 s en descente, pause en bas, remontée explosive.</p>
  </div></div>
  <div class="sec"><div class="wrap mulist">
    ${d.ex.map((e, ei) => { const X = MU.EXERCISES[e.id]; return `<article class="muex">
      <div class="muh"><h2>${ei + 1}. ${esc(X.name)}</h2><span class="small muted">${esc(X.tempo)}</span></div>
      ${e.warm.length ? `<p class="muwarm"><b>Échauffement</b> ${e.warm.map(w => esc(muKg(e.id, w.kg)) + ' × ' + w.reps).join(' · ')}</p>` : ''}
      ${e.sets.map((s, si) => muSetRow(e.id, ei, si, s, type)).join('')}
    </article>`; }).join('')}
    <div class="row"><button class="btn go" data-act="mu-finish">Terminer la séance</button><button class="btn quiet" data-act="mu-reset">Remettre les cibles à zéro</button></div>
    <p class="small muted">Touche « Fait » après chaque série : le minuteur de repos démarre (3 min 30 après le top set, 2 min 30 entre les backoffs, 2 min en volume).</p>
  </div></div>
  <div class="sec"><div class="wrap cols">
    <div><h2>Tes prochaines cibles</h2><p class="lead">Elles avancent toutes seules après chaque séance réussie.</p>
      <table class="stack"><thead><tr><th>Exercice</th><th>Top set</th><th>Backoffs</th><th>Volume</th><th class="n">1RM estimé</th></tr></thead><tbody>
      ${MU.exList(m).map(id => { const x = m.ex[id]; return `<tr><td>${esc(MU.EXERCISES[id].short)}</td><td>${esc(muKg(id, x.top.kg))} × ${x.top.reps}</td><td>${x.back.sets} × ${x.back.reps} à ${esc(muKg(id, x.back.kg))}</td><td>3 × 8 à ${esc(muKg(id, x.vol.kg))}</td><td class="n">${fr1(MU.e1rm(MU.total(m, id, x.top.kg), x.top.reps))} kg</td></tr>`; }).join('')}
      </tbody></table>
      ${m.acc.on ? `<p style="margin-top:10px"><b>Finisher épaules</b> (fin de séance) : militaire ${muFr(m.acc.mil.kg)} kg × ${m.acc.mil.reps + 1}, puis 30 s après incliné × ${m.acc.inc.reps + 1} avec les mêmes haltères, puis oiseau ${muFr(m.acc.ois.kg)} kg × ${m.acc.ois.reps} par bras.</p>` : ''}
      <p class="small muted" style="margin-top:8px">1RM estimé = charge × (1 + reps / 30). Pour les dips et les tractions, la charge = poids de corps (${muFr(m.bw)} kg) + lest.</p>
    </div>
    <div><h2>Tes séances</h2><div class="tiles"><div class="tile"><span>Séances lourdes</span><b>${lourd}</b></div><div class="tile"><span>Séances volume</span><b>${vol}</b></div></div></div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Maxes estimés</h2><p class="lead">Ta meilleure série de chaque séance lourde, convertie en 1RM estimé. Les séances volume (séries de 8, plus légères) sont dans l’historique.</p>
    ${log.some(e => e.type === 'lourd' && Object.keys(e.ex).length) ? `<div class="cols">${MU.ORDER.filter(id => log.some(e => e.type === 'lourd' && e.ex[id])).map(id => `<div><h3>${esc(MU.EXERCISES[id].short)}</h3><div class="chart" id="mu-c-${id}"></div></div>`).join('')}</div>` : '<div class="empty">Tes courbes apparaîtront après ta première séance enregistrée.</div>'}
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Historique muscu</h2>
    ${log.length ? `<div class="scroll"><table class="stack hist"><thead><tr><th>Date</th><th>Séance</th>${MU.ORDER.map(id => `<th>${esc(MU.EXERCISES[id].short)}</th>`).join('')}<th>Épaules</th></tr></thead><tbody>
      ${log.slice().reverse().map(e => `<tr class="click" data-act="mu-entry" data-id="${esc(e.id)}" tabindex="0"><td>${esc(Z.frDay(e.date))}</td><td>${esc(e.note || MU.TYPES[e.type].name)}</td>${MU.ORDER.map(id => `<td>${e.ex[id] ? esc(MU.setTxt(e.ex[id].sets.find(s => s.t === 'top') || e.ex[id].sets[0])) : ''}</td>`).join('')}<td>${e.ex.mil ? 'Militaire ' + esc(MU.setTxt(e.ex.mil.sets[0])) : ''}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Aucune séance de muscu enregistrée pour l’instant.</div>'}
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Réglages muscu</h2><p class="lead">Corrige ici une cible si tu as changé de charge sans l’appli.</p>
    <form id="muform" class="muform">
      <div class="grid2"><label class="f">Poids de corps (kg)<input name="bw" type="number" inputmode="decimal" step="0.1" min="30" max="200" value="${m.bw}"></label>
      <label class="f mucheck"><span><input type="checkbox" name="trac"${m.trac ? ' checked' : ''}> Tractions lestées dans les séances</span></label></div>
      <fieldset><legend>Finisher épaules (fin de séance)</legend>
        <label class="f mucheck"><span><input type="checkbox" name="accon"${m.acc.on ? ' checked' : ''}> Ajouter militaire, incliné et oiseau à la fin des séances (jusqu’à l’échec)</span></label>
        <div class="grid2"><label class="f">Militaire et incliné, kg / haltère<input name="acc-mk" type="number" inputmode="decimal" step="0.25" min="1" value="${m.acc.mil.kg}"></label>
        <label class="f">Oiseau, kg<input name="acc-ok" type="number" inputmode="decimal" step="0.25" min="0.5" value="${m.acc.ois.kg}"></label></div>
      </fieldset>
      <fieldset><legend>Alarme de fin de repos</legend>
        <label class="f mucheck"><span><input type="checkbox" name="zom"${m.zom ? ' checked' : ''}> Alarme de repos avec l’appli ZO Minuteur</span></label>
        <div class="muvia" role="radiogroup" aria-label="Ce qui sonne">
          <label class="f mucheck"><span><input type="radio" name="zomvia" value="clock"${m.zomVia !== 'alarm' ? ' checked' : ''}> Minuteur de l’Horloge du téléphone (recommandé)</span></label>
          <label class="f mucheck"><span><input type="radio" name="zomvia" value="alarm"${m.zomVia === 'alarm' ? ' checked' : ''}> Alarme de ZO Minuteur (avec +30 s et Passer)</span></label>
        </div>
        <p class="small muted" style="margin:6px 0 0">Une page web n’a pas le droit de lancer le minuteur de l’Horloge : seule une appli installée le peut. ZO Minuteur sert de pont. À chaque « Fait », il démarre Horloge → Minuteur, qui sonne même sur Instagram ou avec ta musique. Ce minuteur ne peut plus être changé depuis Zone Optimale : pour l’arrêter plus tôt, utilise sa notification. <a href="${ZOM_APK}">Télécharger ZO Minuteur</a>, installe-la, ouvre-la une fois et touche « Tester le minuteur de l’Horloge », puis coche cette case.</p>
      </fieldset>
      ${MU.ORDER.map(id => { const x = m.ex[id], L = MU.EXERCISES[id].lest ? 'lest' : 'kg / haltère'; return `<fieldset><legend>${esc(MU.EXERCISES[id].name)}</legend><div class="grid2">
        <label class="f">Top set, ${L}<input name="${id}-tk" type="number" inputmode="decimal" step="0.25" min="0" value="${x.top.kg}"></label>
        <label class="f">Top set, reps<input name="${id}-tr" type="number" inputmode="numeric" min="1" max="30" value="${x.top.reps}"></label>
        <label class="f">Backoffs, ${L}<input name="${id}-bk" type="number" inputmode="decimal" step="0.25" min="0" value="${x.back.kg}"></label>
        <label class="f">Backoffs, reps<input name="${id}-br" type="number" inputmode="numeric" min="1" max="30" value="${x.back.reps}"></label>
        <label class="f">Nombre de backoffs<input name="${id}-bs" type="number" inputmode="numeric" min="1" max="5" value="${x.back.sets}"></label>
        <label class="f">Volume 3 × 8, ${L}<input name="${id}-vk" type="number" inputmode="decimal" step="0.25" min="0" value="${x.vol.kg}"></label></div></fieldset>`; }).join('')}
      <div class="row"><button class="btn" type="submit">Enregistrer les réglages</button></div>
    </form>
  </div></div>`;
  for (const id of MU.ORDER) {
    const c = $('#mu-c-' + id); if (!c) continue;
    const pts = log.filter(e => e.type === 'lourd' && e.ex[id]);
    lineChart(c, { xs: pts.map((e, i) => i), xLabel: (i, l) => l ? Z.frDate(pts[i].date) + (pts[i].note ? ', ' + pts[i].note.toLowerCase() : '') : Z.frDay(pts[i].date),
      series: [{ name: MU.EXERCISES[id].lest ? '1RM total' : '1RM / haltère', color: 'var(--s1)', vals: pts.map(e => e.ex[id].e1rm) }],
      h: 190, fmt: v => fr1(v), fmtTip: v => fr1(v) + ' kg', dots: true, aria: '1RM estimé au ' + MU.EXERCISES[id].short + ', séance après séance' });
  }
}
function muSetFrom(target) {
  const row = target.closest('.muset'), d = st.mu.draft;
  if (!row || !d) return null;
  return { row, s: d.ex[+row.dataset.e].sets[+row.dataset.s], e: d.ex[+row.dataset.e], ei: +row.dataset.e, si: +row.dataset.s };
}
function muToggleDone(a) {
  const r = muSetFrom(a); if (!r) return;
  const d = st.mu.draft;
  r.s.done = !r.s.done;
  r.row.classList.toggle('done', r.s.done);
  a.setAttribute('aria-pressed', r.s.done); a.textContent = r.s.done ? '✓' : 'Fait';
  saveMuSoon();
  if (!r.s.done) return;
  const lastSet = r.si === r.e.sets.length - 1, lastEx = r.ei === d.ex.length - 1;
  if (lastSet && lastEx) { muRestStop(); toast('Dernière série faite : touche « Terminer la séance ».'); return; }
  const next = lastSet ? 'Prochain exercice : ' + MU.EXERCISES[d.ex[r.ei + 1].id].short : 'Repos';
  const rest = r.s.rest != null ? r.s.rest : (lastSet ? 180 : MU.REST[r.s.t]);
  muRest(rest, next);
}
async function muFinish() {
  const m = st.mu, d = m.draft;
  if (!muStarted(d)) { toast('Coche au moins une série avant de terminer.'); return; }
  const date = d.date <= Z.today() ? d.date : Z.today();
  const res = MU.finish(m, d.type, d, date, uid());
  m.log.push(res.entry);
  m.ex = res.next;
  m.acc = res.acc;
  m.draft = null; st.muType = null;
  muRestStop();
  await saveMu();
  render();
  const rows = Object.keys(res.entry.ex).map(id => {
    if (MU.EXERCISES[id].acc) {
      const a = m.acc, t = id === 'mil' ? `${muFr(a.mil.kg)} kg × ${a.mil.reps + 1}` : id === 'inc' ? `${muFr(a.mil.kg)} kg × ${a.inc.reps + 1}` : `${muFr(a.ois.kg)} kg × ${a.ois.reps} par bras`;
      return `<tr><td><b>${esc(MU.EXERCISES[id].short)}</b></td><td colspan="2">${esc(t)}<br><small class="muted">${esc((res.why[id] || {}).acc || '')}</small></td></tr>`;
    }
    const x = m.ex[id], w = res.why[id];
    return `<tr><td><b>${esc(MU.EXERCISES[id].short)}</b><br><small class="muted">1RM estimé ${fr1(res.entry.ex[id].e1rm)} kg</small></td>${d.type === 'lourd' ? `<td>${esc(muKg(id, x.top.kg))} × ${x.top.reps}<br><small class="muted">${esc(w.top)}</small></td><td>${x.back.sets} × ${x.back.reps} à ${esc(muKg(id, x.back.kg))}<br><small class="muted">${esc(w.back)}</small></td>` : `<td>3 × 8 à ${esc(muKg(id, x.vol.kg))}<br><small class="muted">${esc(w.vol)}</small></td>`}</tr>`;
  }).join('');
  openDialog(`<div class="dh"><div><div class="small muted">Séance enregistrée</div><h2>${esc(MU.TYPES[d.type].name)}</h2></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>
    <div class="db">${d.type === 'lourd' ? '<p>Tes cibles pour la prochaine séance lourde :</p>' : '<p>Tes cibles pour la prochaine séance volume :</p>'}
    <div class="scroll"><table class="stack"><thead><tr><th>Exercice</th>${d.type === 'lourd' ? '<th>Top set</th><th>Backoffs</th>' : '<th>Volume</th>'}</tr></thead><tbody>${rows}</tbody></table></div>
    <div class="row"><button class="btn go" data-act="close">OK</button></div></div>`);
}
function muOpenEntry(id) {
  const e = st.mu.log.find(x => x.id === id); if (!e) return;
  openDialog(`<div class="dh"><div><div class="small muted">${esc(cap(Z.frDate(e.date)))}</div><h2>${esc(MU.TYPES[e.type].name)}</h2></div><button class="x" data-act="close" aria-label="Fermer">×</button></div>
    <div class="db">${Object.keys(e.ex).map(xid => `<div><h3>${esc(MU.EXERCISES[xid].name)}</h3>${e.ex[xid].e1rm ? `<p class="small muted">1RM estimé ${fr1(e.ex[xid].e1rm)} kg</p>` : ''}<ul class="musets">${e.ex[xid].sets.map(s => `<li>${esc(SETN[s.t])} : ${esc(MU.setTxt(Object.assign({}, s, { kg: s.kg })))}</li>`).join('')}</ul></div>`).join('')}
    <div class="row"><button class="btn quiet" data-act="mu-del" data-id="${esc(e.id)}">Supprimer cette séance</button><button class="btn" data-act="close">Fermer</button></div></div>`);
}
async function muSubmit(f) {
  const fd = new FormData(f), m = st.mu;
  m.bw = num(fd.get('bw'), m.bw); m.trac = !!fd.get('trac'); m.zom = !!fd.get('zom'); m.zomVia = fd.get('zomvia') === 'alarm' ? 'alarm' : 'clock';
  m.acc.on = !!fd.get('accon'); m.acc.mil.kg = Math.max(1, num(fd.get('acc-mk'), m.acc.mil.kg)); m.acc.ois.kg = Math.max(0.5, num(fd.get('acc-ok'), m.acc.ois.kg));
  for (const id of MU.ORDER) {
    const x = m.ex[id];
    x.top = { kg: Math.max(0, num(fd.get(id + '-tk'), x.top.kg)), reps: Math.max(1, Math.round(num(fd.get(id + '-tr'), x.top.reps))) };
    x.back = { kg: Math.max(0, num(fd.get(id + '-bk'), x.back.kg)), reps: Math.max(1, Math.round(num(fd.get(id + '-br'), x.back.reps))), sets: Z.clamp(Math.round(num(fd.get(id + '-bs'), x.back.sets)), 1, 5) };
    x.vol = { kg: Math.max(0, num(fd.get(id + '-vk'), x.vol.kg)) };
  }
  st.mu = MU.norm(m);
  if (!muStarted(st.mu.draft)) st.mu.draft = null;
  await saveMu('Réglages muscu enregistrés.'); render();
}

/* ================= Estonie : programme de salle selon les machines ================= */
let saSaveT = 0;
async function saveSalle(msg) { await persist('kv', st.sa, 'salle'); if (msg) toast(msg); }
function saveSalleSoon() { clearTimeout(saSaveT); saSaveT = setTimeout(() => saveSalle(), 400); }
/* Photos de la salle : gardées sur le téléphone (hors sauvegarde), pour les envoyer à Claude */
const SA_MAX_PHOTOS = 24;
async function saLoadPhotos() {
  if (st.saPhotos) return;
  st.saPhotos = [];
  try { const a = await idb.get('kv', 'sallePhotos'); if (Array.isArray(a)) st.saPhotos = a; } catch (e) { /* ignoré */ }
  if (st.view === 'estonie') render();
}
async function saSavePhotos() { try { await idb.put('kv', st.saPhotos || [], 'sallePhotos'); } catch (e) { toast('Pas assez de place pour garder les photos.'); } }
function saShrink(file) {
  return new Promise(res => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1280 / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.75));
    };
    img.onerror = () => { URL.revokeObjectURL(url); res(null); };
    img.src = url;
  });
}
async function saAddFiles(files) {
  await saLoadPhotos();
  let n = 0;
  for (const f of files) {
    if (/^video\//.test(f.type)) { (st.saVideos = st.saVideos || []).push({ id: uid(), file: f, name: f.name || 'video.mp4' }); n++; continue; }
    if (!/^image\//.test(f.type)) continue;
    if (st.saPhotos.length >= SA_MAX_PHOTOS) { toast(`${SA_MAX_PHOTOS} photos maximum : envoie-les à Claude puis efface-les.`); break; }
    const data = await saShrink(f);
    if (data) { st.saPhotos.push({ id: uid(), date: Z.today(), data }); n++; }
  }
  await saSavePhotos();
  render();
  if (n) toast(n > 1 ? n + ' fichiers ajoutés.' : 'Ajouté.');
}
async function saShare() {
  const files = [];
  (st.saPhotos || []).forEach((p, i) => {
    const b = atob(p.data.split(',')[1]), u = new Uint8Array(b.length);
    for (let k = 0; k < b.length; k++) u[k] = b.charCodeAt(k);
    files.push(new File([u], `salle-${i + 1}.jpg`, { type: 'image/jpeg' }));
  });
  (st.saVideos || []).forEach(v => files.push(v.file));
  const text = 'Voici le matériel de ma salle de muscu en Estonie. Donne-moi la liste à coller dans l’onglet Estonie de Zone Optimale : une ligne « Matériel : … » avec les noms des machines, puis une ligne « + Nom (ce qu’elle travaille) » pour chaque machine spéciale.';
  if (!files.length) { toast('Ajoute d’abord des photos ou une vidéo.'); return; }
  try {
    if (!navigator.canShare || !navigator.canShare({ files })) throw new Error('partage');
    await navigator.share({ files, text, title: 'Ma salle en Estonie' });
  } catch (e) {
    if (e && e.name === 'AbortError') return;
    toast('Ton navigateur ne peut pas partager ces fichiers : envoie-les à Claude depuis ta galerie.');
  }
}
/* Dictée : la reconnaissance vocale du navigateur si elle marche, sinon le micro du clavier */
function saMicUI() { const b = $('#sa-mic'); if (b) { b.setAttribute('aria-pressed', !!st.saRec); b.querySelector('span').textContent = st.saRec ? 'J’écoute… touche pour finir' : 'Dicter'; } }
function saDictate() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition, ta = $('#sa-notes');
  if (st.saRec) { try { st.saRec.stop(); } catch (e) { /* ignoré */ } return; }
  if (!SR) { ta.focus(); toast('Touche le micro de ton clavier pour dicter.'); return; }
  const r = new SR();
  r.lang = 'fr-FR'; r.continuous = true; r.interimResults = true;
  let base = ta.value.trim() ? ta.value.replace(/\s*$/, '\n') : '';
  r.onresult = e => {
    let tmp = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) base += t.trim() + ', '; else tmp += t;
    }
    ta.value = base + tmp; st.sa.notes = ta.value;
  };
  r.onerror = e => {
    st.saRec = null; saMicUI();
    if (e.error !== 'aborted' && e.error !== 'no-speech') { ta.focus(); toast('La dictée ne marche pas dans ce navigateur : touche le micro de ton clavier.'); }
  };
  r.onend = () => { st.saRec = null; saMicUI(); if (ta.value.trim()) saAnalyse(); else saveSalleSoon(); };
  try { r.start(); st.saRec = r; saMicUI(); } catch (e) { st.saRec = null; ta.focus(); toast('Touche le micro de ton clavier pour dicter.'); }
}
function saAnalyse() {
  const s = st.sa, ta = $('#sa-notes');
  if (ta) s.notes = ta.value.slice(0, 4000);
  const r = SALLE.parse(s.notes);
  r.add.forEach(id => { s.eq[id] = true; });
  r.remove.forEach(id => { s.eq[id] = false; });
  const known = new Set(s.custom.map(c => c.name.toLowerCase()));
  const added = r.custom.filter(c => !known.has(c.name.toLowerCase()));
  s.custom.push(...added);
  st.saRes = { add: r.add, remove: r.remove, custom: added };
  render(); saveSalle();
}
function renderSalle() {
  const el = $('#v-estonie'), s = st.sa, n = SALLE.count(s);
  if (!st.saPhotos) saLoadPhotos();
  const prog = n >= 3 ? SALLE.build(s, st.mu) : null, R = st.saRes;
  const photos = st.saPhotos || [], vids = st.saVideos || [];
  const seg = (act, vals, cur, lab) => `<div class="seg" role="group">${vals.map(v => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(lab(v))}</button>`).join('')}</div>`;
  const names = ids => ids.map(id => esc(SALLE.EQUIP_NAME[id])).join(', ');
  el.innerHTML = `
  <div class="hero"><div class="wrap">
    <div class="day"><h1>Estonie</h1><span class="chip">${n} équipement${n > 1 ? 's' : ''}</span></div>
    <h3 class="sah">Objectif</h3>
    ${seg('sa-goal', Object.keys(SALLE.GOALS), s.goal, v => SALLE.GOALS[v])}
    <p class="goal">${s.goal === 'force' ? 'Dips, développé couché et tractions en top set + backoffs, comme à la maison, avec les compléments que permettent les machines.' : s.goal === 'escalade' ? 'Doigts, tirage et blocages en priorité, plus des antagonistes pour protéger tes épaules. Pas de séance doigts la veille d’une séance de grimpe.' : 'Tes 3 exercices de force, plus doigts, blocages et protection des épaules pour la grimpe. Pas de séance doigts la veille d’une séance de grimpe.'}</p>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Fais le tour de ta salle</h2>
    <p class="lead">Dis ou écris ce que tu vois, machine par machine, puis touche « Lire ». Tu peux dire ce qui manque (« pas de smith »).</p>
    <div class="satools">
      <button type="button" class="satool" id="sa-mic" data-act="sa-mic" aria-pressed="${!!st.saRec}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>${st.saRec ? 'J’écoute… touche pour finir' : 'Dicter'}</span></button>
      <label class="satool"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg><span>Photo</span><input type="file" id="sa-cam" accept="image/*" capture="environment" hidden></label>
      <label class="satool"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg><span>Galerie ou vidéo</span><input type="file" id="sa-gal" accept="image/*,video/*" multiple hidden></label>
    </div>
    <textarea id="sa-notes" class="sanotes" rows="4" maxlength="4000" placeholder="ex. haltères jusqu’à 40 kg, 2 racks, banc inclinable, poulie vis-à-vis, presse à cuisses, pas de smith, une poutre et un mur de bloc">${esc(s.notes)}</textarea>
    <div class="row"><button type="button" class="btn go" data-act="sa-read">Lire</button>${s.notes ? '<button type="button" class="btn quiet" data-act="sa-clear">Effacer le texte</button>' : ''}</div>
    ${R ? `<div class="sares">${R.add.length ? `<p><b>Coché :</b> ${names(R.add)}</p>` : ''}${R.remove.length ? `<p><b>Absent :</b> ${names(R.remove)}</p>` : ''}${R.custom.length ? `<p><b>Machines perso :</b> ${R.custom.map(c => esc(c.name) + ' (' + esc(SALLE.ROLE_NAME[c.role]) + ')').join(', ')}</p>` : ''}${!R.add.length && !R.remove.length && !R.custom.length ? '<p>Je n’ai reconnu aucun matériel. Écris le nom des machines, par exemple « presse à cuisses, poulie, tirage vertical ».</p>' : ''}</div>` : ''}
    ${photos.length || vids.length ? `<h3 class="sah">Tes photos (${photos.length + vids.length})</h3>
      <div class="saphotos">${photos.map(p => `<figure><img src="${p.data}" alt="Photo de la salle"><button type="button" class="x" data-act="sa-delp" data-id="${esc(p.id)}" aria-label="Effacer cette photo">×</button></figure>`).join('')}${vids.map(v => `<figure class="vid"><span>Vidéo<br><small>${esc(v.name.slice(0, 18))}</small></span><button type="button" class="x" data-act="sa-delv" data-id="${esc(v.id)}" aria-label="Retirer cette vidéo">×</button></figure>`).join('')}</div>
      <div class="row"><button type="button" class="btn go" data-act="sa-share">Envoyer à Claude</button></div>
      <p class="small muted">Choisis Claude dans la liste de partage. Claude te répond avec la liste du matériel : copie-la dans la case au-dessus et touche « Lire ».${vids.length ? ' Les vidéos ne sont pas gardées après la fermeture de l’appli.' : ''}</p>` : ''}
    <details class="saeq"${st.saEqOpen ?? n < 3 ? ' open' : ''}><summary>Matériel coché (${n}) : vérifier ou corriger</summary>
      ${SALLE.EQUIP.map(g => `<h3 class="sah">${esc(g.g)}</h3><div class="eqs">${g.items.map(([id, name]) => `<button type="button" class="eq" data-act="sa-eq" data-id="${id}" aria-pressed="${!!s.eq[id]}">${esc(name)}</button>`).join('')}</div>`).join('')}
      <h3 class="sah">Une machine qui n’est pas dans la liste</h3>
      <div class="saadd"><input id="sa-cname" type="text" maxlength="60" value="${esc(st.saName || '')}" placeholder="ex. Presse pectoraux inclinée Hammer"><select id="sa-crole" aria-label="Elle travaille quoi ?">${SALLE.CUSTOM_ROLES.map(r => `<option value="${r}">${esc(SALLE.ROLE_NAME[r])}</option>`).join('')}</select><button type="button" class="btn" data-act="sa-add">Ajouter</button></div>
      ${s.custom.length ? `<div class="eqs">${s.custom.map((c, i) => `<span class="eq on">${esc(c.name)} <small>${esc(SALLE.ROLE_NAME[c.role])}</small> <button type="button" class="x" data-act="sa-delc" data-i="${i}" aria-label="Retirer ${esc(c.name)}">×</button></span>`).join('')}</div>` : ''}
    </details>
  </div></div>
  <div class="sec"><div class="wrap sagrid">
    <div><h3 class="sah">Séances par semaine</h3>${seg('sa-days', [2, 3, 4], s.days, v => v + ' séances')}</div>
    <div><h3 class="sah">Durée d’une séance</h3>${seg('sa-dur', [45, 60, 75, 90], s.dur, v => v + ' min')}</div>
    <div><h3 class="sah">Jambes</h3>${seg('sa-legs', ['oui', 'non'], s.legs ? 'oui' : 'non', v => v === 'oui' ? 'Avec jambes' : 'Sans jambes')}</div>
  </div></div>
  <div class="sec"><div class="wrap">
    <h2>Ton programme</h2>
    ${!prog ? '<div class="empty">Fais le tour de ta salle (au moins 3 équipements) pour voir ton programme.</div>' : `
      <p class="lead">Lourd = top set + 2 backoffs comme à la maison, jamais à l’échec. Les charges des machines, tu les trouves à la 1ʳᵉ séance : une charge où il te reste 1 à 2 reps à la fin de la série. Note-la dans la case, elle restera pour la fois suivante.</p>
      ${prog.missing.length ? `<p class="sawarn">Il manque du matériel pour : ${prog.missing.map(r => esc(SALLE.ROLE_NAME[r])).join(', ')}. Coche-le s’il existe dans ta salle.</p>` : ''}
      <div class="sadays">${prog.days.map((d, di) => `<article class="saday">
        <div class="sadh"><select class="sa-week" data-i="${di}" aria-label="Jour de la séance ${di + 1}">${SALLE.DAYS_FR.map((nm, k) => `<option value="${k}"${k === d.day ? ' selected' : ''}>${esc(cap(nm))}</option>`).join('')}</select><h3>${esc(d.name)}</h3></div>
        <ol class="salist">${d.list.map(x => { const S = SALLE.SCHEMES[x.scheme]; return `<li>
          <div class="sax"><b>${esc(x.ex.name)}</b><span class="satag ${x.scheme}">${esc(S.label)}</span></div>
          <div class="small">${esc(S.sets)} · repos ${esc(S.rest)}</div>
          ${x.start ? `<div class="small sastart">${/^Départ/.test(x.start) ? '' : 'Départ : '}${esc(x.start)}</div>` : ''}
          ${x.alts.length ? `<div class="small muted">Si c’est pris : ${x.alts.map(a => esc(a.name)).join(' · ')}</div>` : ''}
          <label class="salast"><span>Ma charge</span><input type="text" maxlength="24" class="sa-last" data-id="${esc(x.ex.id)}" value="${esc(s.last[x.ex.id] || '')}" placeholder="ex. 40 kg × 10"></label>
        </li>`; }).join('')}</ol>
      </article>`).join('')}</div>`}
  </div></div>`;
}

/* ================= Navigation ================= */
const VIEWS = ['aujourdhui', 'plan', 'zones', 'progres', 'muscu', 'estonie'];
function route() {
  const h = location.hash.slice(1);
  st.view = VIEWS.includes(h) ? h : 'aujourdhui';
  $$('.view').forEach(v => { v.hidden = v.id !== 'v-' + st.view; });
  const sec = ['muscu', 'estonie'].includes(st.view) ? st.view : 'velo';
  if (sec === 'velo') st.lastVelo = st.view;
  document.body.dataset.sec = sec;
  $$('.subnav a').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === '#' + st.view ? 'page' : 'false'));
  $$('.tabbar a').forEach(a => {
    a.setAttribute('aria-current', a.dataset.sec === sec ? 'page' : 'false');
    if (a.dataset.sec === 'velo') a.setAttribute('href', '#' + (st.lastVelo || 'aujourdhui'));
  });
  render();
}
window.addEventListener('hashchange', () => { route(); window.scrollTo(0, 0); });

/* ================= Appli installable et mises à jour ================= */
let swReg = null;
async function checkUpdate() {
  if (!swReg) { toast('Les mises à jour se font depuis l’appli installée.'); return; }
  toast('Recherche d’une mise à jour…');
  try { await swReg.update(); } catch (e) { toast('Pas de connexion : réessaie plus tard.'); return; }
  setTimeout(() => toast(st.updateReady ? 'Nouvelle version prête : touche « Mettre à jour » en haut.' : 'Tu as la dernière version (' + APP_VERSION + ').'), 1800);
}
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    const ready = w => { st.updateReady = w; renderStatus(); };
    if (reg.waiting && navigator.serviceWorker.controller) ready(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(w); });
    });
    setInterval(() => { if (!PL.on) reg.update().catch(() => {}); }, 3600e3);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !PL.on) reg.update().catch(() => {}); });
  }).catch(() => {});
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!reloading && st.updateReady) { reloading = true; location.reload(); } });
}
window.addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); st.installEvt = ev; renderStatus(); });
window.addEventListener('appinstalled', () => { st.installEvt = null; renderStatus(); toast('Appli installée : retrouve-la sur ton écran d’accueil.'); });

initStore().then(async () => { const s1 = MU.seed(st.mu), s2 = MU.seed2(st.mu); if (s1 || s2) await saveMu(); route(); renderBt(); renderStatus(); });
}

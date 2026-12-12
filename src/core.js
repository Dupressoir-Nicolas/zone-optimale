/* Zone Optimale : moteur (logique pure, sans DOM) */
const ZO = (() => {
'use strict';

/* ---------- Dates locales (jamais toISOString pour une date) ---------- */
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseYmd = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const today = () => ymd(new Date());
const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };
const dow = s => { const g = parseYmd(s).getDay(); return g === 0 ? 7 : g; };
const mondayOf = s => addDays(s, 1 - dow(s));
const daysBetween = (a, b) => Math.round((parseYmd(b) - parseYmd(a)) / 864e5);
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const JOURS_C = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const frDate = s => { const d = parseYmd(s); return JOURS[dow(s) - 1] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]; };
const frShort = s => { const d = parseYmd(s); return JOURS_C[dow(s) - 1] + ' ' + d.getDate(); };
const MOIS_C = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const frDay = s => { const d = parseYmd(s); return d.getDate() + ' ' + MOIS_C[d.getMonth()]; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const fmtMin = sec => { const m = Math.round(sec / 60); return m >= 60 ? Math.floor(m / 60) + ' h ' + pad(m % 60) : m + ' min'; };
const fmtClock = sec => { sec = Math.max(0, Math.round(sec)); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return h ? h + ':' + pad(m) + ':' + pad(s) : m + ':' + pad(s); };
const fmtStep = sec => sec < 60 ? sec + ' s' : (sec % 60 ? Math.floor(sec / 60) + ' min ' + pad(sec % 60) : (sec / 60) + ' min');
const fmtPrime = sec => sec < 60 ? sec + '″' : (sec % 60 ? Math.floor(sec / 60) + '′' + pad(sec % 60) : (sec / 60) + '′');

/* ---------- Profil ---------- */
const START_LEVELS = {
  debutant: { end: 1, tempo: 1, seuil: 1, pma: 1 },
  intermediaire: { end: 3, tempo: 3, seuil: 3, pma: 2 },
  confirme: { end: 5, tempo: 5, seuil: 5, pma: 4 }
};
const DEFAULT_PROFILE = {
  fcMax: 195, fcRepos: 55, lthr: null, method: 'auto', age: null,
  level: 'intermediaire', perWeek: 3, days: [2, 4, 6], time: '18:00', maxMin: 90,
  startDate: null, cycle: 1,
  levels: { end: 3, tempo: 3, seuil: 3, pma: 2 },
  voice: true, beeps: true, checks: true, metronome: true,
  testSetup: { p1: '', p2: '', p3: '', resist: '', notes: '' },
  sample: true
};
function normProfile(p) {
  const d = JSON.parse(JSON.stringify(DEFAULT_PROFILE));
  const o = Object.assign(d, p || {});
  o.levels = Object.assign({}, DEFAULT_PROFILE.levels, (p && p.levels) || {});
  o.testSetup = Object.assign({}, DEFAULT_PROFILE.testSetup, (p && p.testSetup) || {});
  o.fcMax = clamp(Number(o.fcMax) || 195, 120, 230);
  o.fcRepos = o.fcRepos ? clamp(Number(o.fcRepos), 30, 110) : null;
  o.lthr = o.lthr ? clamp(Number(o.lthr), 100, o.fcMax - 1) : null;
  o.perWeek = clamp(Number(o.perWeek) || 3, 2, 4);
  o.maxMin = clamp(Number(o.maxMin) || 90, 40, 180);
  o.cycle = Math.max(1, Number(o.cycle) || 1);
  o.days = pickDays(o.perWeek, o.days);
  return o;
}
function pickDays(perWeek, days) {
  const pref = [2, 4, 6, 7, 3, 5, 1];
  let d = [...new Set((days || []).map(Number).filter(x => x >= 1 && x <= 7))];
  for (const x of pref) { if (d.length >= perWeek) break; if (!d.includes(x)) d.push(x); }
  return d.slice(0, perWeek).sort((a, b) => a - b);
}

/* ---------- Zones ---------- */
const ZONES = [
  null,
  { z: 1, nom: 'Récupération', court: 'Récup', rpe: '1–2', parole: 'Tu pourrais chanter', role: 'Échauffer, récupérer, faire tourner les jambes.' },
  { z: 2, nom: 'Endurance fondamentale', court: 'Endurance', rpe: '3–4', parole: 'Conversation facile', role: 'Construire le moteur aérobie : la zone où tu passes la majorité du temps.' },
  { z: 3, nom: 'Tempo', court: 'Tempo', rpe: '5–6', parole: 'Phrases courtes', role: 'Effort soutenu que tu tiens longtemps : endurance active.' },
  { z: 4, nom: 'Seuil', court: 'Seuil', rpe: '7–8', parole: 'Quelques mots', role: 'Repousser ton seuil, l’allure que tu tiens environ une heure.' },
  { z: 5, nom: 'PMA', court: 'PMA', rpe: '9–10', parole: 'Impossible de parler', role: 'Développer ta puissance maximale aérobie (VO2max), sur quelques minutes.' }
];
const METHODS = {
  lthr: { nom: 'FC seuil (zones vélo de Friel)', cuts: [0.81, 0.90, 0.94, 1.00], base: 'FC seuil' },
  karvonen: { nom: 'Réserve cardiaque (Karvonen)', cuts: [0.60, 0.70, 0.80, 0.90], base: 'réserve cardiaque' },
  pct: { nom: '% de la FC max', cuts: [0.60, 0.70, 0.80, 0.90], base: 'FC max' }
};
function methodOf(p) {
  const m = p.method || 'auto';
  if (m === 'lthr' && p.lthr) return 'lthr';
  if (m === 'karvonen' && p.fcRepos) return 'karvonen';
  if (m === 'pct') return 'pct';
  return p.lthr ? 'lthr' : (p.fcRepos ? 'karvonen' : 'pct');
}
function zoneTable(p) {
  const m = methodOf(p), max = Math.round(p.fcMax), rest = Math.round(p.fcRepos || 0);
  let starts;
  if (m === 'lthr') starts = METHODS.lthr.cuts.map(c => Math.round(c * p.lthr));
  else if (m === 'karvonen') starts = METHODS.karvonen.cuts.map(c => Math.round(rest + c * (max - rest)));
  else starts = METHODS.pct.cuts.map(c => Math.round(c * max));
  const z1lo = m === 'karvonen' ? Math.round(rest + 0.5 * (max - rest)) : Math.round(0.5 * max);
  const zones = [
    { z: 1, lo: Math.min(z1lo, starts[0] - 1), hi: starts[0] - 1 },
    { z: 2, lo: starts[0], hi: starts[1] - 1 },
    { z: 3, lo: starts[1], hi: starts[2] - 1 },
    { z: 4, lo: starts[2], hi: starts[3] - 1 },
    { z: 5, lo: starts[3], hi: Math.max(max, starts[3]) }
  ];
  const pctTxt = m === 'lthr'
    ? ['< 81 %', '81–89 %', '90–93 %', '94–99 %', '≥ 100 %']
    : ['50–60 %', '60–70 %', '70–80 %', '80–90 %', '90–100 %'];
  return { method: m, zones, max, rest, lthr: p.lthr || null, pctTxt };
}
function zoneOf(hr, zt) {
  for (let i = 4; i >= 1; i--) if (hr >= zt.zones[i].lo) return i + 1;
  return 1;
}
function stepRange(st, zt) {
  if (!st || st.open || !st.z) return null;
  const Z = zt.zones[st.z - 1];
  let lo = Z.lo, hi = Z.hi;
  if (st.part === 'bas') hi = Math.round((lo + hi) / 2);
  else if (st.part === 'haut') lo = Math.round((lo + hi) / 2);
  return [lo, hi];
}

/* ---------- Bibliothèque de séances ---------- */
const S = (min, z, kind, name, cue, extra) => Object.assign({ d: Math.round(min * 60), z, kind, name, cue }, extra || {});
const LV = l => clamp(Math.round(l || 1), 1, 10);
const END_MIN = [45, 50, 55, 60, 65, 70, 75, 80, 85, 90];
const TEMPO_T = [[3, 8, 4], [3, 10, 4], [2, 15, 5], [3, 12, 4], [2, 20, 5], [3, 15, 5], [2, 25, 5], [3, 18, 5], [2, 30, 5], [1, 60, 0]];
const SEUIL_T = [[3, 6, 3], [4, 6, 2.5], [3, 8, 2], [4, 8, 2], [3, 12, 3], [5, 8, 2], [4, 10, 2.5], [3, 15, 3], [4, 12, 3], [3, 18, 4]];
const PMAL_T = [[4, 3, 3], [5, 3, 3], [4, 4, 3], [5, 4, 3], [6, 4, 3], [5, 5, 3], [4, 6, 3], [6, 5, 3], [5, 6, 3], [6, 6, 3]];
const PMAC_T = [[2, 8], [2, 10], [3, 8], [3, 10], [3, 12], [3, 13], [4, 10], [4, 12], [4, 13], [5, 12]];
const CUE_END = [
  'Cadence 85–95, résistance stable, respiration calme.',
  'Tu dois pouvoir parler en phrases complètes.',
  'Bois quelques gorgées, garde la même résistance.',
  'Relâche épaules et mains, pédale rond.'
];
const CUE_ZONE = [
  '',
  'Tout souple, cadence libre. Si le cardio passe en zone 2, baisse la résistance.',
  'Conversation facile, cadence 85–95. Ajuste la résistance d’un cran si tu sors de la zone.',
  'Soutenu mais régulier : phrases courtes possibles.',
  'Dur mais régulier, quelques mots seulement.',
  'Très dur : réservé aux efforts de quelques minutes.'
];

function warm(min, sharp) {
  const a = [
    S(5, 1, 'warm', 'Échauffement', 'Résistance légère, cadence souple : laisse le cardio monter tout seul.'),
    S(min - 5 - (sharp ? 5 : 0), 2, 'warm', 'Échauffement', 'Monte progressivement jusqu’au bas de la zone 2.', { part: 'bas' })
  ];
  if (sharp) a.push(
    S(1, 3, 'warm', 'Activation', '1 min plus appuyé pour préparer le cœur.'),
    S(1.5, 1, 'warm', 'Récupération', 'Souple.'),
    S(1, 4, 'warm', 'Activation', '1 min proche de l’effort du jour.'),
    S(1.5, 1, 'warm', 'Récupération', 'Souple, bois une gorgée.')
  );
  return a;
}
const cool = min => [S(min, 1, 'cool', 'Retour au calme', 'Tout souple, cadence libre. Bois et respire.')];
function intervals(n, workMin, z, restMin, label, workCue, restCue, extra) {
  const a = [];
  for (let i = 1; i <= n; i++) {
    a.push(S(workMin, z, 'work', label + ' ' + i + '/' + n, workCue, extra));
    if (i < n && restMin > 0) a.push(S(restMin, 1, 'rest', 'Récupération', restCue));
  }
  return a;
}
function flatten(blocks) {
  const out = [];
  for (const b of blocks) {
    if (b.rep) {
      for (let r = 1; r <= b.rep; r++) for (const st of b.steps) out.push(Object.assign({}, st, { group: b.name, rep: r + '/' + b.rep }));
    } else out.push(Object.assign({}, b));
  }
  let t = 0;
  out.forEach((s, i) => { s.i = i; s.t0 = t; t += s.d; });
  return out;
}
const CATS = {
  end: { nom: 'Endurance', z: 2 }, tempo: { nom: 'Tempo', z: 3 }, seuil: { nom: 'Seuil', z: 4 },
  pma: { nom: 'PMA', z: 5 }, recup: { nom: 'Récupération', z: 1 }, test: { nom: 'Test étalon', z: 3 },
  lthr: { nom: 'Test FC seuil', z: 4 }, libre: { nom: 'Zone libre', z: 2 }
};
function mk(cat, name, level, blocks, extra) {
  const w = Object.assign({ cat, name, level, blocks, expRpe: 5, detail: '' }, extra || {});
  w.steps = flatten(blocks);
  w.dur = w.steps.reduce((a, s) => a + s.d, 0);
  w.title = w.detail ? name + ' ' + w.detail : name;
  w.keyZ = CATS[cat] ? CATS[cat].z : 2;
  return w;
}
function wEndurance(level, variant, light, maxMin) {
  variant = variant || 'base';
  const L = LV(level);
  let total = END_MIN[L - 1];
  if (variant === 'longue' || variant === 'longueT') total += 15;
  if (maxMin) total = Math.min(total, Math.max(30, Math.round(maxMin / 5) * 5));
  if (variant === 'courte') total = Math.max(30, Math.round(total * 0.6 / 5) * 5);
  if (light) total = Math.max(30, Math.round(total * 0.7 / 5) * 5);
  const blocks = warm(10, false);
  const main = total - 15;
  if (variant === 'velo') {
    const n = clamp(Math.floor(main / 6), 3, 8);
    for (let i = 1; i <= n; i++) {
      blocks.push(S(4, 2, 'steady', 'Endurance', CUE_END[(i - 1) % 4]));
      blocks.push(S(1, 2, 'work', 'Vélocité ' + i + '/' + n, 'Même résistance, cadence 100–110 tr/min, bassin stable.', { part: 'haut', cad: 105 }));
    }
    if (main - n * 5 > 0) blocks.push(S(main - n * 5, 2, 'steady', 'Endurance', 'Reviens à 85–95 tr/min.'));
  } else if (variant === 'longueT' && L >= 4 && !light) {
    const t = L >= 7 ? 12 : 8;
    const pre = Math.round((main - 2 * t - 5) / 2);
    blocks.push(S(pre, 2, 'steady', 'Endurance', CUE_END[0]));
    blocks.push(S(t, 3, 'work', 'Tempo 1/2', 'Effort soutenu et régulier : phrases courtes possibles.'));
    blocks.push(S(5, 2, 'steady', 'Endurance', 'Reviens en zone 2.'));
    blocks.push(S(t, 3, 'work', 'Tempo 2/2', 'Même effort que le premier.'));
    blocks.push(S(main - pre - 2 * t - 5, 2, 'steady', 'Endurance', CUE_END[2]));
  } else {
    const chunks = Math.max(1, Math.ceil(main / 20));
    const each = Math.round(main / chunks);
    for (let i = 0; i < chunks; i++) {
      const d = i === chunks - 1 ? main - each * (chunks - 1) : each;
      blocks.push(S(d, 2, 'steady', chunks > 1 ? 'Endurance ' + (i + 1) + '/' + chunks : 'Endurance', CUE_END[i % 4]));
    }
  }
  blocks.push(...cool(5));
  const names = { base: 'Endurance', velo: 'Endurance et vélocité', longue: 'Endurance longue', longueT: 'Endurance longue et tempo', courte: 'Endurance courte' };
  const name = variant === 'longueT' && (L < 4 || light) ? 'Endurance longue' : names[variant];
  const shorts = { base: 'Endu', velo: 'Endu velo', longue: 'Endu longue', longueT: 'Endu tempo', courte: 'Endu courte' };
  return mk('end', name, L, blocks, { expRpe: variant.indexOf('longue') === 0 ? 4 : 3, detail: total + ' min', short: shorts[variant] + ' ' + total, variant, light: !!light });
}
function wTempo(level, light) {
  const L = LV(level);
  let [n, w, r] = TEMPO_T[L - 1];
  if (light) { if (n >= 3) n = Math.max(2, Math.round(n * 0.66)); else w = Math.max(5, Math.round(w * 0.7)); }
  const blocks = [...warm(12, true), ...intervals(n, w, 3, r, 'Tempo', 'Effort soutenu et régulier : phrases courtes possibles. Cadence 85–90.', 'Récupère en zone 1, bois une gorgée.'), ...cool(8)];
  return mk('tempo', 'Tempo', L, blocks, { expRpe: 6, detail: n > 1 ? n + ' × ' + w + ' min' : w + ' min', short: 'Tempo ' + (n > 1 ? n + 'x' + w : w), light: !!light });
}
function wSeuil(level, light) {
  const L = LV(level);
  let [n, w, r] = SEUIL_T[L - 1];
  if (light) { if (n >= 3) n = Math.max(2, Math.round(n * 0.66)); else w = Math.max(5, Math.round(w * 0.7)); }
  const blocks = [...warm(15, true), ...intervals(n, w, 4, r, 'Seuil', 'Régulier du début à la fin. Le cardio met 1 à 2 min à monter : vise le haut de la zone sur la fin.', 'Récupération en zone 1, cadence souple. Bois.'), ...cool(10)];
  return mk('seuil', 'Seuil', L, blocks, { expRpe: 7, detail: n + ' × ' + w + ' min', short: 'Seuil ' + n + 'x' + w, light: !!light });
}
function wPmaLongue(level, light) {
  const L = LV(level);
  let [n, w, r] = PMAL_T[L - 1];
  if (light) n = Math.max(3, Math.round(n * 0.66));
  const blocks = [...warm(15, true), ...intervals(n, w, 5, r, 'PMA', 'Fort mais tenable jusqu’au bout. Le cardio n’atteint la zone 5 qu’en fin de répétition : c’est normal.', 'Récupère vraiment : pédale très souple.'), ...cool(10)];
  return mk('pma', 'PMA longue', L, blocks, { expRpe: 8, detail: n + ' × ' + w + ' min', short: 'PMA ' + n + 'x' + w, variant: 'longue', light: !!light });
}
function wPmaCourte(level, light) {
  const L = LV(level);
  let [ns, nr] = PMAC_T[L - 1];
  if (light) ns = Math.max(2, ns - 1);
  const blocks = [...warm(15, true)];
  for (let s = 1; s <= ns; s++) {
    blocks.push({
      rep: nr, name: 'Série ' + s + '/' + ns, steps: [
        { d: 30, z: 5, kind: 'work', name: '30 s fort', cue: 'Fort, cadence haute (100 et plus), sans sprinter.', open: true, rpe: 9, short: true },
        { d: 15, z: 1, kind: 'rest', name: '15 s souple', cue: 'Souple, sans arrêter de pédaler.', open: true, short: true }
      ]
    });
    if (s < ns) blocks.push(S(3, 1, 'rest', 'Récupération entre séries', 'Très souple. Bois.'));
  }
  blocks.push(...cool(10));
  return mk('pma', 'PMA courte', L, blocks, { expRpe: 8, detail: ns + ' × ' + nr + ' × 30/15', short: 'PMA ' + ns + 'x' + nr + ' 30-15', variant: 'courte', light: !!light });
}
function wRecup(light) {
  const m = light ? 25 : 35;
  return mk('recup', 'Récupération', 1, [S(m, 1, 'steady', 'Récupération active', CUE_ZONE[1])], { expRpe: 2, detail: m + ' min', short: 'Recup ' + m });
}
function wTest(setup) {
  const su = setup || {};
  const g = k => su[k] ? ' (' + su[k] + ')' : '';
  const blocks = [
    S(5, 1, 'warm', 'Échauffement', 'Résistance légère, cadence souple.'),
    S(5, 2, 'warm', 'Échauffement', 'Monte au bas de la zone 2 et installe le braquet A.', { part: 'bas' }),
    { d: 360, z: 2, kind: 'test', name: 'Palier 1', open: true, cad: 85, testIdx: 1, cue: 'Braquet A' + g('p1') + ', résistance fixe, 85 tr/min sur le métronome. Ne touche plus à rien.' },
    { d: 360, z: 3, kind: 'test', name: 'Palier 2', open: true, cad: 85, testIdx: 2, cue: 'Braquet B' + g('p2') + ', même résistance, 85 tr/min.' },
    { d: 180, z: 4, kind: 'test', name: 'Palier 3', open: true, cad: 85, testIdx: 3, cue: 'Braquet C' + g('p3') + ', 85 tr/min. Ton cardio doit finir vers 86–93 % de ta FC max.' },
    { d: 90, z: 1, kind: 'stop', name: 'Arrêt assis', open: true, testIdx: 4, cue: 'Arrête de pédaler, reste assis sans bouger. Ton cardio à 60 s compte.' },
    S(15, 2, 'steady', 'Endurance', 'Reprends doucement en zone 2 pour finir la séance.'),
    ...cool(5)
  ];
  return mk('test', 'Test étalon', 0, blocks, { expRpe: 5, detail: '', short: 'Test etalon' });
}
function wLthr() {
  const blocks = [
    ...warm(15, true),
    { d: 600, z: 4, kind: 'test', name: 'Contre-la-montre 0–10 min', open: true, testIdx: 1, cue: 'L’effort maximal que tu peux tenir 30 min, régulier. Pars contrôlé.' },
    { d: 1200, z: 4, kind: 'test', name: 'Contre-la-montre 10–30 min', open: true, testIdx: 2, cue: 'Ta FC moyenne sur ces 20 minutes sera ta FC seuil. Tiens, relance sur la fin.' },
    ...cool(10)
  ];
  return mk('lthr', 'Test FC seuil', 0, blocks, { expRpe: 9, detail: '', short: 'Test FC seuil' });
}
function wLibre(z, minutes) {
  z = clamp(Number(z) || 2, 1, 4);
  minutes = clamp(Number(minutes) || 45, 15, 180);
  const blocks = minutes >= 25
    ? [...warm(8, false), S(minutes - 13, z, 'steady', ZONES[z].court + ' en zone ' + z, CUE_ZONE[z]), ...cool(5)]
    : [S(minutes, z, 'steady', ZONES[z].court + ' en zone ' + z, CUE_ZONE[z])];
  return mk('libre', 'Zone optimale', 0, blocks, { expRpe: [0, 2, 3, 6, 8][z], detail: 'Z' + z + ', ' + minutes + ' min', short: 'Zone ' + z + ' ' + minutes, libreZ: z });
}

/* ---------- Plan sur 8 semaines ---------- */
const WEEKS = [
  null,
  { bloc: 'Calage', slots: ['test', 'end', 'endL', 'recup'] },
  { bloc: 'Calage', slots: ['lthr', 'velo', 'endL', 'end'] },
  { bloc: 'Base', slots: ['seuil', 'end', 'endL', 'tempo'] },
  { bloc: 'Assimilation', light: true, slots: ['endC', 'recup', 'test'] },
  { bloc: 'Développement', slots: ['pmaC', 'end', 'endL', 'seuil'] },
  { bloc: 'Développement', slots: ['seuil', 'velo', 'endL', 'pmaL'] },
  { bloc: 'Développement', slots: ['pmaL', 'end', 'endLT', 'tempo'] },
  { bloc: 'Bilan', light: true, slots: ['endC', 'recup', 'test'] }
];
const BLOC_TXT = {
  'Calage': 'On mesure ton point de départ (tests) et on installe l’endurance.',
  'Base': 'Endurance et première séance au seuil.',
  'Assimilation': 'Semaine allégée : le corps assimile, puis test étalon.',
  'Développement': 'Une séance intense par semaine (deux si tu roules 4 fois), le reste en endurance.',
  'Bilan': 'Semaine allégée et test étalon final pour mesurer tes progrès.'
};
const SLOT_CAT = { test: 'test', lthr: 'lthr', recup: 'recup', end: 'end', endL: 'end', endLT: 'end', endC: 'end', velo: 'end', tempo: 'tempo', seuil: 'seuil', pmaC: 'pma', pmaL: 'pma' };
function sessionDefs(p) {
  const start = mondayOf(p.startDate || today());
  const days = pickDays(p.perWeek, p.days);
  const out = [];
  for (let w = 1; w <= 8; w++) {
    const W = WEEKS[w];
    let slots = p.perWeek <= 2 ? [W.slots[0], W.slots[2]] : W.slots.slice(0, Math.min(p.perWeek, W.slots.length));
    if (p.cycle > 1 && w === 1) slots = slots.map(s => (s === 'test' ? 'seuil' : s));
    slots.forEach((slot, i) => {
      const date = addDays(start, (w - 1) * 7 + (days[i] - 1));
      out.push({ key: 'c' + p.cycle + 'w' + w + 's' + (i + 1), cycle: p.cycle, week: w, idx: i + 1, slot, cat: SLOT_CAT[slot], date, bloc: W.bloc, light: !!W.light });
    });
  }
  return out;
}
function workoutFor(slot, p, lv, light) {
  const L = c => clamp(lv[c] || 1, 1, 10);
  switch (slot) {
    case 'test': return wTest(p.testSetup);
    case 'lthr': return wLthr();
    case 'recup': return wRecup(light);
    case 'end': return wEndurance(L('end'), 'base', light, p.maxMin);
    case 'endL': return wEndurance(L('end'), 'longue', light, p.maxMin);
    case 'endLT': return wEndurance(L('end'), 'longueT', light, p.maxMin);
    case 'endC': return wEndurance(L('end'), 'courte', light, p.maxMin);
    case 'velo': return wEndurance(L('end'), 'velo', light, p.maxMin);
    case 'tempo': return wTempo(L('tempo'), light);
    case 'seuil': return wSeuil(L('seuil'), light);
    case 'pmaC': return wPmaCourte(L('pma'), light);
    case 'pmaL': return wPmaLongue(L('pma'), light);
    default: return wEndurance(3, 'base');
  }
}
/* Construit le plan du cycle en cours. logByKey : entrées du journal par clé de séance. */
function buildPlan(p, logByKey) {
  const t = today();
  const offs = { end: 0, tempo: 0, seuil: 0, pma: 0 };
  return sessionDefs(p).map(s => {
    const done = logByKey[s.key] || null;
    let lv, w;
    if (done && done.level) {
      lv = Object.assign({}, p.levels, { [s.cat]: done.level });
      w = workoutFor(s.slot, p, lv, !!done.light);
    } else {
      lv = {};
      for (const c of Object.keys(p.levels)) lv[c] = p.levels[c] + (s.date >= t ? (offs[c] || 0) : 0);
      if (s.light && s.cat in offs) lv[s.cat] -= 1;
      w = workoutFor(s.slot, p, lv, false);
      if (s.date >= t && s.cat in offs) offs[s.cat] += 0.5 * STEP(s.cat);
    }
    const status = done ? (done.result === 'skip' ? 'skip' : 'done') : (s.date < t ? 'missed' : (s.date === t ? 'today' : 'todo'));
    return Object.assign({}, s, { w, done, status });
  });
}
function lightVersion(s, p) {
  return workoutFor(s.slot, p, Object.fromEntries(Object.keys(p.levels).map(c => [c, s.w.level || p.levels[c]])), true);
}

/* ---------- Progression adaptative ---------- */
const RESULTS = {
  facile: { d: 1, txt: 'Facile' }, ok: { d: 0.5, txt: 'Réussie' }, dure: { d: 0, txt: 'Très dure' }, echec: { d: -1, txt: 'Pas finie' }
};
/* L'endurance progresse deux fois moins vite que les séances intenses. */
const STEP = c => (c === 'end' ? 0.5 : 1);
function applyResult(levels, cat, result) {
  const n = Object.assign({}, levels);
  if (!(cat in n) || !RESULTS[result]) return n;
  n[cat] = clamp(Math.round((n[cat] + RESULTS[result].d * STEP(cat)) * 4) / 4, 1, 10);
  return n;
}
function suggestResult(expRpe, rpe, completed) {
  if (!completed) return 'echec';
  if (rpe <= expRpe - 2) return 'facile';
  if (rpe <= expRpe) return 'ok';
  return 'dure';
}

/* ---------- Charge, forme, fatigue ---------- */
const sRPE = (min, rpe) => Math.round(min * rpe);
function pmcSeries(log, from, to) {
  const daily = {};
  for (const e of log) if (e.load > 0 && e.date) daily[e.date] = (daily[e.date] || 0) + e.load;
  let ctl = 0, atl = 0;
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const L = daily[d] || 0;
    ctl += (L - ctl) / 42; atl += (L - atl) / 7;
    out.push({ date: d, load: L, ctl, atl });
  }
  return out;
}
function formState(ctl, atl) {
  if (ctl < 5) return { pct: null, key: 'none', label: 'Pas encore assez de séances pour évaluer ta forme.' };
  const pct = (ctl - atl) / ctl * 100;
  if (pct > 20) return { pct, key: 'transition', label: 'Très reposé : tu commences à perdre un peu de forme.' };
  if (pct > 5) return { pct, key: 'frais', label: 'Frais : bon moment pour un test.' };
  if (pct > -10) return { pct, key: 'gris', label: 'Zone neutre : tu entretiens.' };
  if (pct >= -30) return { pct, key: 'optimal', label: 'Charge productive : tu progresses.' };
  return { pct, key: 'risque', label: 'Fatigue élevée : allège quelques jours.' };
}
function weeklyLoads(log, weeks, until) {
  const end = mondayOf(until || today());
  const out = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const wk = addDays(end, -7 * i);
    const nxt = addDays(wk, 7);
    let load = 0, sec = 0, n = 0;
    for (const e of log) if (e.date >= wk && e.date < nxt && e.result !== 'skip') { load += e.load || 0; sec += (e.doneMin || 0) * 60; n++; }
    out.push({ week: wk, load, sec, n });
  }
  return out;
}

/* ---------- Forme du jour (questionnaire de Hooper) ---------- */
const HOOPER_TXT = [
  'Feu vert : fais la séance prévue.',
  'Signaux de fatigue : fais la version allégée (moins de répétitions, même qualité).',
  'Grosse fatigue : remplace par 30 min en zone 1 ou prends un jour de repos.'
];
function hooperAdvice(h, restHr, baseRest) {
  const items = ['sommeil', 'fatigue', 'courbatures', 'stress'].map(k => Number(h[k]) || 4);
  const sum = items.reduce((a, b) => a + b, 0), worst = Math.max(...items);
  let level = 0;
  if (sum >= 20 || worst >= 7) level = 2; else if (sum >= 15 || worst >= 6) level = 1;
  let dHr = null;
  if (restHr && baseRest) {
    dHr = restHr - baseRest;
    if (dHr >= 10) level = Math.max(level, 2); else if (dHr >= 7) level = Math.max(level, 1);
  }
  return { sum, level, dHr, text: HOOPER_TXT[level] };
}

/* ---------- FIT : écriture de séances (workout) ---------- */
const FIT_EPOCH = 631065600;
const CRC_T = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401, 0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];
function fitCrc(bytes, start, end) {
  let crc = 0;
  for (let i = start || 0; i < (end == null ? bytes.length : end); i++) {
    const b = bytes[i];
    let t = CRC_T[crc & 0xF]; crc = (crc >> 4) & 0x0FFF; crc = crc ^ t ^ CRC_T[b & 0xF];
    t = CRC_T[crc & 0xF]; crc = (crc >> 4) & 0x0FFF; crc = crc ^ t ^ CRC_T[(b >> 4) & 0xF];
  }
  return crc;
}
const ascii = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’‘]/g, "'").replace(/[–—]/g, '-').replace(/×/g, 'x').replace(/[″]/g, 's').replace(/[′]/g, "'")
  .replace(/œ/g, 'oe').replace(/[^\x20-\x7e]/g, '');
function fitSteps(w, zt) {
  const one = st => {
    const r = (st.kind === 'work' || st.kind === 'steady') ? stepRange(st, zt) : null;
    const intensity = { warm: 2, cool: 3, rest: 1, stop: 1 }[st.kind];
    return { name: st.name, notes: st.cue || '', ms: st.d * 1000, range: r, intensity: intensity == null ? 0 : intensity };
  };
  const out = [];
  for (const b of w.blocks) {
    if (b.rep) {
      const from = out.length;
      for (const st of b.steps) out.push(one(Object.assign({}, st, { name: st.name })));
      out.push({ repeatFrom: from, reps: b.rep });
    } else out.push(one(b));
  }
  return out;
}
function encodeWorkoutFit(w, zt, opts) {
  opts = opts || {};
  const steps = fitSteps(w, zt);
  const bytes = [];
  const u8 = v => bytes.push(v & 0xFF);
  const u16 = v => { u8(v); u8(v >>> 8); };
  const u32 = v => { u16(v & 0xFFFF); u16((v >>> 16) & 0xFFFF); };
  const str = (s, n) => { const a = ascii(s); for (let i = 0; i < n; i++) u8(i < a.length && i < n - 1 ? a.charCodeAt(i) : 0); };
  const def = (local, gnum, fields) => { u8(0x40 | local); u8(0); u8(0); u16(gnum); u8(fields.length); for (const f of fields) { u8(f[0]); u8(f[1]); u8(f[2]); } };
  const NAME = 24, NOTE = 64, NONE = 0xFFFFFFFF;
  for (let i = 0; i < 14; i++) u8(0);
  def(0, 0, [[0, 1, 0x00], [1, 2, 0x84], [2, 2, 0x84], [3, 4, 0x8C], [4, 4, 0x86], [5, 2, 0x84]]);
  u8(0); u8(5); u16(255); u16(opts.product || 1); u32(opts.serial || 1); u32(opts.created || 1); u16(opts.number || 0);
  def(1, 26, [[4, 1, 0x00], [11, 1, 0x00], [6, 2, 0x84], [8, NAME, 0x07]]);
  u8(1); u8(2); u8(6); u16(steps.length); str(opts.name || w.title, NAME);
  def(2, 27, [[254, 2, 0x84], [0, NAME, 0x07], [1, 1, 0x00], [2, 4, 0x86], [3, 1, 0x00], [4, 4, 0x86], [5, 4, 0x86], [6, 4, 0x86], [7, 1, 0x00], [8, NOTE, 0x07]]);
  steps.forEach((s, i) => {
    u8(2); u16(i);
    if (s.repeatFrom != null) {
      str('', NAME); u8(6); u32(s.repeatFrom); u8(2); u32(s.reps); u32(NONE); u32(NONE); u8(0xFF); str('', NOTE);
    } else {
      str(s.name, NAME); u8(0); u32(s.ms);
      if (s.range) { u8(1); u32(0); u32(s.range[0] + 100); u32(s.range[1] + 100); }
      else { u8(2); u32(NONE); u32(NONE); u32(NONE); }
      u8(s.intensity); str(s.notes, NOTE);
    }
  });
  const size = bytes.length - 14;
  const hdr = [14, 0x10, 2140 & 0xFF, 2140 >> 8, size & 0xFF, (size >>> 8) & 0xFF, (size >>> 16) & 0xFF, (size >>> 24) & 0xFF, 0x2E, 0x46, 0x49, 0x54];
  for (let i = 0; i < 12; i++) bytes[i] = hdr[i];
  const hc = fitCrc(bytes, 0, 12); bytes[12] = hc & 0xFF; bytes[13] = hc >> 8;
  u16(fitCrc(bytes, 0, bytes.length));
  return new Uint8Array(bytes);
}
const fitNow = () => Math.floor(Date.now() / 1000) - FIT_EPOCH;

/* ---------- ZIP (sans compression) ---------- */
let CRC32_T = null;
function crc32(u8) {
  if (!CRC32_T) {
    CRC32_T = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC32_T[n] = c >>> 0; }
  }
  let c = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) c = CRC32_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function concat(arrs) {
  const n = arrs.reduce((a, b) => a + b.length, 0);
  const out = new Uint8Array(n); let o = 0;
  for (const a of arrs) { out.set(a, o); o += a.length; }
  return out;
}
function zipStore(files, when) {
  when = when || new Date();
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const dt = (when.getHours() << 11) | (when.getMinutes() << 5) | Math.floor(when.getSeconds() / 2);
  const dd = ((when.getFullYear() - 1980) << 9) | ((when.getMonth() + 1) << 5) | when.getDate();
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, dt, true); lh.setUint16(12, dd, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, 0, true); ch.setUint16(12, dt, true); ch.setUint16(14, dd, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
  return concat([...parts, ...central, new Uint8Array(end.buffer)]);
}
async function inflate(u8, fmt) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Ton navigateur ne sait pas décompresser ce fichier : dézippe-le d’abord.');
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unzipFind(u8, pred) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Archive ZIP illisible.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true), elen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), lho = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    p += 46 + nlen + elen + clen;
    if (!pred(name)) continue;
    const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
    const comp = u8.subarray(start, start + csize);
    if (method === 0) return { name, data: comp.slice() };
    if (method === 8) return { name, data: await inflate(comp, 'deflate-raw') };
    throw new Error('Compression ZIP non gérée.');
  }
  return null;
}
async function fitFromFile(name, u8) {
  const low = String(name).toLowerCase();
  if (u8[0] === 0x50 && u8[1] === 0x4B) {
    const f = await unzipFind(u8, n => /\.fit$/i.test(n));
    if (!f) throw new Error('Aucun fichier .fit dans cette archive.');
    return f.data;
  }
  if (u8[0] === 0x1F && u8[1] === 0x8B) return inflate(u8, 'gzip');
  if (low.endsWith('.gpx') || low.endsWith('.tcx')) throw new Error('Ce format n’est pas lu : exporte le fichier d’origine (.fit).');
  return u8;
}

/* ---------- FIT : lecture d'activité ---------- */
const FSIZES = [1, 1, 1, 2, 2, 4, 4, 1, 4, 8, 1, 2, 4, 1, 8, 8, 8];
function parseFit(u8) {
  if (!u8 || u8.length < 14) throw new Error('Fichier trop court.');
  if (String.fromCharCode(u8[8], u8[9], u8[10], u8[11]) !== '.FIT') throw new Error('Ce n’est pas un fichier FIT.');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const hs = u8[0];
  const end = Math.min(hs + dv.getUint32(4, true), u8.length);
  const defs = [];
  let pos = hs, lastTs = 0;
  const res = { fileType: null, records: [], laps: [], sessions: [] };
  const read = (p, f, le) => {
    const t = f.type & 0x1F, sz = FSIZES[t] || 1;
    if (t === 7 || t === 13 || f.size < sz || p + sz > u8.length) return null;
    switch (t) {
      case 0: case 2: { const v = u8[p]; return v === 0xFF ? null : v; }
      case 10: { const v = u8[p]; return v === 0 ? null : v; }
      case 1: { const v = dv.getInt8(p); return v === 0x7F ? null : v; }
      case 3: { const v = dv.getInt16(p, le); return v === 0x7FFF ? null : v; }
      case 4: { const v = dv.getUint16(p, le); return v === 0xFFFF ? null : v; }
      case 11: { const v = dv.getUint16(p, le); return v === 0 ? null : v; }
      case 5: { const v = dv.getInt32(p, le); return v === 0x7FFFFFFF ? null : v; }
      case 6: { const v = dv.getUint32(p, le); return v === 0xFFFFFFFF ? null : v; }
      case 12: { const v = dv.getUint32(p, le); return v === 0 ? null : v; }
      case 8: { const v = dv.getFloat32(p, le); return Number.isFinite(v) ? v : null; }
      case 9: { const v = dv.getFloat64(p, le); return Number.isFinite(v) ? v : null; }
      default: return null;
    }
  };
  while (pos < end) {
    const h = u8[pos++];
    let local, cts = null;
    if (h & 0x80) {
      local = (h >> 5) & 0x03;
      const off = h & 0x1F, low = lastTs % 32;
      cts = lastTs - low + off + (off < low ? 32 : 0);
      lastTs = cts;
    } else if (h & 0x40) {
      local = h & 0x0F;
      const le = u8[pos + 1] === 0;
      const gnum = dv.getUint16(pos + 2, le), nf = u8[pos + 4];
      pos += 5;
      const fields = [];
      let size = 0;
      for (let i = 0; i < nf; i++) { fields.push({ num: u8[pos], size: u8[pos + 1], type: u8[pos + 2], off: size }); size += u8[pos + 1]; pos += 3; }
      if (h & 0x20) { const nd = u8[pos++]; for (let i = 0; i < nd; i++) { size += u8[pos + 1]; pos += 3; } }
      defs[local] = { gnum, le, fields, size };
      continue;
    } else local = h & 0x0F;
    const d = defs[local];
    if (!d) throw new Error('Fichier FIT corrompu.');
    if (pos + d.size > u8.length) break;
    const m = {};
    for (const f of d.fields) m[f.num] = read(pos + f.off, f, d.le);
    pos += d.size;
    if (m[253] != null) lastTs = m[253];
    const ts = m[253] != null ? m[253] : cts;
    if (d.gnum === 0) res.fileType = m[0];
    else if (d.gnum === 20) { if (ts != null) res.records.push({ t: ts, hr: m[3] }); }
    else if (d.gnum === 19) res.laps.push({ start: m[2], end: ts, timer: m[8] != null ? m[8] / 1000 : null, elapsed: m[7] != null ? m[7] / 1000 : null, avg: m[15], max: m[16] });
    else if (d.gnum === 18) res.sessions.push({ start: m[2], end: ts, timer: m[8] != null ? m[8] / 1000 : null, elapsed: m[7] != null ? m[7] / 1000 : null, avg: m[16], max: m[17], sport: m[5], sub: m[6] });
  }
  return res;
}
const fitToDate = t => new Date((t + FIT_EPOCH) * 1000);
function windowAvg(recs, a, b) {
  let s = 0, n = 0;
  for (const r of recs) if (r.t >= a && r.t < b) { s += r.hr; n++; }
  return n ? Math.round(s / n) : null;
}
function analyze(act, zt, fcMax) {
  const recs = act.records.filter(r => r.hr != null && r.hr > 30 && r.hr < 240).sort((a, b) => a.t - b.t);
  if (recs.length < 30) return { error: 'Pas assez de données cardio dans ce fichier. La ceinture était-elle connectée ?' };
  const t0 = recs[0].t, tEnd = recs[recs.length - 1].t;
  const tz = [0, 0, 0, 0, 0], ed = [0, 0, 0, 0, 0];
  let tot = 0, sum = 0, max = 0;
  for (let i = 0; i < recs.length; i++) {
    const dt = i < recs.length - 1 ? Math.min(5, recs[i + 1].t - recs[i].t) : 1;
    if (dt <= 0) continue;
    const hr = recs[i].hr;
    tot += dt; sum += hr * dt; if (hr > max) max = hr;
    tz[zoneOf(hr, zt) - 1] += dt;
    const pc = hr / fcMax;
    const ez = pc >= 0.9 ? 5 : pc >= 0.8 ? 4 : pc >= 0.7 ? 3 : pc >= 0.6 ? 2 : pc >= 0.5 ? 1 : 0;
    if (ez) ed[ez - 1] += dt;
  }
  const trimp = Math.round(ed.reduce((a, s, i) => a + s / 60 * (i + 1), 0));
  const series = [];
  let bucket = null;
  for (const r of recs) {
    const s = Math.floor((r.t - t0) / 10) * 10;
    if (!bucket || bucket.s !== s) { if (bucket) series.push([bucket.s, Math.round(bucket.sum / bucket.n)]); bucket = { s, sum: 0, n: 0 }; }
    bucket.sum += r.hr; bucket.n++;
  }
  if (bucket) series.push([bucket.s, Math.round(bucket.sum / bucket.n)]);
  let drift = null;
  if (tEnd - t0 >= 35 * 60) {
    const a = t0 + 600, b = tEnd - 300, mid = (a + b) / 2;
    const h1 = windowAvg(recs, a, mid), h2 = windowAvg(recs, mid, b);
    if (h1 && h2) drift = Math.round((h2 - h1) / h1 * 1000) / 10;
  }
  const sess = act.sessions[0] || {};
  return {
    start: t0, date: ymd(fitToDate(t0)), dur: Math.round(sess.timer || tot), avg: Math.round(sum / tot), max,
    tz: tz.map(x => Math.round(x)), trimp, drift, series, laps: act.laps.length
  };
}
function stepBounds(act, w) {
  const recs = act.records.filter(r => r.hr != null);
  if (!recs.length) return null;
  const laps = act.laps.filter(l => l.start != null);
  const steps = w.steps;
  if (laps.length >= steps.length - 1 && laps.length <= steps.length + 1) {
    return steps.map((s, i) => {
      const l = laps[i];
      if (!l) return null;
      const el = l.elapsed || (l.end != null ? l.end - l.start : s.d);
      return [l.start, l.start + el];
    });
  }
  let t = recs[0].t;
  return steps.map(s => { const r = [t, t + s.d]; t += s.d; return r; });
}
function extractFromBounds(recs, w, b) {
  if (w.cat === 'test') {
    const idx = k => w.steps.findIndex(s => s.testIdx === k);
    const res = {};
    for (const k of [1, 2, 3]) {
      const i = idx(k);
      if (i < 0 || !b[i]) return null;
      res['p' + k] = windowAvg(recs, b[i][1] - 30, b[i][1]);
    }
    const e3 = b[idx(3)][1];
    const hrEnd = windowAvg(recs, e3 - 5, e3 + 1), hr60 = windowAvg(recs, e3 + 57, e3 + 64);
    res.hrr = hrEnd != null && hr60 != null ? hrEnd - hr60 : null;
    return res;
  }
  if (w.cat === 'lthr') {
    const i = w.steps.findIndex(s => s.testIdx === 2);
    if (i < 0 || !b[i]) return null;
    return { lthr: windowAvg(recs, b[i][0], b[i][1]) };
  }
  return null;
}
function extractTest(act, w) {
  const b = stepBounds(act, w);
  if (!b) return null;
  return extractFromBounds(act.records.filter(r => r.hr != null), w, b);
}
/* Enregistrement de la ceinture : samples = [[secondes depuis le début, bpm], ...] */
function analyzeSamples(samples, zt, fcMax) {
  const a = analyze({ records: samples.map(p => ({ t: p[0], hr: p[1] })), laps: [], sessions: [] }, zt, fcMax);
  if (!a.error) { a.date = today(); a.start = null; }
  return a;
}
/* segs : [[index de l'étape, seconde de séance où elle commence], ...] dans l'ordre du temps.
   Une entrée à chaque début d'étape (retour en arrière compris) ; pour chaque étape on garde son dernier passage. */
function boundsFromSegs(w, segs, total) {
  const b = w.steps.map(() => null);
  segs.forEach((g, n) => {
    const s = w.steps[g[0]];
    if (!s) return;
    const end = n + 1 < segs.length ? segs[n + 1][1] : (total != null ? total : g[1] + s.d);
    if (end > g[1]) b[g[0]] = [g[1], end];
  });
  return b;
}
function extractTestFromSamples(samples, w, segs, total) {
  const recs = samples.map(p => ({ t: p[0], hr: p[1] }));
  return extractFromBounds(recs, w, boundsFromSegs(w, segs, total));
}
/* Secondes passées sous, dans et au-dessus de la cible (étapes d'effort et d'endurance, hors 90 premières secondes de chaque étape) */
function compliance(samples, w, segs, zt) {
  const out = { low: 0, in: 0, high: 0 };
  let k = -1;
  for (const [t, hr] of samples) {
    while (k + 1 < segs.length && t >= segs[k + 1][1]) k++;
    if (k < 0) continue;
    const g = segs[k], s = w.steps[g[0]];
    if (!s || t - g[1] < 90 || !(s.kind === 'work' || s.kind === 'steady')) continue;
    const r = stepRange(s, zt);
    if (!r) continue;
    if (hr < r[0]) out.low++; else if (hr > r[1]) out.high++; else out.in++;
  }
  return out;
}

/* ---------- Calendrier .ics ---------- */
const icsEscape = s => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function icsFold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  for (const ch of line) {
    if (enc.encode(cur + ch).length > 74) { out.push(cur); cur = ' ' + ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n');
}
function icsLocal(date, time, addMin) {
  const [h, m] = String(time || '18:00').split(':').map(Number);
  const d = parseYmd(date);
  d.setHours(h || 0, (m || 0) + (addMin || 0), 0, 0);
  return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00';
}
function icsCalendar(events) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Zone Optimale//Home trainer//FR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Home trainer'];
  for (const e of events) L.push('BEGIN:VEVENT', 'UID:' + e.uid, 'DTSTAMP:' + stamp, 'DTSTART:' + e.start, 'DTEND:' + e.end, 'SUMMARY:' + icsEscape(e.title), 'DESCRIPTION:' + icsEscape(e.desc), 'END:VEVENT');
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

/* ---------- Sources et explications ---------- */
const SOURCES = {
  seiler13: { t: 'Seiler et al., 2013 : 4 × 8 min vers 90 % de la FC max ont donné plus de progrès que 4 × 4 min ou 4 × 16 min chez des cyclistes récréatifs entraînés.', u: 'https://pubmed.ncbi.nlm.nih.gov/21812820/' },
  neal13: { t: 'Neal et al., 2013 : 6 semaines en distribution polarisée (80 % facile, 20 % intense) ont fait mieux qu’un modèle centré sur le seuil chez des cyclistes.', u: 'https://pubmed.ncbi.nlm.nih.gov/23264537/' },
  oliveira24: { t: 'Oliveira et al., 2024 (méta-analyse, 17 études) : le polarisé améliore surtout la VO2max, surtout sur moins de 12 semaines ; pas de différence nette sur les autres mesures.', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11329428/' },
  ronnestad: { t: 'Rønnestad et al. : séries de 30 s / 15 s, plus efficaces que des intervalles longs chez des cyclistes entraînés.', u: 'https://e-space.mmu.ac.uk/630338/' },
  friel: { t: 'Joe Friel : zones cardio vélo calculées depuis la FC seuil, test de 30 minutes en solo.', u: 'https://www.trainingpeaks.com/learn/articles/joe-friel-s-quick-guide-to-setting-zones/' },
  lamberts11: { t: 'Lamberts et al., 2011 : un test sous-maximal sur vélo (LSCT) pour suivre la forme et la fatigue.', u: 'https://pubmed.ncbi.nlm.nih.gov/19622525/' },
  hims: { t: 'Lamberts et al., 2011 : la récupération cardiaque se mesure le mieux quand le test monte vers 86–93 % de la FC max.', u: 'https://www.thieme-connect.com/products/all/doi/10.1055/s-0031-1275357' },
  schimpchen: { t: 'Schimpchen et al., 2023 (revue) : la FC à une charge sous-maximale fixe suit bien la forme aérobie ; la récupération seule donne des résultats moins nets.', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9940993/' },
  foster: { t: 'Haddad et al., 2017 (revue) : la charge « RPE × durée » de Foster est valide et fiable.', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5673663/' },
  tanaka: { t: 'Tanaka et al., 2001 (méta-analyse, 18 712 personnes) : FC max ≈ 208 − 0,7 × âge, avec une erreur d’environ 10 battements.', u: 'https://pubmed.ncbi.nlm.nih.gov/11153730/' },
  fan: { t: 'Fernandez et al., 2023 : avec un ventilateur, on produit environ 15 % de travail en plus pour la même FC en home trainer, sans effort ressenti plus élevé.', u: 'https://pubmed.ncbi.nlm.nih.gov/35025720/' },
  buchheit: { t: 'Buchheit, 2014 : suivre la forme avec la FC de repos, d’effort sous-maximal et de récupération.', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3936188/' },
  decoupling: { t: 'Joe Friel : la dérive cardiaque sur un effort constant renseigne sur ton endurance aérobie (moins de 5 % : bon signe).', u: 'https://www.trainingpeaks.com/blog/aerobic-endurance-and-decoupling/' },
  kth: { t: 'KTH, 2025 : les ceintures cardio suivent bien un effort stable mais réagissent avec retard aux changements brusques.', u: 'https://www.kth.se/sports-engineering/news/do-heart-rate-monitors-reflect-your-instantaneous-rate-during-intense-workouts-1.1419086' },
  forme: { t: 'Zones de forme exprimées en % de la condition, adaptées des repères de Joe Friel (intervals.icu).', u: 'https://forum.intervals.icu/t/form-as-a-percentage-of-fitness/869' }
};
const WHY = {
  end: { txt: 'La base de la progression : beaucoup de temps en intensité basse développe ton moteur aérobie sans te cramer. Dans les études sur l’entraînement polarisé, environ 80 % du temps se passe à ce niveau.', src: ['neal13', 'oliveira24'] },
  tempo: { txt: 'Un effort soutenu mais contrôlé, efficace pour l’endurance tant que tu n’es pas très entraîné. À doser : fatigant sans être spectaculaire.', src: ['oliveira24'] },
  seuil: { txt: 'Inspiré de l’étude de Seiler : chez des cyclistes récréatifs, 4 × 8 min vers 90 % de la FC max avec 2 min de récupération ont mieux marché que des répétitions plus courtes et plus intenses, ou plus longues et plus faciles.', src: ['seiler13'] },
  pma: { txt: 'Les séries 30 s / 15 s (Rønnestad) font passer beaucoup de temps près de ta VO2max ; les répétitions de 3 à 6 min travaillent la même qualité. Sur 30 s, le cardio ne suit pas : fie-toi au ressenti.', src: ['ronnestad', 'oliveira24'] },
  recup: { txt: 'Une séance très facile aide à absorber la fatigue sans arrêter de pédaler. Même si tu te sens bien, ne la transforme pas en endurance.', src: ['buchheit'] },
  test: { txt: 'Même braquet, même résistance, même cadence : si ta forme progresse, ton cardio baisse sur chaque palier. C’est le principe des tests sous-maximaux de Lamberts ; le palier 3 vise 86–93 % de la FC max, la plage où la récupération à 1 min se mesure le mieux.', src: ['lamberts11', 'hims', 'schimpchen'] },
  lthr: { txt: 'Le test de Joe Friel : 30 min seul, à fond mais régulier. Ta FC moyenne des 20 dernières minutes donne ta FC seuil, et l’appli recalcule tes zones avec.', src: ['friel'] },
  libre: { txt: 'Choisis une zone et tiens-la : l’appli t’affiche les bornes, te rappelle de vérifier ton cardio et te dit quoi ajuster.', src: ['kth'] }
};

const api = {
  pad, ymd, parseYmd, today, addDays, dow, mondayOf, daysBetween, frDate, frShort, frDay, JOURS, JOURS_C, MOIS, clamp,
  fmtMin, fmtClock, fmtStep, fmtPrime,
  DEFAULT_PROFILE, START_LEVELS, normProfile, pickDays,
  ZONES, METHODS, methodOf, zoneTable, zoneOf, stepRange,
  wEndurance, wTempo, wSeuil, wPmaLongue, wPmaCourte, wRecup, wTest, wLthr, wLibre, flatten, CATS,
  WEEKS, BLOC_TXT, SLOT_CAT, sessionDefs, workoutFor, buildPlan, lightVersion,
  RESULTS, applyResult, suggestResult,
  sRPE, pmcSeries, formState, weeklyLoads,
  hooperAdvice,
  FIT_EPOCH, fitCrc, ascii, fitSteps, encodeWorkoutFit, fitNow, crc32, zipStore, concat, inflate, unzipFind, fitFromFile,
  parseFit, fitToDate, windowAvg, analyze, stepBounds, extractTest, extractFromBounds, analyzeSamples, boundsFromSegs, extractTestFromSamples, compliance,
  icsCalendar, icsLocal, icsEscape,
  SOURCES, WHY
};
if (typeof module !== 'undefined' && module.exports) module.exports = api;
return api;
})();

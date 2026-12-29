/* Zone Optimale : onglet Muscu, logique pure (sans DOM) — méthode top set + backoffs */
const MU = (() => {
'use strict';

const r2 = n => Math.round(n * 100) / 100;
const half = n => Math.round(n * 2) / 2;
const fr = n => String(r2(n)).replace('.', ',');

/* Programme de départ : tes dernières cibles (décembre 2026) */
const EXERCISES = {
  dips: {
    name: 'Dips lestés', short: 'Dips', lest: true,
    mode: 'charge', inc: 1.25,
    tempo: '3 s en descente, 1 s de pause en bas, remontée explosive',
    def: { top: { kg: 23.75, reps: 5 }, back: { kg: 10, reps: 6, sets: 2 } }
  },
  dc: {
    name: 'Développé couché haltères', short: 'DC haltères', lest: false,
    mode: 'reps', repMin: 3, repMax: 6, steps: [12, 14.5, 17, 19.5, 22, 24.5, 27, 29.5],
    tempo: '3 s en descente, 2 s de pause en bas, remontée explosive',
    def: { top: { kg: 27, reps: 6 }, back: { kg: 24.5, reps: 6, sets: 2 } }
  },
  trac: {
    name: 'Tractions lestées', short: 'Tractions', lest: true,
    mode: 'charge', inc: 2.5,
    tempo: 'descente contrôlée en 3 s, bras tendus en bas, menton au-dessus de la barre',
    def: { top: { kg: 15, reps: 3 }, back: { kg: 5, reps: 6, sets: 2 } }
  }
};
/* Finisher épaules, à la fin des séances lourde et volume : militaire, puis incliné 30 s après avec les mêmes haltères, puis oiseau bras par bras */
EXERCISES.mil = { name: 'Développé militaire haltères (banc à 80°)', short: 'Militaire', lest: false, acc: true, steps: [7, 9.5, 12, 14.5, 17, 19.5, 22, 24.5, 27, 29.5], tempo: 'Jusqu’à l’échec, technique propre. Puis 30 s de repos.' };
EXERCISES.inc = { name: 'Développé incliné haltères (banc à 30°), mêmes haltères', short: 'Incliné', lest: false, acc: true, tempo: 'Enchaîne 30 s après le militaire, jusqu’à l’échec.' };
EXERCISES.ois = { name: 'Oiseau buste penché, un bras à la fois', short: 'Oiseau', lest: false, acc: true, steps: [2.5, 4.5, 7, 9.5, 12], tempo: 'Penché en avant, coude légèrement fléchi, monte le bras sur le côté sans élan. Jusqu’à l’échec, par bras.' };
const ACC = ['mil', 'inc', 'ois'];
const ORDER = ['dips', 'dc', 'trac'];          // toujours les dips avant le développé couché
const VOLUME = { sets: 3, reps: 8 };
const REST = { top: 210, back: 150, vol: 120, warm: 60, acc: 60 };
const TYPES = {
  lourd: { name: 'Séance lourde', day: 'lundi', rule: 'Jamais à l’échec : garde 1 à 2 reps en réserve sur chaque série.' },
  volume: { name: 'Séance volume', day: 'vendredi', rule: '3 séries de 8 à environ 70 % de ton max, 1 à 2 reps en réserve. L’échec n’est toléré que sur la dernière série.' }
};

function normAcc(a) {
  a = a && typeof a === 'object' ? a : {};
  const n = (v, d) => (Number.isFinite(+v) && +v > 0 ? +v : d);
  const g = k => a[k] || {};
  return { on: a.on !== false, mil: { kg: n(g('mil').kg, 17), reps: Math.round(n(g('mil').reps, 5)) }, inc: { reps: Math.round(n(g('inc').reps, 6)) }, ois: { kg: n(g('ois').kg, 2.5), reps: Math.round(n(g('ois').reps, 10)) } };
}
function norm(o) {
  o = o && typeof o === 'object' ? o : {};
  const out = { bw: +o.bw > 30 ? +o.bw : 66.6, trac: o.trac !== false, ex: {}, log: Array.isArray(o.log) ? o.log.filter(e => e && e.id && e.date) : [], draft: o.draft && o.draft.ex ? o.draft : null, seeded: !!o.seeded, seeded2: !!o.seeded2, zom: !!o.zom, zomVia: o.zomVia === 'alarm' ? 'alarm' : 'clock', acc: normAcc(o.acc) };
  for (const id of ORDER) {
    const d = EXERCISES[id].def, s = (o.ex && o.ex[id]) || {};
    const t = s.top || {}, b = s.back || {};
    out.ex[id] = {
      top: { kg: Number.isFinite(+t.kg) && t.kg !== null ? +t.kg : d.top.kg, reps: +t.reps > 0 ? Math.round(+t.reps) : d.top.reps },
      back: { kg: Number.isFinite(+b.kg) && b.kg !== null ? +b.kg : d.back.kg, reps: +b.reps > 0 ? Math.round(+b.reps) : d.back.reps, sets: +b.sets > 0 ? Math.min(5, Math.round(+b.sets)) : d.back.sets }
    };
    const v = s.vol || {};
    out.ex[id].vol = { kg: Number.isFinite(+v.kg) && v.kg !== null && v.kg !== '' ? +v.kg : volStart(out, id) };
  }
  return out;
}


/* ===== Séance volume : 3 × 8 à environ 70 % du max estimé =====
   70 % et pas 75 % : ton tempo lent (3 s de descente + pause) rend chaque rep plus dure que dans la formule. */
const VOL_PCT = 0.70, VOL_CAP = 0.75;
function floorStep(id, kg) {
  const e = EXERCISES[id];
  if (e.mode === 'charge') return Math.max(0, Math.floor(kg / e.inc + 1e-9) * e.inc);
  const under = e.steps.filter(x => x <= kg + 0.01);
  return under.length ? under[under.length - 1] : e.steps[0];
}
function stepDown(id, kg) {
  const e = EXERCISES[id];
  if (e.mode === 'charge') return Math.max(0, r2(kg - e.inc));
  const under = e.steps.filter(x => x < kg - 0.01);
  return under.length ? under[under.length - 1] : e.steps[0];
}
const topMax = (m, id) => e1rm(total(m, id, m.ex[id].top.kg), m.ex[id].top.reps);
const toLoad = (m, id, tot) => (EXERCISES[id].lest ? tot - m.bw : tot);
function volStart(m, id) { return floorStep(id, toLoad(m, id, topMax(m, id) * VOL_PCT)); }
function volCap(m, id) { return floorStep(id, toLoad(m, id, topMax(m, id) * VOL_CAP)); }
/* Après une séance volume : +1 cran si les 3 séries de 8 passent (échec seulement sur la dernière), −1 cran si une série tombe sous 6 */
function nextVol(m, id, done) {
  const v = m.ex[id].vol.kg;
  if (done.length < VOLUME.sets) return { kg: v, why: 'Séries pas toutes faites : même charge.' };
  if (done.some(s => s.reps < 6)) { const d = stepDown(id, v); return { kg: d, why: 'Une série sous 6 reps : on baisse d’un cran.' }; }
  const clean = done.every(s => s.reps >= VOLUME.reps) && done.slice(0, -1).every(s => s.rir !== 0);
  if (!clean) return { kg: v, why: 'Pas encore 3 × 8 propres : même charge.' };
  const up = stepUp(id, v);
  const cap = volCap(m, id);
  if (up == null || up > cap) return { kg: v, why: 'Déjà proche de ton max : même charge, vise 1 rep de plus en réserve.' };
  return { kg: up, why: '3 × 8 réussis : charge supérieure.' };
}

/* Exercices d'une séance (les tractions peuvent être retirées) */
const exList = m => ORDER.filter(id => id !== 'trac' || m.trac);

/* Charge totale soulevée : poids de corps + lest pour dips et tractions, charge d'un haltère pour le DC */
const total = (m, id, kg) => (EXERCISES[id].lest ? m.bw + kg : kg);
/* 1RM estimé (formule d'Epley) : charge × (1 + reps / 30) */
const e1rm = (load, reps) => (reps > 0 ? r2(load * (1 + reps / 30)) : null);

/* Montée en charge avant le top set */
function warmup(m, id) {
  const top = m.ex[id].top.kg;
  if (EXERCISES[id].lest) {
    const w = [{ kg: 0, reps: id === 'trac' ? 5 : 8 }];
    if (top >= 6) w.push({ kg: half(top * 0.45), reps: 3 });
    if (top >= 10) w.push({ kg: half(top * 0.75), reps: 1 });
    return w;
  }
  return [{ kg: half(top * 0.52), reps: 8 }, { kg: half(top * 0.75), reps: 3 }, { kg: half(top * 0.86), reps: 1 }];
}

/* Séries de travail prévues */
function plan(m, type) {
  return exList(m).map(id => {
    const x = m.ex[id], sets = [];
    if (type === 'lourd') {
      sets.push({ t: 'top', kg: x.top.kg, reps: x.top.reps });
      for (let i = 0; i < x.back.sets; i++) sets.push({ t: 'back', kg: x.back.kg, reps: x.back.reps });
    } else {
      for (let i = 0; i < VOLUME.sets; i++) sets.push({ t: 'vol', kg: x.vol.kg, reps: VOLUME.reps, last: i === VOLUME.sets - 1 });
    }
    const warm = type === 'lourd' ? warmup(m, id) : [EXERCISES[id].lest ? { kg: 0, reps: 8 } : { kg: half(x.vol.kg * 0.6), reps: 8 }];
    return { id, warm, sets };
  }).concat(m.acc && m.acc.on ? [
    { id: 'mil', warm: [], sets: [{ t: 'acc', kg: m.acc.mil.kg, reps: m.acc.mil.reps + 1, rest: 30, label: 'Max reps' }] },
    { id: 'inc', warm: [], sets: [{ t: 'acc', kg: m.acc.mil.kg, reps: m.acc.inc.reps + 1, rest: 60, label: 'Max reps' }] },
    { id: 'ois', warm: [], sets: [{ t: 'acc', kg: m.acc.ois.kg, reps: m.acc.ois.reps, rest: 15, label: 'Bras gauche' }, { t: 'acc', kg: m.acc.ois.kg, reps: m.acc.ois.reps, label: 'Bras droit' }] }
  ] : []);
}

/* Charge supérieure pour un exercice */
function stepUp(id, kg, n) {
  const e = EXERCISES[id];
  if (e.mode === 'charge') return r2(kg + e.inc * (n || 1));
  const up = e.steps.find(s => s > kg + 0.01);
  return up == null ? null : up;
}

/* Prochain top set à partir de celui que tu viens de faire */
function nextTop(m, id, done) {
  const e = EXERCISES[id], t = m.ex[id].top;
  if (!done || !(done.reps > 0)) return { kg: t.kg, reps: t.reps, why: 'Top set pas fait : même cible.' };
  if (done.rir === 0) return { kg: done.kg, reps: Math.max(t.reps, done.reps), why: 'Fait à l’échec : on garde la même cible, avec 1 rep en réserve cette fois.' };
  if (done.reps < t.reps) return { kg: done.kg, reps: t.reps, why: 'Reps pas toutes faites : même cible.' };
  if (e.mode === 'charge') {
    const n = done.rir >= 3 ? 2 : 1;
    return { kg: stepUp(id, done.kg, n), reps: t.reps, why: n === 2 ? '3 reps ou plus en réserve : on monte de deux crans.' : 'Réussi avec des reps en réserve : on ajoute du lest.' };
  }
  if (done.reps < e.repMax) return { kg: done.kg, reps: done.reps + 1, why: 'Réussi : une rep de plus à la même charge.' };
  const up = stepUp(id, done.kg);
  if (up != null) return { kg: up, reps: e.repMin, why: `${e.repMax} reps atteintes : charge supérieure, retour à ${e.repMin} reps.` };
  return { kg: done.kg, reps: done.reps + 1, why: 'Charge max de tes haltères : une rep de plus.' };
}

/* Prochains backoffs : on monte quand toutes les séries passent sans échec */
function nextBack(m, id, done, newTop) {
  const b = m.ex[id].back;
  const ok = done.length >= b.sets && done.every(s => s.reps >= b.reps && s.rir !== 0);
  if (!ok) return { kg: b.kg, reps: b.reps, sets: b.sets, why: done.length ? 'Backoffs pas toutes réussies sans échec : même charge.' : 'Backoffs pas faites : même charge.' };
  let up = stepUp(id, b.kg);
  const cap = newTop ? newTop.kg : m.ex[id].top.kg;
  if (up == null || up >= cap) return { kg: b.kg, reps: b.reps, sets: b.sets, why: 'Déjà proche du top set : même charge.' };
  return { kg: up, reps: b.reps, sets: b.sets, why: 'Toutes réussies : charge supérieure.' };
}

/* Fin de séance : entrée d'historique + nouvelles cibles */
function finish(m, type, draft, date, id) {
  const entry = { id, date, type, ts: Date.now(), bw: m.bw, ex: {} };
  const next = JSON.parse(JSON.stringify(m.ex)), why = {};
  const acc = JSON.parse(JSON.stringify(m.acc || normAcc({})));
  for (const ex of draft.ex) {
    const sets = ex.sets.filter(s => s.done && s.reps > 0).map(s => ({ t: s.t, kg: +s.kg || 0, reps: +s.reps, rir: s.rir == null || s.rir === '' ? null : +s.rir }));
    if (!sets.length) continue;
    if (EXERCISES[ex.id].acc) {
      entry.ex[ex.id] = { sets, e1rm: ex.id === 'ois' ? null : Math.max(...sets.map(x => e1rm(x.kg, x.reps))) };
      const s0 = sets[0];
      if (ex.id === 'mil') {
        // double progression : à 8 reps, haltères plus lourds et retour vers 5
        const up = EXERCISES.mil.steps.find(x => x > s0.kg + 0.01);
        if (s0.reps >= 8 && up) { acc.mil = { kg: up, reps: 4 }; why.mil = { acc: '8 reps atteintes : haltères plus lourds.' }; }
        else { acc.mil = { kg: s0.kg, reps: s0.reps }; why.mil = { acc: 'Vise une rep de plus.' }; }
      } else if (ex.id === 'inc') {
        acc.inc = { reps: s0.reps }; why.inc = { acc: 'Vise une rep de plus.' };
      } else if (ex.id === 'ois') {
        const lo = Math.min(...sets.map(x => x.reps));
        const up = EXERCISES.ois.steps.find(x => x > s0.kg + 0.01);
        if (lo >= 15 && up) { acc.ois = { kg: up, reps: 10 }; why.ois = { acc: '15 reps par bras : haltère plus lourd.' }; }
        else { acc.ois = { kg: s0.kg, reps: lo + 1 }; why.ois = { acc: 'Vise une rep de plus par bras.' }; }
      }
      continue;
    }
    const best = Math.max(...sets.map(s => e1rm(total(m, ex.id, s.kg), s.reps)));
    entry.ex[ex.id] = { sets, e1rm: best };
    if (type === 'lourd') {
      const top = sets.find(s => s.t === 'top');
      const nt = nextTop(m, ex.id, top);
      const nb = nextBack(m, ex.id, sets.filter(s => s.t === 'back'), nt);
      next[ex.id].top = { kg: nt.kg, reps: nt.reps };
      next[ex.id].back = { kg: nb.kg, reps: nb.reps, sets: nb.sets };
      why[ex.id] = { top: nt.why, back: nb.why };
      // la charge volume ne doit jamais dépasser 75 % du nouveau max
      const tmp = { bw: m.bw, ex: { [ex.id]: next[ex.id] } };
      const cap = volCap(tmp, ex.id);
      if (next[ex.id].vol.kg > cap) next[ex.id].vol = { kg: cap };
    } else {
      const nv = nextVol(m, ex.id, sets.filter(s => s.t === 'vol'));
      next[ex.id].vol = { kg: nv.kg };
      why[ex.id] = { vol: nv.why };
    }
  }
  return { entry, next, why, acc };
}

/* Séance proposée aujourd'hui : lourde du lundi au jeudi tant qu'elle n'est pas faite, volume ensuite */
function suggest(m, today, dow, mondayOf) {
  const mon = mondayOf(today);
  const week = m.log.filter(e => e.date >= mon && e.date <= today);
  if (dow >= 5) return week.some(e => e.type === 'volume') ? 'lourd' : 'volume';
  return week.some(e => e.type === 'lourd') ? 'volume' : 'lourd';
}


/* Séances faites avant l'appli (reprises de la conversation muscu), ajoutées une seule fois à l'historique */
const S = (t, kg, reps, rir) => ({ t, kg, reps, rir: rir == null ? null : rir });
const HISTORY = [
  { date: '2026-10-26', type: 'lourd', note: 'Tests de départ', ex: { dips: [S('top', 30, 3, 0)], dc: [S('top', 27, 6, 0)] } },
  { date: '2026-11-09', type: 'lourd', ex: { dips: [S('top', 20, 6, 0), S('back', 10, 7, 0), S('back', 10, 7, 0)], dc: [S('top', 24.5, 4, 0), S('top', 24.5, 4, 0), S('back', 22, 7, 0), S('back', 22, 7, 0)] } },
  { date: '2026-11-20', type: 'volume', ex: { dips: [S('vol', 6.25, 10), S('vol', 6.25, 7), S('vol', 6.25, 5, 0)], dc: [S('vol', 20, 7), S('vol', 20, 7), S('vol', 20, 7, 0)] } },
  { date: '2026-11-23', type: 'lourd', ex: { dips: [S('top', 20, 5, 1), S('back', 10, 6, 1), S('back', 10, 6, 1)], dc: [S('top', 24.5, 5, 1), S('back', 22, 6, 2), S('back', 22, 6, 2)] } },
  { date: '2026-11-28', type: 'volume', ex: { dips: [S('vol', 6.25, 8, 2), S('vol', 6.25, 8, 1), S('vol', 6.25, 7, 0)], dc: [S('vol', 22, 7, 0), S('vol', 22, 7, 0), S('vol', 22, 7, 0)] } },
  { date: '2026-11-29', type: 'lourd', note: 'Test tractions', ex: { trac: [S('top', 10, 7, 0), S('back', 5, 6, 1), S('back', 5, 6, 0)] } },
  { date: '2026-11-30', type: 'lourd', ex: { dips: [S('top', 21.25, 5, 1), S('back', 10, 6, 1), S('back', 10, 6, 1)], dc: [S('top', 24.5, 7, 1), S('back', 22, 8), S('back', 22, 7, 0)] } },
  { date: '2026-12-07', type: 'lourd', ex: { dips: [S('top', 22.5, 5, 1), S('back', 10, 6, 2), S('back', 10, 6, 2)], dc: [S('top', 27, 5, 1), S('back', 22, 6, 2), S('back', 22, 6, 2)] } },
  { date: '2026-12-11', type: 'volume', ex: { dips: [S('vol', 7.5, 8, 2), S('vol', 7.5, 8, 2), S('vol', 7.5, 8, 2)], dc: [S('vol', 22, 9, 2), S('vol', 22, 9, 2), S('vol', 22, 9, 0)] } }
];
/* Ajoute ces séances une seule fois (si tu en supprimes une ensuite, elle ne revient pas) */
function seed(m) {
  if (m.seeded) return false;
  const have = new Set(m.log.map(e => e.id));
  for (const h of HISTORY) {
    const id = 'hist-' + h.date + '-' + Object.keys(h.ex).join('-');
    if (have.has(id)) continue;
    const ex = {};
    for (const k of Object.keys(h.ex)) ex[k] = { sets: h.ex[k], e1rm: Math.max(...h.ex[k].map(x => e1rm(total(m, k, x.kg), x.reps))) };
    m.log.push({ id, date: h.date, type: h.type, ts: Date.parse(h.date + 'T18:00:00'), bw: m.bw, hist: true, note: h.note || '', ex });
  }
  m.seeded = true;
  return true;
}
const HISTORY2 = { date: '2026-12-29', ex: { mil: [S('acc', 17, 5, 0)], inc: [S('acc', 17, 6, 0)], ois: [S('acc', 2.5, 15), S('acc', 2.5, 15)] } };
function seed2(m) {
  if (m.seeded2) return false;
  const ex = {};
  for (const k of Object.keys(HISTORY2.ex)) ex[k] = { sets: HISTORY2.ex[k], e1rm: k === 'ois' ? null : Math.max(...HISTORY2.ex[k].map(x => e1rm(x.kg, x.reps))) };
  if (m.acc && m.acc.ois.kg === 2.5 && m.acc.ois.reps === 10) m.acc.ois = { kg: 4.5, reps: 10 };
  const same = m.log.filter(e => e.date === HISTORY2.date).sort((a, b) => b.ts - a.ts)[0];
  if (same) Object.assign(same.ex, ex);
  else m.log.push({ id: 'hist-' + HISTORY2.date + '-epaules', date: HISTORY2.date, type: 'lourd', ts: Date.parse(HISTORY2.date + 'T18:00:00'), bw: m.bw, hist: true, note: '', ex });
  m.seeded2 = true;
  return true;
}

const setTxt = s => (s.kg ? fr(s.kg) + ' kg' : 'PDC') + ' × ' + s.reps + (s.rir != null ? ' (RIR ' + (s.rir >= 3 ? '3+' : s.rir) + ')' : '');

return { HISTORY, seed, seed2, ACC, normAcc, volStart, volCap, nextVol, EXERCISES, ORDER, TYPES, VOLUME, REST, norm, exList, total, e1rm, warmup, plan, nextTop, nextBack, finish, suggest, stepUp, fr, setTxt };
})();
if (typeof module !== 'undefined') module.exports = MU;

/* Zone Optimale : onglet Estonie — programme de salle généré à partir des machines disponibles (logique pure, sans DOM) */
const SALLE = (() => {
'use strict';

/* Matériel qu'on trouve en salle, groupé comme sur l'écran */
const EQUIP = [
  { g: 'Poids libres', items: [
    ['halteres', 'Haltères'], ['barre', 'Barre + disques'], ['rack', 'Rack à squat / cage'], ['banc', 'Banc plat'], ['incline', 'Banc inclinable'],
    ['traction', 'Barre de traction'], ['dips', 'Barres à dips'], ['lest', 'Ceinture de lestage'], ['kettle', 'Kettlebells'], ['smith', 'Smith machine (barre guidée)']] },
  { g: 'Poulies', items: [
    ['poulie', 'Poulie réglable / vis-à-vis'], ['tirvert', 'Tirage vertical'], ['tirhoriz', 'Tirage horizontal (poulie basse)']] },
  { g: 'Machines haut du corps', items: [
    ['presspec', 'Presse pectoraux'], ['pecdeck', 'Pec deck / butterfly'], ['pressep', 'Presse épaules'], ['latmach', 'Machine élévations latérales'],
    ['rowmach', 'Machine rowing'], ['assist', 'Machine tractions / dips assistés'], ['dipmach', 'Machine dips'], ['tricmach', 'Machine triceps'], ['bicmach', 'Machine biceps']] },
  { g: 'Jambes', items: [
    ['presse', 'Presse à cuisses'], ['hack', 'Hack squat'], ['legext', 'Leg extension'], ['legcurl', 'Leg curl'], ['mollets', 'Machine mollets'], ['chaise', 'Chaise à abdos / relevés de jambes']] }
];
const EQUIP_NAME = Object.fromEntries(EQUIP.flatMap(g => g.items));

/* Exercices par rôle, du plus utile pour tes objectifs au moins utile.
   need : liste de matériel requis (tout est nécessaire) ; [] = rien. */
const LIB = {
  dips: [
    { id: 'dipsl', grp: 'dipsl', name: 'Dips lestés', need: ['dips', 'lest'], lest: true },
    { id: 'dipsl2', grp: 'dipsl', name: 'Dips lestés (haltère entre les pieds)', need: ['dips', 'halteres'], lest: true },
    { id: 'dipsm', name: 'Machine dips', need: ['dipmach'] },
    { id: 'dipsa', name: 'Dips sur machine assistée (contrepoids au minimum)', need: ['assist'] },
    { id: 'dipsp', name: 'Dips au poids du corps', need: ['dips'] }
  ],
  bench: [
    { id: 'dch', grp: 'dch', name: 'Développé couché haltères', need: ['halteres', 'banc'], dc: true },
    { id: 'dchi', grp: 'dch', name: 'Développé couché haltères (banc inclinable à plat)', need: ['halteres', 'incline'], dc: true },
    { id: 'dcb', name: 'Développé couché barre', need: ['barre', 'rack', 'banc'] },
    { id: 'dcs', name: 'Développé couché Smith', need: ['smith', 'banc'] },
    { id: 'dcm', name: 'Presse pectoraux', need: ['presspec'] }
  ],
  pull: [
    { id: 'tracl', grp: 'tracl', name: 'Tractions lestées', need: ['traction', 'lest'], lest: true },
    { id: 'tracl2', grp: 'tracl', name: 'Tractions lestées (haltère entre les pieds)', need: ['traction', 'halteres'], lest: true },
    { id: 'tracp', name: 'Tractions', need: ['traction'] },
    { id: 'traca', name: 'Tractions assistées (contrepoids au minimum)', need: ['assist'] },
    { id: 'tirv', name: 'Tirage vertical', need: ['tirvert'] }
  ],
  row: [
    { id: 'rowc', name: 'Tirage horizontal poulie', need: ['tirhoriz'] },
    { id: 'rowm', name: 'Machine rowing', need: ['rowmach'] },
    { id: 'rowh', name: 'Rowing haltère un bras', need: ['halteres', 'banc'] },
    { id: 'rowb', name: 'Rowing barre', need: ['barre'] },
    { id: 'rowp', name: 'Rowing poulie basse un bras', need: ['poulie'] }
  ],
  vert2: [
    { id: 'tirv2', name: 'Tirage vertical prise serrée', need: ['tirvert'] },
    { id: 'pullover', name: 'Pull-over poulie bras tendus', need: ['poulie'] },
    { id: 'tracn', name: 'Tractions prise neutre', need: ['traction'] }
  ],
  incline: [
    { id: 'dci', name: 'Développé incliné haltères', need: ['halteres', 'incline'] },
    { id: 'dcis', name: 'Développé incliné Smith', need: ['smith', 'incline'] },
    { id: 'dcib', name: 'Développé incliné barre', need: ['barre', 'incline'] }
  ],
  chest: [
    { id: 'ecp', name: 'Écarté poulie vis-à-vis', need: ['poulie'] },
    { id: 'pecd', name: 'Pec deck', need: ['pecdeck'] },
    { id: 'ech', name: 'Écarté haltères', need: ['halteres', 'banc'] }
  ],
  shoulder: [
    { id: 'dmh', name: 'Développé militaire haltères assis', need: ['halteres', 'incline'] },
    { id: 'dmm', name: 'Presse épaules', need: ['pressep'] },
    { id: 'dms', name: 'Développé militaire Smith', need: ['smith'] },
    { id: 'dmh2', name: 'Développé militaire haltères debout', need: ['halteres'] }
  ],
  lateral: [
    { id: 'elp', name: 'Élévations latérales poulie', need: ['poulie'] },
    { id: 'elm', name: 'Machine élévations latérales', need: ['latmach'] },
    { id: 'elh', name: 'Élévations latérales haltères', need: ['halteres'] }
  ],
  rear: [
    { id: 'facep', name: 'Face pull poulie', need: ['poulie'] },
    { id: 'revpec', name: 'Oiseau au pec deck (inversé)', need: ['pecdeck'] },
    { id: 'oish', name: 'Oiseau haltères buste penché', need: ['halteres'] }
  ],
  triceps: [
    { id: 'trip', name: 'Extension triceps poulie haute', need: ['poulie'] },
    { id: 'trim', name: 'Machine triceps', need: ['tricmach'] },
    { id: 'trih', name: 'Extension triceps haltère au-dessus de la tête', need: ['halteres'] }
  ],
  biceps: [
    { id: 'curlh', name: 'Curl haltères incliné', need: ['halteres', 'incline'] },
    { id: 'curlp', name: 'Curl poulie', need: ['poulie'] },
    { id: 'curlm', name: 'Machine biceps', need: ['bicmach'] },
    { id: 'curlb', name: 'Curl barre', need: ['barre'] },
    { id: 'curlh2', name: 'Curl marteau haltères', need: ['halteres'] }
  ],
  squat: [
    { id: 'squatb', name: 'Squat barre', need: ['barre', 'rack'] },
    { id: 'hack', name: 'Hack squat', need: ['hack'] },
    { id: 'presse', name: 'Presse à cuisses', need: ['presse'] },
    { id: 'squats', name: 'Squat Smith', need: ['smith'] },
    { id: 'goblet', name: 'Goblet squat', need: ['halteres'] },
    { id: 'gobletk', name: 'Goblet squat kettlebell', need: ['kettle'] }
  ],
  hinge: [
    { id: 'sdtr', name: 'Soulevé de terre roumain barre', need: ['barre'] },
    { id: 'sdtrh', name: 'Soulevé de terre roumain haltères', need: ['halteres'] },
    { id: 'legcurl', name: 'Leg curl', need: ['legcurl'] },
    { id: 'kbswing', name: 'Kettlebell swing', need: ['kettle'] }
  ],
  legacc: [
    { id: 'fentes', name: 'Fentes bulgares haltères', need: ['halteres', 'banc'] },
    { id: 'legext', name: 'Leg extension', need: ['legext'] },
    { id: 'legcurl2', name: 'Leg curl', need: ['legcurl'] },
    { id: 'fentesp', name: 'Fentes marchées', need: [] }
  ],
  calves: [
    { id: 'mollm', name: 'Mollets à la machine', need: ['mollets'] },
    { id: 'mollp', name: 'Mollets à la presse', need: ['presse'] },
    { id: 'mollh', name: 'Mollets debout haltères', need: ['halteres'] }
  ],
  core: [
    { id: 'relev', name: 'Relevés de jambes suspendu', need: ['traction'] },
    { id: 'relevc', name: 'Relevés de jambes à la chaise', need: ['chaise'] },
    { id: 'crunchp', name: 'Crunch à la poulie', need: ['poulie'] },
    { id: 'gainage', name: 'Gainage planche', need: [] }
  ]
};
const ROLE_NAME = { dips: 'Dips', bench: 'Développé couché', pull: 'Tractions', row: 'Tirage horizontal', vert2: 'Tirage vertical', incline: 'Pecs haut', chest: 'Pecs (isolation)', shoulder: 'Épaules', lateral: 'Épaules (côté)', rear: 'Arrière d’épaule', triceps: 'Triceps', biceps: 'Biceps', squat: 'Jambes (squat)', hinge: 'Ischios / dos', legacc: 'Jambes (complément)', calves: 'Mollets', core: 'Abdos' };
/* Catégories proposées quand tu ajoutes une machine qui n'est pas dans la liste */
const CUSTOM_ROLES = ['bench', 'incline', 'chest', 'dips', 'shoulder', 'lateral', 'triceps', 'pull', 'vert2', 'row', 'rear', 'biceps', 'squat', 'hinge', 'legacc', 'calves', 'core'];

/* Façons de faire les séries */
const SCHEMES = {
  lourd: { label: 'Top set + 2 backoffs', sets: 'Top set 1 × 3-5 (RIR 1-2), puis 2 × 6 à environ 85 %', rest: '3 min 30 / 2 min 30' },
  vol: { label: 'Volume', sets: '3 × 8 (l’échec seulement sur la dernière)', rest: '2 min' },
  force: { label: 'Force', sets: '3 × 5-6 (RIR 2)', rest: '2 min 30' },
  acc: { label: 'Complément', sets: '3 × 10-12 (RIR 1-2)', rest: '1 min 30' },
  iso: { label: 'Isolation', sets: '3 × 12-15 (RIR 1)', rest: '1 min' },
  core: { label: 'Gainage', sets: '3 × 10-15', rest: '1 min' }
};

/* Séances type selon le nombre de jours. Les dips passent toujours avant le développé couché.
   leg: true = créneau jambes (retiré si tu ne veux pas de jambes). */
const TEMPLATES = {
  2: [
    { name: 'Haut du corps lourd', slots: [['dips', 'lourd'], ['bench', 'lourd'], ['pull', 'lourd'], ['row', 'acc'], ['lateral', 'iso'], ['rear', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Volume + jambes', slots: [['dips', 'vol'], ['bench', 'vol'], ['pull', 'vol'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['row', 'acc'], ['biceps', 'iso'], ['core', 'core']] }
  ],
  3: [
    { name: 'Poussée lourde', slots: [['dips', 'lourd'], ['bench', 'lourd'], ['shoulder', 'acc'], ['incline', 'acc'], ['lateral', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Tirage lourd + jambes', slots: [['pull', 'lourd'], ['row', 'acc'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['rear', 'iso'], ['biceps', 'iso'], ['calves', 'iso', 1], ['core', 'core']] },
    { name: 'Volume haut du corps', slots: [['dips', 'vol'], ['bench', 'vol'], ['pull', 'vol'], ['vert2', 'acc'], ['chest', 'iso'], ['lateral', 'iso'], ['biceps', 'iso'], ['core', 'core']] }
  ],
  4: [
    { name: 'Poussée lourde', slots: [['dips', 'lourd'], ['bench', 'lourd'], ['shoulder', 'acc'], ['incline', 'acc'], ['lateral', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Tirage lourd', slots: [['pull', 'lourd'], ['row', 'acc'], ['vert2', 'acc'], ['rear', 'iso'], ['biceps', 'iso'], ['core', 'core']] },
    { name: 'Jambes', leg: true, slots: [['squat', 'force', 1], ['hinge', 'acc', 1], ['legacc', 'acc', 1], ['calves', 'iso', 1], ['core', 'core']] },
    { name: 'Volume haut du corps', slots: [['dips', 'vol'], ['bench', 'vol'], ['pull', 'vol'], ['chest', 'iso'], ['lateral', 'iso'], ['triceps', 'iso'], ['biceps', 'iso']] }
  ]
};
const MAX_EX = { 45: 5, 60: 6, 75: 7, 90: 8 };
const DAYS_FR = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const DEFAULT_DAYS = { 2: [0, 4], 3: [0, 2, 4], 4: [0, 1, 3, 4] };

function norm(o) {
  o = o && typeof o === 'object' ? o : {};
  const eq = {};
  for (const id of Object.keys(EQUIP_NAME)) eq[id] = !!(o.eq && o.eq[id]);
  const days = [2, 3, 4].includes(+o.days) ? +o.days : 3;
  return {
    eq, days, dur: MAX_EX[+o.dur] ? +o.dur : 60, legs: o.legs !== false,
    custom: Array.isArray(o.custom) ? o.custom.filter(c => c && c.name && CUSTOM_ROLES.includes(c.role)).slice(0, 30) : [],
    week: Array.isArray(o.week) && o.week.length === days ? o.week.map(d => Math.min(6, Math.max(0, d | 0))) : DEFAULT_DAYS[days].slice(),
    last: o.last && typeof o.last === 'object' ? o.last : {},
    done: o.done && typeof o.done === 'object' ? o.done : {}
  };
}

const has = (s, need) => need.every(n => s.eq[n]);
function options(s, role) {
  const std = (LIB[role] || []).filter(x => has(s, x.need));
  const cus = s.custom.filter(c => c.role === role).map((c, i) => ({ id: 'cu-' + role + '-' + c.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name: c.name, need: [], custom: true }));
  // une machine que tu ajoutes passe avant les exercices sans matériel
  const free = std.filter(x => !x.need.length), equipped = std.filter(x => x.need.length);
  return [...equipped, ...cus, ...free];
}

/* Charge de départ pour les gros exercices, à partir de tes cibles de l'onglet Muscu */
function startLoad(ex, scheme, mu) {
  if (!mu || !mu.ex) return '';
  const fr = n => String(Math.round(n * 4) / 4).replace('.', ',');
  if (ex.lest && /^dips/.test(ex.id) && mu.ex.dips) return scheme === 'lourd' ? `Top set ${fr(mu.ex.dips.top.kg)} kg de lest × ${mu.ex.dips.top.reps}, backoffs ${fr(mu.ex.dips.back.kg)} kg` : `Environ ${fr(mu.ex.dips.back.kg * 0.75)} kg de lest`;
  if (ex.lest && /^trac/.test(ex.id) && mu.ex.trac) return scheme === 'lourd' ? `Top set ${fr(mu.ex.trac.top.kg)} kg de lest × ${mu.ex.trac.top.reps}, backoffs ${fr(mu.ex.trac.back.kg)} kg` : `Environ ${fr(Math.max(0, mu.ex.trac.back.kg - 2.5))} kg de lest`;
  if (ex.dc && mu.ex.dc) return scheme === 'lourd' ? `Top set ${fr(mu.ex.dc.top.kg)} kg par haltère × ${mu.ex.dc.top.reps}, backoffs ${fr(mu.ex.dc.back.kg)} kg` : `Environ ${Math.round(mu.ex.dc.back.kg * 0.9)} kg par haltère`;
  return '';
}

/* Construit le programme de la semaine */
function build(s, mu) {
  const max = MAX_EX[s.dur] || 6;
  const tpl = TEMPLATES[s.days].filter(d => s.legs || !d.leg);
  const missing = new Set();
  const days = tpl.map((d, di) => {
    const list = [];
    for (const [role, scheme, leg] of d.slots) {
      if (leg && !s.legs) continue;
      if (list.length >= max) break;
      const opts = options(s, role);
      if (!opts.length) { missing.add(role); continue; }
      if (list.some(x => x.ex.id === opts[0].id)) continue;
      // un exercice principal sans charge réglable passe en séries de reps
      let sch = scheme;
      if ((scheme === 'lourd' || scheme === 'vol') && !opts[0].lest && /^(dipsp|tracp|tracn)$/.test(opts[0].id)) sch = 'acc';
      list.push({ role, scheme: sch, ex: opts[0], alts: opts.slice(1).filter(o => !o.grp || o.grp !== opts[0].grp).slice(0, 2), start: startLoad(opts[0], sch, mu) });
    }
    return { name: d.name, day: s.week[di] != null ? s.week[di] : DEFAULT_DAYS[s.days][di], list };
  });
  return { days, missing: [...missing].filter(r => ['dips', 'bench', 'pull', 'row', 'squat'].includes(r)) };
}

const count = s => Object.values(s.eq).filter(Boolean).length + s.custom.length;

return { EQUIP, EQUIP_NAME, LIB, ROLE_NAME, CUSTOM_ROLES, SCHEMES, TEMPLATES, MAX_EX, DAYS_FR, DEFAULT_DAYS, norm, options, build, count };
})();
if (typeof module !== 'undefined') module.exports = SALLE;

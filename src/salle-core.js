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
    ['presse', 'Presse à cuisses'], ['hack', 'Hack squat'], ['legext', 'Leg extension'], ['legcurl', 'Leg curl'], ['mollets', 'Machine mollets'], ['chaise', 'Chaise à abdos / relevés de jambes']] },
  { g: 'Escalade', items: [
    ['poutre', 'Poutre / hangboard'], ['campus', 'Campus board'], ['kilter', 'Kilter / Moon / Tension board'], ['mur', 'Mur de bloc'], ['anneaux', 'Anneaux'], ['trx', 'TRX / sangles']] }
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
  fingers: [
    { id: 'maxhang', name: 'Suspensions max sur la poutre (réglette 20 mm)', need: ['poutre'] },
    { id: 'boardlim', name: 'Blocs à ta limite sur le board (doigts frais)', need: ['kilter'] },
    { id: 'campusl', name: 'Campus board, échelles faciles', need: ['campus'] }
  ],
  lockoff: [
    { id: 'blocages', name: 'Blocages isométriques (bras à 90° et 120°)', need: ['traction'] },
    { id: 'tracoff', name: 'Tractions décalées (une main plus basse)', need: ['traction'] },
    { id: 'blocanx', name: 'Blocages aux anneaux', need: ['anneaux'] }
  ],
  corecl: [
    { id: 'frontl', name: 'Front lever, progression groupée', need: ['traction'] },
    { id: 'relev2', name: 'Relevés de jambes suspendu (pieds à la barre)', need: ['traction'] },
    { id: 'relevc2', name: 'Relevés de jambes à la chaise', need: ['chaise'] },
    { id: 'gainage2', name: 'Gainage planche + latéral', need: [] }
  ],
  rotext: [
    { id: 'rotp', name: 'Rotation externe d’épaule à la poulie', need: ['poulie'] },
    { id: 'roth', name: 'Rotation externe haltère, couché sur le côté', need: ['halteres'] },
    { id: 'rottrx', name: 'Y-T-W aux sangles', need: ['trx'] }
  ],
  forearm: [
    { id: 'extpoig', name: 'Extensions de poignets haltère (avant-bras)', need: ['halteres'] },
    { id: 'curlinv', name: 'Curl inversé barre', need: ['barre'] },
    { id: 'extpoigp', name: 'Extensions de poignets à la poulie', need: ['poulie'] }
  ],
  push: [
    { id: 'pompesa', name: 'Pompes aux anneaux', need: ['anneaux'] },
    { id: 'pompes', name: 'Pompes lestées (sac ou disque)', need: [] }
  ],
  climb: [
    { id: 'blocvol', name: 'Bloc : 45 min de passages variés sous ta limite', need: ['mur'] },
    { id: 'boardvol', name: 'Board : 45 min de blocs faciles à moyens', need: ['kilter'] }
  ],
  core: [
    { id: 'relev', name: 'Relevés de jambes suspendu', need: ['traction'] },
    { id: 'relevc', name: 'Relevés de jambes à la chaise', need: ['chaise'] },
    { id: 'crunchp', name: 'Crunch à la poulie', need: ['poulie'] },
    { id: 'gainage', name: 'Gainage planche', need: [] }
  ]
};
const ROLE_NAME = { dips: 'Dips', bench: 'Développé couché', pull: 'Tractions', row: 'Tirage horizontal', vert2: 'Tirage vertical', incline: 'Pecs haut', chest: 'Pecs (isolation)', shoulder: 'Épaules', lateral: 'Épaules (côté)', rear: 'Arrière d’épaule', triceps: 'Triceps', biceps: 'Biceps', squat: 'Jambes (squat)', hinge: 'Ischios / dos', legacc: 'Jambes (complément)', calves: 'Mollets', core: 'Abdos', fingers: 'Doigts', lockoff: 'Blocages', corecl: 'Gainage grimpe', rotext: 'Coiffe des rotateurs', forearm: 'Avant-bras', push: 'Pompes', climb: 'Grimpe' };
/* Catégories proposées quand tu ajoutes une machine qui n'est pas dans la liste */
const CUSTOM_ROLES = ['bench', 'incline', 'chest', 'dips', 'shoulder', 'lateral', 'triceps', 'pull', 'vert2', 'row', 'rear', 'biceps', 'squat', 'hinge', 'legacc', 'calves', 'core', 'fingers', 'forearm'];

/* Façons de faire les séries */
const SCHEMES = {
  lourd: { label: 'Top set + 2 backoffs', sets: 'Top set 1 × 3-5 (RIR 1-2), puis 2 × 6 à environ 85 %', rest: '3 min 30 / 2 min 30' },
  vol: { label: 'Volume', sets: '3 × 8 (l’échec seulement sur la dernière)', rest: '2 min' },
  force: { label: 'Force', sets: '3 × 5-6 (RIR 2)', rest: '2 min 30' },
  acc: { label: 'Complément', sets: '3 × 10-12 (RIR 1-2)', rest: '1 min 30' },
  iso: { label: 'Isolation', sets: '3 × 12-15 (RIR 1)', rest: '1 min' },
  core: { label: 'Gainage', sets: '3 × 10-15', rest: '1 min' },
  hang: { label: 'Doigts', sets: '6 × 10 s avec une charge que tu tiendrais 13 s, prise semi-arquée', rest: '3 min' },
  isom: { label: 'Isométrie', sets: '3 tours : 5 s bloqué à chaque angle', rest: '2 min' },
  climb: { label: 'Grimpe', sets: '45 min, repos complet entre les essais', rest: 'à la demande' }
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
/* Escalade : doigts et tirage en priorité, antagonistes pour protéger les épaules */
const TEMPLATES_ESC = {
  2: [
    { name: 'Doigts + tirage lourd', slots: [['fingers', 'hang'], ['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['corecl', 'core'], ['forearm', 'iso']] },
    { name: 'Antagonistes + jambes', slots: [['dips', 'force'], ['bench', 'force'], ['shoulder', 'acc'], ['rotext', 'iso'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['corecl', 'core']] }
  ],
  3: [
    { name: 'Doigts + tirage lourd', slots: [['fingers', 'hang'], ['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['corecl', 'core']] },
    { name: 'Antagonistes', slots: [['dips', 'force'], ['bench', 'force'], ['shoulder', 'acc'], ['rotext', 'iso'], ['forearm', 'iso'], ['push', 'acc'], ['core', 'core']] },
    { name: 'Grimpe + jambes', slots: [['climb', 'climb'], ['pull', 'vol'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['rear', 'iso'], ['corecl', 'core']] }
  ],
  4: [
    { name: 'Doigts + tirage lourd', slots: [['fingers', 'hang'], ['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['corecl', 'core']] },
    { name: 'Antagonistes', slots: [['dips', 'force'], ['bench', 'force'], ['shoulder', 'acc'], ['rotext', 'iso'], ['forearm', 'iso'], ['core', 'core']] },
    { name: 'Grimpe', slots: [['climb', 'climb'], ['vert2', 'acc'], ['rear', 'iso'], ['corecl', 'core']] },
    { name: 'Jambes + gainage', leg: true, slots: [['squat', 'force', 1], ['hinge', 'acc', 1], ['legacc', 'acc', 1], ['calves', 'iso', 1], ['corecl', 'core']] }
  ]
};
/* Force + escalade : tes 3 exercices de force, plus doigts, blocages et protection des épaules */
const TEMPLATES_MIX = {
  2: [
    { name: 'Poussée lourde + doigts', slots: [['fingers', 'hang'], ['dips', 'lourd'], ['bench', 'lourd'], ['shoulder', 'acc'], ['rotext', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Tirage lourd + jambes', slots: [['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['forearm', 'iso'], ['corecl', 'core']] }
  ],
  3: [
    { name: 'Poussée lourde', slots: [['dips', 'lourd'], ['bench', 'lourd'], ['shoulder', 'acc'], ['incline', 'acc'], ['rotext', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Doigts + tirage lourd', slots: [['fingers', 'hang'], ['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['forearm', 'iso'], ['corecl', 'core']] },
    { name: 'Volume + jambes', slots: [['dips', 'vol'], ['bench', 'vol'], ['pull', 'vol'], ['squat', 'force', 1], ['hinge', 'acc', 1], ['rear', 'iso'], ['corecl', 'core']] }
  ],
  4: [
    { name: 'Poussée lourde', slots: [['dips', 'lourd'], ['bench', 'lourd'], ['shoulder', 'acc'], ['incline', 'acc'], ['rotext', 'iso'], ['triceps', 'iso'], ['core', 'core']] },
    { name: 'Doigts + tirage lourd', slots: [['fingers', 'hang'], ['pull', 'lourd'], ['lockoff', 'isom'], ['row', 'acc'], ['forearm', 'iso'], ['corecl', 'core']] },
    { name: 'Jambes + gainage', leg: true, slots: [['squat', 'force', 1], ['hinge', 'acc', 1], ['legacc', 'acc', 1], ['calves', 'iso', 1], ['corecl', 'core']] },
    { name: 'Volume haut + grimpe', slots: [['climb', 'climb'], ['dips', 'vol'], ['bench', 'vol'], ['pull', 'vol'], ['lateral', 'iso'], ['biceps', 'iso']] }
  ]
};
const GOALS = { force: 'Force', escalade: 'Escalade', mixte: 'Force + escalade' };
const tplFor = (goal, days) => (goal === 'escalade' ? TEMPLATES_ESC : goal === 'mixte' ? TEMPLATES_MIX : TEMPLATES)[days];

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
    goal: GOALS[o.goal] ? o.goal : 'mixte', notes: typeof o.notes === 'string' ? o.notes.slice(0, 4000) : '',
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
  if (ex.id === 'maxhang') return 'Départ : +4 kg à la ceinture (tu tiens 20 s au poids du corps sur 19 mm), ajoute 1 à 2 kg quand les 6 passent facilement';
  if (!mu || !mu.ex) return '';
  const fr = n => String(Math.round(n * 4) / 4).replace('.', ',');
  if (ex.lest && /^dips/.test(ex.id) && mu.ex.dips) return scheme === 'lourd' ? `Top set ${fr(mu.ex.dips.top.kg)} kg de lest × ${mu.ex.dips.top.reps}, backoffs ${fr(mu.ex.dips.back.kg)} kg` : `Environ ${fr(mu.ex.dips.vol ? mu.ex.dips.vol.kg : mu.ex.dips.back.kg * 0.75)} kg de lest`;
  if (ex.lest && /^trac/.test(ex.id) && mu.ex.trac) return scheme === 'lourd' ? `Top set ${fr(mu.ex.trac.top.kg)} kg de lest × ${mu.ex.trac.top.reps}, backoffs ${fr(mu.ex.trac.back.kg)} kg` : `Environ ${fr(mu.ex.trac.vol ? mu.ex.trac.vol.kg : Math.max(0, mu.ex.trac.back.kg - 2.5))} kg de lest`;
  if (ex.dc && mu.ex.dc) return scheme === 'lourd' ? `Top set ${fr(mu.ex.dc.top.kg)} kg par haltère × ${mu.ex.dc.top.reps}, backoffs ${fr(mu.ex.dc.back.kg)} kg` : `Environ ${fr(mu.ex.dc.vol ? mu.ex.dc.vol.kg : Math.round(mu.ex.dc.back.kg * 0.9))} kg par haltère`;
  return '';
}

/* Construit le programme de la semaine */
function build(s, mu) {
  const max = MAX_EX[s.dur] || 6;
  const tpl = tplFor(s.goal, s.days).filter(d => s.legs || !d.leg);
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
  const key = ['dips', 'bench', 'pull', 'row', 'squat'].concat(s.goal === 'force' ? [] : ['fingers']);
  return { days, missing: [...missing].filter(r => key.includes(r)) };
}


/* ===== Lecture de ce que tu dictes ou colles (français, anglais) ===== */
const KEYWORDS = {
  halteres: ['halteres?', 'dumbbells?', 'db', 'rack d.?halteres', 'hanteld?'],
  barre: ['barres? olympiques?', 'barres? (de )?musculation', 'barbells?', 'disques?', 'plates?', 'olympic bar', 'barre droite', 'barre ez', 'ez bar'],
  rack: ['racks?( a squat)?', 'cages?( a squat)?', 'power racks?', 'squat racks?', 'squat stands?', 'half racks?'],
  banc: ['bancs?( plats?)?', 'flat bench(es)?', 'benches', 'bench'],
  incline: ['bancs? (inclinables?|reglables?|incline)', 'incline bench', 'adjustable bench'],
  traction: ['barres? (de |a )?tractions?', 'pull.?up bars?', 'chin.?up bars?', 'tractions'],
  dips: ['barres? (a |de |pour )?dips', 'dip (station|bars?)', 'parallettes? hautes?', 'station (a |de )?dips'],
  lest: ['ceintures? (de )?lest(age)?', 'dip belts?', 'weight belts?', 'gilets? leste', 'weighted vest'],
  kettle: ['kettlebells?', 'kettle'],
  smith: ['smith( machine)?', 'barre guidee', 'multipower'],
  poulie: ['poulies?( vis.?a.?vis| reglables?| doubles?)?', 'vis.?a.?vis', 'cables?( machine| crossover| station)?', 'crossover', 'functional trainer'],
  tirvert: ['tirages? verticale?s?', 'lat pull.?down', 'pull.?down', 'tirage poitrine', 'tirage haut', 'lat machine'],
  tirhoriz: ['tirages? horizonta(l|ux)', 'poulie basse', 'seated (cable )?row', 'low row', 'rowing poulie'],
  presspec: ['presses? (a |pour )?(pecs?|pectoraux|poitrine)', 'chest press', 'machine (a )?pecs', 'developpe (couche )?machine'],
  pecdeck: ['pec.?deck', 'butterfly', 'fly machine', 'pec fly', 'machine (a |d.?)?ecartes?'],
  pressep: ['presses? (a |pour )?epaules?', 'shoulder press', 'developpe (militaire )?machine', 'machine (a |pour )?epaules?'],
  latmach: ['machines? (a |d.?|pour )?elevations? laterales?', 'lateral raise machine', 'lateral raise'],
  rowmach: ['machines? (a |de )?rowing', 'row machine', 'rowing machine', 't.?bar( row)?', 'chest supported row'],
  assist: ['(tractions?|dips) assistee?s?', 'assisted (pull.?up|dip|chin)', 'machine assistee', 'gravitron'],
  dipmach: ['machines? (a |de |pour )?dips', 'dip machine', 'seated dip', 'triceps dip machine'],
  tricmach: ['machines? (a |pour )?triceps', 'triceps (machine|extension machine)'],
  bicmach: ['machines? (a |pour )?biceps', 'biceps machine', 'preacher curl', 'pupitre', 'larry scott'],
  presse: ['presses? (a |pour )?(cuisses|jambes)', 'leg press', 'presse inclinee'],
  hack: ['hack squat', 'hack'],
  legext: ['leg extensions?', 'extensions? (des |de )?(jambes|quadriceps|quadris?)', 'chaise (a )?quadriceps'],
  legcurl: ['leg curls?', 'curl (des |de )?(jambes|ischios?)', 'ischios? machine', 'hamstring curl'],
  mollets: ['machines? (a |pour )?mollets?', 'calf (raise|machine)', 'mollets?'],
  chaise: ['chaises? (romaine|a abdos|abdos)', 'captain.?s? chair', 'roman chair', 'knee raise', 'station (a )?abdos', 'chaise romaine'],
  poutre: ['poutres?', 'hang.?boards?', 'finger.?boards?', 'beastmaker', 'tension block', 'reglettes?'],
  campus: ['campus( board)?', 'pan gullich', 'gullich'],
  kilter: ['kilter( board)?', 'moon.?board', 'tension board', 'spray wall', 'board (incline|lumineux|led)', 'pan (incline|led)'],
  mur: ['murs? (d.?escalade|de bloc|de grimpe)', 'bloc', 'blocs', 'bouldering', 'climbing wall', 'salle (d.?escalade|de bloc)', 'pan (de bloc|d.?escalade)'],
  anneaux: ['anneaux', 'rings', 'gym rings'],
  trx: ['trx', 'sangles?( de suspension)?', 'suspension trainer']
};
const NEG = /(?:\b(?:pas|plus|aucune?|sans|no|not|without)\s+(?:de\s+|d'?\s*|d\s+|la\s+|le\s+|les\s+|a\s+|any\s+)?)$/;
const flat = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’`]/g, "'").replace(/[^a-z0-9'+\n]+/g, ' ');
const RX = Object.fromEntries(Object.entries(KEYWORDS).map(([id, ws]) => [id, new RegExp('(^|[^a-z0-9])(' + ws.join('|') + ')(?=$|[^a-z0-9])', 'g')]));
const ROLE_WORDS = [['incline', /pecs? haut|incline/], ['fingers', /doigts|poutre|reglette/], ['forearm', /avant.?bras|poignet/], ['chest', /pecs?|poitrine|pectoraux|chest/], ['shoulder', /epaule|shoulder/], ['lateral', /lateral/], ['triceps', /triceps/], ['biceps', /biceps|curl/], ['vert2', /vertical|dorsaux|lats?/], ['row', /dos|tirage|row/], ['rear', /arriere/], ['squat', /jambes?|cuisses?|quadri|squat|leg/], ['hinge', /ischio|fessier|glute/], ['calves', /mollet|calf/], ['core', /abdos?|gainage|core/], ['pull', /traction|pull/], ['dips', /dips/], ['bench', /developpe|presse/]];
function roleOf(text) { const f = flat(text); const r = ROLE_WORDS.find(([, rx]) => rx.test(f)); return r ? r[0] : 'chest'; }

/* Renvoie le matériel trouvé, celui que tu dis absent, et les machines perso (lignes qui commencent par « + Nom (ce qu'elle travaille) ») */
function parse(text) {
  const add = new Set(), remove = new Set(), custom = [];
  const lines = String(text || '').split(/\n/);
  const rest = [];
  for (const line of lines) {
    const m = line.match(/^\s*\+\s*([^()]+?)\s*(?:\(([^)]*)\))?\s*$/);
    if (m && m[1].trim()) custom.push({ name: m[1].trim().slice(0, 60), role: roleOf((m[2] || '') + ' ' + m[1]) });
    else rest.push(line);
  }
  const f = ' ' + flat(rest.join('\n')) + ' ';
  const hits = [];
  for (const [id, rx] of Object.entries(RX)) {
    rx.lastIndex = 0;
    let mm;
    while ((mm = rx.exec(f))) {
      const start = mm.index + mm[1].length, end = start + mm[2].length;
      hits.push({ id, start, end });
    }
  }
  // garde l'expression la plus longue quand deux se chevauchent (« banc inclinable » plutôt que « banc »)
  hits.sort((a, b) => (b.end - b.start) - (a.end - a.start));
  const used = [];
  for (const h of hits) {
    if (used.some(u => h.start < u.end && u.start < h.end)) continue;
    used.push(h);
    const before = f.slice(Math.max(0, h.start - 24), h.start);
    if (NEG.test(before)) { remove.add(h.id); add.delete(h.id); } else if (!remove.has(h.id)) add.add(h.id);
  }
  // « banc inclinable » sert aussi de banc plat
  if (add.has('incline')) add.add('banc');
  return { add: [...add], remove: [...remove], custom };
}

const count = s => Object.values(s.eq).filter(Boolean).length + s.custom.length;

return { parse, GOALS, tplFor, EQUIP, EQUIP_NAME, LIB, ROLE_NAME, CUSTOM_ROLES, SCHEMES, TEMPLATES, MAX_EX, DAYS_FR, DEFAULT_DAYS, norm, options, build, count };
})();
if (typeof module !== 'undefined') module.exports = SALLE;

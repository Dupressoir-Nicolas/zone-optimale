// Tests du moteur Zone Optimale
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const ZO = require('../src/core.js');
const { Decoder, Stream, Encoder, Profile } = require('@garmin/fitsdk');

let pass = 0;
const ok = (c, msg) => { assert.ok(c, msg); pass++; };
const out = path.join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

// 1. Zones
for (const prof of [
  { fcMax: 195, fcRepos: 55 },
  { fcMax: 195, fcRepos: null },
  { fcMax: 195, fcRepos: 55, lthr: 172 },
  { fcMax: 188, fcRepos: 48, lthr: 165, method: 'pct' }
]) {
  const p = ZO.normProfile(prof);
  const zt = ZO.zoneTable(p);
  console.log(zt.method.padEnd(9), zt.zones.map(z => `Z${z.z} ${z.lo}-${z.hi}`).join(' | '));
  for (let i = 1; i < 5; i++) ok(zt.zones[i].lo === zt.zones[i - 1].hi + 1, 'zones contiguës');
  for (const z of zt.zones) ok(z.lo <= z.hi, 'zone non vide ' + JSON.stringify(z));
  ok(ZO.zoneOf(zt.zones[2].lo, zt) === 3 && ZO.zoneOf(zt.zones[2].hi, zt) === 3 && ZO.zoneOf(40, zt) === 1 && ZO.zoneOf(250, zt) === 5, 'zoneOf');
}

// 2. Séances : toutes les variantes et niveaux
const gens = {
  end: l => ZO.wEndurance(l, 'base'), velo: l => ZO.wEndurance(l, 'velo'), longue: l => ZO.wEndurance(l, 'longue'),
  longueT: l => ZO.wEndurance(l, 'longueT'), courte: l => ZO.wEndurance(l, 'courte'), tempo: l => ZO.wTempo(l),
  seuil: l => ZO.wSeuil(l), pmaL: l => ZO.wPmaLongue(l), pmaC: l => ZO.wPmaCourte(l)
};
for (const [k, g] of Object.entries(gens)) {
  const durs = [];
  for (let l = 1; l <= 10; l++) {
    for (const light of [false, true]) {
      const w = k.startsWith('end') || ['velo', 'longue', 'longueT', 'courte'].includes(k)
        ? ZO.wEndurance(l, k === 'end' ? 'base' : k, light)
        : (k === 'tempo' ? ZO.wTempo(l, light) : k === 'seuil' ? ZO.wSeuil(l, light) : k === 'pmaL' ? ZO.wPmaLongue(l, light) : ZO.wPmaCourte(l, light));
      ok(w.steps.every(s => s.d > 0 && Number.isInteger(s.d)), `${k} L${l} durées positives entières`);
      ok(w.dur === w.steps.reduce((a, s) => a + s.d, 0), 'dur = somme');
      ok(w.steps.every((s, i) => s.t0 === (i ? w.steps[i - 1].t0 + w.steps[i - 1].d : 0)), 't0 cohérents');
      if (!light) durs.push(Math.round(w.dur / 60));
    }
  }
  console.log(k.padEnd(8), 'durées (min) L1→L10 :', durs.join(' '), '|', gens[k](4).title);
}
const t = ZO.wTest({ p1: '50x19', p2: '50x17', p3: '50x15' });
console.log('test     ', Math.round(t.dur / 60), 'min |', t.steps.map(s => s.name + ' ' + ZO.fmtStep(s.d)).join(', '));
const lt = ZO.wLthr();
console.log('lthr     ', Math.round(lt.dur / 60), 'min');
const lib = ZO.wLibre(2, 45);
ok(lib.dur === 45 * 60, 'libre 45 min');

// 3. Plan
for (const per of [2, 3, 4]) {
  const p = ZO.normProfile({ perWeek: per, startDate: '2026-12-14', days: per === 2 ? [3, 6] : undefined });
  const plan = ZO.buildPlan(p, {});
  const expected = per === 2 ? 16 : per === 3 ? 24 : 4 * 6 + 3 * 2;
  ok(plan.length === expected, `plan ${per}/sem : ${plan.length} séances (attendu ${expected})`);
  ok(plan.every(s => p.days.includes(ZO.dow(s.date))), 'jours respectés');
  ok(new Set(plan.map(s => s.key)).size === plan.length, 'clés uniques');
  if (per === 3) {
    for (let w = 1; w <= 8; w++) {
      const wk = plan.filter(s => s.week === w);
      console.log(`S${w} ${ZO.WEEKS[w].bloc.padEnd(13)}`, wk.map(s => `${ZO.frShort(s.date)} ${s.w.title} (${Math.round(s.w.dur / 60)}′)`).join(' · '));
    }
  }
}
// cycle 2 : pas de test étalon en semaine 1
{
  const p = ZO.normProfile({ cycle: 2, startDate: '2027-02-08' });
  const plan = ZO.buildPlan(p, {});
  ok(plan.filter(s => s.week === 1).every(s => s.slot !== 'test'), 'cycle 2 sans test en S1');
}

// 4. Adaptation
let lv = { end: 3, tempo: 3, seuil: 3, pma: 2 };
lv = ZO.applyResult(lv, 'seuil', 'facile'); ok(lv.seuil === 4, 'facile +1');
lv = ZO.applyResult(lv, 'seuil', 'ok'); ok(lv.seuil === 4.5, 'ok +0.5');
ok(ZO.applyResult({ end: 3 }, 'end', 'ok').end === 3.25, 'endurance +0.25');
lv = ZO.applyResult(lv, 'seuil', 'echec'); ok(lv.seuil === 3.5, 'echec -1');
ok(ZO.suggestResult(7, 5, true) === 'facile' && ZO.suggestResult(7, 7, true) === 'ok' && ZO.suggestResult(7, 9, true) === 'dure' && ZO.suggestResult(7, 4, false) === 'echec', 'suggestion');

// 5. Charge et forme
{
  const log = [];
  for (let i = 0; i < 60; i++) if (i % 2 === 0) log.push({ date: ZO.addDays('2026-10-01', i), load: 300 });
  const s = ZO.pmcSeries(log, '2026-10-01', '2026-11-30');
  const last = s[s.length - 1];
  console.log('PMC fin : CTL', last.ctl.toFixed(1), 'ATL', last.atl.toFixed(1), '→', ZO.formState(last.ctl, last.atl).label);
  ok(last.ctl > 0 && last.atl > 0, 'pmc');
  const wk = ZO.weeklyLoads(log, 4, '2026-11-30');
  ok(wk.length === 4, 'semaines');
}
// Hooper
ok(ZO.hooperAdvice({ sommeil: 2, fatigue: 3, courbatures: 2, stress: 3 }).level === 0, 'hooper ok');
ok(ZO.hooperAdvice({ sommeil: 4, fatigue: 5, courbatures: 4, stress: 3 }).level === 1, 'hooper allégé');
ok(ZO.hooperAdvice({ sommeil: 6, fatigue: 6, courbatures: 5, stress: 5 }).level === 2, 'hooper repos');
ok(ZO.hooperAdvice({ sommeil: 2, fatigue: 2, courbatures: 2, stress: 2 }, 63, 55).level === 1, 'hooper FC repos +8');

// 6. FIT workout → décodage SDK Garmin
const p0 = ZO.normProfile({ fcMax: 195, fcRepos: 55 });
const zt0 = ZO.zoneTable(p0);
const created = ZO.fitNow();
const samples = [ZO.wSeuil(4), ZO.wPmaCourte(6), ZO.wEndurance(5, 'velo'), ZO.wTest({}), ZO.wLthr()];
const zipFiles = [];
samples.forEach((w, i) => {
  const bytes = ZO.encodeWorkoutFit(w, zt0, { serial: 123456 + i, created: created + i, number: i, name: 'ZO ' + w.title });
  const fname = `ZO_${i + 1}_${ZO.ascii(w.title).replace(/[^A-Za-z0-9]+/g, '_')}.fit`;
  fs.writeFileSync(path.join(out, fname), bytes);
  zipFiles.push({ name: fname, data: bytes });
  const stream = Stream.fromByteArray(Array.from(bytes));
  ok(Decoder.isFIT(stream), 'isFIT');
  const dec = new Decoder(stream);
  ok(dec.checkIntegrity(), 'CRC valide ' + fname);
  const { messages, errors } = dec.read({ convertTypesToStrings: true, expandSubFields: true, mergeHeartRates: false });
  ok(errors.length === 0, 'aucune erreur de décodage ' + JSON.stringify(errors));
  const fid = messages.fileIdMesgs[0];
  ok(fid.type === 'workout' && fid.manufacturer === 'development', 'file_id workout');
  const wk = messages.workoutMesgs[0];
  ok(wk.sport === 'cycling' && wk.subSport === 'indoorCycling', 'sport vélo intérieur');
  ok(wk.numValidSteps === messages.workoutStepMesgs.length, 'num_valid_steps');
  const steps = messages.workoutStepMesgs;
  const hrSteps = steps.filter(s => s.targetType === 'heartRate');
  const reps = steps.filter(s => s.durationType === 'repeatUntilStepsCmplt');
  if (i === 0) {
    console.log('FIT seuil, exemple de pas :', JSON.stringify(steps.find(s => s.targetType === 'heartRate')));
    ok(hrSteps.every(s => s.customTargetHeartRateLow > 100 && s.customTargetHeartRateHigh > s.customTargetHeartRateLow), 'cibles FC en bpm (+100)');
  }
  if (i === 1) {
    console.log('FIT 30/15, pas de répétition :', JSON.stringify(reps[0]));
    ok(reps.length === 3 && reps.every(r => r.repeatSteps === 13), 'répétitions 30/15');
  }
  // durée totale décodée (hors répétitions) cohérente
  const total = steps.reduce((a, s, j) => {
    if (s.durationType === 'time') return a + s.durationTime;
    if (s.durationType === 'repeatUntilStepsCmplt') { let sub = 0; for (let k = s.durationStep; k < j; k++) sub += steps[k].durationTime; return a + sub * (s.repeatSteps - 1); }
    return a;
  }, 0);
  ok(Math.abs(total - w.dur) < 1, `durée FIT ${total} = séance ${w.dur}`);
});

// 7. ZIP
const zip = ZO.zipStore(zipFiles);
fs.writeFileSync(path.join(out, 'seances.zip'), zip);

(async () => {
  const back = await ZO.unzipFind(zip, n => n.endsWith('.fit'));
  ok(back && Buffer.compare(Buffer.from(back.data), Buffer.from(zipFiles[0].data)) === 0, 'unzip relit le premier .fit');

  // 8. Activité synthétique encodée par le SDK Garmin → parseFit + analyse + test
  const w = ZO.wTest({});
  const enc = new Encoder();
  const start = ZO.fitNow() - 4000;
  const toDate = s => new Date((s + ZO.FIT_EPOCH) * 1000);
  enc.onMesg(Profile.MesgNum.FILE_ID, { manufacturer: 'garmin', product: 3843, timeCreated: toDate(start), type: 'activity', serialNumber: 999 });
  let ts = start;
  const plannedHr = { 2: 120, 3: 145, 4: 168 };
  const lapRows = [];
  w.steps.forEach((s, i) => {
    const lapStart = ts;
    for (let k = 0; k < s.d; k++) {
      let hr;
      if (s.testIdx === 1) hr = plannedHr[2];
      else if (s.testIdx === 2) hr = plannedHr[3];
      else if (s.testIdx === 3) hr = plannedHr[4];
      else if (s.testIdx === 4) hr = Math.round(168 - 40 * Math.min(1, k / 60));
      else hr = s.z === 1 ? 105 : 132;
      enc.onMesg(Profile.MesgNum.RECORD, { timestamp: toDate(ts), heartRate: hr });
      ts++;
    }
    lapRows.push({ timestamp: toDate(ts), startTime: toDate(lapStart), totalElapsedTime: s.d, totalTimerTime: s.d });
  });
  for (const l of lapRows) enc.onMesg(Profile.MesgNum.LAP, l);
  enc.onMesg(Profile.MesgNum.SESSION, { timestamp: toDate(ts), startTime: toDate(start), totalElapsedTime: ts - start, totalTimerTime: ts - start, sport: 'cycling', subSport: 'indoorCycling' });
  const act = enc.close();
  fs.writeFileSync(path.join(out, 'activite_test.fit'), act);
  const parsed = ZO.parseFit(new Uint8Array(act));
  ok(parsed.fileType === 4, 'fichier activité');
  ok(parsed.records.length === w.dur, `records ${parsed.records.length}`);
  ok(parsed.laps.length === w.steps.length, 'tours');
  const a = ZO.analyze(parsed, zt0, 195);
  console.log('Analyse : durée', a.dur, 's, FC moy', a.avg, 'max', a.max, 'TRIMP', a.trimp, 'dérive', a.drift, '% ; temps par zone (s)', a.tz.join('/'));
  ok(a.dur === w.dur && a.max === 168, 'analyse durée/max');
  const ex = ZO.extractTest(parsed, w);
  console.log('Test extrait :', JSON.stringify(ex));
  ok(ex.p1 === 120 && ex.p2 === 145 && ex.p3 === 168 && Math.abs(ex.hrr - 40) <= 1, 'extraction des paliers et de la récupération');
  // zip deflate (comme Garmin Connect) : on le fabrique avec Python ensuite

  // 10. Cardio enregistré en direct par la ceinture (une valeur par seconde de séance)
  {
    const prof = ZO.normProfile({ fcMax: 195, fcRepos: 55 });
    const zt = ZO.zoneTable(prof);
    // Test étalon joué d'un bout à l'autre : mêmes valeurs que l'activité synthétique
    const wt = ZO.wTest({});
    const samples = [], segs = [];
    let t = 0;
    wt.steps.forEach((s, i) => {
      segs.push([i, t]);
      for (let k = 0; k < s.d; k++, t++) {
        let hr;
        if (s.testIdx === 1) hr = 120; else if (s.testIdx === 2) hr = 145; else if (s.testIdx === 3) hr = 168;
        else if (s.testIdx === 4) hr = Math.round(168 - 40 * Math.min(1, k / 60));
        else hr = s.z === 1 ? 105 : 132;
        samples.push([t, hr]);
      }
    });
    const ex = ZO.extractTestFromSamples(samples, wt, segs, t);
    ok(ex && ex.p1 === 120 && ex.p2 === 145 && ex.p3 === 168 && Math.abs(ex.hrr - 40) <= 1, 'test étalon extrait de la ceinture ' + JSON.stringify(ex));
    const a = ZO.analyzeSamples(samples, zt, 195);
    ok(!a.error && a.max === 168 && a.dur === t && a.series.length > 10, 'analyse des secondes de la ceinture');
    ok(a.tz.reduce((x, y) => x + y, 0) === samples.length, 'temps par zone = durée enregistrée');
    // Séance avec pauses de signal : trous dans les secondes
    const holes = samples.filter(p => p[0] % 7 !== 3);
    const ex2 = ZO.extractTestFromSamples(holes, wt, segs, t);
    ok(ex2 && ex2.p1 === 120 && ex2.p3 === 168, 'extraction malgré des secondes manquantes');
    // Étape sautée puis retour en arrière : on garde le dernier passage de chaque étape
    const wl = ZO.wLthr ? ZO.wLthr() : null;
    if (wl) {
      const i2 = wl.steps.findIndex(s => s.testIdx === 2);
      const sm = [], sg = [[0, 0], [i2, 100], [0, 200], [i2, 300]];
      for (let k = 0; k < 300 + wl.steps[i2].d; k++) sm.push([k, k >= 300 ? 171 : 120]);
      const e3 = ZO.extractTestFromSamples(sm, wl, sg, 300 + wl.steps[i2].d);
      ok(e3 && e3.lthr === 171, 'FC seuil sur le dernier passage de l’étape');
    }
    // Conformité : 90 premières secondes de chaque étape ignorées, échauffement ignoré
    const we = ZO.wSeuil ? ZO.wSeuil(3) : ZO.workoutFor('seuil', 3);
    const r0 = (() => { const i = we.steps.findIndex(s => s.kind === 'work'); return { i, r: ZO.stepRange(we.steps[i], zt), d: we.steps[i].d }; })();
    const cs = [], cg = [[0, 0], [r0.i, 600]];
    for (let k = 0; k < 600; k++) cs.push([k, 100]);
    for (let k = 0; k < r0.d; k++) cs.push([600 + k, k < 300 ? r0.r[0] + 1 : (k < 400 ? r0.r[1] + 5 : r0.r[0] - 5)]);
    const c = ZO.compliance(cs, we, cg, zt);
    const expIn = 300 - 90, expHigh = Math.min(100, r0.d - 300), expLow = Math.max(0, r0.d - 400);
    ok(c.in === expIn && c.high === expHigh && c.low === expLow, 'conformité ' + JSON.stringify(c) + ' attendu ' + [expLow, expIn, expHigh]);
    const b = ZO.boundsFromSegs(wt, [[0, 0], [1, 50], [1, 50]], 100);
    ok(b[0][1] === 50 && b[1][0] === 50 && b[1][1] === 100, 'bornes : segment vide ignoré');
  }

  // 9. ICS
  const p3 = ZO.normProfile({ startDate: '2026-12-14' });
  const plan = ZO.buildPlan(p3, {});
  const ics = ZO.icsCalendar(plan.slice(0, 3).map(s => ({ uid: s.key + '@zone-optimale', start: ZO.icsLocal(s.date, p3.time), end: ZO.icsLocal(s.date, p3.time, Math.round(s.w.dur / 60)), title: 'Home trainer : ' + s.w.title, desc: s.w.steps.map(x => x.name).join('\n') })));
  fs.writeFileSync(path.join(out, 'plan.ics'), ics);
  ok(ics.split('\r\n').every(l => Buffer.byteLength(l) <= 75), 'lignes ICS ≤ 75 octets');
  ok(ics.includes('DTSTART:20261215T180000'), 'DTSTART mardi 18:00');

  console.log(`\n${pass} vérifications réussies.`);
})().catch(e => { console.error(e); process.exit(1); });

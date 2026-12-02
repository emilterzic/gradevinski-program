// Zemljani radovi: građevinska jama (obujam, prateći radovi) i čitanje dubine iz upisa ili govora.
// Pokretanje: node tests/iskop.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import * as MD from '../web/model.js';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, `${m}: ${a} ≠ ${b}`);

// 1. jama ispod pravokutnog tlocrta 10 × 8 m (ručni račun)
const m = { fp: [[0, 0], [10, 0], [10, 8], [0, 8]] };
near(MD.pitGeom(m, { d: 1.73, rp: 0, n: 0 }).V, 80 * 1.73, 'okomite stranice bez radnog prostora');
let g = MD.pitGeom(m, { d: 2, rp: 0.5, n: 0 }); near(g.Ab, 99, 'dno s radnim prostorom 0,5 m'); near(g.V, 198, 'obujam');
g = MD.pitGeom(m, { d: 2, rp: 0.5, n: 1 }); near(g.At, 15 * 13, 'vrh jame s pokosom 1:1'); near(g.V, 2 / 6 * (99 + 4 * 13 * 11 + 195), 'krnja piramida (prizmoidna formula je za nju točna)');
// 2. prateći radovi
g = MD.pitGeom(m, { d: 2, rp: 0.5, n: 0, sl: 0.3, dren: true });
near(g.Vsl, 29.7, 'šljunak = dno × debljina'); near(g.Vzat, 198 - 160 - 19 * 0.3, 'zatrpavanje = jama − objekt − šljunak izvan tlocrta'); near(g.Vodvoz, 198 - g.Vzat, 'odvoz bez materijala za zatrpavanje'); near(g.per0, 36, 'drenaža po opsegu');
near(MD.pitGeom(m, { d: 2, rp: 0, n: 0 }).Vzat, 0, 'bez radnog prostora nema zatrpavanja');
// 3. razvedeni tlocrt (L), oba smjera obilaska
const L = [[0, 0], [12, 0], [12, 6], [6, 6], [6, 10], [0, 10]];
near(MD.pitGeom({ fp: L }, { d: 1, rp: 1 }).Ab, 96 + 44 + 4, 'L tlocrt: A + opseg × d + 4d²'); near(MD.pitGeom({ fp: [...L].reverse() }, { d: 1, rp: 1 }).Ab, 144, 'obrnuti smjer');
// 4. granice i prazno stanje
assert.equal(MD.normIskop(null), null); assert.equal(MD.normIskop({ d: 0 }), null); assert.equal(MD.normIskop({ d: 99 }).d, 15); assert.equal(MD.normIskop({ d: '1.734' }).d, 1.73);
// 5. stavke: sa zadanom jamom iskop slijedi dubinu, bez nje vrstu temelja
const km = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 });
const it = MD.buildItems(km, MD.DEFAULT_BUILD, { d: 2, sl: 0.3, dren: true, rast: 1.3 }).filter((i) => i.slot === 'iskop');
assert.deepEqual(it.map((i) => i.key), ['iskop', 'odvoz', 'nasip', 'zatrpavanje', 'drenaza']); assert.match(it[0].desc, /dubine 2 m/); near(it[0].qty, 198, 'količina iskopa'); near(it[1].qty, Math.round((198 - 32.3) * 1.3 * 100) / 100, 'odvoz s upisanom rastresitošću');
assert.equal(it[3].price, null, 'zatrpavanje nema katalošku cijenu: upisuje je firma');
assert.deepEqual(MD.buildItems(km, MD.DEFAULT_BUILD).filter((i) => i.slot === 'iskop').map((i) => i.key), ['iskop', 'odvoz']);

// 6. dubina iz upisa ili govora
const src = fs.readFileSync(join(root, 'web/app.js'), 'utf8'), a = src.indexOf('const BROJ = {'), b = src.indexOf('function parseNum(v)', a);
const parseDubina = new Function('US', 'rdLen', src.slice(a, b) + '; return parseDubina;')(false, null); // metričke jedinice (američke provjerava tests/i18n.test.mjs)
const T = [['1,73', 1.73], ['1.73', 1.73], ['1,73 m', 1.73], ['1.73m', 1.73], ['173 cm', 1.73], ['173cm', 1.73], ['173', 1.73], ['2', 2], ['2 m', 2], ['dva metra', 2], ['metar', 1], ['jedan metar', 1], ['metar i pol', 1.5], ['metar i po', 1.5], ['dva i pol', 2.5], ['2 metra i pol', 2.5], ['pola metra', 0.5],
  ['metar i 73', 1.73], ['metar sedamdeset tri', 1.73], ['metar i sedamdeset i tri', 1.73], ['jedan metar i sedamdeset tri centimetra', 1.73], ['1 m 73', 1.73], ['2 m 30 cm', 2.3], ['dva osamdeset', 2.8], ['jedan zarez sedam', 1.7], ['1 zarez 73', 1.73], ['tri metra', 3], ['dubina iskopa metar i pol', 1.5], ['iskop 2 metra', 2], ['Dubina je 1,73 metra.', 1.73], ['osamdeset centimetara', 0.8], ['80 cm', 0.8], ['0,8', 0.8], ['15', 15], ['16', 0.16], ['metar i dvadeset', 1.2], ['dva metra i pet centimetara', 2.05],
  ['', null], ['bok', null], ['metar ili dva', null], ['1,7 3', null]];
for (const [t, e] of T) { const v = parseDubina(t); if (e === null) assert.equal(v, null, `„${t}” nije dubina`); else near(v, e, `„${t}”`); }
// mjere jame po osima: X širina, Y duljina (dno = tlocrt + radni prostor), Z dubina; vrh s pokosom; L-oblik = opisani pravokutnik
{ const kuca = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 }), ok = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, m + ': ' + a + ' ≠ ' + b);
  const g1 = MD.pitGeom(kuca, { d: 2 }); ok(g1.X, 11, 'X'); ok(g1.Y, 9, 'Y'); ok(g1.Z, 2, 'Z'); ok(g1.Xt, 11, 'vrh X okomito'); assert.equal(g1.rect, true);
  const g2 = MD.pitGeom(kuca, { d: 2, n: 1 }); ok(g2.Xt, 15, 'vrh X 1:1'); ok(g2.Yt, 13, 'vrh Y 1:1'); ok(g2.X, 11, 'dno X uz pokos');
  const g3 = MD.pitGeom(kuca, { d: 1.73, rp: 0.8 }); ok(g3.X, 11.6, 'X s radnim prostorom 0,8'); ok(g3.Z, 1.73, 'Z');
  const L = { fp: [[0, 0], [12, 0], [12, 4], [5, 4], [5, 10], [0, 10]] }, gL = MD.pitGeom(L, { d: 1, rp: 0.5 });
  ok(gL.X, 13, 'L-oblik X'); ok(gL.Y, 11, 'L-oblik Y'); assert.equal(gL.rect, false, 'L-oblik nije pravokutnik'); }
// vrste tla: kategorija iz kataloga ili vlastite vrste korisnika (naziv, cijena po m³, količina; prazno = ostatak jame)
{ const kuca = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 }), ok = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ': ' + a + ' ≠ ' + b);
  const its = (isk, tlo) => MD.buildItems(kuca, { ...MD.DEFAULT_BUILD, ...(tlo ? { tlo } : {}) }, isk).filter((i) => i.slot === 'iskop'), V = MD.pitGeom(kuca, { d: 2 }).V;
  for (const o of MD.OPT.tlo.opts) { const it = its({ d: 2 }, o.id).find((i) => i.key === 'iskop'); ok(it.price, o.p, 'cijena kategorije ' + o.id); ok(it.qty, Math.round(V * 100) / 100, 'obujam ' + o.id); }
  assert.ok(MD.OPT.tlo.opts.some((o) => o.id === 'k12'), 'laka zemlja I.–II.');
  // dvije vlastite vrste: upisana količina + ostatak
  let L = its({ d: 2, tla: [{ n: 'Glina', p: 12, v: 100 }, { n: 'Stijena', p: 30 }] });
  assert.deepEqual(L.filter((i) => /^tlo/.test(i.key)).map((i) => [i.key, i.qty, i.price, i.src]), [['tlo1', 100, 12, 'rucno'], ['tlo2', Math.round((V - 100) * 100) / 100, 30, 'rucno']]);
  assert.ok(!L.some((i) => i.key === 'iskop'), 'bez stavke kategorije kad vlastite vrste pokrivaju cijelu jamu'); assert.ok(L.find((i) => i.key === 'tlo2').desc.includes('Stijena'));
  // samo dio jame upisan: ostatak po kategoriji
  L = its({ d: 2, tla: [{ n: 'Humus', p: 5, v: 30 }] }, 'k45'); ok(L.find((i) => i.key === 'iskop').qty, Math.round((V - 30) * 100) / 100, 'ostatak'); ok(L.find((i) => i.key === 'iskop').price, MD.optOf('tlo', 'k45').p, 'ostatak po kategoriji');
  // više od jame: upisano vrijedi, odvoz raste
  const sp = MD.tlaSplit(V, [{ n: 'Šljunak', p: 9, v: V + 50 }]); ok(sp.over, 50, 'višak'); ok(sp.total, V + 50, 'ukupno');
  const od0 = its({ d: 2 }).find((i) => i.key === 'odvoz').qty, od1 = its({ d: 2, tla: [{ n: 'Šljunak', p: 9, v: V + 50 }] }).find((i) => i.key === 'odvoz').qty; assert.ok(od1 > od0, 'odvoz uz veću upisanu količinu');
  // dvije vrste bez količine dijele ostatak
  const s2 = MD.tlaSplit(100, [{ n: 'A', p: 1 }, { n: 'B', p: 2 }, { n: 'C', p: 3, v: 40 }]); assert.deepEqual(s2.q, [30, 30, 40]);
  // čišćenje unosa: broj kao tekst, prazno, negativno, predugi naziv, najviše 8
  assert.deepEqual(MD.normTla([{ n: ' Glina ', p: '12.5', v: '' }, { n: 'x'.repeat(80), p: -3, v: 0 }]), [{ n: 'Glina', p: 12.5, v: null }, { n: 'x'.repeat(60), p: null, v: null }]);
  assert.equal(MD.normTla(Array(12).fill({ n: 'a' })).length, 8); assert.equal(MD.normIskop({ d: 2, tla: [] }).tla, undefined); }
// ručno skiciran obris dna jame: zamjenjuje tlocrt + radni prostor; provjera ispravnosti; pokos se dodaje na obris; stane li objekt
{ const kuca = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 }), ok = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, m + ': ' + a + ' ≠ ' + b);
  const sq = [[-2, -2], [12, -2], [12, 10], [-2, 10]];
  let g = MD.pitGeom(kuca, { d: 2, rp: 1, obris: sq }); ok(g.X, 14, 'X obrisa'); ok(g.Y, 12, 'Y obrisa'); ok(g.Ab, 168, 'dno'); ok(g.V, 336, 'obujam'); assert.equal(g.manual, true); assert.equal(g.fits, true); assert.equal(g.rp, 1, 'radni prostor ostaje zapisan, ali se ne dodaje');
  g = MD.pitGeom(kuca, { d: 2, n: 1, obris: sq }); ok(g.Xt, 18, 'vrh s pokosom'); ok(g.V, 2 / 6 * (168 + 4 * 16 * 14 + 18 * 16), 'prizmoidna formula');
  const L = [[-1, -1], [11, -1], [11, 4], [20, 4], [20, 12], [-1, 12]]; g = MD.pitGeom(kuca, { d: 1.5, obris: L }); ok(g.Ab, 12 * 13 + 9 * 8, 'L-oblik dno'); assert.equal(g.rect, false); assert.equal(g.fits, true);
  assert.equal(MD.pitGeom(kuca, { d: 1, obris: [[2, 2], [6, 2], [6, 5], [2, 5]] }).fits, false, 'premala jama: objekt ne stane');
  assert.equal(MD.normObris([[0, 0], [10, 0], [0, 10], [10, 10]]), null, 'obris koji siječe sam sebe'); assert.equal(MD.normObris([[0, 0], [1, 0], [0.5, 0.5]]), null, 'premalen');
  assert.equal(MD.normObris([[0, 0], [5, 0]]), null, 'premalo točaka'); assert.equal(MD.normObris('x'), null);
  assert.deepEqual(MD.normObris([[0, 0], [5, 0], [5, 0], [5, 5], [0, 5], [0, 0]]), [[0, 0], [5, 0], [5, 5], [0, 5]], 'dvostruke točke i zatvaranje');
  assert.equal(MD.normObris(Array.from({ length: 40 }, (_, i) => [10 * Math.cos(i / 40 * 6.283), 10 * Math.sin(i / 40 * 6.283)])).length, MD.OBRIS_MAX, 'najviše uglova');
  ok(MD.pitGeom(kuca, { d: 2, obris: null }).V, MD.pitGeom(kuca, { d: 2 }).V, 'bez obrisa po tlocrtu');
  assert.ok(MD.inPoly(sq, [0, 0]) && MD.inPoly(sq, [-2, 5]) && !MD.inPoly(sq, [13, 0]), 'točka u poligonu'); }
// cijena kategorije tla za projekt (cij): zamjenjuje okvirnu, ide u stavku s izvorom 'rucno'; kamen je oko 3 puta skuplji od zemlje
{ const kuca = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 }), it = (isk, tlo) => MD.buildItems(kuca, { ...MD.DEFAULT_BUILD, tlo }, isk).find((i) => i.key === 'iskop');
  assert.ok(Math.abs(MD.optOf('tlo', 'k67').p / MD.optOf('tlo', 'k3').p - 3) < 0.01, 'kamen 3 × zemlja');
  let x = it({ d: 2, cij: { k67: 30 } }, 'k67'); assert.equal(x.price, 30); assert.equal(x.src, 'rucno');
  x = it({ d: 2, cij: { k67: 30 } }, 'k3'); assert.equal(x.price, MD.optOf('tlo', 'k3').p, 'cijena druge kategorije ne utječe'); assert.equal(x.src, undefined);
  assert.equal(MD.tloCijena('k3', { cij: { k3: 9.75 } }), 9.75); assert.equal(MD.tloCijena('k3', null), MD.optOf('tlo', 'k3').p);
  assert.deepEqual(MD.normCij({ k3: '9,5', nepostojeca: 5, k45: -1, k67: '12.5' }), { k67: 12.5 }, 'samo poznate kategorije i ispravni brojevi');
  assert.equal(MD.normIskop({ d: 2, cij: {} }).cij, undefined);
  x = MD.buildItems(kuca, { ...MD.DEFAULT_BUILD, tlo: 'k67' }, { d: 2, cij: { k67: 30 }, tla: [{ n: 'Zemlja', p: 8.5, v: 50 }] }).find((i) => i.key === 'iskop'); assert.equal(x.price, 30, 'ostatak jame po vlastitoj cijeni kategorije'); }
console.log(`iskop: sve provjere prolaze (jama, prateći radovi, ${T.length} primjera dubine)`);

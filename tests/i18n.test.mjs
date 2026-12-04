// Jezik sučelja: rječnik je ispravan, a podaci koje program sam upisuje (stavke izvedbe, katalog) nastaju na engleskom.
// Pokretanje: node tests/i18n.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// 1. hrvatski (izvorni jezik): funkcije prijevoda ne mijenjaju ništa
{ const { t, T, LANG } = await import('../web/i18n.js'); assert.equal(LANG, 'hr'); assert.equal(t('Dubina iskopa'), 'Dubina iskopa'); assert.equal(T`dubina ${'1,73'} m`, 'dubina 1,73 m'); }

// 2. rječnik: nema praznih prijevoda, zamjenska mjesta se slažu s ključem
const { D, P } = await import('../web/lang/en.js');
const cnt = (s, re) => (s.match(re) || []).length;
for (const [k, v] of Object.entries(D)) {
  assert.ok(v && v.trim(), `prazan prijevod: ${k}`);
  assert.equal(cnt(k, /\{\d?\}/g), cnt(v, /\{\d?\}/g), `broj zamjenskih mjesta {}: ${k}`);
  assert.equal(cnt(k, /#/g), cnt(v, /#/g), `broj zamjenskih mjesta #: ${k}`);
}
assert.ok(Object.keys(D).length > 1300 && P.length > 20);

// 3. engleski: pokreće se u zasebnom procesu (jezik se bira pri učitavanju modula)
import { execFileSync } from 'node:child_process';
const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
  const { t, T, miss } = await import(${JSON.stringify(join(root, 'web/i18n.js'))});
  const MD = await import(${JSON.stringify(join(root, 'web/model.js'))});
  const { KAT } = await import(${JSON.stringify(join(root, 'web/katalog.js'))});
  const hr = /[čćđšžČĆĐŠŽ]|\\b(za|od|iz|uz|ili|bez|kao|sa|po|dobava|ugradnja|iskop|krov|zid|tlocrt|opseg|stavk[aei]|kom|etaž[ae])\\b/i, bad = [];
  const km = MD.autoModel('kuca', { W: 10, D: 8, floors: 2 });
  // sve kombinacije tla i temelja, s jamom i bez nje; zatim sve opcije ostalih odluka
  const builds = [];
  for (const tlo of MD.OPT.tlo.opts) for (const tm of MD.OPT.temelji.opts) builds.push({ ...MD.DEFAULT_BUILD, tlo: tlo.id, temelji: tm.id });
  for (const k of ['konstrukcija', 'krovOblik', 'pokrov', 'fasada', 'stolarija', 'staklo', 'klizna']) for (const o of (MD.OPT[k] || {}).opts || []) builds.push({ ...MD.DEFAULT_BUILD, [k]: o.id });
  for (const b of builds) for (const isk of [undefined, { d: 1.73 }, { d: 2, n: 0.5, sl: 0.3, dren: true, rp: 0 }, { d: 3, n: 1.5 }]) for (const kon of [undefined, {}, { unut: 12, zid: 0.3, ploca: 0.18, kg: 45, akz: 'boja' }])
    for (const it of MD.buildItems(km, b, isk, kon)) for (const f of ['desc', 'basis', 'unit']) if (hr.test(it[f] || '')) bad.push(it.slot + '/' + it.key + ' ' + f + ': ' + it[f]);
  for (const list of Object.values(KAT)) for (const e of list) { const [d, u] = e.split('|'); if (t(d) === d) bad.push('katalog: ' + d); if (hr.test(t(u))) bad.push('jedinica: ' + u); }
  const eq = (a, b) => { if (a !== b) bad.push('očekivano „' + b + '”, dobiveno „' + a + '”'); };
  eq(t('Dubina iskopa'), 'Excavation depth'); eq(t('ⓘ Opseg objekta 12,5 m.'), 'ⓘ Building perimeter 12.5 m.'); eq(t('II. Zemljani radovi'), 'II. Earthworks');
  eq(t('Članak 3. Rokovi'), 'Article 3. Time limits'); eq(T\`dubina \${'1.73'} m\`, 'depth 1.73 m'); eq(t('Tekst koji je upisao korisnik'), 'Tekst koji je upisao korisnik');
  eq(t('3D model je složen iz nacrta (AI prijedlog, provjeri ga):\\n• pouzdanost oko 80 %'), 'The 3D model has been built from the drawing (AI suggestion, check it):\\n• confidence about 80 %');
  console.log(JSON.stringify({ bad: [...new Set(bad)].slice(0, 40), n: builds.length }));
`], { env: { ...process.env, BIS_LANG: 'en' }, encoding: 'utf8' });
const res = JSON.parse(out.trim().split('\n').pop());
assert.deepEqual(res.bad, [], 'neprevedeni podaci na engleskom:\n' + res.bad.join('\n'));

// 3b. američke jedinice (engleski + gp.units = us): pretvorba teksta, upis duljina, opisi stavki, dubina iskopa
{ const outU = execFileSync(process.execPath, ['--input-type=module', '-e', `
  const I = await import(${JSON.stringify(join(root, 'web/i18n.js'))}), MD = await import(${JSON.stringify(join(root, 'web/model.js'))});
  const fs = await import('node:fs'); const bad = [], eq = (a, b, m) => { if (a !== b) bad.push((m || '') + ' očekivano „' + b + '”, dobiveno „' + a + '”'); }, near = (a, b, m) => { if (!(Math.abs(a - b) < 1e-3)) bad.push(m + ': ' + a + ' ≠ ' + b); };
  eq(I.US, true); eq(I.ftin(1.73), "5' 8\\""); eq(I.ftin(0.6096), "2'"); eq(I.ftin(0.1), '4"'); eq(I.uUnit('m³'), 'cu yd'); eq(I.uUnitRd('CY'), 'm³'); near(I.uFac('m³'), 1.30795, 'cu yd'); near(I.uFac('m²'), 10.7639, 'sq ft');
  eq(I.uText('112.43 m³'), '147 cu yd'); eq(I.uText('74.95 m²'), '807 sq ft'); eq(I.uText('depth 1.5 m'), "depth 4' 11\\""); eq(I.uText('10 × 8 m, storey 2.9 m'), "32' 10\\" × 26' 3\\", storey 9' 6\\""); eq(I.uText('25×25 cm'), '9.8×9.8 in'); eq(I.uText('d=30 cm'), 'd=11.8 in');
  eq(I.uText('Machine excavation · 8.5 €/m³'), 'Machine excavation · 6.5 €/cu yd'); eq(I.uText('Width (m)'), 'Width (ft)'); eq(I.uText('m³'), 'cu yd'); eq(I.uText('C25/30, DN 100, 200 g/m², 30/50 mm, 1,055.70 €'), 'C25/30, DN 100, 200 g/m², 30/50 mm, 1,055.70 €');
  near(I.rdLen("5' 8\\""), 1.7272, 'ft in'); near(I.rdLen('5 ft 8 in'), 1.7272, 'ft in riječima'); near(I.rdLen('68 in'), 1.7272, 'in'); near(I.rdLen('6'), 1.8288, 'broj = stope'); near(I.rdLen('1.73 m'), 1.73, 'metri s oznakom'); eq(I.rdLen('abc'), null);
  const km = MD.autoModel('kuca', { W: 10, D: 8, floors: 1 });
  for (const it of MD.buildItems(km, MD.DEFAULT_BUILD, { d: 1.73, sl: 0.3, dren: true })) { if (/\\d\\s*(m|cm)(?![\\w²³])/.test(it.desc)) bad.push('metrička mjera u opisu: ' + it.desc); if (!['m', 'm²', 'm³', 'kg', 'ea', 'LS', 'set', 'h', 't'].includes(it.unit)) bad.push('jedinica: ' + it.unit); }
  const src = fs.readFileSync(${JSON.stringify(join(root, 'web/app.js'))}, 'utf8'), a = src.indexOf('const BROJ = {'), b = src.indexOf('function parseNum(v)', a);
  const pd = new Function('US', 'rdLen', src.slice(a, b) + '; return parseDubina;')(true, I.rdLen), ft = 0.3048, inch = 0.0254;
  for (const [t, e] of [["5' 8\\"", 5 * ft + 8 * inch], ['five feet eight inches', 5 * ft + 8 * inch], ['six feet', 6 * ft], ['6', 6 * ft], ['68 in', 68 * inch], ['five and a half feet', 5.5 * ft], ['five foot eight', 5 * ft + 8 * inch], ['1.73 m', 1.73], ['five or six feet', null], ['hello', null]]) { const v = pd(t); if (e === null ? v !== null : !(Math.abs(v - e) < 1e-3)) bad.push('dubina „' + t + '” → ' + v); }
  console.log(JSON.stringify({ bad }));
`], { env: { ...process.env, BIS_LANG: 'en', BIS_UNITS: 'us' }, encoding: 'utf8' });
  const r = JSON.parse(outU.trim().split('\n').pop()); assert.deepEqual(r.bad, [], 'američke jedinice:\n' + r.bad.join('\n')); }
// na hrvatskom i na engleskom s metričkim jedinicama pretvorba ne radi ništa
{ const { uText, US, uUnit, uFac } = await import('../web/i18n.js'); assert.equal(US, false); assert.equal(uText('10 × 8 m'), '10 × 8 m'); assert.equal(uUnit('m³'), 'm³'); assert.equal(uFac('m³'), 1); }

// 3c. svaka rečenica složena s TX`…` u kodu ima prijevod (ključ s „{}” na mjestu umetnutih vrijednosti)
{ const keys = new Set(Object.keys(D).map((k) => k.replace(/\s+/g, ' ').trim())), miss = [];
  // dijelovi predloška iza „TX`”: tekst između umetanja ${…} (umetanja mogu sadržavati nizove i ugniježđene predloške)
  const parts = (src, i) => { const out = []; let buf = ''; for (;;) { const c = src[i];
      if (c === undefined) return null; if (c === '\\') { buf += src.slice(i, i + 2); i += 2; continue; }
      if (c === '`') { out.push(buf); return out; }
      if (c === '$' && src[i + 1] === '{') { out.push(buf); buf = ''; let d = 1; i += 2;
        while (d && i < src.length) { const ch = src[i];
          if (ch === '`') { i++; let dd = 0; while (i < src.length && !(src[i] === '`' && dd === 0)) { if (src[i] === '\\') i++; else if (src[i] === '$' && src[i + 1] === '{') { dd++; i++; } else if (src[i] === '}' && dd) dd--; i++; } i++; continue; }
          if (ch === "'" || ch === '"') { i++; while (i < src.length && src[i] !== ch) { if (src[i] === '\\') i++; i++; } i++; continue; }
          if (ch === '{') d++; else if (ch === '}') d--; i++; }
        continue; }
      buf += c; i++; } };
  for (const f of ['web/app.js', 'web/model.js']) { const src = fs.readFileSync(join(root, f), 'utf8'); let n = 0;
    for (let i = src.indexOf('TX`'); i >= 0; i = src.indexOf('TX`', i + 3)) { const ps = parts(src, i + 3); if (!ps) continue; n++;
      const k = ps.join('{}').replace(/\\(.)/g, '$1').replace(/\s+/g, ' ').trim(); if (!keys.has(k)) miss.push(f + ': ' + k.slice(0, 120)); }
    assert.ok(n >= 5, 'premalo TX predložaka u ' + f); }
  assert.deepEqual(miss, [], 'TX bez prijevoda:\n' + miss.join('\n')); }
// zapis radnji asistenta (ispod odgovora) i nazivi razina zgrade izlaze bez hrvatskog
{ const outL = execFileSync(process.execPath, ['--input-type=module', '-e', `
  const { t } = await import(${JSON.stringify(join(root, 'web/i18n.js'))});
  const L = ['⛏ iskop: dubina 4 m, okomite stranice, obujam 1,872.52 m³', '⛏ iskop: dubina 1.5 m, pokos 1:1,5, obujam 200 m³', '⛏ iskop uklonjen', '€ cijene upisane za 12 stavki (AI procjena)',
    '✎ podaci projekta: investitor, lokacija, pocetak', '3D: dimenzije 10 × 8 m, etaža 2, visina etaže 2.9 m (6 stavki izvedbe preračunato)', '3D: boje fasada, krov',
    '⚙ izvedba: Fasada → ETICS, EPS 15 cm; Stolarija: materijal → PVC (4 stavki)', '✎ ugovor izmijenjen (AI) – pregledaj karticu Ugovor', 'Main block, 2. etaža', 'Main block, prizemlje', ': etaža: 6', ': 3 dijela različitog tlocrta', 'JUGOISTOČNO PROČELJE'];
  console.log(JSON.stringify(L.map((x) => [x, t(x)])));
`], { env: { ...process.env, BIS_LANG: 'en' }, encoding: 'utf8' });
  const bad = JSON.parse(outL.trim().split('\n').pop()).filter(([a, b]) => /[čćđšžČĆĐŠŽ]|\b(iskop|dubina|etaža|stavki|boje|izvedba|ugovor|prizemlje|dijela|PROČELJE)\b/.test(b));
  assert.deepEqual(bad, [], 'zapis radnji ili razine na hrvatskom'); }

// 4. povratak s engleskog na hrvatski za tekstove koje je upisao program
{ const { reverseOf } = await import('../web/i18n.js'); const back = await reverseOf('en');
  assert.equal(back('Haul-off of surplus material to a disposal site'), 'Odvoz viška materijala na deponiju'); assert.equal(back('LS'), 'paušal');
  assert.equal(back('Building perimeter 12.5 m.'), 'Opseg objekta 12,5 m.'); assert.equal(back('Text typed by the user'), 'Text typed by the user'); }
console.log(`jezik i jedinice: sve provjere prolaze (${Object.keys(D).length} prijevoda, ${res.n} kombinacija izvedbe na engleskom, američke jedinice)`);

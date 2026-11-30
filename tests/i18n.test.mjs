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
  for (const b of builds) for (const isk of [undefined, { d: 1.73 }, { d: 2, n: 0.5, sl: 0.3, dren: true, rp: 0 }, { d: 3, n: 1.5 }])
    for (const it of MD.buildItems(km, b, isk)) for (const f of ['desc', 'basis', 'unit']) if (hr.test(it[f] || '')) bad.push(it.slot + '/' + it.key + ' ' + f + ': ' + it[f]);
  for (const list of Object.values(KAT)) for (const e of list) { const [d, u] = e.split('|'); if (t(d) === d) bad.push('katalog: ' + d); if (hr.test(t(u))) bad.push('jedinica: ' + u); }
  const eq = (a, b) => { if (a !== b) bad.push('očekivano „' + b + '”, dobiveno „' + a + '”'); };
  eq(t('Dubina iskopa'), 'Excavation depth'); eq(t('ⓘ Opseg objekta 12,5 m.'), 'ⓘ Building perimeter 12.5 m.'); eq(t('II. Zemljani radovi'), 'II. Earthworks');
  eq(t('Članak 3. Rokovi'), 'Article 3. Time limits'); eq(T\`dubina \${'1.73'} m\`, 'depth 1.73 m'); eq(t('Tekst koji je upisao korisnik'), 'Tekst koji je upisao korisnik');
  eq(t('3D model je složen iz nacrta (AI prijedlog, provjeri ga):\\n• pouzdanost oko 80 %'), 'The 3D model has been built from the drawing (AI suggestion, check it):\\n• confidence about 80 %');
  console.log(JSON.stringify({ bad: [...new Set(bad)].slice(0, 40), n: builds.length }));
`], { env: { ...process.env, BIS_LANG: 'en' }, encoding: 'utf8' });
const res = JSON.parse(out.trim().split('\n').pop());
assert.deepEqual(res.bad, [], 'neprevedeni podaci na engleskom:\n' + res.bad.join('\n'));

// 4. povratak s engleskog na hrvatski za tekstove koje je upisao program
{ const { reverseOf } = await import('../web/i18n.js'); const back = await reverseOf('en');
  assert.equal(back('Haul-off of surplus material to a disposal site'), 'Odvoz viška materijala na deponiju'); assert.equal(back('LS'), 'paušal');
  assert.equal(back('Building perimeter 12.5 m.'), 'Opseg objekta 12,5 m.'); assert.equal(back('Text typed by the user'), 'Text typed by the user'); }
console.log(`jezik: sve provjere prolaze (${Object.keys(D).length} prijevoda, ${res.n} kombinacija izvedbe na engleskom bez hrvatskog teksta)`);

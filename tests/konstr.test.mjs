// Konstrukcija objekata (v0.38): mjere nosive konstrukcije, količine, armatura po elementu, čelik i informativna statika.
// Pokretanje: node tests/konstr.test.mjs
import assert from 'node:assert/strict';
const MD = await import('../web/model.js');
const near = (a, b, m, eps = 0.02) => assert.ok(Math.abs(a - b) <= eps, `${m}: očekivano ${b}, dobiveno ${a}`);
const by = (items, key) => items.find((i) => i.key === key);

// kuća 10 × 8 m, 2 etaže (stari izračun bez mjera konstrukcije ostaje nepromijenjen)
const m = MD.autoModel({ W: 10, D: 8, floors: 2 }), B = { ...MD.DEFAULT_BUILD };
const Q = MD.quantities(MD.applyBuild({ ...m }, B));
near(Q.slabA, 160, 'površina stropnih ploča (2 × 80 m²)');
{
  const old = MD.buildItems(m, B);
  assert.equal(by(old, 'stropna').qty, 32, 'stari izračun: ploča 20 cm');
  assert.ok(!old.some((i) => i.key === 'zidUnut' || i.key === 'nadtemelj' || i.arm != null), 'bez mjera nema novih stavki');
}

// 1. normKon: granice, prazna polja, armatura
assert.equal(MD.normKon(null), null);
assert.deepEqual(MD.normKon({ zid: 5, ploca: '', unut: 0, kg: 'x', akz: 'zlato', arm: { ploca: 999, zid: null } }), { zid: 0.8, unut: 0, arm: { ploca: 300 } });

// 2. uobičajene mjere: raspon ploče, prijedlog L/30 (najmanje 16 cm), temelj = zid + 2 × 10 cm
{
  const K = MD.konDims(m, B, {});
  near(K.L, 4, 'raspon ploče (8 m / 2 polja)'); assert.equal(K.d, 0.16, 'ploča najmanje 16 cm'); assert.equal(K.t, 0.25); assert.equal(K.temB, 0.5, 'temelj najmanje 50 cm');
  near(K.unut, 14.4, 'procjena unutarnjih zidova 40 % opsega');
  const big = MD.autoModel({ W: 20, D: 14, floors: 2 }), K2 = MD.konDims(big, B, {});
  near(K2.L, 4.67, 'raspon 14 m / 3 polja'); assert.equal(K2.d, 0.16);
  const hall = MD.konDims(MD.autoModel({ W: 30, D: 6, floors: 1 }), { ...B, konstrukcija: 'celik' }, {}); assert.equal(hall.kg, 35, 'prizemna čelična: 35 kg/m²'); assert.equal(hall.d, 0.12);
}

// 3. stavke s mjerama konstrukcije: debljine, unutarnji zidovi, armatura po elementu, cijena zida raste s debljinom
{
  const it = MD.buildItems(m, B, undefined, { zid: 0.3, ploca: 0.18, unut: 10, temB: 0.6, temH: 0.8 });
  near(by(it, 'stropna').qty, 160 * 0.18, 'ploča 18 cm'); assert.equal(by(it, 'stropna').arm, 100);
  near(by(it, 'temelj').qty, 45 * 0.6 * 0.8, 'trakasti temelj 60/80 cm (duljina 45 m)'); assert.match(by(it, 'temelj').desc, /60\/80 cm/);
  assert.equal(by(it, 'zid').price, 36, 'blok 25 cm 30 €/m² → 30 cm 36 €/m²'); assert.match(by(it, 'zid').desc, /d=30 cm/);
  const un = by(it, 'zidUnut'); assert.ok(un && un.qty > 0, 'unutarnji nosivi zidovi'); assert.match(un.desc, /unutarnjih/);
  assert.equal(by(it, 'serklazi').arm, 120); assert.equal(by(it, 'nadtemelj').arm, 80);
  const it0 = MD.buildItems(m, B, undefined, { unut: 0 }); assert.ok(!by(it0, 'zidUnut'), 'unutarnji zidovi = 0: nema stavke');
  const ab = MD.buildItems(m, { ...B, konstrukcija: 'ab' }, undefined, { zid: 0.25, unut: 10 }); near(by(ab, 'zid').qty, Q.net * 0.25, 'AB zid 25 cm (m³)');
  assert.ok(by(ab, 'zidUnut').unit === 'm³');
}

// 4. kamen i betonski blok: debljina, cijena, statika (EN 1998-1 tab. 9.2: kamen ≥ 35 cm, vitkost ≤ 9)
{
  const kb = { ...B, konstrukcija: 'kamen' }, it = MD.buildItems(m, kb, undefined, {});
  assert.match(by(it, 'zid').desc, /kamenom d=45 cm/); assert.equal(by(it, 'zid').price, 95);
  let st = MD.statika(m, kb, {}); assert.equal(st.checks.find((c) => c.n === 'Debljina nosivog zida').st, 'ok');
  st = MD.statika(m, kb, { zid: 0.3 }); assert.equal(st.checks.find((c) => c.n === 'Debljina nosivog zida').st, 'bad', 'kamen 30 cm je pretanak');
  assert.ok(st.checks.some((c) => c.n === 'Kameno ziđe'));
  const bb = MD.buildItems(m, { ...B, konstrukcija: 'betonblok' }); assert.match(by(bb, 'zid').desc, /betonskim blokovima/); assert.ok(by(bb, 'serklazi'));
}

// 5. čelična konstrukcija: masa = kg/m² × površina etaža × 1,03; zaštita; montaža; sidra; spregnuta ploča
{
  const cb = { ...B, konstrukcija: 'celik', temelji: 'samci' }, it = MD.buildItems(m, cb, undefined, { kg: 50 });
  const kg = 50 * 160 * 1.03; near(by(it, 'celik').qty, kg, 'masa čelika'); assert.equal(by(it, 'celik').unit, 'kg'); assert.equal(by(it, 'celik').group, 'g15');
  assert.equal(by(it, 'akz').price, MD.PRICE.cinc); assert.match(by(it, 'akz').desc, /cinčanje/);
  near(by(it, 'montaza').qty, kg, 'montaža po kg'); assert.ok(by(it, 'sidra').qty >= 4, 'sidra za stupove po obodu');
  assert.equal(by(it, 'stropna').unit, 'm²'); near(by(it, 'stropna').qty, 160, 'spregnuta ploča po m²');
  assert.ok(!by(it, 'serklazi') && !by(it, 'zidUnut'), 'čelik: bez serklaža i unutarnjih zidanih nosivih zidova');
  const ib = MD.buildItems(m, cb, undefined, { kg: 50, akz: 'boja' }); assert.equal(by(ib, 'akz').price, MD.PRICE.boja);
  const st = MD.statika(m, cb, { kg: 50 }); assert.ok(['Vijčani spojevi', 'Antikorozivna zaštita', 'Zaštita od požara', 'Masa čelika'].every((n) => st.checks.some((c) => c.n === n)));
  assert.equal(MD.statika(m, cb, { kg: 300 }).checks.find((c) => c.n === 'Masa čelika').st, 'warn');
  assert.ok(MD.statika(m, { ...cb, temelji: 'trakasti' }, {}).checks.some((c) => c.n === 'Temelji' && c.st === 'warn'), 'čelik na trakastim temeljima: upozorenje');
  // usporedba cijena u Izvedbi uključuje i ploče i čelik
  assert.ok(MD.slotCost(m, cb, MD.COST_OF.konstrukcija, undefined, {}) > 0);
}

// 6. statika ploče: L/d
{
  assert.equal(MD.statika(m, B, { ploca: 0.16 }).checks.find((c) => c.n === 'Debljina stropne ploče').st, 'ok');
  assert.equal(MD.statika(m, B, { ploca: 0.11 }).checks.find((c) => c.n === 'Debljina stropne ploče').st, 'bad');
  assert.equal(MD.statika(m, B, { temB: 0.35 }).checks.find((c) => c.n === 'Trakasti temelj').st, 'warn', 'temelj uži od zida + 20 cm');
}

// 7. armatura: usporedba izvedbi koristi kg/m³ po elementu
{
  const a = MD.slotCost(m, B, ['ploce'], undefined, { arm: { ploca: 0 } }), b = MD.slotCost(m, B, ['ploce'], undefined, { arm: { ploca: 200 } });
  near(b - a, 160 * 0.16 * 200 * MD.PRICE.armatura, 'armatura ploča u cijeni', 0.5);
}
console.log('konstrukcija: sve provjere prolaze (opeka, kamen, betonski blok, AB, čelik, statika, armatura)');

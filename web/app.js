// BIS program – v0.37
// Nacrt (PDF + mjerenje) → stavke (AI prijedlog / ručno / izmjereno / potvrđeno) → troškovnik → ugovor, uz AI asistenta.
import * as pdfjsLib from './lib/pdf.min.js';
import * as MD from './model.js'; // model objekta, opcije izvedbe s okvirnim cijenama, količine, informativna statika
import { LANG, LANGS, LOCALE, setLang, t as tx, T as TX, trHtml, reverseOf, watchDom, miss as i18nMiss, US, setUnits, uFac, uUnit, uUnitRd, ftin, rdLen, uText } from './i18n.js'; // jezik sučelja (hrvatski je izvorni)
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('./lib/pdf.worker.min.js', import.meta.url).href;

let DEMO_PDF_URL = '/_blob/bae2a8cc1f83b4982451d63eb012771a'; // na web inačici: /demo/nacrti.pdf (ako je datoteka postavljena)
const DEMO_NAME = 'Primjer nacrta: obiteljska kuća P+1.pdf';
const PDV = 0.25;

/* ---------- šifrarnici ---------- */
const PHASES = [
  { id: 'pripremni', n: 'Pripremni radovi' },
  { id: 'iskop', n: 'Iskop i zemljani radovi' },
  { id: 'temelji', n: 'Temelji' },
  { id: 'konstrukcija', n: 'Konstrukcija' },
  { id: 'krov', n: 'Krovište' },
  { id: 'instalacije', n: 'Instalacije' },
  { id: 'fasada', n: 'Fasada' },
  { id: 'zavrsni', n: 'Završni radovi' },
];
const GROUPS = [
  { id: 'g01', n: 'Pripremni radovi', ph: 'pripremni' },
  { id: 'g02', n: 'Zemljani radovi', ph: 'iskop' },
  { id: 'g03', n: 'Betonski i armiranobetonski radovi', ph: 'konstrukcija' },
  { id: 'g04', n: 'Zidarski radovi', ph: 'konstrukcija' },
  { id: 'g15', n: 'Čelične konstrukcije', ph: 'konstrukcija' },
  { id: 'g05', n: 'Izolaterski radovi', ph: 'zavrsni' },
  { id: 'g06', n: 'Tesarski radovi', ph: 'krov' },
  { id: 'g07', n: 'Krovopokrivački radovi', ph: 'krov' },
  { id: 'g08', n: 'Limarski radovi', ph: 'krov' },
  { id: 'g09', n: 'Fasaderski radovi', ph: 'fasada' },
  { id: 'g10', n: 'Stolarski i bravarski radovi', ph: 'zavrsni' },
  { id: 'g11', n: 'Podopolagački i keramičarski radovi', ph: 'zavrsni' },
  { id: 'g12', n: 'Soboslikarski i ličilački radovi', ph: 'zavrsni' },
  { id: 'g13', n: 'Instalacije', ph: 'instalacije' },
  { id: 'g14', n: 'Ostali radovi', ph: 'zavrsni' },
];
const ROMAN = ['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI'];
const UNITS = ['m', 'm²', 'm³', 'kom', 'kg', 't', 'kompl', 'paušal', 'h'].map((u) => tx(u)); // jedinice su podaci stavke: u drugom jeziku se upisuju prevedene
const STATUS = {
  ai: { n: 'AI prijedlog', c: 'ai' },
  ok: { n: 'Potvrđeno', c: 'ok' },
  rucno: { n: 'Ručno', c: 'rucno' },
  mjereno: { n: 'Izmjereno', c: 'mjereno' },
};
const CATALOG = {
  g01: [['Uređenje gradilišta: ograda, gradilišna ploča, priključci vode i struje, sanitarni čvor', 'paušal'], ['Iskolčenje građevine od ovlaštenog geodeta', 'paušal']],
  g02: [['Strojni iskop humusa d=30 cm s odlaganjem na gradilištu', 'm²'], ['Strojni iskop zemlje III. kategorije za temelje', 'm³'], ['Nasip i nabijanje šljunka ispod podne ploče', 'm³'], ['Odvoz viška materijala na deponiju', 'm³']],
  g03: [['Betoniranje trakastih temelja betonom C25/30', 'm³'], ['Betoniranje AB podne ploče betonom C25/30', 'm³'], ['Betoniranje AB stropne ploče betonom C25/30', 'm³'], ['Betoniranje AB serklaža i nadvoja', 'm³'], ['Armatura B500B, dobava, savijanje i postava', 'kg']],
  g04: [['Zidanje vanjskih zidova opekarskim blokom d=25 cm', 'm²'], ['Zidanje pregradnih zidova blok opekom d=10–15 cm', 'm²'], ['Unutarnja vapneno-cementna žbuka zidova', 'm²'], ['Unutarnja žbuka stropova', 'm²']],
  g05: [['Hidroizolacija podne ploče bitumenskom trakom s uloškom', 'm²'], ['Toplinska izolacija poda XPS', 'm²'], ['Toplinska izolacija EPS ispod estriha', 'm²'], ['Toplinska izolacija stropa tavana kamenom vunom', 'm²']],
  g06: [['Izrada drvene krovne konstrukcije (rogovi, podrožnice)', 'm²'], ['Postava OSB ploča na rogove', 'm²']],
  g07: [['Pokrivanje krova glinenim utorenim crijepom s letvama, kontraletvama i kišnom branom', 'm²']],
  g08: [['Horizontalni oluk od pocinčanog lima', 'm'], ['Vertikalna odvodna cijev', 'm'], ['Opšav dimnjaka i prodora', 'kom']],
  g09: [['Kontaktna fasada (ETICS) EPS d=15 cm sa silikatnom žbukom', 'm²'], ['Obrada špaleta otvora', 'm']],
  g10: [['PVC prozor s trostrukim staklom, dobava i ugradnja', 'kom'], ['Unutarnja vrata s dovratnikom', 'kom'], ['Ulazna vrata', 'kom'], ['Ograda balkona', 'm']],
  g11: [['Cementni estrih d=6 cm', 'm²'], ['Keramičke pločice na pod', 'm²'], ['Keramičke pločice na zid (kupaonica)', 'm²'], ['Parket hrast, lijepljeni', 'm²']],
  g12: [['Gletanje i bojanje zidova i stropova disperzivnom bojom', 'm²']],
  g13: [['Vodovod i odvodnja prema projektu instalacija', 'kompl'], ['Elektroinstalacije prema projektu', 'kompl'], ['Podno grijanje s razdjelnicima', 'm²'], ['Dizalica topline zrak–voda', 'kom']],
  g14: [['Završno čišćenje građevine', 'paušal']],
};

/* ---------- pomoćne ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf2 = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfq = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });
const eur = (n) => nf2.format(n || 0) + ' €';
const fq = (n) => (n === null || n === undefined || n === '' || isNaN(n)) ? '' : nfq.format(n);
const fp = (n) => (n === null || n === undefined || n === '' || isNaN(n)) ? '' : nf2.format(n);
// Dubina iz upisa ili govora, u metrima: „1,73”, „1.73 m”, „173 cm”, „173”, „metar i pol”, „dva metra”, „metar i 73”,
// „dva osamdeset”, „jedan zarez sedam”. Vraća null ako se dubina ne da razumjeti (tada se ništa ne mijenja).
const BROJ = { nula: 0, jedan: 1, jedna: 1, jedno: 1, dva: 2, dvije: 2, dvi: 2, tri: 3, četiri: 4, cetiri: 4, pet: 5, šest: 6, sest: 6, sedam: 7, osam: 8, devet: 9, deset: 10, jedanaest: 11, dvanaest: 12, trinaest: 13, četrnaest: 14, cetrnaest: 14, petnaest: 15, šesnaest: 16, sesnaest: 16, sedamnaest: 17, osamnaest: 18, devetnaest: 19, dvadeset: 20, trideset: 30, četrdeset: 40, cetrdeset: 40, pedeset: 50, šezdeset: 60, sezdeset: 60, sedamdeset: 70, osamdeset: 80, devedeset: 90,
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }; // i engleski brojevi (govor na engleskom sučelju)
function parseDubina(txt) {
  if (US) { // riječi u brojke, pa duljina u stopama i inčima; metrički upis s oznakom m ili cm i dalje vrijedi
    const w = String(txt ?? '').toLowerCase().replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'").replace(/-/g, ' ').replace(/\b(the|depth|is|of|excavation|deep|about|a|an)\b/g, ' ').replace(/[.,;:!?]+(\s|$)/g, ' ').split(/\s+/).filter(Boolean), o = [];
    if (w.some((x) => /^(or|to|between)$/.test(x))) return null;
    for (let i = 0; i < w.length; i++) { const v = BROJ[w[i]]; if (v === undefined) { if (w[i] !== 'and') o.push(w[i]); continue; } let n = v; if (v >= 20 && BROJ[w[i + 1]] > 0 && BROJ[w[i + 1]] < 10) n += BROJ[w[++i]]; o.push(String(n)); }
    let s = o.join(' ').replace(/(\d) half (ft|feet|foot)/, (_, a) => a + '.5 ft').replace(/^half (ft|feet|foot)$/, '0.5 ft').replace(/(\d+) (?:point|dot) (\d+)/, '$1.$2');
    const v = rdLen(s) ?? rdLen(s.replace(/ (?=['"])/g, ''));
    return v == null ? null : r4(v);
  }
  const raw = String(txt ?? '').toLowerCase().replace(/(\d)\s*(cm|m)\b/g, '$1 $2').replace(/[^0-9a-zčćđšž.,\s]/g, ' ').replace(/([a-zčćđšž])[.,]+(\s|$)/g, '$1$2').split(/\s+/).filter(Boolean);
  if (!raw.length || raw.some((w) => /^(ili|do|između|izmedu|or|to|between|feet|foot|ft|inch|inches|yards?)$/.test(w))) return null; // raspon („metar ili dva”) nije dubina
  const isM = (w) => /^(m|metar|metra|metara|metri|meters?|metres?)$/.test(w), isCm = (w) => /^(cm|centimetar|centimetra|centimetara|centimetri|centi|centimeters?|centimetres?)$/.test(w), isZ = (w) => /^(zarez|točka|tocka|cijelih|cijela|cijelo|koma|point|dot)$/.test(w);
  // riječi u brojke („sedamdeset tri” i „sedamdeset i tri” → 73), ostalo osim jedinica i veznika se odbacuje
  const t = [];
  for (let i = 0; i < raw.length; i++) {
    const w = raw[i], v = BROJ[w];
    if (v !== undefined) { let n = v; if (v >= 20) { let j = i + 1; if (raw[j] === 'i' && BROJ[raw[j + 1]] > 0 && BROJ[raw[j + 1]] < 10) j++; const u = BROJ[raw[j]]; if (u > 0 && u < 10) { n += u; i = j; } } t.push(String(n)); }
    else if (/^\d+([.,]\d+)?$/.test(w)) t.push(w.replace('.', ','));
    else if (isM(w)) t.push('M'); else if (isCm(w)) t.push('C'); else if (isZ(w)) t.push('Z');
    else if (w === 'i' || w === 'and') t.push('i'); else if (/^(pol|pola|half)$/.test(w) || (w === 'po' && t[t.length - 1] === 'i')) t.push('P');
  }
  while (t[0] === 'i') t.shift();
  const s = t.join(' ').replace(/(\d+) Z ((?:\d )*\d+)/, (_, a, b) => a + ',' + b.replace(/ /g, '')), num = (x) => parseFloat(x.replace(',', '.')); // „one point seven three” → 1,73
  let m;
  if (s === 'P M' || s === 'P') return 0.5;                                                              // pola metra
  if ((m = s.match(/^(?:(\d+(?:,\d+)?) )?(M )?i P( M)?$/)) && (m[1] || m[2] || m[3])) return (m[1] ? num(m[1]) : 1) + 0.5; // metar i pol, 2 i pol, one and a half meters
  if ((m = s.match(/^(\d+(?:,\d+)?) C$/))) return num(m[1]) / 100;                                       // 173 cm
  if ((m = s.match(/^(?:(\d+) )?M (?:i )?(\d{1,2})(?: C)?$/))) return (m[1] ? +m[1] : 1) + +m[2] / 100;   // metar i 73, 2 m 30 cm
  if ((m = s.match(/^(\d+(?:,\d+)?)( M)?$/))) { const v = num(m[1]); return v > 15 && !m[2] && !m[1].includes(',') ? v / 100 : v; } // 1,73 · 2 m · 173
  if (s === 'M') return 1;                                                                               // metar
  if ((m = s.match(/^(\d) (\d{2})$/))) return +m[1] + +m[2] / 100;                                        // dva osamdeset
  return null;
}
// Američke jedinice (US): podaci ostaju metrički, pretvara se samo prikaz i upis. Količina i cijena stavke idu po prikazanoj jedinici
// (m → ft, m² → sq ft, m³ → cu yd); duljine u poljima su stope i inči (5' 8"). Na metričkim jedinicama ove funkcije ne mijenjaju ništa.
const r4 = (x) => Math.round(x * 1e4) / 1e4;
const uQty = (q, u) => (q == null ? '' : fq(US ? r2(q * uFac(u)) : q));
const uQtyRd = (str, u) => { const n = parseNum(str); return n == null || !US ? n : r4(n / uFac(u)); };
const uPrc = (p, u) => (p == null || !US ? p : p / uFac(u));
const uPrcRd = (str, u) => { const n = parseNum(str); return n == null || !US ? n : r4(n * uFac(u)); };
const uLenIn = (m) => (m == null || m === '' ? '' : US ? ftin(+m) : fq(m));           // duljina u polju za upis
const uLenRd = (str) => { if (!US) return parseNum(str); const v = rdLen(str); return v == null ? null : r4(v); };
const unitOpts = (list, sel) => list.map((u) => `<option value="${esc(u)}" ${u === sel ? 'selected' : ''}>${esc(uUnit(u))}</option>`).join('');
function parseNum(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').trim().replace(/\s|€/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = LANG !== 'hr' && /^-?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.'); // „1,234” na engleskom je tisuću dvjesto trideset četiri
  else if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
  const n = Number(s);
  return isNaN(n) ? null : n;
}
const r2 = (n) => Math.round(n * 100) / 100;
const groupOf = (id) => GROUPS.find((g) => g.id === id) || GROUPS[GROUPS.length - 1];
const phaseName = (id) => (P.phases.find((p) => p.id === id) || {}).n || id;
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), ms); }

/* ---------- primjer projekta (iz priloženih nacrta) ---------- */
function slotToItem(g) { return { id: uid(), group: g.group, desc: g.desc, unit: g.unit, qty: g.qty, price: g.price, priceSrc: g.price != null ? g.src || 'kat' : null, phase: g.phase, status: 'ai', qtyMode: 'manual', basis: g.basis, slot: g.slot, key: g.key, opt: g.opt, ...(g.arm != null ? { arm: g.arm } : {}) }; }
function demoItems() {
  // K = okvirna tržišna cijena iz kataloga (čeka potvrdu kao i svaki AI prijedlog)
  const A = (group, desc, unit, qty, basis, phase, K, tag) => ({ id: uid(), group, desc, unit, qty, price: K ?? null, priceSrc: K != null ? 'kat' : null, phase: phase || groupOf(group).ph, status: 'ai', qtyMode: 'manual', basis, ...(tag || {}) });
  const hand = [
    A('g01', 'Uređenje gradilišta: ograda, gradilišna ploča, priključci vode i struje, sanitarni čvor', 'paušal', 1, 'Standardna stavka za svako gradilište.'),
    A('g01', 'Iskolčenje građevine od ovlaštenog geodeta', 'paušal', 1, 'Obvezno prije početka radova.'),
    A('g02', 'Strojni iskop humusa d=30 cm s odlaganjem na gradilištu', 'm²', 96.75, 'Tlocrt 8,75 × 7,00 m (str. 1) + 1 m radnog prostora sa svake strane: 10,75 × 9,00 m = 96,75 m².', 'iskop', MD.PRICE.humus),
    A('g02', 'Nasip i nabijanje šljunka ispod podne ploče d=20 cm', 'm³', 11.55, 'Sloj P1 (str. 6): nabijeni šljunak 20 cm × GBP prizemlja 57,74 m².', 'temelji', MD.PRICE.sljunak),
    A('g03', 'Armatura B500B, dobava, savijanje i postava', 'kg', 0, '', null, MD.PRICE.armatura, { slot: 'arm', key: 'armatura' }),
    A('g04', 'Zidanje pregradnih zidova blok opekom d=10–15 cm', 'm²', 130.0, 'Procjena ≈ 25 m pregradnih zidova po etaži × 2,60 m; provjeriti mjerenjem na tlocrtima.'),
    A('g04', 'Unutarnja vapneno-cementna žbuka zidova', 'm²', 419.0, 'Unutarnja strana vanjskih zidova 159 m² + obje strane pregradnih 2 × 130 m².', 'zavrsni'),
    A('g04', 'Unutarnja žbuka stropova', 'm²', 84.77, 'Neto površine prizemlja 40,41 + kata 44,36 m² (str. 1 i 2).', 'zavrsni'),
    A('g05', 'Hidroizolacija podne ploče bitumenskom trakom s uloškom poliesterskog filca', 'm²', 63.51, 'Sloj P1: 57,74 m² + 10 % preklopi i podizanje uz zid.', 'temelji', MD.PRICE.hidro),
    A('g05', 'Toplinska izolacija poda prema tlu XPS d=10 cm', 'm²', 40.41, 'Sloj P1 × neto površina prizemlja 40,41 m².'),
    A('g05', 'Toplinska izolacija EPS100 d=6 cm za podno grijanje', 'm²', 82.97, 'Slojevi P1 i MK: neto 84,77 m² − balkon 1,80 m².'),
    A('g05', 'Toplinska izolacija poda tavana kamenom vunom d=18 cm', 'm²', 42.56, 'Sloj M1: neto kat 44,36 − balkon 1,80 m².'),
    A('g10', 'Unutarnja vrata s dovratnikom', 'kom', 0, 'Prebroj alatom Komad na tlocrtima.'),
    A('g11', 'Cementni estrih d=6 cm', 'm²', 82.97, 'Slojevi P1 i MK: neto 84,77 − balkon 1,80 m².'),
    A('g11', 'Keramičke pločice na pod (ulaz, kuhinja, hodnik, kotlovnica, kupaonice)', 'm²', 23.14, 'Prizemlje 3,19 + 6,04 + 2,69 + 2,04 + 4,11; kat kupaonica i vešeraj 5,07 m².'),
    A('g11', 'Parket hrast, lijepljeni', 'm²', 59.83, 'Blagovaonica 7,08 + dnevni boravak 15,26 + sobe 8,77 + 12,41 + 9,01 + predsoblje 3,82 + stubište 3,48 m².'),
    A('g12', 'Gletanje i bojanje zidova i stropova disperzivnom bojom', 'm²', 501.97, 'Žbuka zidova 419 m² + stropova 82,97 m².'),
    A('g13', 'Vodovod i odvodnja prema projektu instalacija', 'kompl', 1, 'Prema strojarskom projektu.'),
    A('g13', 'Elektroinstalacije prema projektu', 'kompl', 1, 'Prema elektrotehničkom projektu.'),
    A('g13', 'Podno grijanje s razdjelnicima', 'm²', 82.97, 'Slojevi P1 i MK predviđaju podno grijanje.'),
  ];
  // stavke koje ovise o izvedbi (iskop, temelji, zidovi, krov, fasada, stolarija) računaju se iz 3D modela složenog iz nacrta
  const gen = MD.buildItems(MD.demoModel(), MD.DEFAULT_BUILD).map(slotToItem);
  const ph = PHASES.map((x) => x.id), gi = GROUPS.map((x) => x.id);
  const all = hand.concat(gen).map((it, i) => [it, i]).sort((x, y) => gi.indexOf(x[0].group) - gi.indexOf(y[0].group) || ph.indexOf(x[0].phase) - ph.indexOf(y[0].phase) || x[1] - y[1]).map((x) => x[0]);
  syncArmatura(all);
  return LANG === 'hr' ? all : all.map((it) => ({ ...it, desc: uText(tx(it.desc)), unit: tx(it.unit), basis: tx(it.basis) }));
}
// armatura prati količinu betona (procjena 100 kg/m³ dok nema statičkog proračuna), osim ako ju je korisnik upisao sam
function syncArmatura(items) {
  const it = items.find((i) => i.key === 'armatura' && i.slot === 'arm');
  if (!it || it.status === 'rucno' || it.status === 'mjereno' || it.qtyMode === 'meas') return;
  // armatura po elementu (it.arm kg/m³ iz mjera konstrukcije, v0.38), inače jednako za sav beton
  const B3 = items.filter((i) => i.group === 'g03' && (i.unit === 'm³' || i.unit === tx('m³'))), bet = B3.reduce((s, i) => s + (i.qty || 0), 0), q = Math.round(B3.reduce((s, i) => s + (i.qty || 0) * (i.arm ?? MD.ARM_KG), 0));
  if (q !== it.qty) { it.qty = q; if (it.status === 'ok') it.status = 'ai'; }
  const per = B3.some((i) => i.arm != null);
  it.basis = per ? TX`Po elementima: ${B3.filter((i) => i.qty > 0).map((i) => `${fq(r2(i.qty))} m³ × ${fq(i.arm ?? MD.ARM_KG)} kg/m³`).join(' + ')} (okvirno; točnu količinu daje plan armature).` : `Približno ${MD.ARM_KG} kg/m³ × ${fq(r2(bet))} m³ betona (procjena dok nema statičkog proračuna).`;
}
function newProject(name, demo) {
  return linkDoc({
    v: 1, id: uid(), name: tx(name || 'Novi projekt'), lang: LANG, units: US ? 'us' : 'si', createdAt: Date.now(), updatedAt: Date.now(),
    meta: { gradjevina: demo ? tx('Stambena zgrada s jednim stanom i garažom (P+1)') : '', lokacija: '', investitor: '', investitorOib: '', investitorAdr: '', izvodjac: '', izvodjacOib: '', izvodjacAdr: '', projektant: '', nadzor: '', pocetak: '', trajanjeDana: 180, jamstvoIzvrsenje: 10, jamstvoNedostaci: 5, jamstveniRokGod: 2, kaznaPromila: 1, mjesto: 'Zagreb' },
    pdf: demo ? { url: DEMO_PDF_URL, name: tx('Primjer: nacrti obiteljske kuće (10 str.)'), demo: true } : null,
    pageScale: {}, // page -> {mPerPt, src} aktivnog dokumenta (isti objekt kao docs[].pageScale)
    docs: demo ? [{ id: 'demo', name: tx(DEMO_NAME), url: DEMO_PDF_URL, demo: true, pageScale: {} }] : [], docId: demo ? 'demo' : null,
    phases: PHASES.map((p) => ({ ...p, n: tx(p.n) })),
    items: demo ? demoItems() : [],
    mode: lastMode(), build: { ...MD.DEFAULT_BUILD }, buildLinked: !!demo, model: demo ? MD.demoModel() : null, modelType: demo ? 'nacrt' : null, mig: 7,
    meas: [],
    contract: null,
    chat: demo ? [{ role: 'assistant', content: 'Pozdrav! Pročitao sam primjer nacrta (tlocrti 1:100, presjek sa slojevima, neto površine) i predložio stavke s količinama i okvirnim cijenama. Svaka ima obrazloženje izračuna. Žute su AI prijedlozi: potvrdi ih, ispravi ručno ili izmjeri na nacrtu.\n\nU kartici 3D prikaz → Izvedba biraš temelje, konstrukciju (opeka ili armirani beton), oblik krova, fasadu i stolariju: 3D model i troškovnik se odmah usklade.\n\nMožeš mi pisati ili govoriti, npr. „dodaj stavku ograde balkona 7 m” ili „povećaj fasadu na 180 m²”.' }] : [],
  });
}

/* ---------- stanje ---------- */
let P = newProject('Primjer: obiteljska kuća P+1', true);
let role = 'projektant';
let view = 'nacrt';
const cap = { db: null, user: null, uid: null, sample: null, dict: null, dl: null, assets: null, imagesOk: false };
let projectsIndex = []; // [{id,name,updatedAt}]
let undoStack = [];

try { role = localStorage.getItem('gp.role') || 'projektant'; } catch {}

/* ---------- spremanje ---------- */
let saveTimer = null, saving = false, dirtyAgain = false;
function touch(render = true) {
  P.updatedAt = Date.now();
  setSave('Spremam…'); unsaved = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1200);
  if (render) renderCounts();
}
function setSave(t) { $('#saveState').textContent = t; }
// izmjena napravljena tik prije zatvaranja ili osvježavanja kartice ne smije se izgubiti: sprema se odmah, bez čekanja
let unsaved = false;
const flushSave = () => { if (unsaved) { clearTimeout(saveTimer); saveNow(); } };
window.addEventListener('pagehide', flushSave); document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
async function saveNow() {
  if (saving) { dirtyAgain = true; return; }
  saving = true; unsaved = false;
  const body = { name: P.name, updatedAt: P.updatedAt, data: JSON.parse(JSON.stringify(P)) };
  try {
    if (cap.db && cap.uid) {
      await cap.db.collection('data/users/' + cap.uid).doc('p_' + P.id).set(body);
      setSave('Spremljeno u oblak');
    } else {
      localStorage.setItem('gp.p_' + P.id, JSON.stringify(body));
      localStorage.setItem('gp.last', P.id);
      setSave('Spremljeno u ovom pregledniku');
    }
    const ix = projectsIndex.find((x) => x.id === P.id);
    if (ix) { ix.name = P.name; ix.updatedAt = P.updatedAt; } else projectsIndex.push({ id: P.id, name: P.name, updatedAt: P.updatedAt });
    try { localStorage.setItem('gp.last', P.id); } catch {}
  } catch (e) {
    setSave('Spremanje nije uspjelo');
    if (e && e.code === 'quota_exceeded') toast('Prostor za spremanje je pun. Izvezi projekt i obriši stare.');
  }
  saving = false;
  if (dirtyAgain) { dirtyAgain = false; saveNow(); }
}
async function loadProjectsList() {
  projectsIndex = [];
  if (cap.db && cap.uid) {
    const snap = await cap.db.collection('data/users/' + cap.uid).get();
    for (const d of snap.docs) { if (!d.id.startsWith('p_')) continue; const x = d.data(); projectsIndex.push({ id: d.id.slice(2), name: x.name, updatedAt: x.updatedAt }); }
  } else {
    try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('gp.p_')) { const x = JSON.parse(localStorage.getItem(k)); projectsIndex.push({ id: k.slice(5), name: x.name, updatedAt: x.updatedAt }); } } } catch {}
  }
  projectsIndex.sort((a, b) => b.updatedAt - a.updatedAt);
}
async function openProject(id) {
  let body = null;
  if (cap.db && cap.uid) { const s = await cap.db.collection('data/users/' + cap.uid).doc('p_' + id).get(); if (s.exists) body = s.data(); }
  else { try { body = JSON.parse(localStorage.getItem('gp.p_' + id)); } catch {} }
  if (!body) return toast('Projekt nije pronađen.');
  P = JSON.parse(JSON.stringify(body.data));
  if (!P.mode || !allowedModes().includes(P.mode)) P.mode = lastMode(); // stariji projekti i vrste izvan licence
  const mig0 = P.mig; migrate(P);
  const rl = await relang(P), ru = reunit(P); if (rl || ru) { if (P.model) applySlots([...new Set(P.items.filter((i) => i.slot).map((i) => i.slot))]); touch(false); } // stavke izvedbe se slažu iznova na jeziku sučelja
  undoStack = [];
  try { localStorage.setItem('gp.last', P.id); } catch {}
  setSave(cap.db ? 'Spremljeno u oblak' : 'Spremljeno u ovom pregledniku');
  await loadPdfForProject();
  relangNames(); // u pozadini
  if (P.mig !== mig0) { if (P.relink) { delete P.relink; if (P.buildLinked && P.model) applySlots(linkSlots()); if (P.modelSpec) aiReadLog({ ok: true, msg: 'migracija: ' + (P.chat[P.chat.length - 1]?.content || '').slice(0, 600), parts: P.modelSpec.parts.map((q) => ({ name: q.name, inset: q.inset, insetAi: q.insetAi })), sides: P.modelSpec.facades.map((f) => ({ n: f.name, side: f.side, ai: f.sideAi })), vols: MD.volsOf(P.model).map((v) => ({ fp: v.fp, ops: v.openings.length, bk: (v.balconies || []).length })) }); } touch(); }
  renderAll();
}
// Projekt nastao na drugom jeziku: tekstovi koje je program sam upisao (primjer, stavke izvedbe, katalog, faze) prelaze na jezik
// sučelja; ono što je upisao korisnik nema u rječniku pa ostaje kakvo je. Ugovor koji nije ručno uređen složi se ponovno.
async function relang(p) {
  const from = p.lang || 'hr'; if (from === LANG) return false;
  const toHr = await reverseOf(from), f = (x) => (typeof x === 'string' && x ? tx(toHr(x)) : x);
  for (const it of p.items || []) { it.desc = f(it.desc); it.basis = f(it.basis); it.unit = f(it.unit); }
  (p.phases || []).forEach((ph) => { ph.n = f(ph.n); }); p.name = f(p.name); if (p.meta) p.meta.gradjevina = f(p.meta.gradjevina);
  (p.docs || []).forEach((d) => { d.name = f(d.name); });
  if (p.contract && !p.contract.edited) p.contract = null;
  p.lang = LANG;
  return true;
}
// broj etaža za prikaz: na hrvatskom P, P+1, P+2…; u drugom jeziku „3 storeys” (P+2 tamo nitko ne čita)
const etz = (n) => (LANG === 'hr' ? MD.etaze(n) : n <= 1 ? tx('1 etaža') : TX`${n} etaže`);
// jezik tekstova koje AI piše za korisnika (nazivi dijelova i pročelja, napomene, opisi); same upute AI-ju ostaju na hrvatskom
const AI_JEZIK = LANG === 'hr' ? 'Sve napomene i nazive piši na hrvatskom jeziku.' : 'Sve tekstove namijenjene korisniku (nazive dijelova zgrade i pročelja, napomene, opise) piši na ENGLESKOM jeziku; brojeve i mjere u metrima.';
// Nazivi koje je AI pročitao s nacrta (dijelovi zgrade, pročelja) nisu u rječniku: kad se projekt otvori na drugom jeziku, AI ih
// jednom prevede u pozadini (bez AI-ja ostaju kakvi jesu i pokušava se pri sljedećem otvaranju). P.aiLang = jezik tih naziva.
const JEZ = { hr: ['hrvatskog', 'hrvatski'], en: ['engleskog', 'engleski'] };
// kratki tekstni poslovi (rečenica u stavke, podaci za ugovor, prijevod naziva) idu bržem i jeftinijem modelu kad ga poslužitelj nudi;
// razgovor s asistentom i čitanje nacrta ostaju na glavnom modelu
const fastTier = () => (WEB && WEB.aiModelFast ? 'fast' : 'default');
let namesBusy = false;
async function relangNames() {
  const p = P; if (!p || namesBusy || aiModelBusy) return;
  const from = p.aiLang || 'hr'; if (from === LANG) return;
  const sp = p.modelSpec; if (!sp && !p.modelBase) { p.aiLang = LANG; return; } // model iz primjera ili dimenzija: nazivi su tekst programa (rječnik)
  const vols = [p.modelType === 'ai' ? p.model : null, p.modelBase].filter(Boolean).flatMap((m) => MD.volsOf(m));
  const names = [...new Set([...(sp?.parts || []).map((q) => q.name), ...(sp?.facades || []).map((f) => f.name), ...vols.flatMap((v) => [v.name, ...(v.labels || [])])]
    .filter((x) => typeof x === 'string' && /\p{L}{2}/u.test(x)))];
  if (!names.length) { p.aiLang = LANG; return; }
  if (!cap.sample) return;
  namesBusy = true; let r = null;
  try { r = await askJson(`Prevedi nazive dijelova zgrade i pročelja s nacrta s ${JEZ[from]?.[0] || from} na ${JEZ[LANG]?.[1] || LANG} jezik. Zadrži veličinu slova (naziv pisan velikim slovima ostaje velikim slovima), oznake i brojeve. Ako je naziv već na ${JEZ[LANG]?.[1] || LANG}m, vrati ga nepromijenjenog. Vrati {"t": [prijevodi istim redom]}.\nNazivi: ${JSON.stringify(names)}`, [], fastTier()); }
  catch (e) { console.warn('prijevod naziva', e); } finally { namesBusy = false; }
  if (P !== p) return; // u međuvremenu je otvoren drugi projekt
  const out = Array.isArray(r?.t) && r.t.length === names.length ? r.t : null; if (!out) return;
  const M = new Map(names.map((n, i) => [n, typeof out[i] === 'string' && out[i].trim() ? out[i].trim().slice(0, 80) : n])), f = (x) => (typeof x === 'string' ? M.get(x) ?? x : x);
  (sp?.parts || []).forEach((q) => { q.name = f(q.name); }); (sp?.facades || []).forEach((fc) => { fc.name = f(fc.name); });
  vols.forEach((v) => { if (v.name) v.name = f(v.name); if (v.labels) v.labels = v.labels.map(f); });
  p.aiLang = LANG; touch(false); if (view === '3d') { renderSide3d(); if (V) v3dBuild(); }
}
// Opisi stavki koje program sam slaže nose mjere („dubine 2 m”, „d=30 cm”): pri promjeni jedinica slažu se iznova (applySlots),
// a ostali opisi programa (primjer, katalog) prelaze u američke jedinice; natrag u metričke se tekst korisnika i kataloga ne dira.
function reunit(p) { const from = p.units || 'si', to = US ? 'us' : 'si'; if (from === to) return false; if (to === 'us') for (const it of p.items || []) if (!it.slot) it.desc = uText(it.desc); p.units = to; return true; }
// aktivni dokument projekta: P.pdf i P.pageScale uvijek pokazuju na njega
function linkDoc(p) {
  p.docs ||= [];
  const d = p.docs.find((x) => x.id === p.docId) || p.docs[0] || null;
  p.docId = d?.id || null; p.pdf = d; p.pageScale = d ? (d.pageScale ||= {}) : {};
  return p;
}
const hasDemo = () => (P.docs || []).some((d) => d.demo);
const inPage = (m, pg) => m.page === pg && m.doc === P.docId;
function migrate(p) {
  p.phases ||= PHASES.map((x) => ({ ...x })); p.items ||= []; p.meas ||= []; p.pageScale ||= {}; p.chat ||= []; p.meta ||= {};
  if (!p.build) {
    // projekt iz starije verzije: poveži postojeće stavke s izvedbom i dopiši okvirne cijene gdje cijene nema
    p.build = { ...MD.DEFAULT_BUILD };
    if (p.pdf?.demo) {
      p.model ||= MD.demoModel(); p.buildLinked = true;
      const gen = MD.buildItems(p.model, p.build, iskopArg(p));
      const TAGS = [[/iskop.*(temelj|III\. kat)/i, 'iskop', 'iskop'], [/odvoz viška/i, 'iskop', 'odvoz'], [/trakastih temelja/i, 'temelji', 'temelj'], [/betoniranje AB podne ploče/i, 'temelji', 'podna'], [/zidanje vanjskih/i, 'zid', 'zid'], [/serklaž/i, 'zid', 'serklazi'], [/krovne konstrukcije/i, 'krovK', 'krovK'], [/OSB/, 'krovK', 'osb'], [/pokrivanje krova/i, 'pokrov', 'pokrov'], [/horizontalni oluk/i, 'oluk', 'oluk'], [/odvodna cijev/i, 'oluk', 'cijev'], [/kontaktna fasada/i, 'fasada', 'fasada']];
      for (const [re, slot, key] of TAGS) { const it = p.items.find((i) => !i.slot && re.test(i.desc)), g = gen.find((x) => x.slot === slot && x.key === key); if (it && g) { it.slot = slot; it.key = key; it.opt = g.opt; if (it.price == null) { it.price = g.price; it.priceSrc = 'kat'; } } }
      const arm = p.items.find((i) => !i.slot && /armatura B500/i.test(i.desc)); if (arm) { arm.slot = 'arm'; arm.key = 'armatura'; if (arm.price == null) { arm.price = MD.PRICE.armatura; arm.priceSrc = 'kat'; } }
      const win = p.items.findIndex((i) => !i.slot && i.group === 'g10' && /prozor/i.test(i.desc) && !(i.qty > 0));
      if (win >= 0) p.items.splice(win, 1, ...gen.filter((x) => x.slot === 'stolarija').map(slotToItem));
    }
    p.chat.push({ role: 'assistant', content: 'Novo u v0.5: u kartici 3D prikaz → Izvedba i cijene biraš vrstu tla, temelje, konstrukciju (opeka sa serklažima ili armirani beton), oblik krova, pokrov, fasadu i stolariju. 3D model i stavke troškovnika odmah se usklade, s okvirnim tržišnim cijenama koje čekaju tvoju potvrdu. Ispod je informativna provjera statike.' });
  }
  if ((p.mig || 0) < 6) {
    // v0.6: vrsta objekta i dimenzije; stropne ploče postaju stavka izvedbe (prate tlocrt i broj etaža)
    p.mig = 6;
    p.modelType ||= p.model?.src === 'auto' || !p.pdf?.demo ? 'kuca' : 'nacrt';
    if (p.buildLinked && !p.items.some((i) => i.slot === 'ploce')) p.items.filter((i) => !i.slot && /stropn\S* ploč/i.test(i.desc)).forEach((it, k) => { it.slot = 'ploce'; it.key = k ? 'stropna' + k : 'stropna'; it.opt = 'ab20'; });
  }
  if ((p.mig || 0) < 7) {
    // v0.7: više dokumenata po projektu (ništa se ne gubi zamjenom nacrta); 3D model se više ne izmišlja
    p.mig = 7;
    if (!p.docs) {
      p.docs = p.pdf ? [{ id: uid(), ...p.pdf, pageScale: p.pageScale || {} }] : []; p.docId = p.docs[0]?.id || null;
      p.meas.forEach((m) => { m.doc ||= p.docId; });
      if (p.model?.src === 'nacrt' && !p.docs.some((d) => d.demo)) { p.docs.unshift({ id: 'demo', name: DEMO_NAME, url: DEMO_PDF_URL, demo: true, pageScale: {} }); p.docId = 'demo'; p.chat.push({ role: 'assistant', content: 'Vratio sam izvorni primjer nacrta u ovaj projekt. Svi učitani dokumenti sada su na popisu iznad stranica (kartica Nacrt): klikni naziv za prikaz, × za uklanjanje. Novi PDF se dodaje, više ništa ne zamjenjuje.' }); }
    }
    // okvirnu kuću koju je program prije sam stvorio (bez nacrta i bez tvojih dimenzija) uklanjam: nije bila iz nacrta
    if (p.model?.src === 'auto' && !p.modelDims && !p.buildLinked && p.docs.some((d) => !d.demo)) { p.model = null; p.modelType = null; p.chat.push({ role: 'assistant', content: 'Ispravak: 3D prikaz je za ovaj projekt pokazivao okvirnu kuću koja nije bila iz tvojih nacrta. Uklonio sam je. U kartici 3D prikaz sada možeš pokrenuti „AI: složi 3D model iz nacrta” (čita tlocrt, presjek i pročelja) ili zadati vrstu objekta i dimenzije.' }); }
  }
  if ((p.mig || 0) < 10) {
    // v0.10: pročelja AI modela se usklađuju (nacrtana širina pročelja, otvori moraju pasti na zidove), izlozi su u punoj širini
    p.mig = 10;
    if (p.modelType === 'ai' && p.modelSpec && p.modelSpec.res !== 3 && !p.specManual) {
      try {
        const r = MD.resolveSpec(p.modelSpec), nm = MD.modelFromAi(r.spec); if (p.model?.colors) nm.colors = p.model.colors;
        p.modelSpec = r.spec; p.model = nm; p.relink = true;
        if (r.changed) p.chat.push({ role: 'assistant', content: `Ispravak 3D modela iz nacrta: ${r.notes.join('; ')}. Provjeri u 3D prikazu. Strane pročelja i uvlake možeš sam promijeniti u 3D prikaz → Izvedba i cijene → Objekt i dimenzije.` });
      } catch (e) { console.warn(e); }
    }
  }
  p.docs.forEach((d) => { if (d.demo) d.url = DEMO_PDF_URL; });
  linkDoc(p);
  p.build = MD.normBuild(p.build);
  if (p.model) MD.applyBuild(p.model, p.build);
}
const needsOk = (it) => it.status === 'ai' || it.priceSrc === 'ai' || it.priceSrc === 'kat';

/* ---------- PDF ---------- */
let pdfDoc = null, curPage = 1, zoom = 1, pageInfo = {}, renderTask = null, pageView = null;
async function loadPdfForProject() {
  pdfDoc = null; pageInfo = {}; curPage = 1;
  if (P.pdf && P.pdf.url && !P.pdf.url.startsWith('__')) {
    // bajtovi nacrta se preuzimaju jednom i ostaju u memoriji do kraja rada (prebacivanje među nacrtima je trenutno)
    try { const buf = await pdfBytesOf(P.pdf); pdfDoc = await pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise; }
    catch (e) { console.warn(e); if (!P.pdf.demo) toast('Nacrt se ne može otvoriti. Učitaj PDF ponovno.'); }
  } else if (P.pdf && P.pdf.session && sessionPdf[P.pdf.id]) {
    pdfDoc = await pdfjsLib.getDocument({ data: sessionPdf[P.pdf.id].slice(0), isEvalSupported: false }).promise;
  }
  if (pdfDoc) { await analyzeAllPages(); zoom = 0; }
}
const sessionPdf = {};
const pdfBytes = {}; // id dokumenta → ArrayBuffer (samo za vrijeme rada)
async function pdfBytesOf(d) {
  if (pdfBytes[d.id]) return pdfBytes[d.id];
  setSave('Učitavam nacrt…');
  let buf;
  if (WEB && d.parts && d.assetId) buf = await webFileGet(d.assetId, d.parts, d.size, (p) => setSave(`Učitavam nacrt… ${Math.round(p * 100)} %`));
  else { const r = await fetch(d.url); if (!r.ok) throw new Error('nacrt ' + r.status); buf = await r.arrayBuffer(); }
  setSave(cap.db ? 'Spremljeno u oblak' : 'Spremljeno u ovom pregledniku');
  return (pdfBytes[d.id] = buf);
}
// web: nacrt je na poslužitelju u dijelovima (base64 tekst); dijelovi se šalju i preuzimaju usporedno
const WEB_CH = 720000;
async function pool(n, jobs) { let i = 0; const run = async () => { while (i < jobs.length) { const k = i++; await jobs[k](); } }; await Promise.all(Array.from({ length: Math.min(n, jobs.length) }, run)); }
async function webFileGet(id, parts, size, onProg) {
  const out = new Uint8Array(size); let done = 0;
  await pool(6, Array.from({ length: parts }, (_, k) => async () => {
    const r = await fetch(`/api/files/${id}/part/${k}`); if (!r.ok) throw new Error('nacrt ' + r.status);
    const t = atob(await r.text()), off = k * WEB_CH; for (let j = 0; j < t.length; j++) out[off + j] = t.charCodeAt(j);
    if (onProg) onProg(++done / parts);
  }));
  return out.buffer;
}
async function webFilePut(blob, onProg) {
  const buf = await blob.arrayBuffer(), id = 'f_' + [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join(''), parts = Math.max(1, Math.ceil(buf.byteLength / WEB_CH)); let done = 0;
  const b64 = (ab) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(new Blob([ab])); });
  await pool(4, Array.from({ length: parts }, (_, k) => async () => {
    const body = await b64(buf.slice(k * WEB_CH, (k + 1) * WEB_CH));
    const r = await fetch(`/api/files/${id}/part/${k}?parts=${parts}&size=${buf.byteLength}`, { method: 'PUT', headers: { 'content-type': 'text/plain' }, body });
    if (!r.ok) { let o = {}; try { o = await r.json(); } catch {} throw new Error(o.error || 'Spremanje nacrta nije uspjelo.'); }
    if (onProg) onProg(++done / parts);
  }));
  return { id, url: '/api/files/' + id, parts, size: buf.byteLength };
}
// Prva stranica se analizira odmah (da se nacrt prikaže bez čekanja), ostale u pozadini; tko treba sve stranice čeka pagesReady.
let pagesReady = Promise.resolve();
async function analyzeAllPages() {
  const doc = pdfDoc; await analyzePage(doc, 1);
  pagesReady = (async () => {
    for (let i = 2; i <= doc.numPages; i++) { if (pdfDoc !== doc) return; await analyzePage(doc, i); if (i % 2 === 0) await new Promise((r) => setTimeout(r, 0)); }
    if (pdfDoc === doc && doc.numPages > 1 && view === 'nacrt') { try { renderThumbs(); } catch (e) { console.warn(e); } }
  })();
}
async function analyzePage(pdfDoc, i) {
  {
    const page = await pdfDoc.getPage(i);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const items = tc.items.filter((t) => t.str && t.str.trim());
    // tekst u redoslijedu čitanja (odozgo prema dolje, slijeva nadesno)
    const sorted = items.slice().sort((a, b) => (Math.round((b.transform[5] - a.transform[5]) / 4)) || (a.transform[4] - b.transform[4]));
    const text = sorted.map((t) => t.str).join(' ');
    // naziv nacrta: najveći tekst u donjih 25 % stranice koji nije broj
    let title = '';
    let best = 0;
    for (const t of items) {
      const y = vp.height - t.transform[5];
      const h = Math.hypot(t.transform[2], t.transform[3]);
      if (y > vp.height * 0.75 && h > best && /[A-ZČĆŠĐŽ]{3,}/.test(t.str) && !/SAGRADA|GRAĐEVINA|INVESTITOR|LOKACIJA|NAMJENA|RAZINA|PROJEKT/i.test(t.str)) { best = h; title = t.str.trim(); }
    }
    // mjerilo: oznaka „1:N” najbliža riječi „mjerilo”, inače bilo koja samostalna oznaka 1:N
    let ratio = null;
    const scaleItems = items.filter((t) => /^\s*(M\s*)?1\s*:\s*\d{2,4}\s*$/.test(t.str));
    const lbl = items.find((t) => /mjerilo|scale|ma(ß|ss)stab/i.test(t.str));
    const inLbl = lbl && lbl.str.match(/1\s*:\s*(\d{2,4})/);
    if (inLbl) ratio = Number(inLbl[1]);
    else if (scaleItems.length) {
      const near = lbl ? scaleItems.slice().sort((a, b) => Math.hypot(a.transform[4] - lbl.transform[4], a.transform[5] - lbl.transform[5]) - Math.hypot(b.transform[4] - lbl.transform[4], b.transform[5] - lbl.transform[5]))[0] : scaleItems[0];
      ratio = Number(near.str.match(/:\s*(\d+)/)[1]);
    }
    pageInfo[i] = { w: vp.width, h: vp.height, text, title: title || ('Stranica ' + i), ratio };
    if (ratio && !P.pageScale[i]) P.pageScale[i] = { mPerPt: (0.0254 / 72) * ratio, src: 'Iz nacrta 1:' + ratio };
  }
}
function scaleOf(page) { return P.pageScale[page]?.mPerPt || null; }

// Platno nacrta se crta točno u fizičkim pikselima zaslona (bez razvlačenja), izvan ekrana, pa se zamijeni odjednom (bez treperenja).
let renderSeq = 0;
function pdfSizes(base) {
  const dpr = window.devicePixelRatio || 1, cssW = Math.round(base.width * zoom), cssH = Math.round(base.height * zoom);
  let k = dpr; const MAXPX = 24e6; if (cssW * cssH * k * k > MAXPX) k = Math.sqrt(MAXPX / (cssW * cssH));
  return { cssW, cssH, pxW: Math.round(cssW * k), pxH: Math.round(cssH * k) };
}
async function renderPdfPage() {
  const paper = $('#paper');
  if (!pdfDoc) { paper.hidden = true; $('#emptyStage').hidden = false; drawOverlay(); return; }
  $('#emptyStage').hidden = true; paper.hidden = false;
  const seq = ++renderSeq, pageNo = curPage;
  const page = await pdfDoc.getPage(pageNo);
  if (seq !== renderSeq) return;
  const base = page.getViewport({ scale: 1 });
  if (!zoom) { const st = $('#stage'); zoom = Math.max(0.3, Math.min(4, (st.clientWidth - 48) / base.width)); }
  const { cssW, cssH, pxW, pxH } = pdfSizes(base);
  const cv = $('#pdfCanvas'), firstPaint = cv.dataset.page !== String(pageNo) + '|' + (P.pdf?.url || P.pdf?.name || '');
  cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px';
  pageView = base;
  $('#zoomLbl').textContent = Math.round(zoom * 100) + '%';
  drawOverlay();
  if (renderTask) { try { renderTask.cancel(); } catch {} }
  const off = document.createElement('canvas'); off.width = pxW; off.height = pxH;
  const octx = off.getContext('2d', { alpha: false }); octx.fillStyle = '#fff'; octx.fillRect(0, 0, pxW, pxH);
  if (firstPaint) { cv.width = pxW; cv.height = pxH; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, pxW, pxH); }
  const task = renderTask = page.render({ canvasContext: octx, viewport: page.getViewport({ scale: pxW / base.width }) });
  try { await task.promise; } catch (e) { if (e?.name !== 'RenderingCancelledException') console.warn(e); return; }
  if (seq !== renderSeq) return;
  cv.width = pxW; cv.height = pxH; cv.getContext('2d').drawImage(off, 0, 0);
  cv.dataset.page = String(pageNo) + '|' + (P.pdf?.url || P.pdf?.name || '');
}
async function pageImageBlob(pageNo, maxW = 1600) {
  const page = await pdfDoc.getPage(pageNo);
  const base = page.getViewport({ scale: 1 });
  const s = Math.min(3, maxW / base.width);
  const vp = page.getViewport({ scale: s });
  const c = document.createElement('canvas'); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return await new Promise((res) => c.toBlob(res, 'image/png'));
}
let thumbsKey = '';
// Sličice se crtaju tek kad su vidljive i jedna po jedna: dokument od 40+ velikih listova inače zaledi preglednik.
const thumbQ = []; let thumbBusy = false;
async function pumpThumbs() {
  if (thumbBusy) return; thumbBusy = true;
  while (thumbQ.length) { const job = thumbQ.shift(); try { await job(); } catch (e) { console.warn(e); } await new Promise((r) => setTimeout(r, 0)); }
  thumbBusy = false;
}
const thumbIO = new IntersectionObserver((ents) => ents.forEach((en) => {
  const b = en.target; if (!en.isIntersecting || b.dataset.drawn) return;
  b.dataset.drawn = '1'; const doc = pdfDoc, i = +b.dataset.page;
  thumbQ.push(async () => {
    if (doc !== pdfDoc || !b.isConnected) return;
    const page = await doc.getPage(i), base = page.getViewport({ scale: 1 }), tw = Math.round(160 * Math.min(window.devicePixelRatio || 1, 2)), vp = page.getViewport({ scale: tw / base.width });
    const c = $('canvas', b); c.width = tw; c.height = Math.round(vp.height); await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
  });
  pumpThumbs();
}), { root: null, rootMargin: '400px' });
async function renderThumbs() {
  const box = $('#pages');
  const key = (P.pdf?.url || P.pdf?.name || '') + '|' + (pdfDoc?.numPages || 0) + '|' + P.id + '|' + P.docs.map((d) => d.id).join(',') + '|' + P.docId;
  if (key === thumbsKey && pdfDoc) {
    $$('.pg[data-page]', box).forEach((b, k) => { const i = k + 1; b.setAttribute('aria-current', String(i === curPage)); const cnt = P.meas.filter((m) => inPage(m, i)).length; $('span', b).textContent = (pageInfo[i]?.ratio ? '1:' + pageInfo[i].ratio : 'mjerilo ?') + (cnt ? ' · ' + cnt + ' izmjera' : ''); });
    return;
  }
  thumbsKey = pdfDoc ? key : '';
  thumbIO.disconnect(); thumbQ.length = 0;
  box.innerHTML = '';
  const up = document.createElement('button');
  up.className = 'upload'; up.textContent = P.docs.length ? 'Dodaj nacrt ili dokument (PDF)' : 'Učitaj nacrt (PDF)';
  up.onclick = () => $('#pdfFile').click();
  box.append(up);
  if (P.docs.length) {
    const dl = document.createElement('div'); dl.className = 'doclist';
    dl.innerHTML = `<div class="note">Dokumenti projekta (${P.docs.length})</div>` + P.docs.map((d) => `<div class="drow" aria-current="${d.id === P.docId}"><button class="dn" data-doc="${d.id}" title="${esc(d.name)}">${esc(d.name)}${d.session ? ' · samo ova sesija' : ''}</button><button class="icon-btn" data-deldoc="${d.id}" title="Ukloni dokument iz projekta" aria-label="Ukloni dokument ${esc(d.name)}">×</button></div>`).join('');
    box.append(dl);
    $$('[data-doc]', dl).forEach((b) => b.onclick = () => switchDoc(b.dataset.doc));
    $$('[data-deldoc]', dl).forEach((b) => b.onclick = () => removeDoc(b.dataset.deldoc));
  }
  if (!pdfDoc) return;
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const b = document.createElement('button');
    b.className = 'pg'; b.dataset.page = i; b.setAttribute('aria-current', String(i === curPage));
    const cnt = P.meas.filter((m) => inPage(m, i)).length;
    b.innerHTML = `<canvas width="140" height="190"></canvas><b>${i}. ${esc(pageInfo[i]?.title || '')}</b><span>${pageInfo[i]?.ratio ? '1:' + pageInfo[i].ratio : 'mjerilo ?'}${cnt ? ' · ' + cnt + ' izmjera' : ''}</span>`;
    b.onclick = () => { curPage = i; cancelDraw(); renderNacrt(); };
    box.append(b);
    thumbIO.observe(b);
  }
  const v3 = document.createElement('button'); v3.className = 'pg v3d-card';
  v3.innerHTML = '<b>3D vizualizacija objekta</b><span>Pogled sa svih strana, faze gradnje i slike visoke rezolucije</span>';
  v3.onclick = () => showView('3d'); box.append(v3);
}

/* ---------- mjerenje ---------- */
let tool = 'pan', draft = null, hoverPt = null, selMeas = null;
const TOOL_HINT = {
  pan: 'Povuci nacrt mišem. Kotačić + Ctrl za zum.',
  length: 'Klikni točke duž zida ili kote. Dvoklik ili Enter za kraj.',
  area: 'Klikni kutove površine. Dvoklik ili Enter za kraj.',
  count: 'Klikni svaki komad (prozor, vrata…). Enter za kraj.',
  calib: 'Klikni dva kraja poznate kote, zatim upiši njezinu duljinu.',
};
function setTool(t) {
  tool = t; draft = null;
  $$('.vtools [data-tool]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tool === t)));
  $('#stage').classList.toggle('pan', t === 'pan'); $('#stage').classList.toggle('draw', t !== 'pan');
  $('#toolHint').textContent = TOOL_HINT[t];
  if (t !== 'pan' && pdfDoc && !scaleOf(curPage) && t !== 'calib') toast('Ova stranica nema mjerilo. Postavi ga alatom Mjerilo.');
  updateDrawBtns(); drawOverlay();
}
function updateDrawBtns() { const on = !!draft && draft.pts.length > 0; $('#finishBtn').hidden = !on || tool === 'calib'; $('#cancelBtn').hidden = !on; }
function cancelDraw() { draft = null; updateDrawBtns(); drawOverlay(); }
function evtPt(e) { const r = $('#overlay').getBoundingClientRect(); return [(e.clientX - r.left) / r.width * pageView.width, (e.clientY - r.top) / r.height * pageView.height]; }
function measValue(type, pts, page) {
  const k = scaleOf(page) || 0;
  if (type === 'count') return pts.length;
  if (type === 'length' || type === 'calib') { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L * k; }
  if (type === 'area') { let a = 0; for (let i = 0; i < pts.length; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length]; a += x1 * y2 - x2 * y1; } return Math.abs(a / 2) * k * k; }
  return 0;
}
const UNIT_OF = { length: 'm', area: 'm²', count: 'kom' };
function drawOverlay() {
  const svg = $('#overlay');
  if (!pageView) { svg.innerHTML = ''; return; }
  svg.setAttribute('viewBox', `0 0 ${pageView.width} ${pageView.height}`);
  const sw = 1.6 / zoom, fs = 9 / Math.max(zoom, 0.6);
  let h = '';
  for (const m of P.meas.filter((m) => inPage(m, curPage))) {
    const it = P.items.find((i) => i.id === m.itemId);
    const col = m.id === selMeas ? '#e8590c' : '#1d5fd0';
    const pts = m.pts.map((p) => p.join(',')).join(' ');
    if (m.type === 'length') h += `<polyline points="${pts}" fill="none" stroke="${col}" stroke-width="${sw * 1.6}" stroke-linejoin="round" opacity=".9"/>`;
    if (m.type === 'area') h += `<polygon points="${pts}" fill="${col}" fill-opacity=".16" stroke="${col}" stroke-width="${sw}"/>`;
    if (m.type === 'count') h += m.pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${5 / zoom + 2}" fill="${col}" fill-opacity=".25" stroke="${col}" stroke-width="${sw}"/>`).join('');
    const c = m.type === 'area' ? centroid(m.pts) : m.pts[m.pts.length - 1];
    const lbl = fq(r2(m.value)) + ' ' + UNIT_OF[m.type] + (it ? ' · ' + it.desc.slice(0, 26) : '');
    h += `<text x="${c[0] + 4 / zoom}" y="${c[1] - 4 / zoom}" font-size="${fs}" font-family="IBM Plex Sans, sans-serif" fill="${col}" stroke="#fff" stroke-width="${2.4 / zoom}" paint-order="stroke">${esc(lbl)}</text>`;
  }
  if (draft) {
    const pts = draft.pts.concat(hoverPt && draft.type !== 'count' ? [hoverPt] : []);
    const s = pts.map((p) => p.join(',')).join(' ');
    if (draft.type === 'area' && pts.length > 2) h += `<polygon points="${s}" fill="#e8590c" fill-opacity=".14" stroke="#e8590c" stroke-width="${sw}" stroke-dasharray="${4 / zoom}"/>`;
    else if (draft.type !== 'count') h += `<polyline points="${s}" fill="none" stroke="#e8590c" stroke-width="${sw * 1.4}" stroke-dasharray="${4 / zoom}"/>`;
    h += draft.pts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="${3 / zoom + 1}" fill="#e8590c"/>`).join('');
    if (draft.type !== 'calib' && scaleOf(curPage)) {
      const v = measValue(draft.type, pts, curPage); const last = pts[pts.length - 1];
      if (last) h += `<text x="${last[0] + 6 / zoom}" y="${last[1] + 14 / zoom}" font-size="${fs * 1.15}" font-weight="600" fill="#e8590c" stroke="#fff" stroke-width="${2.4 / zoom}" paint-order="stroke">${fq(r2(v))} ${UNIT_OF[draft.type]}</text>`;
    }
  }
  svg.innerHTML = h;
}
function centroid(pts) { let x = 0, y = 0; pts.forEach((p) => { x += p[0]; y += p[1]; }); return [x / pts.length, y / pts.length]; }
function finishDraw() {
  if (!draft) return;
  const { type, pts } = draft;
  if ((type === 'length' && pts.length < 2) || (type === 'area' && pts.length < 3) || (type === 'count' && pts.length < 1)) return toast('Premalo točaka.');
  if (!scaleOf(curPage)) { toast('Prvo postavi mjerilo stranice.'); return; }
  const value = measValue(type, pts, curPage);
  draft = null; updateDrawBtns(); drawOverlay();
  assignMeasModal({ id: uid(), doc: P.docId, page: curPage, type, pts, value, factor: 1, itemId: null });
}
function setupStage() {
  const stage = $('#stage'), svg = $('#overlay');
  let panning = null;
  stage.addEventListener('pointerdown', (e) => {
    if (tool !== 'pan' || !pdfDoc) return;
    panning = { x: e.clientX, y: e.clientY, sl: stage.scrollLeft, st: stage.scrollTop }; stage.setPointerCapture(e.pointerId); stage.style.cursor = 'grabbing';
  });
  stage.addEventListener('pointermove', (e) => { if (panning) { stage.scrollLeft = panning.sl - (e.clientX - panning.x); stage.scrollTop = panning.st - (e.clientY - panning.y); } });
  const endPan = () => { panning = null; stage.style.cursor = ''; };
  stage.addEventListener('pointerup', endPan); stage.addEventListener('pointercancel', endPan);
  svg.addEventListener('click', (e) => {
    if (tool === 'pan' || !pageView) return;
    const p = evtPt(e);
    if (!draft) draft = { type: tool, pts: [] };
    if (e.detail > 1 && (tool === 'length' || tool === 'area')) return; // dvoklik obrađuje dblclick
    draft.pts.push(p);
    if (tool === 'calib' && draft.pts.length === 2) { const pts = draft.pts; draft = null; drawOverlay(); calibModal(pts); return; }
    updateDrawBtns(); drawOverlay();
  });
  svg.addEventListener('dblclick', (e) => { if (tool === 'length' || tool === 'area') { e.preventDefault(); finishDraw(); } });
  svg.addEventListener('pointermove', (e) => { if (draft && pageView) { hoverPt = evtPt(e); drawOverlay(); } });
  stage.addEventListener('wheel', (e) => { if (!e.ctrlKey || !pdfDoc) return; e.preventDefault(); setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15)); }, { passive: false });
  document.addEventListener('keydown', (e) => {
    if (view !== 'nacrt' || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || $('#modalBg').classList.contains('open')) return;
    if (e.key === 'Enter' && draft) { e.preventDefault(); finishDraw(); }
    if (e.key === 'Escape') cancelDraw();
    if (e.key === 'Backspace' && draft?.pts.length) { draft.pts.pop(); drawOverlay(); updateDrawBtns(); }
  });
  $$('.vtools [data-tool]').forEach((b) => b.onclick = () => setTool(b.dataset.tool));
  $('#zoomIn').onclick = () => setZoom(zoom * 1.25);
  $('#zoomOut').onclick = () => setZoom(zoom / 1.25);
  $('#zoomFit').onclick = () => { zoom = 0; renderPdfPage(); };
  $('#finishBtn').onclick = finishDraw; $('#cancelBtn').onclick = cancelDraw;
}
let zoomTimer = null;
function setZoom(z) {
  zoom = Math.max(0.25, Math.min(6, z));
  if (pageView) { const { cssW, cssH } = pdfSizes(pageView), cv = $('#pdfCanvas'); cv.style.width = cssW + 'px'; cv.style.height = cssH + 'px'; $('#zoomLbl').textContent = Math.round(zoom * 100) + '%'; drawOverlay(); }
  clearTimeout(zoomTimer); zoomTimer = setTimeout(renderPdfPage, 130);
}

function recalcItem(it) {
  if (it.qtyMode !== 'meas') return;
  const ms = P.meas.filter((m) => m.itemId === it.id);
  it.qty = r2(ms.reduce((s, m) => s + m.value * (m.factor || 1), 0));
}

/* ---------- modal ---------- */
function openModal(html, onReady) {
  $('#modal').innerHTML = html; $('#modalBg').classList.add('open');
  const first = $('#modal input, #modal select, #modal textarea, #modal button'); if (first) setTimeout(() => first.focus(), 30);
  onReady && onReady($('#modal'));
}
function closeModal() { $('#modalBg').classList.remove('open'); $('#modal').innerHTML = ''; }
function confirmModal(title, text, okText, onOk) {
  openModal(`<h3>${esc(title)}</h3><p>${esc(text)}</p><div class="btns"><button class="btn" id="mNo">Odustani</button><button class="btn primary" id="mOk">${esc(okText)}</button></div>`, (m) => {
    $('#mNo', m).onclick = closeModal; $('#mOk', m).onclick = () => { closeModal(); onOk(); };
  });
}
function calibModal(pts) {
  const lenPt = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
  openModal(`<h3>Postavi mjerilo</h3><p class="note">Upiši stvarnu duljinu linije koju si označio (npr. kotu „875” upiši kao 8,75 m).</p>
  <label for="calLen">Stvarna duljina (m)</label><input id="calLen" inputmode="decimal" placeholder="8,75">
  <div class="btns"><button class="btn" id="mNo">Odustani</button><button class="btn primary" id="mOk">Postavi mjerilo</button></div>`, (m) => {
    $('#mNo', m).onclick = closeModal;
    $('#mOk', m).onclick = () => {
      const L = uLenRd($('#calLen', m).value); if (!L || L <= 0) return toast('Upiši duljinu u metrima.');
      P.pageScale[curPage] = { mPerPt: L / lenPt, src: 'Ručno postavljeno' };
      P.meas.filter((x) => inPage(x, curPage)).forEach((x) => { x.value = measValue(x.type, x.pts, curPage); });
      P.items.forEach(recalcItem);
      closeModal(); touch(); setTool('length'); renderNacrt(); toast('Mjerilo postavljeno.');
    };
  });
}
function itemOptions(selected, unitFilter) {
  return GROUPS.map((g) => {
    const its = P.items.filter((i) => i.group === g.id && (!unitFilter || unitFilter.includes(i.unit)));
    if (!its.length) return '';
    return `<optgroup label="${esc(g.n)}">${its.map((i) => `<option value="${i.id}" ${i.id === selected ? 'selected' : ''}>${esc(i.desc.slice(0, 70))} (${esc(i.unit)})</option>`).join('')}</optgroup>`;
  }).join('');
}
function assignMeasModal(m, existing) {
  const unit = UNIT_OF[m.type];
  const units = m.type === 'length' ? ['m', 'm²', 'm³'] : m.type === 'area' ? ['m²', 'm³'] : ['kom'];
  const guess = { length: 'g04', area: 'g11', count: 'g10' }[m.type];
  openModal(`<h3>${existing ? 'Izmjera' : 'Nova izmjera'}: ${fq(r2(m.value))} ${unit}</h3>
  <label for="mItem">Pridruži stavci troškovnika</label>
  <select id="mItem"><option value="__new">+ Nova stavka…</option>${itemOptions(m.itemId, units)}</select>
  <div id="newItemBox" class="box">
    <label for="nDesc">Opis nove stavke</label><textarea id="nDesc" rows="2" placeholder="npr. Zidanje vanjskih zidova opekarskim blokom d=25 cm"></textarea>
    <div class="row2" style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <label for="nGroup">Vrsta radova<select id="nGroup">${GROUPS.map((g) => `<option value="${g.id}" ${g.id === guess ? 'selected' : ''}>${esc(g.n)}</option>`).join('')}</select></label>
      <label for="nUnit">Jed. mjere<select id="nUnit">${unitOpts(UNITS, unit)}</select></label>
    </div>
  </div>
  <label for="mFactor">Faktor (množi izmjeru)${m.type === 'length' ? ' – npr. visina zida 2,60 da duljina postane m²' : m.type === 'area' ? ' – npr. debljina 0,15 da površina postane m³' : ''}</label>
  <input id="mFactor" inputmode="decimal" value="${fq(m.factor || 1)}">
  <p class="note" id="mRes"></p>
  <div class="btns">${existing ? '<button class="btn" id="mDel">Obriši izmjeru</button>' : ''}<button class="btn" id="mNo">Odustani</button><button class="btn primary" id="mOk">Spremi</button></div>`, (md) => {
    const sel = $('#mItem', md), box = $('#newItemBox', md), fac = $('#mFactor', md), res = $('#mRes', md);
    const upd = () => { box.style.display = sel.value === '__new' ? '' : 'none'; const f = parseNum(fac.value) || 1; res.textContent = `Količina iz ove izmjere: ${fq(r2(m.value * f))}`; };
    sel.onchange = upd; fac.oninput = upd;
    if (m.itemId) sel.value = m.itemId; upd();
    $('#mNo', md).onclick = closeModal;
    if (existing) $('#mDel', md).onclick = () => { const it = P.items.find((i) => i.id === m.itemId); P.meas = P.meas.filter((x) => x.id !== m.id); if (it) { recalcItem(it); } closeModal(); touch(); renderNacrt(); };
    $('#mOk', md).onclick = () => {
      m.factor = parseNum(fac.value) || 1;
      let it;
      if (sel.value === '__new') {
        const d = $('#nDesc', md).value.trim(); if (!d) return toast('Upiši opis stavke.');
        const g = $('#nGroup', md).value;
        it = { id: uid(), group: g, desc: d, unit: $('#nUnit', md).value, qty: 0, price: null, priceSrc: null, phase: groupOf(g).ph, status: 'mjereno', qtyMode: 'meas', basis: tx('Izmjereno na nacrtu.') };
        P.items.push(it);
      } else it = P.items.find((i) => i.id === sel.value);
      const old = P.items.find((i) => i.id === m.itemId);
      m.itemId = it.id;
      if (!existing) P.meas.push(m);
      if (it.qtyMode !== 'meas') { it.qtyMode = 'meas'; it.status = 'mjereno'; it.basis = (it.basis ? it.basis + ' ' : '') + '→ Zamijenjeno izmjerom na nacrtu.'; }
      recalcItem(it); if (old && old !== it) recalcItem(old);
      closeModal(); touch(); renderNacrt(); toast(`Stavka „${it.desc.slice(0, 40)}”: ${fq(it.qty)} ${it.unit}`);
    };
  });
}

/* ---------- NACRT render ---------- */
async function renderNacrt() {
  await renderThumbs();
  const sc = P.pageScale[curPage];
  $('#scaleChip').textContent = sc ? 'Mjerilo: ' + (sc.src || '') : 'Mjerilo: nije postavljeno';
  $('#toolHint').textContent = TOOL_HINT[tool];
  renderMPanel();
  await renderPdfPage();
}
function renderMPanel() {
  const el = $('#mpanel');
  const ms = P.meas.filter((m) => inPage(m, curPage));
  const title = pdfDoc ? (pageInfo[curPage]?.title || '') : 'Nema nacrta';
  el.innerHTML = `
  <div><h3>${esc(title)}</h3><div class="note">Stranica ${pdfDoc ? curPage + ' / ' + pdfDoc.numPages : '–'}</div></div>
  <div class="box">
    <b>AI izmjera ove stranice</b>
    <span class="note">AI čita nacrt (sliku i tekst) i predlaže stavke s količinama. Sve prijedloge potvrđuješ ili ispravljaš ručno.</span>
    <button class="btn ai" id="aiPage" ${pdfDoc ? '' : 'disabled'}>Predloži količine s ove stranice</button>
  </div>
  <div><h3>Izmjere na stranici (${ms.length})</h3></div>
  <div class="mlist">${ms.length ? ms.map((m) => { const it = P.items.find((i) => i.id === m.itemId); return `<div class="mrow ${m.id === selMeas ? 'sel' : ''}" data-m="${m.id}">
      <span>${{ length: 'Duljina', area: 'Površina', count: 'Komadi' }[m.type]}</span><span class="v">${fq(r2(m.value))} ${UNIT_OF[m.type]}${m.factor && m.factor !== 1 ? ' × ' + fq(m.factor) : ''}</span>
      <span class="it">${it ? esc(it.desc.slice(0, 60)) + ' → ' + fq(it.qty) + ' ' + esc(it.unit) : 'Nije pridruženo stavci'}</span></div>`; }).join('') : '<p class="note">Odaberi alat Duljina, Površina ili Komad i klikaj po nacrtu. Svaka izmjera ide u stavku troškovnika.</p>'}</div>`;
  $('#aiPage', el).onclick = () => aiFromPage();
  $$('.mrow', el).forEach((r) => r.onclick = () => { const m = P.meas.find((x) => x.id === r.dataset.m); selMeas = m.id; drawOverlay(); renderMPanel(); assignMeasModal(m, true); });
}

/* ---------- TROŠKOVNIK ---------- */
const filters = { onlyAi: false, q: '' };
/* ---------- vrste programa (v0.20): cijela gradnja ili jedna struka ---------- */
// Nova struka = novi zapis u MODES (skupine radova, utori izvedbe, brze stavke, tekstovi ugovora); ostalo radi samo.
const ROOF_GROUPS = ['g06', 'g07', 'g08'], ROOF_SLOTS = ['krovK', 'pokrov', 'oluk'];
const MODES = {
  gradnja: { n: 'Cijela gradnja', toast: 'Cijela gradnja: sve stavke od iskopa do fasade.' },
  krov: { n: 'Krovopokrivači', groups: ROOF_GROUPS, slots: ROOF_SLOTS, phase: 'krov', g: 'g07', izv: ['krovOblik', 'pokrov'],
    naslov: 'Ponuda za krov', doc: 'PONUDA ZA KROVOPOKRIVAČKE RADOVE', file: 'Ponuda_krov', tko: 'Krovopokrivač', primjer: 'snjegobrani 24 komada po 6 eura',
    toast: 'Krovopokrivači: zbraja se i prikazuje samo krov.', ugovor: 'UGOVOR O IZVOĐENJU KROVOPOKRIVAČKIH RADOVA',
    predmet: 'izvesti krovopokrivačke i s njima povezane tesarske i limarske radove',
    rok: 'Rok se produljuje za dane u kojima se zbog kiše, snijega, jakog vjetra ili niskih temperatura radovi na krovu ne mogu sigurno izvoditi, o čemu Izvođač odmah obavještava Naručitelja.',
    cl5n: 'Materijal, gradilište i otpad', cl5: 'Izvođač dobavlja materijal naveden u ponudi, osigurava skelu i zaštitu od pada s visine, štiti građevinu od prokišnjavanja tijekom radova te odvozi i zbrinjava otpad, osim ako je u ponudi drukčije navedeno. Naručitelj osigurava pristup građevini, priključak struje i prostor za odlaganje materijala.',
    brze: [['Demontaža postojećeg pokrova i letava, spuštanje i odvoz', 'm²', 'A', 'g07'], ['Paropropusna-vodonepropusna folija (kišna brana)', 'm²', 'A', 'g07'], ['Letve i kontraletve', 'm²', 'A', 'g06'], ['Sljemenjaci s trakom za provjetravanje', 'm', '', 'g07'], ['Snjegobrani', 'kom', '', 'g07'], ['Krovni prozor s opšavom, dobava i ugradnja', 'kom', '', 'g07'], ['Opšav dimnjaka', 'kom', '', 'g08'], ['Limeni opšavi (uvale, zidni opšavi, vjetarnice)', 'm', '', 'g08'], ['Skela i zaštita gradilišta', 'paušal', '1', 'g07'], ['Odvoz i zbrinjavanje otpada', 'paušal', '1', 'g07']] },
  zemlja: { n: 'Zemljani radovi', groups: ['g01', 'g02'], slots: ['iskop'], g: 'g02', izv: ['tlo', 'temelji'],
    naslov: 'Ponuda za zemljane radove', doc: 'PONUDA ZA ZEMLJANE RADOVE', file: 'Ponuda_zemljani_radovi', tko: 'Izvođač zemljanih radova (iskopi, odvoz, nasipi, podbetoniranje temelja)', primjer: 'široki iskop 180 kubika po 9 eura',
    toast: 'Zemljani radovi: zbrajaju se i prikazuju samo pripremni i zemljani radovi.', ugovor: 'UGOVOR O IZVOĐENJU ZEMLJANIH RADOVA',
    predmet: 'izvesti zemljane i s njima povezane pripremne radove (iskopi, odvoz, nasipavanje, zatrpavanje)',
    rok: 'Rok se produljuje za dane u kojima se zbog oborina, raskvašenog ili smrznutog tla ili podzemne vode radovi ne mogu sigurno izvoditi, o čemu Izvođač odmah obavještava Naručitelja.',
    cl5n: 'Tlo, instalacije i odvoz', cl5: 'Količine se obračunavaju prema stvarno izvedenom stanju u sraslom tlu, utvrđenom izmjerom ili geodetskim snimkom prije i poslije iskopa. Cijene vrijede za kategoriju tla navedenu u ponudi; ako se naiđe na stijenu, podzemnu vodu, stare temelje ili otpad, Izvođač o tome odmah obavještava Naručitelja i ti se radovi obračunavaju po posebno dogovorenim cijenama. Naručitelj prije početka radova predaje podatke o položaju podzemnih instalacija; Izvođač ne odgovara za oštećenje instalacija koje nisu bile označene. Višak materijala Izvođač odvozi na odlagalište koje ima dozvolu. Podbetoniranje i potkopavanje postojećih temelja izvodi se isključivo u kampadama, prema projektu i uz nadzor ovlaštenog inženjera građevinarstva.',
    brze: [['Strojni iskop humusa d=30 cm s odlaganjem na gradilištu', 'm²', 'F', 'g02', 'Iskop humusa'], ['Široki strojni iskop zemlje III. kategorije s utovarom', 'm³', 'V', 'g02', 'Široki iskop'], ['Strojni iskop zemlje III. kategorije za trakaste temelje', 'm³', '', 'g02', 'Iskop za temelje'], ['Odvoz viška materijala na deponiju', 'm³', 'O', 'g02', 'Odvoz'], ['Planiranje i nabijanje dna iskopa', 'm²', 'D', 'g02', 'Planiranje dna'], ['Nasip i nabijanje šljunka ispod podne ploče d=30 cm', 'm³', '', 'g02', 'Nasip šljunka'], ['Zatrpavanje oko temelja materijalom iz iskopa uz nabijanje', 'm³', '', 'g02', 'Zatrpavanje'], ['Iskop u stijeni pikamerom', 'm³', '', 'g02', 'Iskop u stijeni'], ['Podbetoniranje postojećih temelja u kampadama', 'm³', '', 'g02', 'Podbetoniranje temelja'], ['Drenaža oko temelja: drenažna cijev, geotekstil, šljunak', 'm', 'P', 'g02', 'Drenaža'], ['Rad bagera', 'h', '', 'g02', 'Rad bagera'], ['Prijevoz kamionom kiperom', 'h', '', 'g02', 'Kamion'], ['Rušenje postojećeg objekta s odvozom', 'm³', '', 'g01', 'Rušenje']] },
  konstr: { n: 'Konstrukcija objekata', groups: ['g03', 'g04', 'g15'], slots: ['temelji', 'zid', 'ploce', 'celik', 'arm'], g: 'g03', izv: ['temelji', 'konstrukcija'],
    naslov: 'Ponuda za nosivu konstrukciju', doc: 'PONUDA ZA RADOVE NA NOSIVOJ KONSTRUKCIJI', file: 'Ponuda_konstrukcija', tko: 'Izvođač nosive konstrukcije (temelji, armiranobetonski i zidarski radovi, čelične konstrukcije)', primjer: 'AB stupovi 4 kubika po 260 eura',
    toast: 'Konstrukcija objekata: zbrajaju se i prikazuju temelji, zidovi, stropne ploče, armatura i čelična konstrukcija.', ugovor: 'UGOVOR O IZVOĐENJU RADOVA NA NOSIVOJ KONSTRUKCIJI',
    predmet: 'izvesti temelje i nosivu konstrukciju građevine (armiranobetonske, zidarske i čelične radove)',
    rok: 'Rok se produljuje za dane u kojima se zbog niskih temperatura (betoniranje ispod +5 °C bez posebnih mjera), oborina ili jakog vjetra (montaža čelika i rad na visini) radovi ne mogu izvoditi prema pravilima struke, o čemu Izvođač odmah obavještava Naručitelja.',
    cl5n: 'Projekt konstrukcije, materijal i kontrola kvalitete', cl5: 'Radovi se izvode prema glavnom i izvedbenom projektu konstrukcije, planovima armature i radioničkim nacrtima čelične konstrukcije, koje osigurava Naručitelj. Količine u ponudi izračunate su iz 3D modela i služe za ponudu; obračunavaju se stvarno ugrađene količine prema građevinskoj knjizi. Izvođač dostavlja dokaze kvalitete betona, armature, čelika i vijaka, a za čelične konstrukcije i potvrdu tvorničke kontrole proizvodnje prema HRN EN 1090. Betoniranje ne počinje bez pregleda armature od strane nadzornog inženjera. Skelu, oplatu i podupiranje osigurava Izvođač, osim ako je u ponudi drukčije navedeno.',
    brze: [['Podložni beton C12/15 d=10 cm ispod temelja', 'm²', '', 'g03', 'Podložni beton'], ['Betoniranje AB stupova betonom C30/37 s oplatom', 'm³', '', 'g03', 'AB stupovi'], ['Betoniranje AB greda i nadvoja betonom C25/30 s oplatom', 'm³', '', 'g03', 'AB grede'], ['Betoniranje AB stubišta betonom C25/30 s oplatom', 'm³', '', 'g03', 'Stubište'], ['Armaturne mreže B500A (Q i R), dobava i postava', 'kg', '', 'g03', 'Armaturne mreže'], ['Zidanje pregradnih zidova blok opekom d=10 cm', 'm²', '', 'g04', 'Pregradni zidovi'], ['Čelični stupovi HEA, dobava, izrada i montaža s vijčanim spojevima', 'kg', '', 'g15', 'Čelični stupovi'], ['Čelične grede IPE, dobava, izrada i montaža s vijčanim spojevima', 'kg', '', 'g15', 'Čelične grede'], ['Spregovi od okruglog čelika ili L-profila s čvornim limovima i vijcima', 'kg', '', 'g15', 'Spregovi'], ['Ojačanje postojeće konstrukcije čeličnim profilima s vijčanim spojevima, bušenje i kemijska sidra', 'kg', '', 'g15', 'Ojačanje čelikom'], ['Kemijska sidra M16 u beton, dobava i ugradnja', 'kom', '', 'g15', 'Kemijska sidra'], ['Skela, oplatni sustav i podupiranje (najam)', 'paušal', '1', 'g03', 'Skela i oplata']] },
  stolarija: { n: 'Građevinska stolarija', groups: ['g10'], slots: ['stolarija'], g: 'g10', izv: ['stolarija', 'staklo', 'klizna'],
    naslov: 'Ponuda za stolariju', doc: 'PONUDA ZA GRAĐEVINSKU STOLARIJU', file: 'Ponuda_stolarija', tko: 'Prodavatelj i montažer građevinske stolarije (prozori, vrata, rolete, staklene ograde)', primjer: 'komarnici 8 komada po 45 eura',
    toast: 'Građevinska stolarija: zbrajaju se i prikazuju samo prozori, vrata i ograde.', ugovor: 'UGOVOR O ISPORUCI I UGRADNJI GRAĐEVINSKE STOLARIJE',
    predmet: 'isporučiti i ugraditi građevinsku stolariju',
    rok: 'Rok isporuke teče od uplate predujma i pisane potvrde mjera i izgleda pozicija. Rok se produljuje ako otvori na građevini nisu pripremljeni za ugradnju ili ako vremenske prilike ne dopuštaju siguran rad.',
    cl5n: 'Izmjera, proizvodnja i ugradnja', cl5: 'Izvođač prije narudžbe izvodi izmjeru otvora na građevini; mjere iz nacrta služe samo za ponudu. Nakon potvrde mjera, podjele, boje i smjera otvaranja izmjene pozicija više nisu moguće bez dodatnog troška. Ugradnja obuhvaća postavu, pričvršćenje i brtvljenje; zidarska obrada špaleta, demontaža i odvoz stare stolarije te klupčice uključeni su samo ako su navedeni u ponudi. Naručitelj osigurava pripremljene otvore, pristup i priključak struje.',
    brze: [['Demontaža postojeće stolarije s odvozom', 'kom', '', 'g10', 'Demontaža stare stolarije'], ['Vanjske prozorske klupčice aluminijske', 'm', '', 'g10', 'Vanjske klupčice'], ['Unutarnje prozorske klupčice', 'm', '', 'g10', 'Unutarnje klupčice'], ['Rolete s kutijom, na motorni pogon', 'kom', 'W', 'g10', 'Rolete'], ['Komarnik', 'kom', 'W', 'g10', 'Komarnici'], ['Staklena ograda balkona, lamelirano sigurnosno staklo u profilu', 'm', 'G', 'g10', 'Staklena ograda'], ['Unutarnja vrata s dovratnikom', 'kom', '', 'g10', 'Unutarnja vrata'], ['Garažna sekcijska vrata s motorom', 'kom', '', 'g10', 'Garažna vrata'], ['Zidarska obrada špaleta nakon ugradnje', 'm', '', 'g10', 'Obrada špaleta'], ['Izmjera na građevini i dostava', 'paušal', '1', 'g10', 'Izmjera i dostava']] },
};
function isKrov() { return !!P && P.mode === 'krov'; }
function isTrade() { return !!P && P.mode !== 'gradnja' && !!MODES[P.mode] && !!MODES[P.mode].groups; }
function TM() { return MODES[isTrade() ? P.mode : 'gradnja']; }
// utori izvedbe koje struka prati; stolarija složena po pozicijama više ne koristi zbirne stavke po m²
function tradeSlots() { return !isTrade() || (P.mode === 'stolarija' && P.krov && P.krov.poz) ? [] : TM().slots; }
// utori koje troškovnik prati kad je vezan uz izvedbu; stolarija po pozicijama se ne vraća na zbirne stavke
function linkSlots() { return P.krov && P.krov.poz ? MD.ALL_SLOTS.filter((x) => x !== 'stolarija') : MD.ALL_SLOTS; }
function inMode(it) { if (!isTrade()) return true; const T = TM(); return T.groups.includes(it.group) || T.slots.includes(it.slot) || (!!T.phase && it.phase === T.phase); }
function ITEMS() { return isTrade() ? P.items.filter(inMode) : P.items; } // stavke koje program u odabranoj vrsti prikazuje i zbraja
// koje vrste korisnik smije otvoriti; u prototipu sve, u proizvodu prema licenci tvrtke (prijava)
function allowedModes() { const all = Object.keys(MODES); if (!WEB || WEB.role === 'admin') return all; const al = all.filter((k) => (WEB.modes || []).includes(k)); return al.length ? al : ['gradnja']; }
function lastMode() { try { const al = allowedModes(); let m = null; try { m = localStorage.getItem('gp.mode'); } catch {} return al.includes(m) ? m : al[0]; } catch { return 'gradnja'; } } // poziva se i pri učitavanju modula, prije nego što MODES postoji
function setMode(m) {
  P.mode = allowedModes().includes(m) ? m : allowedModes()[0];
  try { localStorage.setItem('gp.mode', P.mode); } catch {}
  if (P.mode === 'konstr') { const fresh = !P.konstr; P.konstr ||= {}; ensureArm(); if (fresh && P.model && P.items.some((i) => ['temelji', 'zid', 'ploce'].includes(i.slot))) applySlots(['temelji', 'zid', 'ploce', 'celik'], true); }
  if (isTrade() && P.model && tradeSlots().length && !P.items.some((i) => TM().slots.includes(i.slot))) applySlots(tradeSlots(), true);
  if (P.contract && !P.contract.edited) P.contract = null;
  touch(false); renderAll();
  toast(TM().toast);
}
// krovopokrivači: marža (cijene prema naručitelju = vlastite cijene × faktor) i otpad materijala
function kf() { return isTrade() && P.krov && +P.krov.marza > 0 ? 1 + Math.min(300, +P.krov.marza) / 100 : 1; }
function krovOtpad() { const o = P.krov && P.krov.otpad; return o !== undefined && o !== null && o !== '' ? Math.max(0, Math.min(40, +o)) : (P.build.krovOblik === 'hip' ? 15 : 10); }
// duljine sljemena, grebena/uvala i zabata iz geometrije krova (m)
function krovRubovi(m) {
  let ridge = 0, hip = 0, verge = 0;
  try {
    const V = MD.volsOf(m), g = MD.roofGeom(V[V.length - 1]);
    for (const f of g.faces || []) {
      const len3 = ([a, b]) => { const dx = b[0] - a[0], dz = b[1] - a[1]; return Math.hypot(dx, dz, (f.tan || 0) * (dx * f.up[0] + dz * f.up[1])); };
      for (const e of f.inner || []) { const dx = e[1][0] - e[0][0], dz = e[1][1] - e[0][1], L = Math.hypot(dx, dz); if (Math.abs(dx * f.up[0] + dz * f.up[1]) < 0.05 * L) ridge += L / 2; else hip += len3(e) / 2; }
      for (const e of f.verges || []) verge += len3(e);
    }
  } catch (e) { console.warn(e); }
  return { ridge, hip, verge };
}
// okvirni popis materijala za narudžbu; potrošnje su uobičajene vrijednosti, točne daje tehnički list proizvođača
function krovMaterijal() {
  const Q = krovQ(); if (!Q) return null;
  const R = krovRubovi(P.model), o = 1 + krovOtpad() / 100, A = Q.roofA, pk = P.build.pokrov, flat = P.build.krovOblik === 'flat', rows = [];
  const add = (n, base, norm, unit, waste, note, txt) => { const q = base * norm * (waste ? o : 1); if (q > 0.001) rows.push({ n, basis: `${fq(r2(base))} ${note} ${txt || '× ' + fq(norm)}${waste ? ` + ${fq(krovOtpad())} % otpada` : ''}`, q: unit === 'kom' || unit === 'rola' ? Math.ceil(q) : Math.ceil(q * 10) / 10, unit }); };
  if (pk === 'crijep') { add('Glineni utoreni crijep', A, 12, 'kom', 1, 'm²'); add('Sljemenjaci i grebenjaci', R.ridge + R.hip, 2.5, 'kom', 1, 'm'); add('Rubni (zabatni) crijep', R.verge, 3, 'kom', 1, 'm'); add('Traka za provjetravanje sljemena i grebena', R.ridge + R.hip, 1, 'm', 1, 'm'); }
  else if (pk === 'lim') { add('Čelični plastificirani lim u obliku crijepa', A, 1.08, 'm²', 1, 'm²'); add('Vijci s brtvom', A, 7, 'kom', 1, 'm²'); add('Sljemeni i grebeni lim', R.ridge + R.hip, 1.05, 'm', 1, 'm'); add('Vjetarnica (zabatni lim)', R.verge, 1.05, 'm', 1, 'm'); }
  else if (pk === 'sljunak') { add('Hidroizolacijska membrana (TPO/PVC)', A, 1.1, 'm²', 1, 'm²'); add('Geotekstil 300 g/m²', A, 1.1, 'm²', 1, 'm²'); add('Šljunak 16–32 mm, sloj 5 cm', A, 0.05, 'm³', 1, 'm²'); }
  else if (pk === 'zeleni') { add('Hidroizolacijska membrana otporna na korijenje', A, 1.1, 'm²', 1, 'm²'); add('Drenažno-akumulacijski sloj', A, 1.05, 'm²', 1, 'm²'); add('Supstrat za ekstenzivni zeleni krov, sloj 10 cm', A, 0.1, 'm³', 1, 'm²'); }
  else add('Pokrov', A, 1, 'm²', 1, 'm²');
  if (!flat) {
    add('Paropropusna-vodonepropusna folija (role 75 m²)', A, 1.1 / 75, 'rola', 1, 'm²', '× 1,1 (preklopi) : 75');
    add(pk === 'lim' ? 'Letve 30/50 mm (razmak oko 35 cm)' : 'Letve 30/50 mm (razmak letvanja oko 33 cm)', A, pk === 'lim' ? 2.9 : 3.1, 'm', 1, 'm²');
    add('Kontraletve 50/30 mm (razmak rogova oko 80 cm)', A, 1.3, 'm', 1, 'm²');
    add('Horizontalni oluk', Q.eaveL, 1, 'm', 0, 'm'); add('Kuke oluka (svakih 80 cm)', Q.eaveL, 1.25, 'kom', 0, 'm'); add('Vertikalna odvodna cijev', Q.pipeL || 0, 1, 'm', 0, 'm');
  }
  return { rows, R, otpad: krovOtpad() };
}
function totals() {
  let sum = 0, missing = 0;
  const byGroup = {}, byPhase = {};
  const k = kf();
  for (const it of ITEMS()) {
    const v = (it.qty || 0) * (it.price || 0) * k;
    sum += v; byGroup[it.group] = (byGroup[it.group] || 0) + v; byPhase[it.phase] = (byPhase[it.phase] || 0) + v;
    if ((it.qty || 0) > 0 && !(it.price > 0)) missing++;
  }
  return { sum, pdv: sum * PDV, total: sum * (1 + PDV), byGroup, byPhase, missing, ai: ITEMS().filter(needsOk).length };
}
function rbMap() {
  const map = {}; let gi = 0;
  for (const g of GROUPS) { const its = ITEMS().filter((i) => i.group === g.id); if (!its.length) continue; its.forEach((it, k) => { map[it.id] = ROMAN[gi] + '.' + (k + 1); }); gi++; }
  return map;
}
// količina brze stavke iz 3D modela: A ploha krova, F tlocrt, P opseg, W broj prozora i stijena, G staklena ograda (m)
function tq(code, Q) { if (!code) return 0; if (!Q) return +code || 0; return code === 'A' ? Q.roofA : code === 'F' ? Q.A : code === 'P' ? Q.per : code === 'W' ? (Q.winN || 0) + (Q.slideN || 0) : code === 'G' ? Q.railGlass || 0 : 'VOD'.includes(code) ? (() => { const g = iskopQ(); return !g ? 0 : code === 'V' ? g.V : code === 'D' ? g.Ab : g.Vodvoz * rastK(); })() : +code || 0; }
function krovQ() { try { return P.model ? MD.quantities(P.model) : null; } catch { return null; } }
function krovAdd(desc, unit, qty, price, group) { desc = uText(tx(desc)); unit = tx(unit || 'kom');
  if (US && uUnitRd(unit) !== unit) { const mu = uUnitRd(unit), f = uFac(mu); unit = mu; if (qty) qty = r4(qty / f); if (price) price = r4(price * f); } /* stavka izgovorena u američkim jedinicama */
  if (!(price > 0)) { const c = cjenikFor(desc); if (c) price = c.p; } P.items.push({ id: uid(), group: group || TM().g || 'g14', desc: (String(desc).trim().charAt(0).toUpperCase() + String(desc).trim().slice(1)).slice(0, 240), unit: unit || 'kom', qty: qty > 0 ? r2(qty) : 0, price: price > 0 ? r2(price) : null, priceSrc: null, phase: groupOf(group || TM().g || 'g14').ph, status: 'rucno', qtyMode: 'manual', basis: 'Upisano u ponudu.' }); }
// rečenica (upisana ili izgovorena) → stavke; AI ako je dostupan, inače jednostavno čitanje „opis količina jedinica po cijena”
async function krovParse(text) {
  const unitOf = (u) => { u = String(u || '').toLowerCase(); if (US) { if (/cu(bic)?\.? ?y|^cy$|yd³|yard/.test(u)) return 'cu yd'; if (/sq(uare)?\.? ?f|^sf$|ft²/.test(u)) return 'sq ft'; if (/^(ft|lf|feet|foot|linear f)/.test(u)) return 'ft'; } return /m3|m³|kubi|cubic m/.test(u) ? 'm³' : /m2|m²|kvadrat/.test(u) ? 'm²' : /^h$|sat/.test(u) ? 'h' : /^m$|metar|metara|dužn/.test(u) ? 'm' : /pau/.test(u) ? 'paušal' : /sat/.test(u) ? 'sat' : 'kom'; };
  if (cap.sample) {
    try {
      const Q = krovQ(), r = await askJson(`${TM().tko || 'Izvođač radova'} diktira stavke ponude. Iz teksta izdvoji stavke. Vrati {"stavke": [{"opis": puni stručni opis stavke ${LANG === 'hr' ? 'na hrvatskom' : 'na engleskom'}, "kolicina": broj ili null, "jedinica": "m²" | "m" | "kom" | "paušal" | "sat", "cijena": jedinična cijena u eurima ili null}]}.${isKrov() ? ` Ako količina nije rečena, a stavka se odnosi na cijelu krovnu plohu, stavi ${Q ? r2(Q.roofA) : 'null'}.` : ''} Ništa ne izmišljaj.\n\nTekst: ${text}`, [], fastTier());
      const out = (Array.isArray(r.stavke) ? r.stavke : []).filter((q) => q && q.opis).map((q) => ({ desc: q.opis, unit: unitOf(q.jedinica), qty: +q.kolicina || 0, price: +q.cijena || 0 }));
      if (out.length) return out;
    } catch (e) { console.warn(e); }
  }
  return text.split(/[;\n]+|,\s+(?=[a-zčćšžđ])/i).map((t) => t.trim()).filter(Boolean).map((t) => { const m = t.match(/^(.*?)(?:\s+(\d+(?:[.,]\d+)?)\s*(m2|m²|m3|m³|kubi\w*|kvadrat\w*|cubic yards?|cu\.? ?yd|cy|square feet|sq\.? ?ft|sf|feet|ft|lf|cubic meters?|square meters?|meters?|pieces?|pcs|ea|m|kom\w*|pau\w*|sat\w*|h)?)?(?:\s+(?:po|at|x|×|á|@)\s*(\d+(?:[.,]\d+)?))?\s*(?:eura|euros?|eur|€)?\s*$/i) || []; return { desc: (m[1] || t).trim(), unit: unitOf(m[3]), qty: parseNum(m[2]) || 0, price: parseNum(m[4]) || 0 }; }).filter((q) => q.desc.length > 2);
}
let krovMatOpen = false;
// stolarija: pozicije iz otvora 3D modela (ista vrsta i mjera = jedna pozicija)
function stolPoz() {
  if (!P.model) return [];
  const map = new Map(), nm = { win: 'Prozor', slide: 'Klizna stijena', door: 'Ulazna vrata' };
  for (const v of MD.volsOf(P.model)) for (const o of v.openings || []) { const w = Math.round(o.w * 100), h = Math.round(o.h * 100), k = o.t + w + 'x' + h, r = map.get(k) || { t: o.t, w, h, n: 0 }; r.n++; map.set(k, r); }
  return [...map.values()].sort((a, b) => (a.t === b.t ? b.w * b.h - a.w * a.h : a.t === 'win' ? -1 : b.t === 'win' ? 1 : a.t < b.t ? 1 : -1)).map((r, i) => ({ ...r, poz: 'P' + (i + 1), naziv: nm[r.t] || 'Otvor' }));
}
// dodatni blok ponude po struci: pozicije stolarije, izračun odvoza za zemljane radove
function tradeExtra(Q) {
  const none = { html: '', bind() {} };
  if (P.mode === 'stolarija') {
    const poz = stolPoz(); if (!poz.length) return none;
    const mat = MD.optOf('stolarija', P.build.stolarija).n, st = MD.optOf('staklo', P.build.staklo).n.toLowerCase(), used = !!(P.krov && P.krov.poz);
    return { html: `<details class="kp-mat" ${krovMatOpen ? 'open' : ''}><summary>Pozicije stolarije iz nacrta <span>${poz.length} pozicija, ${poz.reduce((a, r) => a + r.n, 0)} komada</span></summary>
      <p class="note">Mjere su zidarski otvori očitani iz nacrta i služe za ponudu. Prije narudžbe obavezna je izmjera na građevini.</p>
      <table class="kp-mt"><thead><tr><th>Poz.</th><th>Vrsta</th><th>Širina × visina</th><th>Komada</th></tr></thead><tbody>${poz.map((r) => `<tr><td>${r.poz}</td><td>${r.naziv}</td><td>${r.w} × ${r.h} cm</td><td class="n"><b>${r.n}</b></td></tr>`).join('')}</tbody></table>
      <div class="kp-act"><button class="btn" id="kpPozCsv" type="button">Preuzmi pozicije (.csv)</button><button class="btn primary" id="kpPoz" type="button">${used ? 'Ponovno složi ponudu po pozicijama' : 'Složi ponudu po pozicijama'}</button></div>
      <p class="note">„Složi ponudu po pozicijama” zamjenjuje zbirne stavke po m² jednom stavkom po poziciji (komadi). Cijene po poziciji upisuješ sam; program ih pamti u cjeniku.</p></details>`,
      bind(W, again) {
        $('.kp-mat', W).ontoggle = (e) => { krovMatOpen = e.target.open; };
        $('#kpPozCsv', W).onclick = () => saveFile(`Pozicije_stolarije_${safeName(P.name)}.csv`, '﻿Pozicija;Vrsta;Širina (cm);Visina (cm);Komada\r\n' + poz.map((r) => `${r.poz};${r.naziv};${r.w};${r.h};${r.n}`).join('\r\n'), 'text/csv');
        $('#kpPoz', W).onclick = () => { pushUndo(); const mine = new Set(poz.map((r) => r.poz)); P.items = P.items.filter((i) => i.slot !== 'stolarija' && !(i.poz && mine.has(i.poz))); (P.krov ||= {}).poz = true;
          poz.forEach((r) => { krovAdd(`${r.naziv} ${mat} ${r.w} × ${r.h} cm${r.t === 'door' ? '' : ', ' + st}, dobava i ugradnja`, 'kom', r.n, 0, 'g10'); const it = P.items[P.items.length - 1]; it.poz = r.poz; it.basis = `Pozicija ${r.poz} iz 3D modela: ${r.n} kom, otvor ${r.w} × ${r.h} cm.`; });
          toast(`Ponuda je složena po pozicijama: ${poz.length}. Upiši cijene.`); again(); };
      } };
  }
  if (P.mode === 'konstr') {
    const K = konD(); if (!K) return none;
    const its = ITEMS(), m3 = (i) => i.unit === 'm³' || i.unit === tx('m³'), rows = its.filter((i) => i.slot && ['temelji', 'zid', 'ploce', 'celik'].includes(i.slot) && i.qty > 0);
    const sum = konSum(), ks = MD.optOf('konstrukcija', P.build.konstrukcija);
    return { html: `<details class="kp-mat" ${krovMatOpen ? 'open' : ''}><summary>Količine konstrukcije iz 3D modela <span>${TX`beton ${uQty(r2(sum.bet), 'm³')} ${uUnit('m³')} · armatura ${fq(Math.round(sum.arm))} kg`}${sum.cel ? ' ' + TX`· čelik ${fq(Math.round(sum.cel))} kg` : ''}</span></summary>
      <p class="note"><b>${esc(ks.n)}</b>; <span>${K.steel ? TX`čelik ${fq(K.kg)} kg/m² etaže, ${K.akz === 'boja' ? 'premaz' : 'vruće cinčanje'}` : TX`zid ${fq(Math.round(K.t * 100))} cm, stropna ploča ${fq(Math.round(K.d * 100))} cm (raspon do ${fq(r2(K.L))} m)`}</span>. <span>Mjere mijenjaš u 3D prikazu: Izvedba i cijene → Konstrukcija: mjere.</span></p>
      <table class="kp-mt"><thead><tr><th>Element</th><th>Količina</th><th>Armatura</th></tr></thead><tbody>${rows.map((i) => `<tr><td>${esc(i.desc)}</td><td class="n"><b>${uQty(i.qty, i.unit)}</b> ${esc(uUnit(i.unit))}</td><td class="n">${m3(i) && i.group === 'g03' ? fq(Math.round(i.qty * (i.arm ?? MD.ARM_KG))) + ' kg' : ''}</td></tr>`).join('')}</tbody></table>
      <div class="kp-act"><button class="btn" id="kpKonCsv" type="button">Preuzmi količine (.csv)</button></div>
      <p class="note">Količine i armatura su okvirne (iz 3D modela i uobičajenih vrijednosti). Konstrukciju dokazuje i ovjerava ovlašteni inženjer građevinarstva; za ugovor vrijede količine iz projekta i građevinske knjige.</p></details>`,
      bind(W) {
        $('.kp-mat', W).ontoggle = (e) => { krovMatOpen = e.target.open; };
        $('#kpKonCsv', W).onclick = () => saveFile(`Kolicine_konstrukcija_${safeName(P.name)}.csv`, '\ufeff' + [tx('Element'), tx('Količina'), tx('Jedinica'), tx('Armatura (kg)')].join(';') + '\r\n' + rows.map((i) => `"${i.desc.replace(/"/g, "'")}";${String(i.qty).replace('.', ',')};${i.unit};${m3(i) && i.group === 'g03' ? Math.round(i.qty * (i.arm ?? MD.ARM_KG)) : ''}`).join('\r\n'), 'text/csv');
      } };
  }
  if (P.mode === 'zemlja') {
    const pit = iskopQ(), V = pit ? pit.Vodvoz : ITEMS().filter((i) => i.unit === 'm³' && /iskop/i.test(i.desc) && !/nasip|zatrpavanj/i.test(i.desc)).reduce((a, i) => a + (i.qty || 0), 0), k = pit ? rastK() : (P.krov && +P.krov.rast) || 1.25, kam = (P.krov && +P.krov.kam) || 10;
    return { html: `<details class="kp-mat" ${krovMatOpen ? 'open' : ''}><summary>Odvoz: koliko tura kamiona <span>${V ? 'broj tura: ' + Math.ceil(V * k / kam) : 'nema stavki iskopa'}</span></summary>
      <p class="note">${pit ? `Iz jame dubine ${fq(pit.d)} m: iskop ${fq(r2(pit.V))} m³${pit.zat && pit.Vzat > 0.005 ? ` − ${fq(r2(pit.Vzat))} m³ za zatrpavanje` : ''} =` : 'Zbroj stavki iskopa u ponudi:'} <b>${fq(r2(V))} m³</b> u sraslom stanju × ${fq(k)} = <b>${fq(r2(V * k))} m³</b> rastresitog materijala, kamionom od ${fq(kam)} m³ broj tura je <b>${Math.ceil(V * k / kam)}</b>.</p>
      <label class="kp-av">Koeficijent rastresitosti <input id="kpRast" inputmode="decimal" value="${fq(k)}"></label> <label class="kp-av">Zapremina kamiona (m³) <input id="kpKam" inputmode="decimal" value="${uQty(kam, 'm³')}"></label>
      <p class="note">Koeficijent ovisi o vrsti tla (zemlja i glina obično 1,2 do 1,3, stijena više). Provjeri ga za svoje tlo. Dio materijala koji ostaje za zatrpavanje ne odvozi se.</p></details>`,
      bind(W, again) {
        $('.kp-mat', W).ontoggle = (e) => { krovMatOpen = e.target.open; };
        $('#kpRast', W).onchange = (e) => { (P.krov ||= {}).rast = Math.max(1, Math.min(2, parseNum(e.target.value) || 1.25)); if (iskopQ()) { applySlots(['iskop']); touch(false); } again(); };
        $('#kpKam', W).onchange = (e) => { (P.krov ||= {}).kam = Math.max(1, Math.min(40, uQtyRd(e.target.value, 'm³') || 10)); again(); };
      } };
  }
  return none;
}
function renderKrovPonuda() {
  const t = totals(), Q = krovQ(), its = ITEMS(), flat = P.build.krovOblik === 'flat', mz = P.krov && +P.krov.marza > 0 ? +P.krov.marza : 0, mat = isKrov() ? krovMaterijal() : null, T = TM(), ex = tradeExtra(Q);
  const noModel = 'Model još nije složen. Učitaj nacrt i u 3D prikazu pokreni „AI: složi 3D model iz nacrta”, ili upiši količine ručno.';
  const info = !Q ? noModel : P.mode === 'zemlja' ? (() => { const g = iskopQ(); return `Iz 3D modela: tlocrt <b>${fq(r2(Q.A))} m²</b>, opseg ${fq(r2(Q.per))} m. ${g ? `Iskop: dubina <b>${fq(g.d)} m</b>, ${MD.pokosTxt(g.n)}, radni prostor ${fq(g.rp)} m, obujam <b>${fq(r2(g.V))} m³</b>.` : 'Dubina iskopa još nije zadana.'} Dubinu, tlo i prateće radove mijenjaš u 3D prikazu.`; })()
    : P.mode === 'konstr' ? (() => { const K = konD(); return `<span>${TX`Iz 3D modela: tlocrt ${fq(r2(Q.A))} m², opseg ${fq(r2(Q.per))} m, stropne ploče ${fq(r2(Q.slabA))} m²`}</span> (${etz(MD.floorsAll(P.model))}). <span>${tx('Konstrukcija')}:</span> <b>${esc(tx(MD.optOf('konstrukcija', P.build.konstrukcija).n))}</b>; <span>${tx('Temelji')}:</span> <b>${esc(tx(MD.optOf('temelji', P.build.temelji).n))}</b>${K && !K.steel ? `; <span>${TX`zid ${fq(Math.round(K.t * 100))} cm, ploča ${fq(Math.round(K.d * 100))} cm`}</span>` : ''}. <span>Vrstu i mjere mijenjaš u 3D prikazu.</span>`; })()
    : P.mode === 'stolarija' ? `Iz 3D modela: prozora <b>${Q.winN}</b> (${fq(r2(Q.winA))} m²), kliznih stijena ${Q.slideN}, ulaznih vrata ${Q.doorN}${Q.railGlass ? `, staklene ograde ${fq(r2(Q.railGlass))} m` : ''}. Materijal: ${esc(MD.optOf('stolarija', P.build.stolarija).n)}, ${esc(MD.optOf('staklo', P.build.staklo).n.toLowerCase())}; mijenjaš ga u 3D prikazu.`
    : `Krov iz 3D modela: ploha <b>${fq(r2(Q.roofA))} m²</b>${flat ? '' : `, nagib ${fq(r2(Q.pitch))}°`}, streha ${fq(r2(Q.eaveL))} m, pokrov: ${esc(MD.optOf('pokrov', P.build.pokrov).n.toLowerCase())}. Oblik i pokrov mijenjaš u 3D prikazu.`;
  $('#trosWrap').innerHTML = `<div class="kp">
    <h2>${T.naslov}</h2><p class="note">${info}</p>
    <div class="kp-quick"><input id="kpSay" placeholder="Reci ili upiši stavku, npr. „${T.primjer}”" aria-label="Nova stavka"><button class="btn" id="kpMic" type="button">Govori</button><button class="btn primary" id="kpAdd" type="button">Dodaj</button></div>
    <div class="kp-chips"><button class="chip chip-kat" id="kpKat" type="button" title="Ctrl+K">Katalog i moj cjenik…</button>${T.brze.map((q, i) => `<button class="chip" data-kq="${i}" type="button">+ ${esc(q[4] || q[0].split(',')[0].split('(')[0].trim())}</button>`).join('')}</div>
    <div class="kp-list">${its.length ? its.map((it) => `<div class="kp-row${needsOk(it) ? ' ai' : ''}" data-id="${it.id}">
      <textarea data-f="desc" rows="2" aria-label="Opis">${esc(it.desc)}</textarea>
      <label>Količina<input data-f="qty" inputmode="decimal" value="${it.qty ? uQty(it.qty, it.unit) : ''}"></label>
      <label>Jed.<input data-f="unit" value="${esc(uUnit(it.unit || ''))}"></label>
      <label>Cijena €<input data-f="price" inputmode="decimal" value="${it.price ? fq(r2(uPrc(it.price, it.unit))) : ''}" placeholder="upiši"></label>
      <div class="kp-amt">${it.price ? eur((it.qty || 0) * it.price) : '–'}${needsOk(it) ? '<small>okvirna cijena, potvrdi</small>' : ''}</div>
      <button class="icon-btn" data-kdel="${it.id}" aria-label="Ukloni stavku" type="button">×</button></div>`).join('') : '<p class="note">Još nema stavki. Dodaj ih gumbima iznad, upiši ili izgovori.</p>'}</div>
    <div class="kp-sum">${mz ? `<div><span>Vlastiti trošak (zbroj stavki)</span><b>${eur(t.sum / kf())}</b></div><div><span>Marža ${fq(mz)} %</span><b>${eur(t.sum - t.sum / kf())}</b></div>` : ''}<div><span>${mz ? 'Cijena za naručitelja bez PDV-a' : 'Ukupno bez PDV-a'}</span><b>${eur(t.sum)}</b></div><div><span>PDV 25 %</span><b>${eur(t.pdv)}</b></div><div class="tot"><span>Ukupno</span><b>${eur(t.total)}</b></div>${t.missing ? `<p class="note">Stavki bez cijene: ${t.missing}. Upiši cijenu u polje „Cijena €”.</p>` : ''}
      <label class="kp-av">Marža (%) <input id="kpMz" inputmode="decimal" value="${mz || ''}" placeholder="0"></label><span class="note kp-mzn">Marža se ne ispisuje: u ponudi i ugovoru naručitelj vidi cijene s uračunatom maržom.</span></div>
    ${mat ? `<details class="kp-mat" ${krovMatOpen ? 'open' : ''}><summary>Popis materijala za narudžbu <span>okvirno, ${mat.rows.length} stavki</span></summary>
      <p class="note">Iz 3D modela: ploha ${fq(r2(Q.roofA))} m², sljeme ${fq(r2(mat.R.ridge))} m, grebeni i uvale ${fq(r2(mat.R.hip))} m, zabati ${fq(r2(mat.R.verge))} m. Potrošnje su uobičajene vrijednosti: prije narudžbe ih provjeri prema tehničkom listu proizvođača.</p>
      <label class="kp-av">Otpad (%) <input id="kpOt" inputmode="decimal" value="${fq(mat.otpad)}"></label><span class="note kp-mzn">Polazno 10 % za jednostavan krov, 15 % za četverostrešni i složeniji.</span>
      <table class="kp-mt"><thead><tr><th>Materijal</th><th>Izračun</th><th>Za narudžbu</th></tr></thead><tbody>${mat.rows.map((r) => `<tr><td>${esc(r.n)}</td><td>${esc(r.basis)}</td><td class="n"><b>${fq(r.q)}</b> ${esc(r.unit)}</td></tr>`).join('')}</tbody></table>
      <div class="kp-act"><button class="btn" id="kpMatCsv" type="button">Preuzmi popis (.csv)</button></div></details>` : ''}${ex.html}
    <div class="kp-act"><button class="btn" id="kpDoc" type="button">Izvezi ponudu (.docx)</button><button class="btn primary" id="kpUg" type="button">Pripremi ugovor</button></div></div>`;
  const W = $('#trosWrap'), again = () => { touch(false); clearTimeout(renderKrovPonuda._t); renderKrovPonuda._t = setTimeout(() => { if (isTrade() && view === 'troskovnik') renderKrovPonuda(); renderCounts(); }, 0); };
  $$('[data-kq]', W).forEach((b) => b.onclick = () => { const q = T.brze[+b.dataset.kq]; pushUndo(); krovAdd(q[0], q[1], tq(q[2], Q), 0, q[3]); again(); });
  $$('.kp-row [data-f]', W).forEach((inp) => inp.onchange = () => { const it = P.items.find((i) => i.id === inp.closest('.kp-row').dataset.id); if (!it) return; pushUndo(); const f = inp.dataset.f;
    if (f === 'desc') it.desc = inp.value.trim(); else if (f === 'unit') it.unit = uUnitRd(inp.value.trim()); else if (f === 'qty') { it.qty = uQtyRd(inp.value, it.unit) || 0; it.qtyMode = 'manual'; } else { it.price = uPrcRd(inp.value, it.unit) || null; it.priceSrc = it.price == null ? null : 'rucno'; cjenikLearn(it); } // 'rucno': cijenu koju je upisao korisnik izmjena dubine ili izvedbe ne smije vratiti na katalošku
    it.status = 'rucno'; tlaSync(it, f); tloSync(it, f); again(); });
  $$('[data-kdel]', W).forEach((b) => b.onclick = () => { pushUndo(); P.items = P.items.filter((i) => i.id !== b.dataset.kdel); again(); });
  const say = $('#kpSay', W), add = async () => { const txt = say.value.trim(); if (!txt) return; if (dictOn) cap.dict.stop().catch(() => {}); $('#kpAdd', W).disabled = true; const list = await krovParse(txt); if (list.length) { pushUndo(); list.forEach((q) => krovAdd(q.desc, q.unit, q.qty, q.price)); toast(`Dodano stavki: ${list.length}. Provjeri količine i cijene.`); again(); } else { $('#kpAdd', W).disabled = false; toast('Nisam prepoznao stavku. Upiši opis, količinu i cijenu.'); } };
  $('#kpAdd', W).onclick = add; say.onkeydown = (e) => { if (e.key === 'Enter') add(); };
  $('#kpMic', W).onclick = () => dictToggle(say, $('#kpMic', W));
  $('#kpDoc', W).onclick = () => exportDoc();
  $('#kpKat', W).onclick = () => searchModal(); ex.bind(W, again);
  $('#kpMz', W).onchange = (e) => { pushUndo(); (P.krov ||= {}).marza = Math.max(0, Math.min(300, parseNum(e.target.value) || 0)); if (P.contract && !P.contract.edited) P.contract = null; again(); };
  const md = mat ? $('.kp-mat', W) : null; if (md) { md.ontoggle = () => { krovMatOpen = md.open; };
    $('#kpOt', W).onchange = (e) => { const n = parseNum(e.target.value); (P.krov ||= {}).otpad = n === null ? null : Math.max(0, Math.min(40, n)); again(); };
    $('#kpMatCsv', W).onclick = () => saveFile(`Materijal_krov_${safeName(P.name)}.csv`, '﻿Materijal;Izračun;Količina;Jedinica\r\n' + mat.rows.map((r) => `"${r.n}";"${r.basis}";${String(r.q).replace('.', ',')};${r.unit}`).join('\r\n'), 'text/csv'); }
  $('#kpUg', W).onclick = () => { if (P.contract && !P.contract.edited) P.contract = null; showView('ugovor'); };
}
function trHeadHtml(t) {
  const isI = role === 'izvodjac';
  return `  <div class="tiles">
    <div class="tile"><div class="k">${isI ? 'Ponuda bez PDV-a' : 'Procjena bez PDV-a'}</div><div class="v">${eur(t.sum)}</div></div>
    <div class="tile"><div class="k">PDV 25 %</div><div class="v">${eur(t.pdv)}</div></div>
    <div class="tile"><div class="k">Ukupno s PDV-om</div><div class="v">${eur(t.total)}</div></div>
    <div class="tile ${t.ai ? 'warn' : ''}"><div class="k">Čeka tvoju potvrdu</div><div class="v">${t.ai} ${t.ai === 1 ? 'stavka' : 'stavki'}</div></div>
  </div>
  ${isI && t.missing ? `<div class="warnbar">${t.missing} stavki ima količinu, a nema cijenu. Upiši cijene ili pitaj AI asistenta za okvirnu procjenu.</div>` : ''}
  ${!isI ? `<div class="note">Uloga Projektant: radiš opise i količine (projektantski troškovnik). Cijene su neobavezne procjene; izvođač upisuje svoje u ulozi Izvođač. Plava točka uz cijenu = okvirna tržišna cijena iz kataloga izvedbe (2026.), čeka potvrdu.</div>` : ''}`;
}
function trTailHtml(t) {
  const recapG = GROUPS.map((g, i) => t.byGroup[g.id] !== undefined ? `<tr><td>${esc(g.n)}</td><td class="n">${eur(t.byGroup[g.id])}</td></tr>` : '').join('');
  const recapP = P.phases.map((p) => t.byPhase[p.id] ? `<tr><td>${esc(p.n)}</td><td class="n">${eur(t.byPhase[p.id])}</td><td class="n">${t.sum ? nfq.format(t.byPhase[p.id] / t.sum * 100) + ' %' : ''}</td></tr>` : '').join('');
  return `<section class="grp"><div class="grp-h"><h2>Rekapitulacija po vrstama radova</h2></div>
    <table class="recap"><tbody>${recapG}
    <tr><td>Ukupno bez PDV-a</td><td class="n">${eur(t.sum)}</td></tr><tr><td>PDV 25 %</td><td class="n">${eur(t.pdv)}</td></tr>
    <tr class="total"><td>SVEUKUPNO</td><td class="n">${eur(t.total)}</td></tr></tbody></table></section>
  <section class="grp"><div class="grp-h"><h2>Po fazama gradnje (osnova za plaćanje u ugovoru)</h2></div>
    <table class="recap"><thead><tr><th>Faza</th><th class="n">Iznos bez PDV-a</th><th class="n">Udio</th></tr></thead><tbody>${recapP || '<tr><td colspan="3" class="note">Upiši cijene da se vidi raspodjela po fazama.</td></tr>'}</tbody></table></section>`;
}
function renderTroskovnik() {
  if (isTrade()) return renderKrovPonuda();
  const t = totals(), rb = rbMap(), isI = role === 'izvodjac', big = P.items.length > 300;
  trMeas = new Set(P.meas.map((m) => m.itemId)); trIdx = new Map(P.items.map((i) => [i.id, i]));
  const priceLbl = isI ? 'Jed. cijena (€)' : 'Proc. cijena (€)';
  let gi = 0;
  const groupsHtml = GROUPS.map((g) => {
    let its = ITEMS().filter((i) => i.group === g.id);
    if (!its.length) return '';
    const roman = ROMAN[gi++];
    if (filters.onlyAi) its = its.filter(needsOk);
    if (filters.q) its = its.filter((i) => i.desc.toLowerCase().includes(filters.q));
    if (!its.length) return '';
    const lim = big ? (trMore[g.id] || TR_LIM) : its.length;
    return `<section class="grp" data-g="${g.id}">
      <div class="grp-h"><h2>${roman}. ${esc(g.n)}</h2><span class="sum">${eur(t.byGroup[g.id])}</span></div>
      <div class="tbl-wrap"><table class="items"><colgroup><col class="c-rb"><col><col class="c-unit"><col class="c-q"><col class="c-p"><col class="c-t"><col class="c-ph"><col class="c-st"></colgroup><thead><tr><th>Rb</th><th>Opis stavke</th><th>Jed.</th><th style="text-align:right">Količina</th><th style="text-align:right">${priceLbl}</th><th style="text-align:right">Iznos (€)</th><th>Faza</th><th>Status</th></tr></thead><tbody>
      ${its.slice(0, lim).map((it) => rowHtml(it, rb[it.id])).join('')}
      </tbody></table></div>
      ${its.length > lim ? `<div class="grp-more"><button class="btn small" data-more="${g.id}">Prikaži još ${Math.min(200, its.length - lim)}</button><span>prikazano ${lim} od ${its.length} stavki · traži stavku u polju iznad</span></div>` : ''}
      <div class="grp-f"><button class="btn small" data-add="${g.id}">+ Stavka</button><button class="btn small" data-cat="${g.id}">+ Iz kataloga</button></div>
    </section>`;
  }).join('');
  $('#trosWrap').innerHTML = `<div id="trHead">${trHeadHtml(t)}</div>
  <div class="toolbar">
    <button class="btn primary" id="confirmAll" ${t.ai ? '' : 'disabled'}>Potvrdi sve AI prijedloge (${t.ai})</button>
    <label class="btn ghost" for="onlyAi"><input type="checkbox" id="onlyAi" ${filters.onlyAi ? 'checked' : ''}> Samo za potvrdu</label>
    <input class="btn" id="q" placeholder="Traži stavku…" value="${esc(filters.q)}" style="min-width:180px">
    <button class="btn" id="katBtn" title="Ctrl+K">Katalog i cjenik</button>
    <div class="spacer"></div>
    <button class="btn" id="expCsv">Preuzmi za Excel (.csv)</button>
    <button class="btn" id="expDoc">Preuzmi za Word (.docx)</button>
    <button class="btn" id="expJson">Izvezi projekt</button>
    <button class="btn" id="impJson">Uvezi projekt</button>
  </div>
  ${groupsHtml || '<p class="note">Troškovnik je prazan. Dodaj stavku, izmjeri je na nacrtu ili zamoli AI asistenta da predloži stavke.</p>'}
  <div class="toolbar"><button class="btn" id="addAny">+ Nova stavka</button></div>
  <div id="trTail">${trTailHtml(t)}</div>`;
  bindTroskovnik();
}
// brzina troškovnika (v0.19): veliki troškovnici se crtaju u dijelovima, događaji idu preko jednog slušača,
// a izmjena jednog polja osvježava samo taj red i zbrojeve
let trMeas = null, trIdx = null; const trMore = {}; const TR_LIM = 40;
function rowHtml(it, rb) {
  const st = STATUS[it.status] || STATUS.rucno;
  const amt = (it.qty || 0) * (it.price || 0);
  const hasMeas = trMeas ? trMeas.has(it.id) : P.meas.some((m) => m.itemId === it.id);
  return `<tr class="st-${it.status}" data-id="${it.id}">
    <td class="rb">${rb}</td>
    <td><textarea class="cell" data-f="desc" rows="2">${esc(it.desc)}</textarea>${it.basis ? `<div class="basis" title="Obrazloženje količine">ⓘ ${esc(it.basis)}</div>` : ''}</td>
    <td><select class="cell" data-f="unit">${unitOpts(UNITS.concat(UNITS.includes(it.unit) ? [] : [it.unit]), it.unit)}</select></td>
    <td><input class="cell n" data-f="qty" inputmode="decimal" value="${uQty(it.qty, it.unit)}" title="${it.qtyMode === 'meas' ? 'Količina iz izmjera na nacrtu. Upiši broj da je nadjačaš.' : 'Upiši količinu'}">${hasMeas && it.qtyMode !== 'meas' ? '<button class="btn small" data-remeas style="margin-top:2px">Vrati na izmjeru</button>' : ''}</td>
    <td class="pc"><input class="cell n" data-f="price" inputmode="decimal" value="${fp(uPrc(it.price, it.unit))}" placeholder="–">${it.priceSrc === 'ai' ? '<span class="dot-ai" title="Cijenu je predložio AI"></span>' : it.priceSrc === 'kat' ? '<span class="dot-kat" title="Okvirna tržišna cijena iz kataloga izvedbe. Potvrdi je ili upiši svoju."></span>' : ''}</td>
    <td class="tot">${amt ? nf2.format(amt) : '–'}</td>
    <td><select class="cell" data-f="phase">${P.phases.map((p) => `<option value="${p.id}" ${p.id === it.phase ? 'selected' : ''}>${esc(p.n)}</option>`).join('')}</select></td>
    <td><div class="acts"><span class="pill ${st.c}">${st.n}</span>${needsOk(it) ? '<button class="icon-btn okb" data-ok title="Potvrdi">✓</button>' : ''}<button class="icon-btn" data-ask title="Pitaj AI o ovoj stavci">?</button><button class="icon-btn del" data-del title="Obriši stavku">×</button></div></td>
  </tr>`;
}
function autoGrow(ta) { ta.style.height = 'auto'; ta.style.height = (ta.scrollHeight + 2) + 'px'; }
// sva polja odjednom: prvo čitanje visina, pa upis (jedan izračun rasporeda umjesto jednog po polju)
function autoGrowAll(list) { list.forEach((ta) => { ta.style.height = 'auto'; }); const hs = list.map((ta) => ta.scrollHeight); list.forEach((ta, i) => { ta.style.height = (hs[i] + 2) + 'px'; }); }
function trItem(id) { return (trIdx && trIdx.get(id)) || P.items.find((i) => i.id === id); }
// osvježi zbrojeve bez ponovnog crtanja redova
function trSums() {
  const t = totals(), h = $('#trHead'), tl = $('#trTail'); if (!h || !tl) return renderTroskovnik();
  h.innerHTML = trHeadHtml(t); tl.innerHTML = trTailHtml(t);
  $$('#trosWrap section.grp[data-g]').forEach((sec) => { const el = $('.grp-h .sum', sec); if (el) el.textContent = eur(t.byGroup[sec.dataset.g]); });
  const ca = $('#confirmAll'); if (ca) { ca.disabled = !t.ai; ca.textContent = `Potvrdi sve AI prijedloge (${t.ai})`; }
  renderCounts();
}
// osvježi jedan red (zadrži fokus ako je korisnik tabulatorom prešao na susjedno polje)
function trRow(it) {
  const tr = $(`#trosWrap tr[data-id="${it.id}"]`); if (!tr) return;
  const a = document.activeElement, f = a && tr.contains(a) ? a.dataset.f : null, tmp = document.createElement('tbody');
  trMeas = new Set(P.meas.map((m) => m.itemId));
  tmp.innerHTML = rowHtml(it, $('.rb', tr).textContent); const n = tmp.firstElementChild; tr.replaceWith(n);
  const ta = $('textarea.cell', n); if (ta) autoGrow(ta);
  if (f) { const el = $(`[data-f="${f}"]`, n); if (el) el.focus(); }
}
function bindTroskovnik() {
  const w = $('#trosWrap');
  autoGrowAll($$('textarea.cell', w));
  w.oninput = (e) => { if (e.target.matches && e.target.matches('textarea.cell')) autoGrow(e.target); };
  w.onchange = (e) => {
    const inp = e.target.closest ? e.target.closest('[data-f]') : null, tr = inp && inp.closest('tr[data-id]'); if (!tr) return;
    const it = trItem(tr.dataset.id); if (!it) return;
    const f = inp.dataset.f; let all = false;
    if (f === 'qty') { const n = uQtyRd(inp.value, it.unit); it.qty = n ?? 0; it.qtyMode = 'manual'; it.status = 'rucno'; if (it.group === 'g03') { syncArmatura(P.items); all = true; } }
    else if (f === 'price') { const n = uPrcRd(inp.value, it.unit); it.price = n; it.priceSrc = n === null ? null : 'rucno'; if (n) cjenikLearn(it); }
    else if (f === 'desc') { it.desc = inp.value; if (it.status === 'ai') it.status = 'rucno'; }
    else it[f] = inp.value;
    tlaSync(it, f); tloSync(it, f); touch();
    if (all || filters.onlyAi) return renderTroskovnik();
    setTimeout(() => { trRow(it); trSums(); }, 0);
  };
  w.onclick = (e) => {
    const b = e.target.closest ? e.target.closest('[data-ok],[data-del],[data-ask],[data-remeas],[data-more]') : null; if (!b) return;
    if (b.dataset.more !== undefined) { trMore[b.dataset.more] = (trMore[b.dataset.more] || TR_LIM) + 200; return renderTroskovnik(); }
    const tr = b.closest('tr[data-id]'), it = tr && trItem(tr.dataset.id); if (!it) return;
    if (b.dataset.ok !== undefined) { if (it.status === 'ai') it.status = 'ok'; if (it.priceSrc === 'ai' || it.priceSrc === 'kat') it.priceSrc = 'ok'; touch(); if (filters.onlyAi) renderTroskovnik(); else { trRow(it); trSums(); } }
    else if (b.dataset.del !== undefined) confirmModal('Obriši stavku?', it.desc, 'Obriši', () => { P.items = P.items.filter((x) => x !== it); P.meas.forEach((m) => { if (m.itemId === it.id) m.itemId = null; }); touch(); renderTroskovnik(); });
    else if (b.dataset.ask !== undefined) { openChat(); $('#chatInput').value = `Stavka „${it.desc}” (${fq(it.qty)} ${it.unit}): `; $('#chatInput').focus(); }
    else if (b.dataset.remeas !== undefined) { it.qtyMode = 'meas'; it.status = 'mjereno'; recalcItem(it); touch(); trRow(it); trSums(); }
  };
  $$('[data-add]', w).forEach((b) => b.onclick = () => addItemModal(b.dataset.add));
  $$('[data-cat]', w).forEach((b) => b.onclick = () => catalogModal(b.dataset.cat));
  $('#addAny', w).onclick = () => addItemModal('g14'); $('#katBtn', w).onclick = () => searchModal();
  $('#confirmAll', w).onclick = () => confirmModal('Potvrdi sve AI prijedloge?', 'Sve žute stavke i okvirne cijene postat će potvrđene. Količine i cijene i dalje možeš mijenjati.', 'Potvrdi sve', () => { P.items.forEach((i) => { if (i.status === 'ai') i.status = 'ok'; if (i.priceSrc === 'ai' || i.priceSrc === 'kat') i.priceSrc = 'ok'; }); touch(); renderTroskovnik(); });
  $('#onlyAi', w).onchange = (e) => { filters.onlyAi = e.target.checked; renderTroskovnik(); };
  $('#q', w).oninput = (e) => { filters.q = e.target.value.toLowerCase(); clearTimeout(bindTroskovnik._t); bindTroskovnik._t = setTimeout(() => { renderTroskovnik(); const q = $('#q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 350); };
  $('#expCsv', w).onclick = exportCsv; $('#expDoc', w).onclick = exportDoc; $('#expJson', w).onclick = exportJson; $('#impJson', w).onclick = () => $('#jsonFile').click();
}
function addItemModal(group, preset = {}) {
  openModal(`<h3>Nova stavka</h3>
  <label for="aDesc">Opis</label><textarea id="aDesc" rows="3">${esc(preset.desc || '')}</textarea>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
    <label for="aGroup">Vrsta radova<select id="aGroup">${GROUPS.map((g) => `<option value="${g.id}" ${g.id === group ? 'selected' : ''}>${esc(g.n)}</option>`).join('')}</select></label>
    <label for="aUnit">Jed. mjere<select id="aUnit">${unitOpts(UNITS.concat(preset.unit && !UNITS.includes(preset.unit) ? [preset.unit] : []), preset.unit || 'm²')}</select></label>
    <label for="aQty">Količina<input id="aQty" inputmode="decimal"></label>
    <label for="aPrice">Jed. cijena (€)<input id="aPrice" inputmode="decimal" placeholder="neobavezno" value="${preset.price ? fp(preset.price) : ''}"></label>
  </div>
  <div class="btns"><button class="btn" id="mNo">Odustani</button><button class="btn primary" id="mOk">Dodaj</button></div>`, (m) => {
    $('#mNo', m).onclick = closeModal;
    const ad = $('#aDesc', m), ap = $('#aPrice', m), sug = () => { const c = cjenikFor(ad.value); if (c && !ap.value) { ap.value = fp(uPrc(c.p, $('#aUnit', m).value)); ap.title = 'Cijena iz tvog cjenika'; } }; ad.onchange = sug; sug();
    $('#mOk', m).onclick = () => {
      const d = $('#aDesc', m).value.trim(); if (!d) return toast('Upiši opis stavke.');
      const g = $('#aGroup', m).value, au = $('#aUnit', m).value, price = uPrcRd($('#aPrice', m).value, au);
      const it = { id: uid(), group: g, desc: d, unit: au, qty: uQtyRd($('#aQty', m).value, au) || 0, price, priceSrc: price === null ? null : 'rucno', phase: groupOf(g).ph, status: 'rucno', qtyMode: 'manual', basis: '' };
      P.items.push(it); cjenikLearn(it);
      closeModal(); touch(); renderTroskovnik();
    };
  });
}
/* ---------- katalog stavki i moj cjenik (v0.19) ---------- */
// Cjenik: cijene koje je korisnik sam upisao (ili uvezao iz .csv) pamte se po korisniku i nude pri sljedećem unosu iste stavke.
let KAT_IDX = null, cjLoaded = false, cjTimer = 0; const CJ = new Map();
function cjKey(d) { return String(d || '').toLowerCase().replace(/đ/g, 'd').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 140); }
async function cjenikLoad() {
  if (cjLoaded) return; cjLoaded = true;
  try {
    let rows = [];
    if (cap.db && cap.uid) { const col = cap.db.collection('data/users/' + cap.uid), h = await col.doc('cjenik').get(); if (h.exists) { const parts = await Promise.all(Array.from({ length: h.data().n || 0 }, (_, i) => col.doc('cjenik_' + i).get())); parts.forEach((q) => { if (q.exists) rows.push(...(q.data().rows || [])); }); } }
    else rows = JSON.parse(localStorage.getItem('gp.cjenik') || '[]');
    rows.forEach((r) => { if (r && r.d) CJ.set(cjKey(r.d), { d: r.d, u: r.u, p: r.p, g: r.g }); }); KAT_IDX = null;
  } catch (e) { console.warn(e); }
}
async function cjenikSave() {
  const rows = [...CJ.values()];
  try {
    if (cap.db && cap.uid) { const col = cap.db.collection('data/users/' + cap.uid), n = Math.ceil(rows.length / 800); for (let i = 0; i < n; i++) await col.doc('cjenik_' + i).set({ rows: rows.slice(i * 800, (i + 1) * 800) }); await col.doc('cjenik').set({ n, count: rows.length, t: Date.now() }); }
    else localStorage.setItem('gp.cjenik', JSON.stringify(rows));
  } catch (e) { console.warn(e); toast('Cjenik nije spremljen. Pokušaj ponovno.'); }
}
// stavka ručno upisane vrste tla (utor iskop, ključ tlo1, tlo2…): cijena i količina upisane u ponudi ili troškovniku vraćaju se u P.iskop.tla,
// da ih sljedeće preračunavanje jame ne vrati na staro
function tlaSync(it, f) {
  const m = it && it.slot === 'iskop' && /^tlo(\d+)$/.exec(it.key || ''), s = m && P.iskop && Array.isArray(P.iskop.tla) ? P.iskop.tla[+m[1] - 1] : null; if (!s) return;
  if (f === 'price') s.p = it.price == null ? null : r4(it.price); else if (f === 'qty') s.v = it.qty > 0 ? r4(it.qty) : null;
}
// cijena stavke iskopa po kategoriji tla (ključ iskop) upisana u ponudi postaje cijena te kategorije u ovom projektu
function tloSync(it, f) { if (!it || it.slot !== 'iskop' || it.key !== 'iskop' || f !== 'price' || !P.iskop) return; const id = P.build.tlo, c = { ...(MD.normIskop(P.iskop)?.cij || {}) }; if (it.price == null) delete c[id]; else c[id] = r4(it.price); P.iskop.cij = c; }
function cjenikLearn(it) { if (!it || !(it.price > 0) || !it.desc) return; CJ.set(cjKey(it.desc), { d: it.desc, u: it.unit, p: it.price, g: it.group }); KAT_IDX = null; clearTimeout(cjTimer); cjTimer = setTimeout(cjenikSave, 1500); }
function cjenikFor(desc) { return CJ.get(cjKey(desc)) || null; }
async function katIndex() {
  if (KAT_IDX) return KAT_IDX;
  await cjenikLoad(); const { KAT } = await import('./katalog.js'); const seen = new Set(), out = [];
  for (const r of CJ.values()) { const k = cjKey(r.d); seen.add(k); out.push({ d: r.d, u: r.u, g: r.g || 'g14', p: r.p, k, mine: 1 }); }
  const add = (g, d, u) => { const k = cjKey(d); if (seen.has(k)) return; seen.add(k); out.push({ d, u, g, p: null, k }); };
  for (const g in KAT) KAT[g].forEach((x) => { const i = x.lastIndexOf('|'); add(g, x.slice(0, i), x.slice(i + 1)); });
  for (const g in CATALOG) CATALOG[g].forEach((c) => add(g, c[0], c[1]));
  return (KAT_IDX = out);
}
// uvoz vlastitog cjenika: redovi „opis; jedinica; cijena” (bilo kojim redom stupaca, ; , ili tabulator)
function cjenikParse(txt) {
  const lines = txt.split(/\r?\n/).filter((l) => l.trim()), cnt = (c) => lines.slice(0, 20).reduce((a, l) => a + l.split(c).length - 1, 0);
  const sep = [';', '\t', ','].sort((a, b) => cnt(b) - cnt(a))[0], isU = (c) => /^(m|m2|m²|m3|m³|kom|kg|t|h|sat|kompl|kpl|paušal|pausal|pau|l|kw|m'|par|set)\.?$/i.test(c), out = [];
  for (const l of lines) {
    const cells = l.split(sep).map((c) => c.trim().replace(/^"|"$/g, '')).filter((c) => c !== ''); if (cells.length < 2) continue;
    let p = null, u = '', d = '';
    for (let i = cells.length - 1; i >= 0 && p === null; i--) { const n = /^[\d\s.,€]+$/.test(cells[i]) ? parseNum(cells[i]) : null; if (n !== null && n > 0) p = n; }
    for (const c of cells) { if (!u && isU(c)) u = c.replace(/\.$/, '').replace(/^m2$/i, 'm²').replace(/^m3$/i, 'm³').replace(/^pau(sal)?$/i, 'paušal').replace(/^kpl$/i, 'kompl').replace(/^sat$/i, 'h'); else if (!/^[\d\s.,€]+$/.test(c) && c.length > d.length) d = c; }
    if (d.length > 3 && p) out.push({ d: d.slice(0, 240), u: u || 'kom', p });
  }
  return out;
}
async function searchModal(group) {
  let idx; try { idx = await katIndex(); } catch (e) { console.warn(e); return toast('Katalog se nije učitao. Pokušaj ponovno.'); }
  const krov = isTrade(), TG = krov ? TM().groups : [], gsel = group || (krov ? 'krov' : '');
  openModal(`<h3>Katalog stavki i moj cjenik</h3>
  <div class="ks-top"><input id="ksQ" placeholder="Traži: npr. crijep, estrih, oluk, armatura…" autocomplete="off" aria-label="Traži stavku"><select id="ksG" aria-label="Vrsta radova"><option value="">Sve vrste radova</option>${krov ? `<option value="krov">${esc(TM().n)}</option>` : ''}${GROUPS.map((g) => `<option value="${g.id}">${esc(g.n)}</option>`).join('')}</select></div>
  <div class="ks-info" id="ksInfo"></div><div class="mlist ks-list" id="ksList"></div>
  <div class="ks-foot"><span id="ksCj"></span><button class="btn small" id="ksImp" type="button">Uvezi cjenik (.csv)</button><button class="btn small" id="ksExp" type="button">Izvezi cjenik</button></div>
  <div class="btns"><button class="btn" id="mNo">Zatvori</button></div>`, (m) => {
    const q = $('#ksQ', m), gs = $('#ksG', m), list = $('#ksList', m); gs.value = gsel; let shown = [], added = 0;
    const draw = () => {
      const tok = cjKey(q.value).split(' ').filter(Boolean), g = gs.value;
      shown = idx.filter((r) => (!g || (g === 'krov' ? TG.includes(r.g) : r.g === g)) && tok.every((t) => r.k.includes(t)));
      shown.sort((a, b) => (b.mine || 0) - (a.mine || 0));
      $('#ksInfo', m).textContent = `${shown.length} stavki${shown.length > 80 ? ' · prikazano prvih 80, upiši još koju riječ' : ''} · klik dodaje stavku${krov ? ' u ponudu' : ''}`;
      list.innerHTML = shown.slice(0, 80).map((r, i) => `<button class="mrow" data-i="${i}" style="text-align:left"><span>${esc(r.d)}<small>${esc(groupOf(r.g).n)}${r.mine ? ' · moj cjenik' : ''}</small></span><span class="v">${r.p ? fp(r.p) + ' €/' : ''}${esc(r.u)}</span></button>`).join('') || '<p class="note">Nema takve stavke u katalogu. Zatvori i dodaj je ručno ili je izgovori.</p>';
      $('#ksCj', m).textContent = `Moj cjenik: ${CJ.size} ${CJ.size === 1 ? 'cijena' : 'cijena'}`;
    };
    q.oninput = draw; gs.onchange = draw; draw(); setTimeout(() => q.focus(), 30);
    list.onclick = (e) => {
      const b = e.target.closest('[data-i]'); if (!b) return; const r = shown[+b.dataset.i];
      if (krov) { const Q = krovQ(); pushUndo(); krovAdd(r.d, r.u, isKrov() && r.u === 'm²' && Q ? Q.roofA : 0, r.p || 0, TG.includes(r.g) ? r.g : TM().g); touch(false); added++; b.classList.add('done'); b.disabled = true; $('#ksInfo', m).textContent = `Dodano u ponudu: ${added}. Možeš dodati još ili zatvoriti.`; }
      else { closeModal(); addItemModal(r.g, { desc: r.d, unit: r.u, price: r.p }); }
    };
    $('#mNo', m).onclick = () => { closeModal(); if (added && view === 'troskovnik') renderTroskovnik(); renderCounts(); };
    $('#ksExp', m).onclick = () => { if (!CJ.size) return toast('Cjenik je prazan. Puni se sam kad upisuješ cijene.'); saveFile('Moj_cjenik.csv', '﻿Opis;Jedinica;Cijena (EUR)\r\n' + [...CJ.values()].map((r) => `"${String(r.d).replace(/"/g, '""')}";${r.u || ''};${String(r.p).replace('.', ',')}`).join('\r\n'), 'text/csv'); };
    $('#ksImp', m).onclick = () => { const fi = document.createElement('input'); fi.type = 'file'; fi.accept = '.csv,.txt,text/csv'; fi.onchange = async () => {
      const f = fi.files[0]; if (!f) return; const buf = await f.arrayBuffer(); let txt; try { txt = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { txt = new TextDecoder('windows-1250').decode(buf); }
      const rows = cjenikParse(txt); if (!rows.length) return toast('U datoteci nisam našao redove „opis; jedinica; cijena”.');
      rows.slice(0, 50000).forEach((r) => CJ.set(cjKey(r.d), { d: r.d, u: r.u, p: r.p, g: (idx.find((x) => x.k === cjKey(r.d)) || {}).g || (krov ? TM().g : 'g14') }));
      KAT_IDX = null; await cjenikSave(); idx = await katIndex(); draw(); toast(`Uvezeno cijena: ${Math.min(rows.length, 50000)}. Nude se same pri unosu stavki.`);
    }; fi.click(); };
  });
}
function catalogModal(group) {
  if (group) return searchModal(group);
  const list = CATALOG[group] || [];
  openModal(`<h3>Katalog: ${esc(groupOf(group).n)}</h3><div class="mlist">${list.map((c, i) => `<button class="mrow" data-i="${i}" style="text-align:left"><span>${esc(c[0])}</span><span class="v">${esc(c[1])}</span></button>`).join('')}</div><div class="btns"><button class="btn" id="mNo">Zatvori</button></div>`, (m) => {
    $('#mNo', m).onclick = closeModal;
    $$('[data-i]', m).forEach((b) => b.onclick = () => { const c = list[b.dataset.i]; closeModal(); addItemModal(group, { desc: c[0], unit: c[1] }); });
  });
}

/* ---------- izvoz ---------- */
async function saveFile(filename, data, mime) {
  if (cap.dl) {
    try { await cap.dl.save({ filename, data: data instanceof Blob ? data : new Blob([data], { type: mime }) }); toast('Datoteka je spremljena.'); return; }
    catch (e) { if (e?.code === 'declined') return; if (e?.code === 'rate_limited') return toast('Već je otvoren prozor za spremanje.'); console.warn(e); }
  }
  if (typeof data !== 'string') return toast('Preuzimanje nije dostupno u ovom prikazu.');
  try { await navigator.clipboard.writeText(data); toast('Preuzimanje nije dostupno ovdje: sadržaj je kopiran u međuspremnik.'); }
  catch { toast('Preuzimanje nije dostupno u ovom prikazu.'); }
}
function safeName(s) { return (s || 'projekt').replace(/[^\p{L}\p{N}]+/gu, '_').slice(0, 40); }
function exportCsv() {
  const rb = rbMap(), withPrice = role === 'izvodjac' || P.items.some((i) => i.price);
  const rows = [['Rb', 'Vrsta radova', 'Opis', 'Jed. mjere', 'Količina'].concat(withPrice ? ['Jed. cijena (EUR)', 'Iznos (EUR)'] : []).concat(['Faza', 'Status']).map((h) => tx(h))];
  for (const g of GROUPS) for (const it of ITEMS().filter((i) => i.group === g.id)) {
    rows.push([rb[it.id], tx(g.n), it.desc, uUnit(it.unit), uQty(it.qty, it.unit)].concat(withPrice ? [fp(uPrc(it.price, it.unit)), fp((it.qty || 0) * (it.price || 0))] : []).concat([phaseName(it.phase), tx(STATUS[it.status]?.n || '')]));
  }
  const t = totals();
  if (withPrice) { rows.push([]); rows.push(['', '', tx('Ukupno bez PDV-a'), '', '', '', fp(t.sum)]); rows.push(['', '', tx('PDV 25 %'), '', '', '', fp(t.pdv)]); rows.push(['', '', tx('SVEUKUPNO'), '', '', '', fp(t.total)]); }
  const csv = '﻿' + rows.map((r) => r.map((c) => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
  saveFile(`Troskovnik_${safeName(P.name)}.csv`, csv, 'text/csv');
}
function troskovnikDocHtml() {
  const rb = rbMap(), t = totals(), isI = role === 'izvodjac' || isTrade(), withPrice = isI || P.items.some((i) => i.price);
  let body = `<h1 style="text-align:center">${isTrade() ? TM().doc : (isI ? 'PONUDBENI' : 'PROJEKTANTSKI') + ' TROŠKOVNIK'}</h1><p style="text-align:center">${esc(P.name)}${P.meta.lokacija ? ', ' + esc(P.meta.lokacija) : ''}</p>`;
  let gi = 0;
  for (const g of GROUPS) {
    const its = ITEMS().filter((i) => i.group === g.id); if (!its.length) continue;
    body += `<h3>${ROMAN[gi++]}. ${esc(g.n)}</h3><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%"><tr><th>Rb</th><th>Opis</th><th>Jed.</th><th>Količina</th>${withPrice ? '<th>Jed. cijena</th><th>Iznos</th>' : ''}</tr>` +
      its.map((it) => `<tr><td>${rb[it.id]}</td><td>${esc(it.desc)}</td><td>${esc(uUnit(it.unit))}</td><td align="right">${uQty(it.qty, it.unit)}</td>${withPrice ? `<td align="right">${fp(it.price == null ? null : uPrc(it.price, it.unit) * kf())}</td><td align="right">${fp((it.qty || 0) * (it.price || 0) * kf())}</td>` : ''}</tr>`).join('') +
      (withPrice ? `<tr><td colspan="5" align="right"><b>Ukupno ${esc(g.n)}</b></td><td align="right"><b>${fp(t.byGroup[g.id])}</b></td></tr>` : '') + '</table>';
  }
  if (withPrice) body += `<h3>REKAPITULACIJA</h3><table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%">${GROUPS.filter((g) => t.byGroup[g.id] !== undefined).map((g) => `<tr><td>${esc(g.n)}</td><td align="right">${fp(t.byGroup[g.id])} €</td></tr>`).join('')}<tr><td>Ukupno bez PDV-a</td><td align="right">${fp(t.sum)} €</td></tr><tr><td>PDV 25 %</td><td align="right">${fp(t.pdv)} €</td></tr><tr><td><b>SVEUKUPNO</b></td><td align="right"><b>${fp(t.total)} €</b></td></tr></table>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Troškovnik</title></head><body style="font-family:Arial;font-size:11pt">${body}</body></html>`;
}
function exportDoc() { saveFile(`${isTrade() ? TM().file : 'Troskovnik'}_${safeName(P.name)}.docx`, makeDocx(troskovnikDocHtml()), DOCX_MIME); }
function exportJson() { saveFile(`Projekt_${safeName(P.name)}.json`, JSON.stringify(P, null, 1), 'application/json'); }


/* ---------- .docx (pravi Word dokument) ---------- */
const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(b) { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function zipStore(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const [name, content] of files) {
    const nb = enc.encode(name), data = typeof content === 'string' ? enc.encode(content) : content, crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, nb.length, true);
    parts.push(new Uint8Array(h.buffer), nb, data);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + data.length;
  }
  const cs = central.reduce((s, a) => s + a.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...central, new Uint8Array(e.buffer)], { type: DOCX_MIME });
}
// mali HTML parser (naš HTML i HTML iz uređivača ugovora) → WordprocessingML
function parseHtml(html) {
  const root = { tag: 'root', kids: [], attrs: '' }, stack = [root];
  const VOID = /^(br|hr|img|input|meta|link|col)$/i;
  const re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<\/?([a-zA-Z0-9]+)([^>]*)>|([^<]+)/g; let m;
  const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [, html])[1];
  while ((m = re.exec(body))) {
    if (m[3] !== undefined) { stack[stack.length - 1].kids.push({ text: m[3] }); continue; }
    if (!m[1]) continue;
    const tag = m[1].toLowerCase();
    if (m[0][1] === '/') { for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; } continue; }
    const node = { tag, attrs: m[2] || '', kids: [] };
    stack[stack.length - 1].kids.push(node);
    if (!VOID.test(tag) && !/\/\s*$/.test(m[2] || '')) stack.push(node);
  }
  return root;
}
const decodeEnt = (t) => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&amp;/g, '&');
const xmlEsc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function runsOf(node, fmt = {}) {
  let out = '';
  for (const k of node.kids || []) {
    if (k.text !== undefined) { const t = decodeEnt(k.text).replace(/\s+/g, ' '); if (!t) continue; out += `<w:r><w:rPr>${fmt.b ? '<w:b/>' : ''}${fmt.i ? '<w:i/>' : ''}${fmt.u ? '<w:u w:val="single"/>' : ''}${fmt.sz ? `<w:sz w:val="${fmt.sz}"/>` : ''}</w:rPr><w:t xml:space="preserve">${xmlEsc(t)}</w:t></w:r>`; continue; }
    if (k.tag === 'br') { out += '<w:r><w:br/></w:r>'; continue; }
    const f = { ...fmt }; if (/^(b|strong|th)$/.test(k.tag)) f.b = true; if (/^(i|em)$/.test(k.tag)) f.i = true; if (k.tag === 'u') f.u = true;
    out += runsOf(k, f);
  }
  return out;
}
function para(node, opt = {}) {
  const center = opt.center || /text-align:\s*center|align="center"/i.test(node.attrs || '');
  const right = /text-align:\s*right|align="right"|class="n"/i.test(node.attrs || '');
  const jc = center ? '<w:jc w:val="center"/>' : right ? '<w:jc w:val="right"/>' : '';
  const sp = opt.before ? `<w:spacing w:before="${opt.before}" w:after="80"/>` : '<w:spacing w:after="80"/>';
  return `<w:p><w:pPr>${sp}${jc}</w:pPr>${runsOf(node, opt.fmt || {})}</w:p>`;
}
function blocksXml(node) {
  let out = '', inline = { kids: [] };
  const flush = () => { if (inline.kids.some((k) => k.text === undefined || k.text.trim())) out += para(inline); inline = { kids: [] }; };
  for (const k of node.kids || []) {
    const t = k.tag;
    if (k.text !== undefined || /^(b|strong|i|em|u|span|a|br)$/.test(t)) { inline.kids.push(k); continue; }
    flush();
    if (/^h[1-6]$/.test(t)) { const lvl = +t[1]; out += para(k, { center: lvl <= 2 || lvl === 4, before: 200, fmt: { b: true, sz: [0, 32, 28, 24, 22, 22, 22][lvl] } }); }
    else if (t === 'p') out += para(k);
    else if (t === 'table') {
      const rows = []; const walk = (n) => (n.kids || []).forEach((c) => { if (c.tag === 'tr') rows.push(c); else if (c.kids) walk(c); }); walk(k);
      const ncol = Math.max(1, ...rows.map((r) => r.kids.filter((c) => c.tag === 'td' || c.tag === 'th').length));
      const border = /border:\s*0/.test(k.attrs) ? 'none' : 'single';
      const b = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((x) => `<w:${x} w:val="${border}" w:sz="4" w:space="0" w:color="999999"/>`).join('');
      out += `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${b}</w:tblBorders><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${'<w:gridCol/>'.repeat(ncol)}</w:tblGrid>` +
        rows.map((r) => '<w:tr>' + r.kids.filter((c) => c.tag === 'td' || c.tag === 'th').map((c) => { const span = +((c.attrs.match(/colspan="?(\d+)/) || [])[1] || 1); const inner = ((c.kids || []).some((x) => x.tag && /^(p|div|h\d|table|ul|ol)$/.test(x.tag)) ? blocksXml(c) : para(c)) || '<w:p/>'; return `<w:tc><w:tcPr>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}</w:tcPr>${c.tag === 'th' ? inner.replace(/<w:rPr>/g, '<w:rPr><w:b/>') : inner}</w:tc>`; }).join('') + '</w:tr>').join('') + '</w:tbl><w:p/>';
    }
    else if (t === 'ul' || t === 'ol') (k.kids || []).filter((c) => c.tag === 'li').forEach((li, i) => { out += para({ attrs: '', kids: [{ text: (t === 'ol' ? (i + 1) + '. ' : '• ') }, ...li.kids] }); });
    else if (/^(div|article|section|li|td|th|body|html|tbody|thead)$/.test(t)) {
      const hasBlock = (k.kids || []).some((c) => c.tag && /^(p|div|h\d|table|ul|ol)$/.test(c.tag));
      out += hasBlock ? blocksXml(k) : para(k);
    }
    else if (/^(style|script|title|head|meta)$/.test(t)) continue;
    else out += blocksXml(k);
  }
  flush();
  return out;
}
function makeDocx(html) {
  const bodyXml = blocksXml(parseHtml(trHtml(html))); // izvoz u jeziku sučelja
  return zipStore([
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'],
    ['word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
    ['word/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:lang w:val="hr-HR"/></w:rPr></w:rPrDefault></w:docDefaults></w:styles>'],
    ['word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${bodyXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ]);
}
/* ---------- UGOVOR ---------- */
const MF = [
  ['investitor', 'Investitor (naziv / ime)'], ['investitorOib', 'OIB investitora'], ['investitorAdr', 'Adresa investitora'],
  ['izvodjac', 'Izvođač (naziv)'], ['izvodjacOib', 'OIB izvođača'], ['izvodjacAdr', 'Adresa izvođača'],
  ['gradjevina', 'Građevina'], ['lokacija', 'Lokacija (k.č., k.o., adresa)'], ['projektant', 'Projektant / glavni projekt'], ['nadzor', 'Nadzorni inženjer'],
];
function krovContractHtml() {
  const T = TM(), M = P.meta, t = totals(), d = (x) => esc(x || '______________'), av = Math.min(90, Math.max(0, +M.avansPct >= 0 && M.avansPct !== '' && M.avansPct != null ? +M.avansPct : 30)), its = ITEMS();
  const rows = its.map((it, i) => `<tr><td>${i + 1}.</td><td>${esc(it.desc)}</td><td class="n">${uQty(it.qty, it.unit)} ${esc(uUnit(it.unit))}</td><td class="n">${it.price ? fp(uPrc(it.price, it.unit) * kf()) : ''}</td><td class="n">${it.price ? fp((it.qty || 0) * it.price * kf()) : ''}</td></tr>`).join('');
  return `<h2>${T.ugovor}</h2><p style="text-align:center">br. ______ / ${new Date().getFullYear()}.</p>
<p>Mjesto i datum sklapanja: ${d(M.mjesto)}, ______________. Ugovorne strane su:</p>
<p><b>Naručitelj:</b> ${d(M.investitor)}, ${d(M.investitorAdr)}, OIB ${d(M.investitorOib)}</p>
<p><b>Izvođač:</b> ${d(M.izvodjac)}, ${d(M.izvodjacAdr)}, OIB ${d(M.izvodjacOib)}</p>
<h4>Članak 1. Predmet ugovora</h4>
<p>Izvođač se obvezuje ${T.predmet} na građevini ${d(M.gradjevina)}, na adresi ${d(M.lokacija)}, prema ponudi u Prilogu 1 koja je sastavni dio ovog ugovora.</p>
<h4>Članak 2. Cijena</h4>
<p>Cijena radova iznosi <b>${fp(t.sum)} €</b> bez PDV-a, PDV 25 % iznosi ${fp(t.pdv)} €, ukupno <b>${fp(t.total)} €</b>. Cijena se obračunava prema stvarno izvedenim količinama i jediničnim cijenama iz Priloga 1. Radovi koji nisu u ponudi izvode se samo uz pisanu suglasnost Naručitelja i dogovorenu cijenu.</p>
<h4>Članak 3. Rokovi</h4>
<p>Radovi počinju ${d(M.pocetak)} i traju ${d(M.trajanjeDana)} radnih dana. ${T.rok}</p>
<h4>Članak 4. Plaćanje</h4>
<p>Naručitelj plaća predujam od ${fq(av)} % ukupne cijene (${fp(t.total * av / 100)} €) u roku od 3 dana od potpisa ugovora, a ostatak (${fp(t.total * (100 - av) / 100)} €) u roku od 8 dana od primopredaje radova, na temelju računa Izvođača.</p>
<h4>Članak 5. ${T.cl5n}</h4>
<p>${T.cl5}</p>
<h4>Članak 6. Primopredaja i jamstvo</h4>
<p>Po završetku radova ugovorne strane sastavljaju zapisnik o primopredaji. Izvođač daje jamstvo na izvedene radove u trajanju od ${d(M.jamstveniRokGod)} godine/a od primopredaje. Za ugrađeni materijal vrijedi jamstvo proizvođača. Jamstvo ne obuhvaća oštećenja nastala nestručnim zahvatima trećih osoba ili izvanrednim vremenskim nepogodama.</p>
<h4>Članak 7. Završne odredbe</h4>
<p>Na odnose koji nisu uređeni ovim ugovorom primjenjuje se Zakon o obveznim odnosima. Sporove ugovorne strane rješavaju sporazumno, a ako to nije moguće, nadležan je sud prema mjestu građevine. Ugovor je sastavljen u dva istovjetna primjerka, po jedan za svaku stranu.</p>
<table class="sig"><tr><td>Naručitelj:<br><br>______________________</td><td>Izvođač:<br><br>______________________</td></tr></table>
<h4>Prilog 1. Ponuda</h4>
<table><tr><th>#</th><th>Opis</th><th>Količina</th><th>Jed. cijena €</th><th>Iznos €</th></tr>${rows || '<tr><td colspan="5">Ponuda još nema stavki.</td></tr>'}<tr><td colspan="4"><b>Ukupno bez PDV-a</b></td><td class="n"><b>${fp(t.sum)}</b></td></tr></table>`;
}
// brzi unos podataka za ugovor: jedna izgovorena ili upisana rečenica popuni polja
function krovUgovorExtras() {
  $('#ugWrap').insertAdjacentHTML('afterbegin', `<div class="kp kp-ug"><h3>Brza priprema ugovora</h3><p class="note">Reci ili upiši podatke u jednoj rečenici, npr. „Naručitelj Ivan Horvat, Ilica 5, Zagreb, OIB 12345678901, kuća u Samoboru, Perkovčeva 12, početak 1. prosinca, deset radnih dana, predujam 30 posto, jamstvo 5 godina”. Program popuni polja, a ugovor se složi iz ponude.</p>
    <div class="kp-quick"><textarea id="ugSay" rows="2" aria-label="Podaci za ugovor"></textarea><button class="btn" id="ugMic" type="button">Govori</button><button class="btn primary" id="ugFill" type="button">Ispuni ugovor</button></div>
    <label class="kp-av">Predujam (%) <input id="ugAv" inputmode="decimal" value="${P.meta.avansPct ?? 30}"></label></div>`);
  $('#ugMic').onclick = () => dictToggle($('#ugSay'), $('#ugMic'));
  $('#ugAv').onchange = (e) => { P.meta.avansPct = Math.min(90, Math.max(0, parseNum(e.target.value) || 0)); P.contract = null; touch(false); renderUgovor(); };
  $('#ugFill').onclick = async () => {
    const txt = $('#ugSay').value.trim(); if (!txt) return toast('Reci ili upiši podatke o naručitelju, građevini i rokovima.');
    if (!cap.sample) return toast('AI ovdje nije dostupan: upiši podatke u polja ispod.');
    if (dictOn) cap.dict.stop().catch(() => {}); $('#ugFill').disabled = true;
    try {
      const r = await askJson(`Iz teksta izdvoji podatke za ugovor između naručitelja i izvođača radova. Vrati JSON samo s poljima koja su u tekstu izričito navedena: {"investitor": ime ili naziv naručitelja, "investitorAdr": adresa naručitelja, "investitorOib": OIB naručitelja, "gradjevina": opis građevine (npr. obiteljska kuća), "lokacija": adresa građevine, "mjesto": mjesto sklapanja ugovora, "pocetak": datum početka radova kako je rečen, "trajanjeDana": broj radnih dana, "avansPct": postotak predujma, "jamstveniRokGod": jamstvo u godinama, "izvodjac": naziv izvođača, "izvodjacAdr": adresa izvođača, "izvodjacOib": OIB izvođača}. Ništa ne izmišljaj i ne dopunjuj.\n\nTekst: ${txt}`, [], fastTier());
      const keys = ['investitor', 'investitorAdr', 'investitorOib', 'gradjevina', 'lokacija', 'mjesto', 'pocetak', 'trajanjeDana', 'avansPct', 'jamstveniRokGod', 'izvodjac', 'izvodjacAdr', 'izvodjacOib']; let n = 0;
      pushUndo(); keys.forEach((k) => { const v = r[k]; if (v !== undefined && v !== null && String(v).trim() !== '') { P.meta[k] = typeof v === 'number' ? v : String(v).trim(); n++; } });
      if (n) { P.contract = null; touch(false); renderUgovor(); toast(`Popunjeno polja: ${n}. Provjeri prije potpisa.`); } else { $('#ugFill').disabled = false; toast('U tekstu nisam našao podatke za ugovor.'); }
    } catch (e) { console.warn(e); $('#ugFill').disabled = false; toast('Nisam uspio pročitati podatke. Upiši ih u polja ispod.'); }
  };
}
function contractHtml() { return trHtml(contractHtmlSrc()); }
function contractHtmlSrc() {
  if (isTrade()) return krovContractHtml();
  const M = P.meta, t = totals(), d = (x) => esc(x || '______________');
  const phases = P.phases.filter((p) => t.byPhase[p.id] > 0);
  const payRows = phases.map((p, i) => `<tr><td>${i + 1}.</td><td>${esc(p.n)}</td><td class="n">${fp(t.byPhase[p.id])} €</td><td class="n">${nfq.format(t.byPhase[p.id] / (t.sum || 1) * 100)} %</td></tr>`).join('');
  return `<h2>UGOVOR O GRAĐENJU</h2><p style="text-align:center">br. ______ / ${new Date().getFullYear()}.</p>
<p>Mjesto i datum sklapanja: ${d(M.mjesto)}, ______________. Ugovorne strane su:</p>
<p><b>${d(M.investitor)}</b>, OIB: ${d(M.investitorOib)}, ${d(M.investitorAdr)} (dalje: <b>Investitor</b>)</p>
<p>i</p>
<p><b>${d(M.izvodjac)}</b>, OIB: ${d(M.izvodjacOib)}, ${d(M.izvodjacAdr)} (dalje: <b>Izvođač</b>).</p>
<h4>Članak 1. Predmet ugovora</h4>
<p>Izvođač se obvezuje izvesti radove na građevini: <b>${d(M.gradjevina)}</b>, na lokaciji ${d(M.lokacija)}, prema glavnom projektu (${d(M.projektant)}) i ugovornom troškovniku, koji je sastavni dio ovog Ugovora (Prilog 1).</p>
<h4>Članak 2. Cijena</h4>
<p>Ugovorna cijena utvrđena je na temelju jediničnih cijena iz troškovnika i iznosi:</p>
<table><tr><td>Iznos bez PDV-a</td><td class="n">${fp(t.sum)} €</td></tr><tr><td>PDV 25 %</td><td class="n">${fp(t.pdv)} €</td></tr><tr><td><b>Ukupno</b></td><td class="n"><b>${fp(t.total)} €</b></td></tr></table>
<p>Jedinične cijene su nepromjenjive. Konačna cijena utvrđuje se prema stvarno izvedenim količinama upisanima u građevinsku knjigu i ovjerenima od nadzornog inženjera.</p>
<h4>Članak 3. Rokovi</h4>
<p>Izvođač počinje s radovima ${M.pocetak ? 'dana ' + esc(new Date(M.pocetak).toLocaleDateString(LOCALE)) : 'u roku od 8 dana od uvođenja u posao'} i dovršava ih u roku od <b>${esc(M.trajanjeDana || '___')}</b> kalendarskih dana od uvođenja u posao.</p>
<h4>Članak 4. Plaćanje po fazama</h4>
<p>Investitor plaća izvedene radove na temelju privremenih situacija, ovjerenih od nadzornog inženjera, u roku od 15 dana od zaprimanja eRačuna. Okvirna raspodjela po fazama gradnje:</p>
<table><tr><th>#</th><th>Faza</th><th>Iznos bez PDV-a</th><th>Udio</th></tr>${payRows || '<tr><td colspan="4">Raspodjela se popunjava kad troškovnik ima cijene.</td></tr>'}</table>
<p>Okončana situacija ispostavlja se nakon tehničkog pregleda i primopredaje.</p>
<h4>Članak 5. Jamstva</h4>
<p>Izvođač predaje jamstvo za uredno ispunjenje ugovora u iznosu od ${esc(M.jamstvoIzvrsenje)} % ugovorne cijene bez PDV-a, a prije okončane situacije jamstvo za otklanjanje nedostataka u jamstvenom roku u iznosu od ${esc(M.jamstvoNedostaci)} %.</p>
<h4>Članak 6. Jamstveni rok</h4>
<p>Jamstveni rok za izvedene radove iznosi ${esc(M.jamstveniRokGod)} godine od primopredaje. Za nedostatke koji se tiču ispunjavanja temeljnih zahtjeva za građevinu Izvođač odgovara u roku od 10 godina, sukladno Zakonu o obveznim odnosima.</p>
<h4>Članak 7. Ugovorna kazna</h4>
<p>Ako Izvođač krivnjom zakasni s dovršetkom radova, plaća ugovornu kaznu od ${esc(M.kaznaPromila)} ‰ ugovorne cijene za svaki dan zakašnjenja, najviše 10 % ugovorne cijene.</p>
<h4>Članak 8. Nadzor i građevinski dnevnik</h4>
<p>Stručni nadzor provodi ${d(M.nadzor)}. Izvođač vodi građevinski dnevnik i građevinsku knjigu sukladno Zakonu o gradnji i pripadajućem pravilniku.</p>
<h4>Članak 9. Više i nepredviđeni radovi</h4>
<p>Više i nepredviđene radove Izvođač izvodi samo uz pisani nalog Investitora, po jediničnim cijenama iz troškovnika, a za radove kojih nema u troškovniku po cijenama dogovorenima prije izvođenja.</p>
<h4>Članak 10. Završne odredbe</h4>
<p>Na sve što nije uređeno ovim Ugovorom primjenjuju se odredbe Zakona o obveznim odnosima i Zakona o gradnji. Sporove stranke rješavaju sporazumno, a ako to nije moguće, nadležan je stvarno nadležni sud prema mjestu gradnje. Ugovor je sastavljen u 4 istovjetna primjerka, po 2 za svaku stranu.</p>
<table style="border:0;margin-top:40px"><tr><td style="border:0;text-align:center">INVESTITOR<br><br>______________________</td><td style="border:0;text-align:center">IZVOĐAČ<br><br>______________________</td></tr></table>
<p style="font-size:12px;color:#666;margin-top:24px">Prilog 1: Ugovorni troškovnik. Predložak je radna verzija: prije potpisa ga treba provjeriti pravnik.</p>`;
}
function renderUgovor() { renderUgovorBase(); if (isTrade()) krovUgovorExtras(); }
function renderUgovorBase() {
  const M = P.meta;
  if (!P.contract) P.contract = { html: contractHtml(), edited: false, at: Date.now() };
  $('#ugWrap').innerHTML = `
  ${role === 'projektant' ? '<div class="note">Ugovor o građenju sklapaju investitor i izvođač. Kao projektant ga možeš pripremiti uz troškovnik za natječaj; cijene upisuje izvođač.</div>' : ''}
  <div class="ug-grid">
    <form class="form" id="ugForm">
      <h3>Podaci za ugovor</h3>
      ${MF.map(([k, l]) => `<label for="mf_${k}">${isTrade() ? l.replace('Investitor', 'Naručitelj').replace('investitora', 'naručitelja') : l}<input id="mf_${k}" data-k="${k}" value="${esc(M[k])}"></label>`).join('')}
      <div class="row2"><label for="mf_mjesto">Mjesto<input id="mf_mjesto" data-k="mjesto" value="${esc(M.mjesto)}"></label><label for="mf_pocetak">Početak radova<input type="date" id="mf_pocetak" data-k="pocetak" value="${esc(M.pocetak)}"></label></div>
      <div class="row2"><label for="mf_trajanjeDana">Rok (dana)<input id="mf_trajanjeDana" data-k="trajanjeDana" inputmode="numeric" value="${esc(M.trajanjeDana)}"></label><label for="mf_jamstveniRokGod">Jamstveni rok (god.)<input id="mf_jamstveniRokGod" data-k="jamstveniRokGod" inputmode="numeric" value="${esc(M.jamstveniRokGod)}"></label></div>
      <div class="row2"><label for="mf_jamstvoIzvrsenje">Jamstvo izvršenja (%)<input id="mf_jamstvoIzvrsenje" data-k="jamstvoIzvrsenje" inputmode="decimal" value="${esc(M.jamstvoIzvrsenje)}"></label><label for="mf_jamstvoNedostaci">Jamstvo nedostataka (%)<input id="mf_jamstvoNedostaci" data-k="jamstvoNedostaci" inputmode="decimal" value="${esc(M.jamstvoNedostaci)}"></label></div>
      <label for="mf_kaznaPromila">Ugovorna kazna (‰ dnevno)<input id="mf_kaznaPromila" data-k="kaznaPromila" inputmode="decimal" value="${esc(M.kaznaPromila)}"></label>
      <button type="button" class="btn primary" id="regen">Generiraj ugovor iz troškovnika</button>
      <button type="button" class="btn ai" id="aiContract">AI: provjeri i doradi ugovor</button>
      <button type="button" class="btn" id="expUg">Preuzmi za Word (.docx)</button>
    </form>
    <div>
      ${P.contract.edited ? '<div class="warnbar" style="margin-bottom:8px">Ugovor je ručno uređen. Ponovno generiranje zamijenit će tvoje izmjene.</div>' : '<div class="note" style="margin-bottom:8px">Tekst ugovora možeš uređivati izravno, klikom u dokument.</div>'}
      <article class="doc" id="ugDoc" contenteditable="true" spellcheck="true">${P.contract.html}</article>
    </div>
  </div>`;
  $$('#ugForm [data-k]').forEach((inp) => inp.onchange = () => { P.meta[inp.dataset.k] = inp.value; touch(false); if (!P.contract.edited) { P.contract.html = contractHtml(); $('#ugDoc').innerHTML = P.contract.html; } });
  $('#regen').onclick = () => {
    const go = () => { P.contract = { html: contractHtml(), edited: false, at: Date.now() }; touch(); renderUgovor(); toast('Ugovor generiran iz troškovnika.'); };
    P.contract.edited ? confirmModal('Generirati ponovno?', 'Tvoje ručne izmjene teksta ugovora bit će zamijenjene.', 'Generiraj', go) : go();
  };
  $('#aiContract').onclick = () => { openChat(); sendChat(isTrade() ? 'Provjeri ugovor („' + TM().ugovor + '”) u ovom projektu: što nedostaje ili je rizično za izvođača i naručitelja prema hrvatskom pravu (rokovi, jamstvo, dodatni radovi, plaćanje)? Predloži konkretne izmjene članaka.' : 'Provjeri ugovor o građenju u ovom projektu: što nedostaje ili je rizično za izvođača i investitora prema hrvatskom pravu? Predloži konkretne izmjene članaka.', { show: tx('Provjeri ugovor: što nedostaje ili je rizično i koje izmjene članaka predlažeš?') }); };
  $('#expUg').onclick = () => saveFile(`Ugovor_${safeName(P.name)}.docx`, makeDocx(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Ugovor</title></head><body style="font-family:'Times New Roman';font-size:12pt">${P.contract.html}</body></html>`), DOCX_MIME);
  const doc = $('#ugDoc');
  doc.oninput = () => { P.contract.html = doc.innerHTML; if (!P.contract.edited) { P.contract.edited = true; } touch(false); };
}


/* ---------- IZVEDBA (opcije) ↔ 3D model ↔ troškovnik ---------- */
// Model se nikad ne izmišlja: postoji samo ako je iz primjera nacrta, složen AI čitanjem nacrta ili zadan dimenzijama.
function ensureModel() {
  if (!P.model) { if (!(hasDemo() && (!P.modelType || P.modelType === 'nacrt'))) return null; P.model = MD.demoModel(); P.modelType = 'nacrt'; }
  P.build = MD.normBuild(P.build); MD.applyBuild(P.model, P.build); return P.model;
}
function snapshot() { return JSON.stringify({ items: P.items, phases: P.phases, meta: P.meta, contract: P.contract, build: P.build, buildLinked: P.buildLinked, model: P.model, modelType: P.modelType, modelDims: P.modelDims || null, modelBase: P.modelBase || null, modelSpec: P.modelSpec || null, iskop: P.iskop || null }); }
function restore(str) {
  const o = JSON.parse(str); P.items = o.items; P.phases = o.phases; P.meta = o.meta; P.contract = o.contract;
  if (o.build) { P.build = o.build; P.buildLinked = o.buildLinked; P.model = o.model || null; P.modelType = o.modelType || null; P.modelDims = o.modelDims || undefined; P.modelBase = o.modelBase || undefined; P.modelSpec = o.modelSpec || undefined; if (o.iskop) P.iskop = o.iskop; else delete P.iskop; }
}
function pushUndo() { undoStack.push(snapshot()); if (undoStack.length > 15) undoStack.shift(); }
// Zamijeni stavke troškovnika koje ovise o izvedbi. Ručno upisane ili izmjerene količine ostaju; cijena ostaje ako se opcija nije promijenila.
function applySlots(slots, force) {
  if (!ensureModel()) return 0;
  const gen = MD.buildItems(P.model, P.build, iskopArg(), konArg()); let n = 0;
  for (const slot of slots) {
    if (slot === 'stolarija' && P.krov && P.krov.poz) continue; // stolarija je složena po pozicijama: zbirne stavke se ne vraćaju
    const old = P.items.filter((i) => i.slot === slot), g = gen.filter((x) => x.slot === slot);
    if (!old.length && !P.buildLinked && !force) continue;
    let at = old.length ? P.items.indexOf(old[0]) : -1;
    const fresh = g.map((x) => {
      const o = old.find((i) => i.key === x.key), it = slotToItem(x);
      if (!o) return it;
      it.id = o.id; // izmjere na nacrtu ostaju vezane uz stavku
      const mine = !x.src && (o.status === 'rucno' || o.status === 'mjereno' || o.qtyMode === 'meas') && o.unit === x.unit; // vrste tla (x.src): količinu i cijenu nosi ploča iskopa (tlaSync), pa količina prati jamu
      if (x.src && (o.status === 'rucno' || o.status === 'ok')) it.status = o.status;
      if (mine) { it.qty = o.qty; it.status = o.status; it.qtyMode = o.qtyMode; it.basis = o.basis; }
      else if (o.status === 'ok' && o.unit === x.unit && Math.abs((o.qty || 0) - x.qty) < 0.005) it.status = 'ok';
      if (o.opt === x.opt) { if (o.priceSrc && o.priceSrc !== 'kat' && !x.src) { it.price = o.price; it.priceSrc = o.priceSrc; } /* x.src: cijenu nosi ploča iskopa (vrste tla), ona je mjerodavna */ else if (o.price == null && !o.priceSrc) { /* cijena obrisana ručno: ostaje okvirna */ } if (o.phase) it.phase = o.phase; }
      return it;
    });
    const keep = new Set(fresh.map((f) => f.id));
    P.meas.forEach((mm) => { if (old.some((o) => o.id === mm.itemId) && !keep.has(mm.itemId)) mm.itemId = null; });
    P.items = P.items.filter((i) => i.slot !== slot);
    if (at < 0) { const gid = fresh[0]?.group, last = P.items.map((i) => i.group).lastIndexOf(gid); at = last >= 0 ? last + 1 : P.items.length; }
    P.items.splice(Math.min(at, P.items.length), 0, ...fresh); n += fresh.length;
  }
  syncArmatura(P.items);
  return n;
}
// Građevinska jama (zemljani radovi): P.iskop {d, rp, n, sl, zat, dren}, mijenja se samo preko setIskop().
// Dubinu zadaje korisnik (upis, govor, asistent); 3D prikaz crta jamu u mjerilu, a stavke utora „iskop” prate jamu.
// X i Y jame idu po nacrtu (X = vodoravno na nacrtu): ako je model u 3D-u zakrenut za 90°, osi se zamijene (swap, za kote u 3D-u)
function iskopQ() { try { const g = P.model ? MD.pitGeom(P.model, P.iskop) : null; if (g && P.modelType === 'ai' && MD.specRot(P.modelSpec)) { [g.X, g.Y, g.Xt, g.Yt] = [g.Y, g.X, g.Yt, g.Xt]; g.swap = true; } return g; } catch { return null; } }
// koeficijent rastresitosti: onaj koji je korisnik upisao u ponudi (P.krov.rast), inače iz vrste tla
function rastK() { return (P.krov && +P.krov.rast >= 1 && +P.krov.rast) || MD.optOf('tlo', P.build.tlo).rast; }
function iskopArg(p = P) { return p.iskop ? { ...p.iskop, ...(p.krov && +p.krov.rast >= 1 ? { rast: +p.krov.rast } : {}) } : undefined; }
function pitSpec() {
  const g = iskopQ(); if (!g) return null;
  return { bottom: g.bottom, top: g.top, d: g.d, fp: P.model.fp, heap: g.Vodvoz * rastK(), swap: !!g.swap, labels: [uText(TX`Z dubina ${fq(g.d)} m`), uText(TX`iskop ${fq(r2(g.V))} m³ · dno ${fq(r2(g.Ab))} m²`),
    uText(TX`X širina ${fq(r2(g.X))} m`), uText(TX`Y duljina ${fq(r2(g.Y))} m`)] }; // u 3D-u kratko (mjera dna); vrh s pokosom piše u ploči
}
function v3dBuild() { V.pitSpec = pitSpec(); V.kon = konArg(); V.build(P.model, P.build); }
// Konstrukcija objekata (v0.38): mjere nosive konstrukcije P.konstr (debljine, unutarnji zidovi, temelji, čelik, armatura po elementu).
// null = stari izračun (tipske mjere); mijenja se samo preko setKon(). Mjere su okvirne: konačne daje statički proračun.
function konArg(p = P) { return p.konstr ? MD.normKon(p.konstr) : null; }
function konD() { try { return P.model ? MD.konDims(P.model, P.build, konArg() || {}) : null; } catch { return null; } }
function ensureArm() { if (!P.items.some((i) => i.slot === 'arm')) P.items.push({ id: uid(), group: 'g03', desc: tx('Armatura B500B, dobava, savijanje i postava'), unit: 'kg', qty: 0, price: MD.PRICE.armatura, priceSrc: 'kat', phase: 'konstrukcija', status: 'ai', qtyMode: 'manual', basis: '', slot: 'arm', key: 'armatura' }); }
function setKon(patch, quiet) {
  if (!ensureModel()) { toast('Za konstrukciju prvo treba 3D model: učitaj nacrt ili zadaj dimenzije.'); return null; }
  const prev = konArg(), next = patch === null ? {} : MD.normKon({ ...(P.konstr || {}), ...patch, arm: patch.arm === null ? undefined : { ...(P.konstr?.arm || {}), ...(patch.arm || {}) } });
  if (JSON.stringify(next) === JSON.stringify(prev)) return konD();
  if (!quiet) pushUndo();
  P.konstr = next; ensureArm();
  applySlots(['temelji', 'zid', 'ploce', 'celik'], true);
  if (P.contract && !P.contract.edited) P.contract = null;
  touch();
  if (V && view === '3d') { v3dBuild(); renderSide3d(); renderStages3d(); }
  renderCounts();
  return konD();
}
function applyPit() { if (V && V.model && JSON.stringify(V.pitSpec || null) !== JSON.stringify(pitSpec())) V.setPit(pitSpec()); }
let pitStageFor = null; // projekt kojem je 3D već jednom prebačen na fazu iskopa (da se odabir faze poslije poštuje)
function setIskop(patch, quiet) {
  if (!ensureModel()) { toast('Za iskop prvo treba tlocrt objekta: učitaj nacrt ili zadaj dimenzije.'); return null; }
  const prev = MD.normIskop(P.iskop), next = patch === null ? null : MD.normIskop({ ...(P.iskop || {}), ...patch });
  if (JSON.stringify(next) === JSON.stringify(prev)) return iskopQ();
  if (!quiet) pushUndo();
  if (next) P.iskop = next; else delete P.iskop;
  applySlots(['iskop'], !!next);
  if (P.contract && !P.contract.edited) P.contract = null;
  touch();
  if (V && view === '3d') { if (next) { v3dStage = 0; pitStageFor = P.id; } applyPit(); V.setStage(v3dStage); if (next && !prev) V.view('pit'); renderSide3d(); renderStages3d(); }
  renderCounts();
  return iskopQ();
}
let iskMore = false;
// Vrsta tla i cijena iskopa: kategorija iz kataloga (P.build.tlo, ista odluka kao u Izvedbi) ili vlastite vrste tla korisnika
// (P.iskop.tla: naziv, cijena po m³, količina; prazna količina = ostatak jame). Svaka vlastita vrsta je svoja stavka u ponudi.
function tloHtml(g) {
  // popis vrsta tla odmah ispod mjera jame: klik bira vrstu za jamu, cijena po m³ se upisuje (vrijedi za ovaj projekt),
  // „+” dodaje vrstu kao dio jame (npr. dio zemlja, dio kamen) s količinom koju korisnik upiše
  const cur = MD.optOf('tlo', P.build.tlo), cij = MD.normIskop(P.iskop)?.cij || {}, tla = MD.normTla(P.iskop?.tla), sp = MD.tlaSplit(g.V, tla), eu = `€/${uUnit('m³')}`;
  const opt = (o) => { const own = cij[o.id] != null, p = own ? cij[o.id] : o.p;
    return `<div class="isk-to${o.id === cur.id ? ' on' : ''}" data-tid="${o.id}">
      <button class="isk-tb" type="button" data-tsel="${o.id}" aria-pressed="${o.id === cur.id}"><span class="isk-tn">${esc(tx(o.n))}</span><span class="isk-tnote">${esc(tx(o.note || ''))}</span></button>
      <label class="isk-tp"><input data-tcij="${o.id}" inputmode="decimal" value="${fq(r2(uPrc(p, 'm³')))}" aria-label="Cijena iskopa po m³"><i>${eu}</i></label>
      <span class="isk-tact">${own ? `<button class="isk-x" type="button" data-tcr="${o.id}" title="Vrati okvirnu cijenu" aria-label="Vrati okvirnu cijenu">↺</button>` : ''}<button class="isk-x" type="button" data-tadd="${o.id}" title="Dodaj kao dio jame" aria-label="Dodaj kao dio jame">+</button></span></div>`; };
  const row = (s, i) => `<div class="isk-tr" data-tla="${i}"><input data-tf="n" value="${esc(s.n)}" placeholder="Naziv tla, npr. glina" aria-label="Naziv tla" maxlength="60">
      <button class="isk-x" type="button" data-tdel="${i}" aria-label="Ukloni vrstu tla" title="Ukloni vrstu tla">×</button>
      <label><span>Cijena</span><input data-tf="p" inputmode="decimal" value="${s.p == null ? '' : fq(r2(uPrc(s.p, 'm³')))}" aria-label="Cijena iskopa po m³"><i>${eu}</i></label>
      <label><span>Količina</span><input data-tf="v" inputmode="decimal" value="${s.v == null ? '' : uQty(s.v, 'm³')}" placeholder="${s.v == null && sp ? uQty(r2(sp.q[i]), 'm³') : ''}" aria-label="Količina u m³; prazno = ostatak jame"><i>${uUnit('m³')}</i></label></div>`;
  const sum = !sp ? '' : sp.over ? `<p class="note isk-warn" role="status">${TX`Upisane količine (${fq(r2(sp.fixed))} m³) veće su od jame (${fq(r2(g.V))} m³). U ponudu idu upisane količine.`}</p>`
    : sp.rest > 0.005 ? `<p class="note">${TX`Upisano ${fq(r2(sp.fixed))} m³ od ${fq(r2(g.V))} m³. Ostatak (${fq(r2(sp.rest))} m³) ide po odabranoj vrsti tla.`}</p>`
    : `<p class="note">${TX`Cijela jama (${fq(r2(g.V))} m³) raspodijeljena je po upisanim vrstama tla. Prazna količina znači ostatak jame.`}</p>`;
  return `<div class="isk-tlo" role="group" aria-label="Vrsta tla i cijena iskopa"><div class="isk-l">Vrsta tla i cijena iskopa</div>
    <div class="isk-tlist">${MD.OPT.tlo.opts.map(opt).join('')}</div>
    <p class="note"><span>Klikni vrstu tla za cijelu jamu. Cijenu po m³ upiši ako je drugačija (vrijedi za ovaj projekt).</span> <span>„+” dodaje vrstu kao dio jame, npr. dio zemlja, dio kamen.</span></p>
    ${tla.length ? `<div class="isk-l">Jama po vrstama tla</div>${tla.map(row).join('')}${sum}` : ''}
    <button class="btn small" id="iskTlaAdd" type="button">+ Dodaj vlastitu vrstu tla</button></div>`;
}
// Mjere jame upisom: X i Y (po nacrtu) rastežu dno jame oko njegova središta (iz tlocrta nastaje ručni obris), Z je dubina.
const ISK_XY = [1, 500];
function iskopXY(nx, ny) {
  const g = iskopQ(); if (!g) return null;
  const ax = g.swap ? ny : nx, az = g.swap ? nx : ny, bb = g.boxB, cx = (bb.x0 + bb.x1) / 2, cz = (bb.y0 + bb.y1) / 2; // osi modela (zakrenut model: X nacrta = z modela)
  const sx = ax ? ax / bb.X : 1, sz = az ? az / bb.Y : 1;
  return setIskop({ obris: g.bottom.map(([x, z]) => [cx + (x - cx) * sx, cz + (z - cz) * sz]) });
}
function bindIskopXYZ(side) {
  const L = (id, f) => { const el = $(id, side); if (!el) return; el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } }; el.oninput = () => el.classList.remove('bad');
    el.onchange = () => { const v = uLenRd(el.value.trim()); if (!(v > 0)) { el.classList.add('bad'); toast(US ? 'Enter a length in feet and inches, e.g. 36 ft 1 in.' : 'Upiši mjeru u metrima, npr. 12,5.'); return; } f(v, el); }; };
  const xy = (key) => (v, el) => { if (v < ISK_XY[0] || v > ISK_XY[1]) { el.classList.add('bad'); return toast(TX`Mjera jame mora biti između ${fq(ISK_XY[0])} m i ${fq(ISK_XY[1])} m.`); }
    const g = key === 'x' ? iskopXY(v, null) : iskopXY(null, v); if (g) toast(TX`Jama ${fq(r2(g.X))} × ${fq(r2(g.Y))} m: iskop ${fq(r2(g.V))} m³.`); };
  L('#iskX', xy('x')); L('#iskY', xy('y'));
  L('#iskZ', (v, el) => { const lim = MD.ISKOP_LIM.d; if (v < lim[0] || v > lim[1]) { el.classList.add('bad'); return toast(`Dubina iskopa mora biti između ${fq(lim[0])} m i ${fq(lim[1])} m.`); } const g = setIskop({ d: v }); if (g) toast(`Dubina iskopa ${fq(g.d)} m: iskop ${fq(r2(g.V))} m³.`); });
  const sk = $('#iskSketch', side); if (sk) sk.onclick = () => openSketch();
  const rs = $('#iskReset', side); if (rs) rs.onclick = () => { const g = setIskop({ obris: null }); if (g) toast(TX`Iskop opet prati tlocrt objekta: ${fq(r2(g.X))} × ${fq(r2(g.Y))} m.`); };
}
// Ručna skica iskopa: tlocrt odozgo u mjerilu, objekt i sadašnja jama kao podloga. Klik dodaje ugao; Shift drži crtu vodoravno ili
// okomito (prema većem pomaku: prijelaz je na 45°); uz miš piše duljina od zadnje točke; broj + Enter = točna duljina u smjeru miša;
// klik na prvu točku, Enter ili dvoklik zatvara obris; Backspace ili desni klik briše zadnju točku; Esc odustaje; kotačić zumira.
// Točke se privlače na uglove objekta i sadašnje jame te na mrežu od 5 cm. Zakrenut model iz nacrta (swap) crta se kako stoji
// na nacrtu: prikaz (u, v) = (z, −x).
function openSketch() {
  const g0 = iskopQ(); if (!g0) return toast('Prvo upiši dubinu iskopa.');
  if ($('#skWrap')) return;
  const sw = !!g0.swap, toD = ([x, z]) => (sw ? [z, -x] : [x, z]), toW = ([u, v]) => (sw ? [-v, u] : [u, v]);
  const FP = P.model.fp.map(toD), PIT = g0.bottom.map(toD), pts = [];
  let cur = null, buf = '', snapPt = null, closeHover = false, shift = false, sc = 1, ox = 0, oy = 0, raf = 0;
  const back = document.activeElement;
  const wrap = document.createElement('div'); wrap.id = 'skWrap'; wrap.className = 'sk-wrap';
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', tx('Skica iskopa'));
  wrap.innerHTML = `<div class="sk-top"><b>Skica iskopa</b>
    <span class="sk-hint">Klikni uglove jame. Shift: crta ide vodoravno ili okomito. Upiši broj pa Enter za točnu duljinu. Klik na prvu točku ili Enter zatvara obris.</span>
    <span class="sk-btns"><button class="btn" data-sk="undo" type="button">↶ Zadnja točka</button><button class="btn" data-sk="clear" type="button">Očisti</button><button class="btn" data-sk="fit" type="button">Cijeli pogled</button><button class="btn" data-sk="cancel" type="button">Odustani</button><button class="btn primary" data-sk="save" type="button" disabled>Spremi iskop</button></span></div>
    <div class="sk-stage"><canvas class="sk-cv" tabindex="0" aria-label="Crtaća ploha: tlocrt odozgo. Klik dodaje ugao jame."></canvas><div class="sk-tip" hidden></div></div>
    <div class="sk-bot" aria-live="polite"></div>`;
  document.body.appendChild(wrap);
  const cv = $('.sk-cv', wrap), tip = $('.sk-tip', wrap), bot = $('.sk-bot', wrap), c2 = cv.getContext('2d'), saveB = $('[data-sk="save"]', wrap);
  const css = (n) => getComputedStyle(document.body).getPropertyValue(n).trim() || '#888';
  const S = (p) => [(p[0] - ox) * sc, (p[1] - oy) * sc], Wd = (x, y) => [x / sc + ox, y / sc + oy];
  const len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), mTxt = (m) => uText(`${fq(r2(m))} m`);
  const size = () => { const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1; cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr)); c2.setTransform(dpr, 0, 0, dpr, 0, 0); return r; };
  const fit = () => { const r = size(), all = [...FP, ...PIT, ...pts], xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); const pad = Math.max(3, Math.max(x1 - x0, y1 - y0) * 0.3);
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad; sc = Math.min(r.width / (x1 - x0), r.height / (y1 - y0)); ox = (x0 + x1) / 2 - r.width / 2 / sc; oy = (y0 + y1) / 2 - r.height / 2 / sc; draw(); };
  const poly = (P, close) => { c2.beginPath(); P.forEach((p, i) => { const q = S(p); i ? c2.lineTo(q[0], q[1]) : c2.moveTo(q[0], q[1]); }); if (close) c2.closePath(); };
  const label = (txt, x, y, col, bg) => { c2.font = '600 12px system-ui, sans-serif'; const w = c2.measureText(txt).width + 8; c2.fillStyle = bg; c2.fillRect(x - w / 2, y - 9, w, 18); c2.fillStyle = col; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(txt, x, y); };
  function draw() {
    raf = 0; const r = cv.getBoundingClientRect(), ink = css('--ink'), mut = css('--muted'), line = css('--line'), acc = css('--accent'), pan = css('--panel');
    c2.fillStyle = css('--bg'); c2.fillRect(0, 0, r.width, r.height);
    // mreža: 1 m (ili 5 / 10 m kad je sitno), svaka peta crta jača
    const st = [1, 5, 10, 50].find((s) => s * sc >= 8) || 100, [wx0, wy0] = Wd(0, 0), [wx1, wy1] = Wd(r.width, r.height);
    for (let x = Math.floor(wx0 / st) * st; x <= wx1; x += st) { const k = Math.round(x / st) % 5 === 0; c2.strokeStyle = line; c2.globalAlpha = k ? 0.9 : 0.4; c2.lineWidth = 1; c2.beginPath(); c2.moveTo(S([x, 0])[0], 0); c2.lineTo(S([x, 0])[0], r.height); c2.stroke(); }
    for (let y = Math.floor(wy0 / st) * st; y <= wy1; y += st) { const k = Math.round(y / st) % 5 === 0; c2.strokeStyle = line; c2.globalAlpha = k ? 0.9 : 0.4; c2.beginPath(); c2.moveTo(0, S([0, y])[1]); c2.lineTo(r.width, S([0, y])[1]); c2.stroke(); }
    c2.globalAlpha = 1;
    // objekt i sadašnja jama
    poly(FP, true); c2.fillStyle = mut; c2.globalAlpha = 0.25; c2.fill(); c2.globalAlpha = 1; c2.strokeStyle = ink; c2.lineWidth = 1.5; c2.stroke();
    const fc = FP.reduce((a, p) => [a[0] + p[0] / FP.length, a[1] + p[1] / FP.length], [0, 0]), fs = S(fc); label(tx('Objekt'), fs[0], fs[1], ink, pan);
    poly(PIT, true); c2.setLineDash([6, 5]); c2.strokeStyle = mut; c2.lineWidth = 1.5; c2.stroke(); c2.setLineDash([]);
    // skica
    if (pts.length) {
      if (pts.length >= 3 && closeHover) { poly(pts, true); c2.fillStyle = acc; c2.globalAlpha = 0.15; c2.fill(); c2.globalAlpha = 1; }
      poly(pts, false); c2.strokeStyle = acc; c2.lineWidth = 3; c2.stroke();
      if (cur) { c2.setLineDash([7, 5]); c2.beginPath(); const a = S(pts[pts.length - 1]), b = S(closeHover ? pts[0] : cur); c2.moveTo(a[0], a[1]); c2.lineTo(b[0], b[1]); c2.strokeStyle = acc; c2.lineWidth = 2.5; c2.stroke();
        if (pts.length >= 2 && !closeHover) { c2.globalAlpha = 0.35; c2.beginPath(); const f = S(pts[0]); c2.moveTo(b[0], b[1]); c2.lineTo(f[0], f[1]); c2.lineWidth = 1.5; c2.stroke(); c2.globalAlpha = 1; } c2.setLineDash([]); }
      for (let i = 1; i < pts.length; i++) { const a = S(pts[i - 1]), b = S(pts[i]); label(mTxt(len(pts[i - 1], pts[i])), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ink, pan); }
      pts.forEach((p, i) => { const q = S(p); c2.beginPath(); c2.arc(q[0], q[1], i ? 4 : 7, 0, Math.PI * 2); c2.fillStyle = i ? acc : closeHover ? acc : pan; c2.fill(); c2.strokeStyle = acc; c2.lineWidth = 2; c2.stroke(); });
    }
    if (snapPt && cur && !closeHover) { const q = S(cur); c2.strokeStyle = ink; c2.lineWidth = 1.5; c2.strokeRect(q[0] - 6, q[1] - 6, 12, 12); }
    if (cur) { const q = S(cur); c2.strokeStyle = acc; c2.lineWidth = 1; c2.beginPath(); c2.moveTo(q[0] - 10, q[1]); c2.lineTo(q[0] + 10, q[1]); c2.moveTo(q[0], q[1] - 10); c2.lineTo(q[0], q[1] + 10); c2.stroke(); }
    // mjerilo
    const bars = US ? [5, 10, 20, 50, 100, 200].map((f) => [f * 0.3048, f + ' ft']) : [1, 2, 5, 10, 20, 50, 100].map((m) => [m, fq(m) + ' m']), bar = bars.find(([m]) => m * sc >= 80) || bars[bars.length - 1];
    c2.strokeStyle = ink; c2.lineWidth = 2; c2.beginPath(); c2.moveTo(16, r.height - 18); c2.lineTo(16 + bar[0] * sc, r.height - 18); c2.moveTo(16, r.height - 23); c2.lineTo(16, r.height - 13); c2.moveTo(16 + bar[0] * sc, r.height - 23); c2.lineTo(16 + bar[0] * sc, r.height - 13); c2.stroke();
    c2.fillStyle = ink; c2.font = '12px system-ui, sans-serif'; c2.textAlign = 'left'; c2.textBaseline = 'bottom'; c2.fillText(bar[1], 16, r.height - 26);
    status();
  }
  const redraw = () => { if (!raf) raf = requestAnimationFrame(draw); };
  function status() {
    const n = pts.length, per = pts.reduce((s, p, i) => (i ? s + len(pts[i - 1], p) : s), 0), A = n >= 3 ? Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2 : 0;
    bot.textContent = n ? uText(TX`Uglova: ${n} · duljina crte ${fq(r2(per))} m` + (n >= 3 ? TX` · površina zatvorenog obrisa ${fq(r2(A))} m²` : '')) : tx('Klikni prvi ugao jame. Uglovi objekta i sadašnje jame privlače točku.');
    saveB.disabled = n < 3;
  }
  const pick = (e) => {
    const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, last = pts[pts.length - 1], sh = shift || e.shiftKey;
    let w = Wd(sx, sy); w = [Math.round(w[0] / 0.05) * 0.05, Math.round(w[1] / 0.05) * 0.05]; snapPt = null; closeHover = false;
    if (pts.length >= 3) { const f = S(pts[0]); if (Math.hypot(f[0] - sx, f[1] - sy) < 12) { closeHover = true; return pts[0].slice(); } }
    let best = 12; for (const c of [...FP, ...PIT, ...pts]) { const a = S(c), d = Math.hypot(a[0] - sx, a[1] - sy); if (d < best) { best = d; snapPt = c; } }
    if (snapPt) w = snapPt.slice();
    if (sh && last) w = Math.abs(w[0] - last[0]) >= Math.abs(w[1] - last[1]) ? [w[0], last[1]] : [last[0], w[1]]; // 4 osi pod 90°, prijelaz na 45°
    return w;
  };
  const showTip = (e) => {
    const last = pts[pts.length - 1]; if (!cur || (!last && !buf)) { tip.hidden = true; return; }
    const r = cv.getBoundingClientRect(), x = e ? e.clientX - r.left : S(cur)[0], y = e ? e.clientY - r.top : S(cur)[1];
    tip.textContent = closeHover ? tx('Zatvori obris') : buf ? `${buf}${US ? '' : ' m'} ↵` : mTxt(len(last, cur)); tip.hidden = false;
    tip.style.left = Math.min(r.width - 110, x + 16) + 'px'; tip.style.top = Math.max(0, y - 30) + 'px';
  };
  const add = (p) => { const last = pts[pts.length - 1]; if (last && len(last, p) < 0.01) return; if (pts.length >= MD.OBRIS_MAX) return toast(TX`Najviše ${MD.OBRIS_MAX} uglova.`); pts.push(p); redraw(); };
  const close = () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onRs); document.removeEventListener('keydown', onKey, true); document.removeEventListener('keyup', onKeyUp, true); wrap.remove(); back?.focus?.(); };
  const finish = () => {
    if (pts.length < 3) return toast('Za iskop trebaju barem 3 ugla.');
    const W = pts.map(toW), P2 = MD.normObris(W);
    if (!P2) return toast(MD.polySelfX(W) ? 'Obris siječe sam sebe. Pomakni ili obriši zadnju točku.' : 'Obris je premalen (najmanje 1 m²).');
    close(); const g = setIskop({ obris: P2 });
    if (g) toast(TX`Iskop skiciran (uglova: ${P2.length}), dno ${fq(r2(g.Ab))} m², iskop ${fq(r2(g.V))} m³.` + (g.fits ? '' : ' ' + tx('Objekt ne stane u dno jame. Provjeri obris ili mjere.')));
  };
  const onRs = () => { const c = Wd(cv.clientWidth / 2, cv.clientHeight / 2); size(); ox = c[0] - cv.clientWidth / 2 / sc; oy = c[1] - cv.clientHeight / 2 / sc; redraw(); };
  const onKey = (e) => {
    if (e.key === 'Shift') { shift = true; return; }
    if (e.target.closest && e.target.closest('button') && (e.key === 'Enter' || e.key === ' ')) return;
    if (e.key === 'Escape') { e.preventDefault(); if (buf) { buf = ''; showTip(); } else close(); return; }
    if (e.key === 'Backspace' || (e.key === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); if (buf) buf = buf.slice(0, -1); else pts.pop(); redraw(); showTip(); return; }
    if (e.key === 'Enter') { e.preventDefault();
      if (buf && pts.length && cur) { const v = uLenRd(buf), last = pts[pts.length - 1]; let dx = cur[0] - last[0], dy = cur[1] - last[1]; const L0 = Math.hypot(dx, dy);
        if (!(v > 0)) { toast(US ? 'Enter a length, e.g. 12 ft 6 in.' : 'Upiši duljinu u metrima, npr. 4,5.'); buf = ''; showTip(); return; }
        if (L0 < 1e-6) { dx = 1; dy = 0; } else { dx /= L0; dy /= L0; } buf = ''; add([last[0] + dx * v, last[1] + dy * v]); cur = pts[pts.length - 1]; showTip(); return; }
      finish(); return; }
    if (/^[0-9.,'" ]$/.test(e.key) && !e.ctrlKey && !e.metaKey && pts.length) { e.preventDefault(); if (buf.length < 16) buf += e.key; showTip(); }
  };
  const onKeyUp = (e) => { if (e.key === 'Shift') shift = false; };
  cv.onpointermove = (e) => { cur = pick(e); redraw(); showTip(e); };
  cv.onpointerleave = () => { tip.hidden = true; };
  cv.onpointerdown = (e) => { if (e.button !== 0) return; cv.focus(); const p = pick(e); if (closeHover) return finish(); add(p); cur = p; showTip(e); };
  cv.ondblclick = (e) => { e.preventDefault(); if (pts.length >= 3) finish(); };
  cv.oncontextmenu = (e) => { e.preventDefault(); pts.pop(); redraw(); };
  cv.onwheel = (e) => { e.preventDefault(); const r = cv.getBoundingClientRect(), sx = e.clientX - r.left, sy = e.clientY - r.top, w = Wd(sx, sy), k = Math.pow(1.0015, -e.deltaY); sc = Math.min(400, Math.max(1, sc * k)); ox = w[0] - sx / sc; oy = w[1] - sy / sc; redraw(); };
  wrap.onclick = (e) => { const b = e.target.closest('[data-sk]'); if (!b) return; const a = b.dataset.sk;
    if (a === 'undo') { pts.pop(); redraw(); } else if (a === 'clear') { pts.length = 0; buf = ''; redraw(); } else if (a === 'fit') fit(); else if (a === 'cancel') close(); else if (a === 'save') finish(); cv.focus(); };
  window.addEventListener('resize', onRs); document.addEventListener('keydown', onKey, true); document.addEventListener('keyup', onKeyUp, true);
  requestAnimationFrame(() => { fit(); cv.focus(); });
  return { pts, finish, close, S, cv }; // za testove
}
function bindTlo(side) {
  const box = $('.isk-tlo', side); if (!box) return;
  const cur = () => MD.normTla(P.iskop?.tla), cij = () => ({ ...(MD.normIskop(P.iskop)?.cij || {}) });
  $$('[data-tsel]', box).forEach((b) => b.onclick = () => { const id = b.dataset.tsel; if (id === P.build.tlo) return; setBuild({ tlo: id }); setIskop({}); renderSide3d(); const g = iskopQ(); toast(TX`Vrsta tla: ${tx(MD.optOf('tlo', id).n)}, ${fq(MD.tloCijena(id, P.iskop))} €/m³.` + (g ? ' ' + TX`Iskop ${fq(r2(g.V))} m³.` : '')); });
  $$('[data-tcij]', box).forEach((inp) => { inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } }; inp.oninput = () => inp.classList.remove('bad');
    inp.onchange = () => { const id = inp.dataset.tcij, v = inp.value.trim(), n = v === '' ? null : uPrcRd(v, 'm³'), c = cij();
      if (v !== '' && n == null) { inp.classList.add('bad'); return toast('Upiši broj, npr. 12,50.'); }
      if (n == null || Math.abs(n - MD.optOf('tlo', id).p) < 0.005) delete c[id]; else c[id] = n;
      setIskop({ cij: c }); toast(TX`${tx(MD.optOf('tlo', id).n)}: ${fq(MD.tloCijena(id, P.iskop))} €/m³.`); }; });
  $$('[data-tcr]', box).forEach((b) => b.onclick = () => { const c = cij(); delete c[b.dataset.tcr]; setIskop({ cij: c }); });
  $$('[data-tadd]', box).forEach((b) => b.onclick = () => { const L = cur(); if (L.length >= 8) return toast('Najviše 8 vrsta tla.'); const o = MD.optOf('tlo', b.dataset.tadd);
    setIskop({ tla: [...L, { n: tx(o.n), p: MD.tloCijena(o.id, P.iskop), v: null }] }); setTimeout(() => { const r = $$('.isk-tr', side); r[r.length - 1]?.querySelector('[data-tf="v"]')?.focus(); }, 0); });
  $('#iskTlaAdd', box).onclick = () => { const L = cur(); if (L.length >= 8) return toast('Najviše 8 vrsta tla.'); setIskop({ tla: [...L, { n: '', p: MD.tloCijena(P.build.tlo, P.iskop), v: null }] }); setTimeout(() => { const r = $$('.isk-tr', side); r[r.length - 1]?.querySelector('[data-tf="n"]')?.focus(); }, 0); };
  $$('[data-tdel]', box).forEach((b) => b.onclick = () => { const L = cur(); L.splice(+b.dataset.tdel, 1); setIskop({ tla: L }); });
  $$('.isk-tr [data-tf]', box).forEach((inp) => inp.onchange = () => {
    const L = cur(), i = +inp.closest('.isk-tr').dataset.tla, f = inp.dataset.tf, v = inp.value.trim(); if (!L[i]) return;
    if (f === 'n') L[i].n = v; else if (f === 'p') L[i].p = v === '' ? null : uPrcRd(v, 'm³'); else L[i].v = v === '' ? null : uQtyRd(v, 'm³');
    if ((f === 'p' || f === 'v') && v !== '' && L[i][f] == null) { inp.classList.add('bad'); toast('Upiši broj, npr. 12,50.'); return; }
    setIskop({ tla: L });
  });
  $$('.isk-tr input', box).forEach((inp) => inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } });
}
function iskopHtml() {
  const x = MD.normIskop(P.iskop), g = iskopQ(), tlo = { rast: rastK() }, kam = (P.krov && +P.krov.kam) || 10;
  const POK = [[0, 'Okomito'], [0.5, '2:1'], [1, '1:1'], [1.5, tx('1:1,5')]]  /* bez slova: prevoditelj ekrana ga preskače, pa se prevodi ovdje */;
  return `<div class="box iskbox"><h3>Iskop</h3>
    <label class="isk-l" for="iskD">Dubina iskopa</label>
    <div class="isk-row"><input id="iskD" inputmode="decimal" autocomplete="off" placeholder="npr. 1,73" value="${x ? esc(uLenIn(x.d)) : ''}" aria-describedby="iskHint"><span class="isk-u">m</span><button class="btn" id="iskMic" type="button">Govori</button></div>
    <div class="isk-chips">${US ? [2, 3, 4, 5, 6, 8, 10].map((f) => `<button class="chip" data-iskd="${r2(f * 0.3048)}" type="button" aria-pressed="${!!x && x.d === r2(f * 0.3048)}">${f} ft</button>`).join('') : [0.5, 1, 1.5, 2, 2.5, 3].map((c) => `<button class="chip" data-iskd="${c}" type="button" aria-pressed="${!!x && x.d === c}">${fq(c)} m</button>`).join('')}</div>
    <p class="note" id="iskHint">${US ? 'Type or say the depth: “5 ft 8 in”, “six feet”, “68 in”. A number alone means feet.' : 'Upiši ili reci dubinu: „1,73”, „metar i pol”, „173 cm”.'}</p>
    ${g ? `<div class="isk-dims" aria-label="Mjere jame"><label><span>Širina (X)</span><input id="iskX" inputmode="decimal" autocomplete="off" value="${esc(uLenIn(r2(g.X)))}">${US ? '' : '<i>m</i>'}</label><label><span>Duljina (Y)</span><input id="iskY" inputmode="decimal" autocomplete="off" value="${esc(uLenIn(r2(g.Y)))}">${US ? '' : '<i>m</i>'}</label><label><span>Dubina (Z)</span><input id="iskZ" inputmode="decimal" autocomplete="off" value="${esc(uLenIn(r2(g.Z)))}">${US ? '' : '<i>m</i>'}</label></div>
    <p class="note isk-dn"><span>${g.manual ? (g.rect ? 'Mjere dna jame. Obris je zadan ručno; radni prostor se ne dodaje.' : 'Mjere dna jame (najveća širina i duljina). Obris je zadan ručno; radni prostor se ne dodaje.') : g.rect ? 'Mjere dna jame: tlocrt objekta i radni prostor sa svake strane.' : 'Mjere dna jame (najveća širina i duljina): tlocrt objekta i radni prostor sa svake strane.'}</span>${g.n > 0 ? ' <span>' + TX`Na vrhu, s pokosom: ${fq(r2(g.Xt))} × ${fq(r2(g.Yt))} m.` + '</span>' : ''} <span>Promijeni širinu ili duljinu upisom, ili skiciraj obris.</span></p>
    ${g.manual && !g.fits ? `<p class="note isk-warn" role="status">Objekt ne stane u dno jame. Provjeri obris ili mjere.</p>` : ''}
    <div class="isk-act"><button class="btn" id="iskSketch" type="button">✎ Skiciraj iskop</button>${g.manual ? `<button class="btn" id="iskReset" type="button">Vrati iskop po tlocrtu</button>` : ''}</div>
    ${tloHtml(g)}
    <div class="isk-res"><div><span>Obujam iskopa</span><b>${fq(r2(g.V))} m³</b></div><div><span>Dno jame</span><b>${fq(r2(g.Ab))} m²</b></div><div><span>Odvoz, rastresito</span><b>${fq(r2(g.Vodvoz * tlo.rast))} m³</b></div><div><span>Tura kamiona (${fq(kam)} m³)</span><b>${Math.ceil(g.Vodvoz * tlo.rast / kam)}</b></div></div>
    <details class="isk-more" ${iskMore ? 'open' : ''}><summary>Radni prostor, pokos i prateći radovi</summary>
      <label class="isk-f">Radni prostor oko objekta <span><input id="iskRp" inputmode="decimal" value="${esc(uLenIn(g.rp))}" ${g.manual ? 'disabled title="Kod ručno zadanog obrisa radni prostor je već u obrisu"' : ''}> m</span></label>
      <div class="isk-f"><span>Stranice jame</span><div class="seg">${POK.map(([n, l]) => `<button type="button" data-iskn="${n}" aria-pressed="${g.n === n}">${l}</button>`).join('')}</div></div>
      <label class="isk-c"><input type="checkbox" id="iskZat" ${g.zat ? 'checked' : ''}> Zatrpavanje oko objekta <b>${fq(r2(g.Vzat))} m³</b></label>
      <label class="isk-c"><input type="checkbox" id="iskSlOn" ${g.sl > 0 ? 'checked' : ''}> Šljunčani nasip na dnu <span><input id="iskSl" inputmode="numeric" value="${US ? Math.round((g.sl || 0.3048) / 0.0254) : Math.round((g.sl || 0.3) * 100)}"> cm</span> <b>${g.sl > 0 ? fq(r2(g.Vsl)) + ' m³' : ''}</b></label>
      <label class="isk-c"><input type="checkbox" id="iskDren" ${g.dren ? 'checked' : ''}> Drenaža oko objekta <b>${fq(r2(g.per0))} m</b></label>
      <p class="note">Količine su u sraslom stanju i služe za ponudu; obračun ide po stvarno izvedenom. Stranice dubljeg iskopa moraju se osigurati pokosom ili razupiranjem prema projektu i pravilima zaštite na radu: program računa količine, ne dokazuje stabilnost iskopa.</p>
    </details>
    <div class="isk-act"><button class="btn small" id="iskView" type="button">Pogled na jamu</button><button class="btn small" id="iskOff" type="button">Ukloni iskop</button></div>`
    : '<p class="note">Kad zadaš dubinu, 3D prikaz pokaže jamu u mjerilu, a iskop i odvoz upišu se u ponudu.</p>'}
  </div>`;
}
function bindIskop(side) {
  const el = $('#iskD', side); if (!el) return;
  const commit = (v, src) => {
    if (!(v > 0)) { el.classList.add('bad'); toast(US ? 'I did not understand the depth. Enter it in feet and inches, e.g. 5 ft 8 in.' : 'Nisam razumio dubinu. Upiši je u metrima, npr. 1,73.'); return; }
    const lim = MD.ISKOP_LIM.d; if (v < lim[0] || v > lim[1]) { el.classList.add('bad'); toast(`Dubina iskopa mora biti između ${fq(lim[0])} m i ${fq(lim[1])} m.`); return; }
    const g = setIskop({ d: v }); if (g) toast(`Dubina iskopa ${fq(g.d)} m${src ? ' (' + src + ')' : ''}: iskop ${fq(r2(g.V))} m³.`);
  };
  el.onchange = () => { if (el.value.trim()) commit(parseDubina(el.value)); };
  el.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } };
  el.oninput = () => el.classList.remove('bad');
  // govor: nakon izgovorene dubine čeka se trenutak (da „metar” ne preduhitri „… i pol”), pa se dubina primijeni
  let tm = 0;
  el.addEventListener('dictfinal', () => { clearTimeout(tm); const at = el.value; tm = setTimeout(() => { if (!el.isConnected || el.value !== at) return; const v = parseDubina(at); if (v > 0) { cap.dict && cap.dict.stop().catch(() => {}); commit(v, 'izgovoreno „' + at.trim() + '”'); } }, 900); });
  $('#iskMic', side).onclick = (e) => { if (!dictOn) el.value = ''; dictToggle(el, e.currentTarget); };
  $$('[data-iskd]', side).forEach((b) => b.onclick = () => commit(+b.dataset.iskd));
  bindTlo(side); bindIskopXYZ(side);
  const more = $('.isk-more', side); if (!more) return;
  more.ontoggle = () => { iskMore = more.open; };
  $('#iskRp', side).onchange = (e) => { const v = uLenRd(e.target.value); setIskop({ rp: v == null ? 0.5 : v }); };
  $$('[data-iskn]', side).forEach((b) => b.onclick = () => setIskop({ n: +b.dataset.iskn }));
  $('#iskZat', side).onchange = (e) => setIskop({ zat: e.target.checked });
  const sl = () => { const cm = parseNum($('#iskSl', side).value); return $('#iskSlOn', side).checked ? Math.max(0.05, US ? (cm > 0 ? cm : 12) * 0.0254 : (cm > 0 ? cm : 30) / 100) : 0; }; // na američkim jedinicama polje je u inčima
  $('#iskSlOn', side).onchange = () => setIskop({ sl: sl() }); $('#iskSl', side).onchange = () => { if ($('#iskSlOn', side).checked) setIskop({ sl: sl() }); };
  $('#iskDren', side).onchange = (e) => setIskop({ dren: e.target.checked });
  $('#iskView', side).onclick = () => { if (v3dStage !== 0) { v3dStage = 0; V?.setStage(0); renderStages3d(); } V?.view('pit'); };
  $('#iskOff', side).onclick = () => { setIskop(null); toast('Iskop je uklonjen. Stavke iskopa opet slijede iz vrste temelja.'); };
}
// promjena jedne ili više odluka o izvedbi; vraća broj zamijenjenih stavki
function setBuild(patch, quiet) {
  if (!ensureModel()) return 0;
  const prev = P.build, sz = patch.seizmika !== undefined ? patch.seizmika : prev.seizmika, nb = MD.normBuild({ ...prev, ...patch, seizmika: sz });
  if (JSON.stringify(nb) === JSON.stringify(prev)) return 0;
  if (!quiet) pushUndo();
  const C = P.model.colors, eq = (a, c) => (a || '').toLowerCase() === (c || '').toLowerCase();
  // boja prati materijal (crijep/lim, PVC/drvo) ako korisnik nije odabrao svoju
  [['pokrov', 'krov'], ['stolarija', 'stolarija']].forEach(([k, ck]) => { const o0 = MD.optOf(k, prev[k]), o1 = MD.optOf(k, nb[k]); if (o0.id !== o1.id && o1.boja && (eq(C[ck], o0.boja) || eq(C[ck], MD.DEFAULT_COLORS[ck]))) C[ck] = o1.boja; });
  P.build = nb; MD.applyBuild(P.model, nb);
  const keys = MD.BUILD_KEYS.filter((k) => prev[k] !== nb[k]);
  const n = applySlots([...new Set(keys.flatMap((k) => MD.SLOTS_OF[k]))]);
  touch();
  if (V && view === '3d' && keys.length && !quiet) v3dBuild();
  return n;
}
// vrsta objekta i dimenzije: novi model (iz nacrta rastegnut ili okvirni), uobičajena izvedba za vrstu, preračun stavki izvedbe
const typeOf = () => MD.TYPES.find((t) => t.id === P.modelType) || MD.TYPES.find((t) => t.id === 'kuca');
function curDims() { ensureModel(); return { ...MD.modelDims(P.model), ...(P.modelType === 'nacrt' ? {} : MD.clampDims(P.modelDims || {})) }; }
function setObjekt(type, dims) {
  ensureModel(); pushUndo();
  const T = type ? MD.TYPES.find((t) => t.id === type) : null;
  if (T) P.modelType = T.id; else P.modelType ||= 'kuca';
  if (P.modelType === 'ai' && P.modelSpec) {
    // model iz nacrta (AI): mjere i dijelovi se mijenjaju na specifikaciji, a model i otvori se slažu iznova
    P.modelSpec = MD.specWithDims(P.modelSpec, dims || {}); P.modelDims = undefined; if (dims && (dims.parts || dims.sides)) P.specManual = true; // ručno ispravljeno: usklađivanje to više ne dira
    const nm = MD.modelFromAi(P.modelSpec); if (P.model?.colors) nm.colors = P.model.colors;
    P.model = nm; MD.applyBuild(P.model, P.build); setBuild({ krovOblik: P.modelSpec.roof }, true);
    const n = P.buildLinked ? applySlots(linkSlots()) : isTrade() ? applySlots(tradeSlots(), true) : 0; touch(); return n;
  }
  const base = P.modelType === 'nacrt' ? MD.demoModel() : P.modelType === 'ai' && P.modelBase ? JSON.parse(JSON.stringify(P.modelBase)) : null;
  P.modelDims = MD.clampDims(T ? (T.d || MD.modelDims(base)) : { ...(P.model ? curDims() : {}), ...dims });
  const nm = base ? MD.resizeModel(base, P.modelDims) : MD.autoModel(P.modelDims);
  if (P.model?.colors) nm.colors = P.model.colors;
  P.model = nm; MD.applyBuild(P.model, P.build);
  if (T?.build) setBuild(T.build, true); else if (T?.ai) setBuild({ krovOblik: base.roof.type }, true);
  const n = P.buildLinked ? applySlots(linkSlots()) : isTrade() ? applySlots(tradeSlots(), true) : 0;
  touch();
  return n;
}
const LEN_DIM = new Set(['W', 'D', 'storeyH', 'ov']); // mjere objekta koje su duljine (ostalo su brojevi: etaže, nagib)
function objektHtml() {
  const d = curDims(), T = typeOf(), Q = MD.quantities(P.model), sp = P.modelType === 'ai' && P.modelSpec ? P.modelSpec : null, PB = sp ? MD.partBoxes(sp) : [];
  const F = [['W', 'Širina (m)'], ['D', 'Dubina (m)'], ['floors', 'Broj etaža'], ['storeyH', 'Visina etaže (m)'], ['pitch', 'Nagib krova (°)'], ['ov', 'Prepust krova (m)']];
  return `<details class="ogrp" data-g="objekt" ${openGrp.has('objekt') ? 'open' : ''}><summary><span class="gn">Objekt i dimenzije</span><span class="gv">${esc(tx(T.n))}${P.model.resized ? ' ' + tx('(izmijenjeno)') : ''}</span><span class="gc">${fq(d.W)} × ${fq(d.D)} m · ${etz(d.floors)}</span></summary>
    ${(P.modelSpec || P.modelBase) && P.modelType !== 'ai' ? `<p class="note isk-warn" role="status">Zgrada trenutno nije model pročitan s nacrta. Vrati ga klikom na „Iz nacrta (AI)”.</p>` : ''}
    <div class="opts">${MD.TYPES.filter((t) => (!t.demo || hasDemo()) && (!t.ai || P.modelBase || P.modelSpec)).map((t) => `<button class="opt" data-ty="${t.id}" aria-pressed="${t.id === T.id}"><span class="on">${esc(t.n)}</span><span class="pr">${t.d ? etz(t.d.floors) : ''}</span><span class="nt">${t.d ? `${fq(t.d.W)} × ${fq(t.d.D)} m, etaža ${fq(t.d.storeyH)} m` : esc(t.note)}</span></button>`).join('')}
      ${sp ? `<div class="dims">${[['W', 'Širina podnožja (m)'], ['D', 'Dubina podnožja (m)']].map(([k, l]) => `<label for="dm_${k}">${l}<input id="dm_${k}" data-dm="${k}" inputmode="decimal" value="${uLenIn(d[k])}"></label>`).join('')}</div>
        ${sp.parts.map((p, i) => `<div class="part" data-part="${i}"><b>${i + 1}. <input class="pn" data-pf="name" value="${esc(p.name)}" aria-label="Naziv dijela"></b>
          <div class="dims"><label>Broj etaža<input data-pf="floors" inputmode="numeric" value="${p.floors}"></label><label>Visine etaža (m)<input data-pf="heights" value="${esc(p.heights.map((h) => uLenIn(h)).join(' / '))}" title="Visina svake etaže odozdo prema gore, odvojeno kosom crtom. Jedan broj vrijedi za sve etaže."></label>
          ${i ? [['g', 'Uvlaka gore (m)'], ['d', 'Uvlaka desno (m)'], ['dl', 'Uvlaka dolje (m)'], ['l', 'Uvlaka lijevo (m)']].map(([k, l]) => `<label>${l}<input data-pf="in_${k}" inputmode="decimal" value="${esc(uLenIn(p.inset[k]))}"></label>`).join('') : ''}</div>
          ${(p.balconies || []).length ? '<p class="note" style="margin:8px 0 0">Balkoni: strana tlocrta i ograda; ispod početak, kraj i istak u metrima te etaže.</p>' : ''}
          ${(p.balconies || []).map((b, j) => { const hz = b.side === 'gore' || b.side === 'dolje', sp = (hz ? PB[i]?.W : PB[i]?.D) || 1; return `<div class="balk" data-bal="${j}"><select data-bf="side" title="Strana dijela na tlocrtu">${MD.SIDES.map((sd) => `<option value="${sd}" ${b.side === sd ? 'selected' : ''}>${sd}</option>`).join('')}</select><select data-bf="rail" title="Ograda">${[['staklo', 'staklena'], ['metal', 'metalna'], ['zid', 'zidana']].map(([k, l]) => `<option value="${k}" ${b.rail === k ? 'selected' : ''}>${l}</option>`).join('')}</select><button class="btn small" data-bkdel="${i}:${j}" title="Ukloni balkon">×</button>
            <input data-bf="a" inputmode="decimal" value="${esc(uLenIn(r2(b.x0 * sp)))}" title="${hz ? 'Početak balkona, mjereno od lijevog ruba dijela na tlocrtu' : 'Početak balkona, mjereno od gornjeg ruba dijela na tlocrtu'}"><input data-bf="b" inputmode="decimal" value="${esc(uLenIn(r2(b.x1 * sp)))}" title="Kraj balkona"><input data-bf="d" inputmode="decimal" value="${esc(uLenIn(b.d))}" title="Istak balkona"><input data-bf="fl" value="${(b.floors || []).join(', ')}" placeholder="sve etaže" title="Etaže dijela na kojima je balkon (1 = najdonja); prazno = sve"></div>`; }).join('')}
          <button class="btn small" data-bkadd="${i}">+ Balkon</button>
          ${i ? `<button class="btn small" data-pdel="${i}">Ukloni ovaj dio</button>` : ''}</div>`).join('')}
        ${sp.parts.length < 4 ? '<button class="btn small" id="pAdd">+ Dodaj uvučeni gornji dio</button>' : ''}
        ${sp.facades.length ? `<div class="part"><b>Pročelja s nacrta: na kojoj su strani tlocrta</b><div class="dims">${sp.facades.map((f, i) => `<label>${esc(String(f.name || TX`Pročelje ${i + 1}`).slice(0, 34))}<select data-fs="${i}">${MD.SIDES.map((sd) => `<option value="${sd}" ${f.side === sd ? 'selected' : ''}>${sd}</option>`).join('')}</select></label>`).join('')}</div></div>` : ''}`
      : `<div class="dims">${F.map(([k, l]) => `<label for="dm_${k}">${l}<input id="dm_${k}" data-dm="${k}" inputmode="decimal" value="${LEN_DIM.has(k) ? esc(uLenIn(d[k])) : fq(d[k])}" title="${MD.DIM_LIM[k].join(' – ')}${LEN_DIM.has(k) ? ' m' : ''}"></label>`).join('')}</div>`}
      <p class="note">${TX`Ukupna visina ${fq(r2(MD.topOf(P.model)))} m, ${etz(d.floors)}. Tlocrt prizemlja ${fq(r2(Q.A))} m², sve etaže ${fq(r2(Q.slabVol / 0.2))} m².`}${sp ? ' <span>Gore, desno, dolje i lijevo su strane slike tlocrta na nacrtu. Otvori se nakon svake promjene slažu iznova iz pročitanih pročelja.</span>' : P.modelType === 'nacrt' || P.modelType === 'ai' ? ' <span>Model iz nacrta se rasteže: prozori i vrata zadržavaju veličinu, etaže se dodaju ponavljanjem kata.</span>' : ''}</p>
      <button class="btn primary" id="dmApply">Primijeni dimenzije</button>
      ${pdfDoc && !P.pdf?.demo ? '<button class="btn small ai" id="dmAiModel" title="AI pročita tlocrt, presjek i pročelja iz otvorenog dokumenta i složi model">AI: složi 3D model iz nacrta</button>' : ''}
      ${P.buildLinked ? '<button class="btn small ai" id="dmAi" title="Podovi, žbuke, izolacije i instalacije ne ovise o izvedbi, pa ih dimenzije ne mijenjaju same">AI: uskladi ostale stavke s dimenzijama</button>' : ''}</div></details>`;
}
function bindObjekt(side) {
  const after = (n, msg) => { render3D(); renderCounts(); toast(msg + (n ? ` Preračunato ${n} stavki izvedbe.` : '')); };
  $$('[data-ty]', side).forEach((b) => b.onclick = () => { openGrp.add('objekt'); const n = setObjekt(b.dataset.ty), T = typeOf(); after(n, `${T.n}: standardne dimenzije${T.build ? ' i uobičajena izvedba' : ''}.`); });
  const readParts = () => $$('[data-part]', side).map((el, i) => { const g = (k) => $(`[data-pf="${k}"]`, el)?.value ?? '', hs = g('heights').split(/[\/;]|\s+-\s+/).map((x) => uLenRd(x.trim())).filter((v) => v > 0);
    const old = P.modelSpec?.parts[i] || {}, PB = MD.partBoxes(P.modelSpec)[i] || { W: 1, D: 1 };
    const balconies = $$("[data-bal]", el).map((r) => { const v = (k) => $(`[data-bf="${k}"]`, r).value, sd = v('side'), sp = (sd === 'gore' || sd === 'dolje' ? PB.W : PB.D) || 1; return { side: sd, x0: (uLenRd(v('a')) || 0) / sp, x1: (uLenRd(v('b')) || 0) / sp, d: uLenRd(v('d')) || 1.5, rail: v('rail'), floors: v('fl').split(/[,; ]+/).map(Number).filter((n) => n > 0) }; });
    return { ...(old.shape ? { shape: old.shape } : {}), name: g('name'), floors: parseNum(g('floors')) || hs.length || 1, heights: hs, inset: i ? { g: uLenRd(g('in_g')) || 0, d: uLenRd(g('in_d')) || 0, dl: uLenRd(g('in_dl')) || 0, l: uLenRd(g('in_l')) || 0 } : null, balconies }; });
  $$('[data-pf]', side).forEach((i) => i.onkeydown = (e) => { if (e.key === 'Enter') apply(); });
  const pa = $('#pAdd', side); if (pa) pa.onclick = () => { const ps = readParts(); ps.push({ name: 'Gornji dio', floors: 1, heights: [3], inset: { g: 2, d: 2, dl: 2, l: 2 } }); const n = setObjekt(null, { parts: ps }); after(n, 'Dodan je uvučeni gornji dio: upiši mu etaže i uvlake.'); };
  $$('[data-bkadd]', side).forEach((b) => b.onclick = () => { const ps = readParts(); ps[+b.dataset.bkadd].balconies.push({ side: 'dolje', x0: 0.1, x1: 0.4, d: 1.5, rail: 'staklo', floors: [] }); const n = setObjekt(null, { parts: ps }); after(n, 'Dodan je balkon: upiši mu stranu, položaj i istak.'); });
  $$('[data-bkdel]', side).forEach((b) => b.onclick = () => { const [pi, bi] = b.dataset.bkdel.split(':').map(Number), ps = readParts(); ps[pi].balconies.splice(bi, 1); const n = setObjekt(null, { parts: ps }); after(n, 'Balkon je uklonjen.'); });
  $$('[data-bf]', side).forEach((x) => { if (x.tagName === 'SELECT') x.onchange = () => apply(); else x.onkeydown = (e) => { if (e.key === 'Enter') apply(); }; });
  $$('[data-pdel]', side).forEach((b) => b.onclick = () => { const ps = readParts(); ps.splice(+b.dataset.pdel, 1); const n = setObjekt(null, { parts: ps }); after(n, 'Dio zgrade je uklonjen.'); });
  const apply = () => { const d = {}; $$('[data-dm]', side).forEach((i) => { const v = LEN_DIM.has(i.dataset.dm) ? uLenRd(i.value) : parseNum(i.value); if (v != null) d[i.dataset.dm] = v; }); if (P.modelType === 'ai' && P.modelSpec) { d.parts = readParts(); d.sides = $$('[data-fs]', side).map((x) => x.value); } const n = setObjekt(null, d), c = curDims(); after(n, `Dimenzije: ${fq(c.W)} × ${fq(c.D)} m, ${MD.etaze(c.floors)}, etaža ${fq(c.storeyH)} m.`); };
  $('#dmApply', side).onclick = apply;
  $$('[data-fs]', side).forEach((x) => x.onchange = apply);
  const am = $('#dmAiModel', side); if (am) am.onclick = () => aiBuildModel();
  $$('[data-dm]', side).forEach((i) => i.onkeydown = (e) => { if (e.key === 'Enter') apply(); });
  const ai = $('#dmAi', side); if (ai) ai.onclick = () => { const c = curDims(), Q = MD.quantities(P.model); sendChat(`Dimenzije objekta su sada ${fq(c.W)} × ${fq(c.D)} m, ${c.floors} etaža (${MD.etaze(c.floors)}), visina etaže ${fq(c.storeyH)} m, tlocrt ${fq(r2(Q.A))} m², sve etaže ${fq(r2(Q.A * c.floors))} m². Stavke izvedbe (polje izvedba = true) su već preračunate, njih ne diraj. Pregledaj OSTALE stavke koje ovise o veličini objekta (podovi, estrih, žbuke, bojanje, izolacije, pregradni zidovi, podno grijanje, humus, nasip) i uskladi im količine s novim dimenzijama alatom promijeni_stavku, uz obrazloženje izračuna. Ne mijenjaj stavke sa statusom rucno, mjereno ili ok. Na kraju kratko reci što si promijenio.`, { complex: true, show: tx('Uskladi ostale stavke troškovnika s novim dimenzijama objekta.') }); };
}
function buildCost() { return P.items.filter((i) => i.slot).reduce((s, i) => s + (i.qty || 0) * (i.price || 0), 0); }
const bkey = (b) => MD.BUILD_KEYS.map((k) => b[k]).join('|');
const eur0 = (n) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(Math.round(n / 10) * 10) + ' €';

/* ---------- 3D PRIKAZ ---------- */
let VZ = null, V = null, V3P = null, v3dStage = 5, sideTab = 'izvedba';
const bim = { st: null, axis: null, t: 0.5, xray: false }; // BIM alati: odabrana etaža, presjek, prozirni prikaz
const openGrp = new Set();
const STAGES3D = [
  { n: 'Iskop', ph: ['pripremni', 'iskop'] }, { n: 'Temelji', ph: ['temelji'] }, { n: 'Konstrukcija', ph: ['konstrukcija'] },
  { n: 'Krovište', ph: ['krov'] }, { n: 'Fasada i stolarija', ph: ['fasada', 'instalacije'] }, { n: 'Gotov objekt', ph: ['zavrsni'] },
];
// dio 3D modela → stavke troškovnika i pripadna odluka o izvedbi (bk)
const PARTS3D = {
  iskop: { n: 'Iskop i zemljani radovi', f: (i) => i.group === 'g02', bk: 'tlo' },
  temelji: { n: 'Temelji i podna ploča', f: (i) => i.phase === 'temelji', bk: 'temelji' },
  zidovi: { n: 'Zidovi', f: (i) => i.group === 'g04' || i.slot === 'zid', bk: 'konstrukcija' },
  konstrukcija: { n: 'AB konstrukcija', f: (i) => i.group === 'g03' && i.phase !== 'temelji', bk: 'konstrukcija' },
  celik: { n: 'Čelična konstrukcija', f: (i) => i.group === 'g15' || i.slot === 'celik', bk: 'konstrukcija' },
  fasada: { n: 'Fasada', f: (i) => i.group === 'g09' || i.slot === 'fasada' || (i.group === 'g04' && /vanjsk/i.test(i.desc)), bk: 'fasada' },
  krov: { n: 'Krovište i pokrov', f: (i) => i.group === 'g06' || i.group === 'g07' || i.slot === 'krovK' || i.slot === 'pokrov', bk: 'krovOblik' },
  limarija: { n: 'Limarija (oluci, opšavi)', f: (i) => i.group === 'g08', bk: 'pokrov' },
  stolarija: { n: 'Prozori i vrata', f: (i) => i.group === 'g10', bk: 'stolarija' },
  balkon: { n: 'Balkon', f: (i) => /balkon|ograd/i.test(i.desc) },
  okolis: { n: 'Gradilište i okoliš', f: (i) => i.group === 'g01' || i.group === 'g14' },
};
const COLOR_LBL = [['fasada', 'Fasada'], ['cokl', 'Podnožje'], ['krov', 'Krov'], ['stolarija', 'Stolarija'], ['limarija', 'Limarija'], ['teren', 'Travnjak']];
function stagePhaseIds(i) { const known = STAGES3D.flatMap((s) => s.ph); return i === STAGES3D.length - 1 ? STAGES3D[i].ph.concat(P.phases.map((p) => p.id).filter((id) => !known.includes(id))) : STAGES3D[i].ph; }
function v3dViews() {
  const m = P.model, out = []; let last = '';
  (m.labels || []).forEach((l, i) => { if (i < m.fp.length && l !== last) out.push([i, LANG === 'hr' ? l.replace('Pročelje ', '') : tx(l)]); last = l; });
  if (!out.length) m.fp.forEach((_, i) => out.push([i, TX`Pročelje ${i + 1}`]));
  return out.concat([['persp', 'Perspektiva'], ['top', 'Odozgo']]);
}
async function render3D() {
  try { if (!VZ) VZ = await import('./viz3d.js'); }
  catch (e) { console.warn(e); $('#v3dLoad').textContent = '3D prikaz se nije mogao učitati u ovom pregledniku.'; return; }
  const had = !!P.model;
  if (!ensureModel()) return show3dEmpty(true);
  show3dEmpty(false); if (!had) touch(false);
  show3dWarn();
  renderSide3d();
  if (!V) {
    try { V = await (V3P ||= VZ.Viz3D.create($('#v3dHost'), { onPick: show3dInfo })); }
    catch (e) { console.warn(e); $('#v3dLoad').textContent = 'Ovaj preglednik ne podržava WebGL 3D prikaz.'; return; }
    $('#v3dLoad')?.remove();
  }
  V.resize();
  // zemljani radovi sa zadanom jamom: prikaz se jednom po projektu otvara na fazi iskopa
  const pit0 = P.mode === 'zemlja' && !!pitSpec() && pitStageFor !== P.id; if (pit0) { pitStageFor = P.id; v3dStage = 0; }
  if (V.model !== P.model || V.buildKey !== bkey(P.build)) { if (JSON.stringify(V.model?.fp) !== JSON.stringify(P.model.fp)) V.viewed = false; V.stage = v3dStage; v3dBuild(); }
  applyPit(); if (V.stage !== v3dStage) V.setStage(v3dStage); if (pit0) V.view('pit', true);
  if (bim.st != null && !bimStoreys()[bim.st]) bim.st = null; applyBim();
  renderSide3d(); renderStages3d();
}
// projekt bez 3D modela: jasno stanje i dva puta do modela (AI iz nacrta ili dimenzije), nikad izmišljena kuća
// Model i otvoreni nacrt moraju biti isti objekt: ako 3D model potječe iz drugog nacrta, to mora jasno pisati.
function modelDocId() { return P.modelDoc || (P.modelType === 'nacrt' ? (P.docs.find((d) => d.demo) || {}).id : null) || null; }
function show3dWarn() {
  let el = $('#v3dWarn'); const src = modelDocId(), cur = P.pdf, bad = !!(P.model && src && cur && !cur.demo && src !== cur.id);
  if (!bad) { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'v3dWarn'; el.className = 'v3d-warn'; $('#v3dHost').append(el); }
  const from = (P.docs.find((d) => d.id === src) || {}).name || 'drugog nacrta';
  el.innerHTML = `<span><b>Ovo nije model otvorenog nacrta.</b> 3D model je složen iz „${esc(from)}”, a otvoren je nacrt „${esc(cur.name)}”, koji još nije pročitan.</span>
    ${hasDemo() ? '<button class="btn small primary" id="w3New">Otvori ovaj nacrt kao novi projekt</button>' : '<button class="btn small primary" id="w3Ai">Složi model iz ovog nacrta</button>'}`;
  const n = $('#w3New', el), a = $('#w3Ai', el);
  if (n) n.onclick = () => splitDocToNew();
  if (a) a.onclick = () => aiBuildModel();
}
// nacrt koji je završio u tuđem projektu (npr. u primjeru) seli se u vlastiti novi projekt
async function splitDocToNew() {
  const d = P.pdf; if (!d || d.demo) return;
  P.docs = P.docs.filter((x) => x !== d); P.meas = P.meas.filter((m) => m.doc !== d.id); P.docId = (P.docs[0] || {}).id || null; linkDoc(P); touch();
  await startProject(d.name.replace(/\.pdf$/i, '').slice(0, 80) || 'Novi projekt');
  P.docs.push(d); P.docId = d.id; linkDoc(P); await loadPdfForProject(); touch(); renderAll(); showView('3d'); autoRead();
}
function show3dEmpty(on) {
  let el = $('#v3dEmpty');
  if (!on) { if (el) el.remove(); return; }
  const w = $('#v3dWarn'); if (w) w.remove();
  if (!el) { el = document.createElement('div'); el.id = 'v3dEmpty'; el.className = 'v3d-empty'; $('#v3dHost').append(el); }
  const docs = P.docs.filter((d) => !d.demo), can = !!pdfDoc && cap.sample && cap.imagesOk;
  el.innerHTML = `<div class="card"><h2>3D model još nije složen</h2>
    <p>${docs.length ? `Za ovaj projekt još nema 3D modela. Mogu ga složiti iz otvorenog dokumenta „${esc(P.pdf?.name || '')}”: pročitam tlocrt, presjek i pročelja i predložim model koji zatim provjeriš i ispraviš.` : 'Učitaj nacrte (PDF) u kartici Nacrt pa ću iz njih složiti 3D model, ili zadaj vrstu objekta i dimenzije.'}</p>
    <div class="btns"><button class="btn primary" id="e3Ai" ${pdfDoc ? '' : 'disabled'}>AI: složi 3D model iz nacrta</button><button class="btn" id="e3Dim">Zadaj vrstu objekta i dimenzije</button></div>
    ${pdfDoc && !can ? (WEB ? '<p class="note">AI čitanje nacrta na ovoj adresi još nije uključeno. Model zadaj vrstom objekta i dimenzijama.</p>' : '<p class="note">AI čitanje nacrta radi samo kad je program otvoren na claude.ai i dopušten mu je Claude.</p>') : ''}
    <p class="note">Model iz nacrta je AI prijedlog: jedan obris zgrade, etaže, krov i otvori s pročelja. Sve dimenzije poslije možeš ručno ispraviti.</p></div>`;
  $('#v3dSide').innerHTML = '<p class="note">Izvedba, cijene i statika pojavit će se kad postoji 3D model objekta.</p>'; $('#v3dStages').innerHTML = '';
  $('#e3Ai').onclick = () => aiBuildModel();
  $('#e3Dim').onclick = () => { openGrp.add('objekt'); sideTab = 'izvedba'; setObjekt('kuca'); render3D(); toast('Okvirni model: odaberi vrstu objekta i upiši dimenzije.'); };
}

/* ---------- AI: 3D model iz nacrta (tlocrt → obris; presjek i pročelja → visine, krov, otvori) ---------- */
function jsonFrom(text) { const a = text.indexOf('{'), b = text.lastIndexOf('}'); if (a < 0 || b <= a) throw new Error('AI nije vratio podatke.'); return JSON.parse(text.slice(a, b + 1)); }
// Odrezan JSON (odgovor prekinut na granici duljine): zadržava sve do zadnjeg cijelog elementa i zatvara otvorene zagrade.
// Vraća null ako se nema što spasiti. Rezultat može biti nepotpun: tko ga koristi mora to napisati korisniku.
function jsonSalvage(text) {
  const a = String(text || '').indexOf('{'); if (a < 0) return null;
  const st = []; let inS = false, bs = false, cut = -1, cutSt = null;
  for (let i = a; i < text.length; i++) {
    const c = text[i];
    if (inS) { if (bs) bs = false; else if (c === '\\') bs = true; else if (c === '"') inS = false; continue; }
    if (c === '"') inS = true;
    else if (c === '{' || c === '[') st.push(c);
    else if (c === '}' || c === ']') { st.pop(); if (!st.length) return null; cut = i + 1; cutSt = st.slice(); }
  }
  if (cut < 0) return null;
  try { return JSON.parse(text.slice(a, cut) + cutSt.reverse().map((c) => (c === '{' ? '}' : ']')).join('')); } catch { return null; }
}
// opt.noCont: odrezan odgovor se ne nastavlja nego odmah javlja (pozivatelj će posao podijeliti na manje upite)
async function askJson(prompt, images, tier, opt = {}) {
  const imgs = (images || []).slice(0, cap.maxImages || 4); // platforma prima najviše 4 slike po upitu
  for (let tryNo = 0; ; tryNo++) {
    try {
      const r = await cap.sample(prompt + '\n\nOdgovori ISKLJUČIVO jednim JSON objektom, bez teksta prije ili poslije. JSON piši zbijeno: bez uvlaka, bez novih redova i bez suvišnih razmaka; brojeve zaokruži na najviše 3 decimale. ' + AI_JEZIK, { ...(imgs.length ? { images: imgs } : {}), modelTier: tier || 'default', cache: false, ...(opt.noCont ? { noCont: true } : {}) });
      try { return jsonFrom(r.text || ''); }
      catch (e) {
        // nastavljeni odgovor: ako je AI umjesto nastavka napisao sve ispočetka, vrijedi zadnji dio; inače se upit ne ponavlja (bio bi opet predug)
        if (r.cont) { if (/^\s*(```(json)?\s*)?\{/.test(r.last || '')) { try { return jsonFrom(r.last); } catch {} } throw Object.assign(e, { code: 'too_long', text: r.text }); }
        throw Object.assign(e, { text: r.text });
      }
    } catch (e) {
      if (tryNo >= 1 || e?.code === 'not_granted' || e?.code === 'too_long') throw e;
      await new Promise((res) => setTimeout(res, e?.code === 'rate_limited' ? 12000 : 1500));
    }
  }
}
// izrez stranice (box = [x0,y0,x1,y1] u udjelima stranice) kao JPEG, dulja stranica do maxSide piksela
async function pageCropBlob(pageNo, box = [0, 0, 1, 1], maxSide = 1568) {
  const page = await pdfDoc.getPage(pageNo), base = page.getViewport({ scale: 1 });
  const bw = (box[2] - box[0]) * base.width, bh = (box[3] - box[1]) * base.height, sc = Math.min(4, maxSide / Math.max(bw, bh));
  const vp = page.getViewport({ scale: sc }), c = document.createElement('canvas'); c.width = Math.max(8, Math.round(bw * sc)); c.height = Math.max(8, Math.round(bh * sc));
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp, transform: [1, 0, 0, 1, -box[0] * vp.width, -box[1] * vp.height] }).promise;
  return await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.86));
}
// brojevi (kote) s položajem unutar izreza: AI ih na slici često ne može pročitati, iz PDF-a su točni
async function pageNums(pageNo, box) {
  const page = await pdfDoc.getPage(pageNo), vp = page.getViewport({ scale: 1 }), tc = await page.getTextContent(), out = [];
  for (const t of tc.items) {
    const str = (t.str || '').trim(); if (!/^[+\-±]?\d{1,4}([.,]\d{1,3})?$/.test(str)) continue;
    const [fx, fy] = vp.convertToViewportPoint(t.transform[4], t.transform[5]).map((v, k) => v / (k ? vp.height : vp.width));
    if (fx < box[0] || fx > box[2] || fy < box[1] || fy > box[3]) continue;
    out.push(`${str}@${((fx - box[0]) / (box[2] - box[0])).toFixed(2)},${((fy - box[1]) / (box[3] - box[1])).toFixed(2)}`);
  }
  return out.slice(0, 260).join(' ');
}
const pageLevels = (n) => [...new Set((pageInfo[n].text.match(/[+\-±]\s?\d{1,2}[.,]\d{2}(?!\d)/g) || []).map((x) => x.replace(/\s/g, '')))].slice(0, 50).join(' ') || 'nema';
let aiModelBusy = false;
const aiMemo = {};
// kratki dnevnik zadnjeg AI čitanja (što je pročitano i gdje je stalo), odvojen od projekta: služi za provjeru i podršku
async function aiReadLog(o) { try { if (cap.db && cap.uid) await cap.db.collection('data/users/' + cap.uid).doc('ailog_' + P.id).set({ t: Date.now(), name: P.name, ...o }); } catch (e) { console.warn(e); } }
async function aiBuildModel() {
  if (aiModelBusy) return toast('AI već slaže model, pričekaj.');
  if (!pdfDoc) return toast('Prvo učitaj nacrte (PDF) u kartici Nacrt.');
  openChat();
  if (cap.sample && cap.imagesOk) { let ready = false; pagesReady.then(() => { ready = true; }); await Promise.resolve(); if (!ready) addMsg('assistant', 'Pripremam stranice nacrta za čitanje…'); }
  await pagesReady;
  if (WEB && (!cap.sample || !cap.imagesOk)) await webCheck();
  if (!cap.sample || !cap.imagesOk) return addMsg('sys', (WEB ? 'AI čitanje nacrta na ovoj adresi još nije uključeno.' : 'AI čitanje nacrta ovdje nije dostupno (otvori program na claude.ai i dopusti mu korištenje Claudea).') + ' 3D model možeš zadati vrstom objekta i dimenzijama.');
  aiModelBusy = true; const say = (t) => { addMsg("sys", t); aiReadLog({ ok: null, step: t }); }, num = (v) => (isFinite(+v) ? +v : null);
  try {
    const memo = (aiMemo[P.docId] ||= {}), MAXI = cap.maxImages || 4;
    say(`Slažem 3D model iz dokumenta „${P.pdf.name}”. 1/6: biram stranice (tlocrt, presjek, pročelja)…`);
    if (!memo.pick) {
      // skenirani ili „spljošteni” nacrti nemaju tekst: stranice se tada razvrstavaju po izgledu, a mjerilo čita sa slike
      const nums = Object.keys(pageInfo).map(Number).sort((x, y) => x - y);
      if (nums.filter((n) => pageInfo[n].text.replace(/\s/g, '').length < 40).length > nums.length * 0.5) {
        memo.vis ||= {};
        const todo = nums.slice(0, 48);
        for (let i = 0; i < todo.length; i += MAXI) {
          const g = todo.slice(i, i + MAXI).filter((n) => !memo.vis[n]); if (!g.length) continue;
          say(`1/6: dokument nema čitljiv tekst, razvrstavam stranice po izgledu (${g[0]}–${g[g.length - 1]} od ${nums.length})…`);
          const r = await askJson('Priložene su stranice arhitektonskog projekta (slike redom). Za svaku sliku vrati {"stranice": [{"vrsta": "tlocrt prizemlja" | "tlocrt kata" | "tlocrt krova" | "tlocrt temelja" | "presjek" | "procelje" | "situacija" | "detalj" | "ostalo", "naslov": naslov crteža kako piše na listu, "mjerilo": broj N iz mjerila 1:N ili null}]} redom po slikama.', await Promise.all(g.map((n) => pageCropBlob(n, [0, 0, 1, 1], 1100))));
          g.forEach((n, k) => { const q = (Array.isArray(r.stranice) ? r.stranice[k] : null) || {}; memo.vis[n] = q; pageInfo[n].title = String(q.naslov || q.vrsta || pageInfo[n].title).slice(0, 60); pageInfo[n].text = `${q.vrsta || ''} ${q.naslov || ''}`; const sc = +q.mjerilo; if (sc >= 20 && sc <= 1000 && !pageInfo[n].ratio) { pageInfo[n].ratio = sc; if (!P.pageScale[n]) P.pageScale[n] = { mPerPt: (0.0254 / 72) * sc, src: 'AI pročitao 1:' + sc + ' (provjeri)' }; } });
        }
      }
      const list = Object.entries(pageInfo).map(([n, i]) => `${n}. „${i.title}” ${i.ratio ? '1:' + i.ratio : ''} | ${i.text.slice(0, 170)}`).join('\n').slice(0, 14000);
      memo.pick = await askJson(`Ovo je popis stranica PDF-a iz projekta zgrade (broj, naslov, mjerilo, početak teksta sa stranice):\n${list}\n\nOdaberi stranice potrebne za 3D model vanjskog oblika zgrade. Vrati {"tlocrt": broj stranice tlocrta prizemlja (ili karakteristične etaže ako prizemlja nema), "tlocrtKata": broj stranice tlocrta karakterističnog kata iznad prizemlja ili null, "presjek": broj stranice presjeka ili null, "procelja": [brojevi stranica pročelja / fasada / pogleda cijele zgrade, najviše 4, bez detalja], "napomena": "kratko"}. Ako dokument ne sadrži tlocrt zgrade, vrati {"tlocrt": null, "napomena": "što dokument sadrži"}.`);
    }
    const pick = memo.pick, tp = +pick.tlocrt;
    if (!tp || !pageInfo[tp]) { delete aiMemo[P.docId]; return say(`U ovom dokumentu nisam našao tlocrt zgrade${pick.napomena ? ' (' + pick.napomena + ')' : ''}. Otvori dokument s tlocrtom, presjekom i pročeljima (popis dokumenata je u kartici Nacrt) ili zadaj dimenzije ručno.`); }
    say(`2/6: tražim obris zgrade na tlocrtu (str. ${tp}, „${pageInfo[tp].title}”)…`);
    const pi = pageInfo[tp], mpp = scaleOf(tp);
    if (!memo.ob) {
      const fr = await askJson('Priložena je stranica arhitektonskog nacrta. Nađi crtež tlocrta zgrade (bez zaglavlja, legende, tablica). Vrati {"okvir":[x0,y0,x1,y1]} u udjelima širine i visine slike (0–1, ishodište gore lijevo) tako da okvir obuhvati cijeli tlocrt zgrade zajedno s vanjskim kotama. Ako je na stranici više tlocrta, uzmi najveći.', [await pageCropBlob(tp)]);
      let box = (Array.isArray(fr.okvir) ? fr.okvir : [0, 0, 1, 1]).map(Number);
      if (box.length !== 4 || box.some((v) => !isFinite(v)) || box[2] - box[0] < 0.08 || box[3] - box[1] < 0.08) box = [0, 0, 1, 1];
      box = [Math.max(0, box[0] - 0.02), Math.max(0, box[1] - 0.02), Math.min(1, box[2] + 0.02), Math.min(1, box[3] + 0.02)];
      const crop = await pageCropBlob(tp, box);
      const ob = await askJson(`Priložen je izrez tlocrta zgrade${pi.ratio ? ' u mjerilu 1:' + pi.ratio : ''}. Odredi VANJSKI obris zgrade: vanjski rub vanjskih zidova (bez balkona, lođa izvan obrisa, terasa, vanjskih stubišta, rampi i nadstrešnica). Vrati {"obris":[[x,y],...]} redom po obodu u udjelima širine i visine OVE slike (0–1, ishodište gore lijevo). Koristi onoliko točaka koliko zgrada ima uglova (pravokutnik 4, razvedeni tlocrt više; zanemari istake manje od 0,5 m). Položaj svakog loma obrisa odredi iz kota uz taj rub (zbroj dijelova mora dati ukupnu mjeru), ne samo odoka. Dodaj "sirina_m" i "dubina_m": ukupnu vanjsku širinu (vodoravno na slici) i dubinu (okomito na slici) zgrade u metrima ako ih možeš odrediti iz kota, inače null; "pouzdanost" 0–1; "napomena".\nBrojevi s nacrta (kote, najčešće u cm) s položajem na ovoj slici u obliku vrijednost@x,y: ${await pageNums(tp, box) || 'nema'}`, [crop], 'complex');
      if (!Array.isArray(ob.obris) || ob.obris.length < 3) throw new Error('obris zgrade nije prepoznat na tlocrtu.');
      Object.assign(memo, { box, crop, ob });
    }
    const { box, crop, ob } = memo;
    let pts = ob.obris.map(([fx, fy]) => [(box[0] + fx * (box[2] - box[0])) * pi.w, (box[1] + fy * (box[3] - box[1])) * pi.h]);
    const ext = (k) => Math.max(...pts.map((q) => q[k])) - Math.min(...pts.map((q) => q[k]));
    const sw = num(ob.sirina_m), sd = num(ob.dubina_m);
    if (mpp) pts = pts.map((q) => [q[0] * mpp, q[1] * mpp]);
    else if (sw > 2) { const k = sw / ext(0); pts = pts.map((q) => [q[0] * k, q[1] * k]); }
    else return say(`Na stranici ${tp} nema mjerila i ne mogu pročitati kote. Postavi mjerilo alatom Mjerilo na toj stranici pa pokreni ponovno.`);
    // kote su točnije od očitanja sa slike: ako se razumno slažu, obris se rasteže na pročitane mjere
    const kx = sw > 2 && Math.abs(sw / ext(0) - 1) < 0.3 ? sw / ext(0) : 1, kz = sd > 2 && Math.abs(sd / ext(1) - 1) < 0.3 ? sd / ext(1) : 1;
    pts = pts.map((q) => [q[0] * kx, q[1] * kz]);
    const W = r2(ext(0)), D = r2(ext(1));
    const sect = +pick.presjek && pageInfo[+pick.presjek] && +pick.presjek !== tp ? +pick.presjek : null;
    const elev = [...new Set((Array.isArray(pick.procelja) ? pick.procelja : []).map(Number).filter((n) => n && pageInfo[n] && n !== tp && n !== sect))].slice(0, 6);
    const pdesc = (n, k, kind) => `Slika ${k}: str. ${n} „${pageInfo[n].title}” (${kind}). Visinske kote na stranici: ${pageLevels(n)}`;
    const pageImg = async (n) => (memo['img' + n] ||= await pageCropBlob(n));
    // 3/5 visine i krov: tlocrt + presjek + pročelja koliko stane u jedan upit (najviše 4 slike)
    if (!memo.hv) {
      const kat = +pick.tlocrtKata && pageInfo[+pick.tlocrtKata] && +pick.tlocrtKata !== tp ? +pick.tlocrtKata : null;
      const hp = [...new Set([sect, kat, ...elev].filter(Boolean))].slice(0, MAXI - 1);
      say(`3/6: čitam dijelove zgrade, etaže, visine i krov${hp.length ? ' (str. ' + hp.join(', ') + ')' : ' (nema presjeka ni pročelja, samo tlocrt)'}…`);
      const imgs = [crop], desc = [`Slika 1: izrez tlocrta prizemlja (str. ${tp}).`];
      for (const n of hp) { imgs.push(await pageImg(n)); desc.push(pdesc(n, imgs.length, n === sect ? 'presjek' : n === kat ? 'tlocrt kata' : 'pročelje')); }
      memo.hv = await askJson(`Slažem 3D model vanjskog oblika zgrade. Obris prizemlja (podnožja) je već određen: širina ${fq(W)} m (vodoravno na tlocrtu) × dubina ${fq(D)} m.\n${desc.join('\n')}\n\nZgrada se opisuje DIJELOVIMA odozdo prema gore. Ako je tlocrt jednak po cijeloj visini, postoji jedan dio. Ako su gornje etaže uvučene ili imaju manji tlocrt (npr. poslovno podnožje i uži stambeni dio iznad), svaki takav volumen je zaseban dio. Izlaz na krov ili stubišna kućica iznad ravnog krova, ako je veća od oko 4 m², također je zaseban, najgornji dio (jedna etaža). Zgrada na kosom terenu: etaža ispod prizemlja (suteren) koja je na barem jednom pročelju cijelom visinom iznad terena BROJI se kao etaža najdonjeg dijela, jer se na tom pročelju vidi; potpuno ukopane etaže se ne broje.\nVrati JSON: {"dijelovi": [{"naziv": npr. "poslovno podnožje" ili "stambeni dio", "etaze": broj nadzemnih etaža tog dijela (podrum i suteren se ne broje), "visineEtaza": [visina svake etaže od poda do poda u m, odozdo prema gore; koristi visinske kote], "uvlaka": null za najdonji dio, a za gornje dijelove {"gore": m, "desno": m, "dolje": m, "lijevo": m} = koliko je rub tog dijela uvučen od ruba dijela ispod, na svakoj strani slike tlocrta (0 ako je u istoj ravnini). Na kojoj strani podnožja gornji dio stoji provjeri i na presjeku i pročeljima, ne samo na tlocrtu kata}], "kotaPoda": visinska kota poda najdonje brojane etaže u m (npr. 0 ili 5.76), "krov": oblik krova najgornjeg dijela: "ravni" | "dvostresni" | "cetverostresni" | "jednostresni", "smjerSljemena": "lijevo-desno" ili "gore-dolje" kako sljeme ide na slici tlocrta (null za ravni krov), "visinaSljemena": od ±0,00 u m ili null, "prepust": prepust krova u m, "pouzdanost": 0–1, "napomene": ["što nisi mogao pročitati ili što je pojednostavljeno"]}.`, imgs, 'complex');
    }
    const hv = memo.hv;
    const partsAi = (Array.isArray(hv.dijelovi) && hv.dijelovi.length ? hv.dijelovi : [{ naziv: 'Zgrada', etaze: hv.etaze, visineEtaza: num(hv.visinaEtaze) ? [num(hv.visinaEtaze)] : [], vrh: hv.visinaVrhaZida }]).slice(0, 4);
    const partsTxt = partsAi.map((p, i) => `${i + 1}. ${p.naziv || 'dio'}: ${num(p.etaze) || '?'} etaža, visine ${(Array.isArray(p.visineEtaza) ? p.visineEtaza : []).join(' / ') || '?'} m`).join('; ');
    // 4/6 tlocrt kata: točan oblik te etaže (krila, uvučena stubišta) i balkoni s ogradama
    const katP = +pick.tlocrtKata && pageInfo[+pick.tlocrtKata] && +pick.tlocrtKata !== tp ? +pick.tlocrtKata : null, katI = partsAi.length > 1 ? 1 : 0;
    if (katP && memo.kat === undefined) {
      say(`4/6: čitam oblik kata i balkone (str. ${katP}, „${pageInfo[katP].title}”)…`);
      try {
        const fr = await askJson('Priložena je stranica arhitektonskog nacrta. Nađi crtež tlocrta zgrade (bez zaglavlja, legende, tablica). Vrati {"okvir":[x0,y0,x1,y1]} u udjelima širine i visine slike (0–1, ishodište gore lijevo) tako da okvir obuhvati cijeli tlocrt te etaže s balkonima i vanjskim kotama, ali bez praznog dijela lista.', [await pageImg(katP)]);
        let kb = (Array.isArray(fr.okvir) ? fr.okvir : [0, 0, 1, 1]).map(Number);
        if (kb.length !== 4 || kb.some((v) => !isFinite(v)) || kb[2] - kb[0] < 0.08 || kb[3] - kb[1] < 0.08) kb = [0, 0, 1, 1];
        kb = [Math.max(0, kb[0] - 0.02), Math.max(0, kb[1] - 0.02), Math.min(1, kb[2] + 0.02), Math.min(1, kb[3] + 0.02)];
        const imgs = [await pageCropBlob(katP, kb)], desc = [`Slika 1: izrez tlocrta kata (str. ${katP})${pageInfo[katP].ratio ? ', mjerilo 1:' + pageInfo[katP].ratio : ''}.`];
        for (const n of elev.slice(0, 2)) { imgs.push(await pageImg(n)); desc.push(pdesc(n, imgs.length, 'pročelje')); }
        const kr = await askJson(`Slažem 3D model zgrade. Dijelovi odozdo prema gore: ${partsTxt}. Tlocrt na slici 1 prikazuje dio „${partsAi[katI].naziv || 'zgrada'}”.\n${desc.join('\n')}\n\nVrati JSON: {"obris": [[x,y],...] vanjski rub vanjskih zidova te etaže, redom po obodu, u udjelima širine i visine slike 1 (0–1, ishodište gore lijevo), SA SVIM lomovima većim od 1 m (krila zgrade, istaci, uvučena stubišta), ali BEZ balkona, lođa i terasa; "sirina_m" i "dubina_m": ukupna širina (vodoravno) i dubina (okomito) tog obrisa u metrima iz kota, inače null; "donjiDio": ako je na tom tlocrtu tankom linijom ucrtan i obris nižeg, šireg dijela zgrade (podnožja), njegov okvir [x0,y0,x1,y1] u udjelima slike 1, inače null; "balkoni": [{"naziv": oznaka s nacrta, "okvir": [x0,y0,x1,y1] okvir tog balkona ili lođe u udjelima slike 1, "ograda": "staklo" | "metal" | "zid" (vidi pročelja: staklena ograda je plava ili prozirna ploha ispred etaže), "etaze": [redni brojevi etaža tog dijela zgrade na kojima balkon postoji, 1 = najdonja; vidi pročelja]}], "napomena": "kratko"}.\nNavedi svaki balkon s tlocrta zasebno. Brojevi s nacrta (kote, najčešće u cm) s položajem na slici 1 u obliku vrijednost@x,y: ${await pageNums(katP, kb) || 'nema'}`, imgs, 'complex');
        memo.kat = { box: kb, r: kr };
      } catch (e) { if (e?.code === 'not_granted') throw e; console.warn(e); memo.kat = null; }
    }
    let katPart = null; const katNote = [];
    if (katP && memo.kat?.r && Array.isArray(memo.kat.r.obris) && memo.kat.r.obris.length >= 3) {
      const { box: kb, r: kr } = memo.kat, ki = pageInfo[katP], km = scaleOf(katP), toPt = ([fx, fy]) => [(kb[0] + fx * (kb[2] - kb[0])) * ki.w, (kb[1] + fy * (kb[3] - kb[1])) * ki.h];
      const op = kr.obris.map((q) => toPt(q.map(Number))), ex = (k) => Math.max(...op.map((q) => q[k])) - Math.min(...op.map((q) => q[k])), ksw = num(kr.sirina_m), ksd = num(kr.dubina_m);
      let kx = km, kz = km;
      if (!km) kx = kz = ksw > 2 ? ksw / ex(0) : 0; else { if (ksw > 2 && Math.abs(ksw / (ex(0) * km) - 1) < 0.3) kx = ksw / ex(0); if (ksd > 2 && Math.abs(ksd / (ex(1) * km) - 1) < 0.3) kz = ksd / ex(1); }
      if (kx > 0) {
        const M2 = ([x, z]) => [x * kx, z * kz], om = op.map(M2), rect = (o) => { const q = (Array.isArray(o) ? o : []).map(Number); return q.length === 4 && q.every(isFinite) ? [...M2(toPt([q[0], q[1]])), ...M2(toPt([q[2], q[3]]))] : null; };
        katPart = MD.katToPart(om, (Array.isArray(kr.balkoni) ? kr.balkoni : []).map((b) => ({ box: rect(b.okvir), rail: b.ograda, floors: b.etaze })).filter((b) => b.box));
        const dd = rect(kr.donjiDio);
        if (katPart && dd && Math.abs((dd[2] - dd[0]) / W - 1) < 0.12 && Math.abs((dd[3] - dd[1]) / D - 1) < 0.12) { // obris podnožja ucrtan na istom tlocrtu: uvlaka je izravno izmjerena
          const mn = (k) => Math.min(...om.map((q) => q[k])), mx = (k) => Math.max(...om.map((q) => q[k])), p0 = (v) => r2(Math.max(0, v));
          katPart.inset = { l: p0(mn(0) - dd[0]), g: p0(mn(1) - dd[1]), d: p0(dd[2] - mx(0)), dl: p0(dd[3] - mx(1)) };
        }
        if (kr.napomena) katNote.push(String(kr.napomena));
      }
    }
    // 5/6 otvori: po dva pročelja u upitu
    memo.facs ||= {}; const failed = [], partial = [], per = Math.max(1, Math.min(2, MAXI - 1));
    // Skupine pročelja čitaju se istovremeno. Ako odgovor za skupinu ne uspije (npr. predug popis otvora pa je odrezan),
    // svako pročelje te skupine čita se ponovno samo za sebe, da nijedno ne ostane bez otvora zbog duljine odgovora.
    const readFac = async (g) => {
      const key = g.join('-');
      if (memo.facs[key]) return;
      say(`5/6: čitam prozore i vrata s pročelja (str. ${g.join(', ')})…`);
      try {
        const imgs = [crop], desc = [`Slika 1: izrez tlocrta (str. ${tp}).`];
        // pročelje se čita s izreza samog crteža (bez zaglavlja i praznog papira): otvori su tada dvostruko veći na slici
        memo.ebox ||= {};
        if (g.some((n) => !memo.ebox[n])) {
          try {
            const fb = await askJson('Priložene su stranice nacrta s pročeljima zgrade. Za svaku sliku vrati okvir crteža pročelja: cijela zgrada s terenom, bez naslova, zaglavlja, pečata i praznog papira. Vrati {"okviri": [[x0,y0,x1,y1], ...]} redom po slikama, u udjelima širine i visine svake slike (0–1, ishodište gore lijevo).', await Promise.all(g.map(pageImg)));
            g.forEach((n, k) => { const q = (Array.isArray(fb.okviri?.[k]) ? fb.okviri[k] : []).map(Number); memo.ebox[n] = q.length === 4 && q.every(isFinite) && q[2] - q[0] > 0.15 && q[3] - q[1] > 0.1 ? [Math.max(0, q[0] - 0.03), Math.max(0, q[1] - 0.04), Math.min(1, q[2] + 0.03), Math.min(1, q[3] + 0.03)] : [0, 0, 1, 1]; });
          } catch (e) { if (e?.code === 'not_granted') throw e; console.warn(e); g.forEach((n) => { memo.ebox[n] ||= [0, 0, 1, 1]; }); }
        }
        for (const n of g) { imgs.push(memo['ecrop' + n] ||= await pageCropBlob(n, memo.ebox[n])); desc.push(pdesc(n, imgs.length, 'pročelje')); }
        const ask = () => askJson(`Slažem 3D model zgrade: tlocrt podnožja ${fq(W)} × ${fq(D)} m. Dijelovi odozdo prema gore: ${partsTxt}.\n${desc.join('\n')}\n\nZa svako pročelje na slikama od 2 nadalje vrati {"procelja": [{"slika": broj slike, "naziv": naziv pročelja s nacrta, "strana": koju stranu tlocrta sa slike 1 to pročelje prikazuje: "gore" | "desno" | "dolje" | "lijevo", "balkona": broj balkona ili lođa s ogradom vidljivih na tom pročelju (0 ako ih nema), "rubovi": [x lijevog ruba zgrade, x desnog ruba zgrade] u razini terena kao udjeli širine TE SLIKE (0–1), "visinaPodnozja": visina vrha najdonjeg dijela zgrade (kod zgrade iz jednog dijela: vrha zida) iznad NAJNIŽE točke terena uz to pročelje, u m (iz visinskih kota ili mjerila), "gornji": [{"dio": redni broj dijela zgrade (2 = prvi dio iznad podnožja), "x0": lijevi rub tog dijela, "x1": desni rub tog dijela}] u udjelima širine pročelja kao x kod otvora (prazno ako zgrada ima jedan dio ili se gornji dio na tom pročelju ne vidi), "otvori": [{"x": položaj sredine otvora po širini TOG pročelja 0–1 (0 = lijevi rub zgrade, 1 = desni rub zgrade, kako je nacrtano), "parapet": visina donjeg ruba otvora od ±0,00 u m (za gornje etaže to je veliki broj, npr. +12,30), "sirina": m, "visina": m, "vrsta": "prozor" | "vrata" | "klizna"}]}], "napomena": "kratko"}.\nŠirina pročelja (x od 0 do 1) uvijek je cijela širina PODNOŽJA, i za prozore na uvučenim gornjim etažama. Izlozi i ostakljene stijene poslovnog prizemlja su "klizna" sa stvarnom širinom i visinom. Ako je na jednoj slici više pročelja, vrati svako kao zaseban zapis. Prije odgovora prebroji otvore na svakoj etaži i provjeri da su svi navedeni. Navedi sve prozore i vrata koje vidiš, svaku etažu posebno (balkonska vrata su "klizna" ako su šira od 1,6 m, inače "vrata"). Stranu odredi po nazivu pročelja (sjever/jug/istok/zapad uz oznaku sjevera na tlocrtu) ili po obliku zgrade.`, imgs, 'complex', { noCont: g.length > 1 });
        // jedno pročelje čiji je odgovor ipak ostao odrezan: zadržavaju se svi otvori pročitani do prekida, uz jasnu napomenu
        let fr2, part = false;
        try { fr2 = await ask(); }
        catch (e) { const sv = g.length === 1 && e?.code !== 'not_granted' ? jsonSalvage(e?.text) : null; if (!sv || !Array.isArray(sv.procelja) || !sv.procelja.some((f) => Array.isArray(f.otvori) && f.otvori.length)) throw e; fr2 = sv; part = true; }
        const list = Array.isArray(fr2.procelja) ? fr2.procelja : [];
        // nacrtana širina pročelja u metrima (iz rubova na slici i mjerila stranice): razlikuje dulju od kraće strane zgrade
        list.forEach((f) => { const n = g[(Math.round(+f.slika) || 2) - 2] ?? g[0], mp = scaleOf(n), rb = Array.isArray(f.rubovi) ? f.rubovi.map(Number) : []; f.sirina_m = mp && rb.length === 2 && rb[1] - rb[0] > 0.05 && rb[1] <= 1.01 ? r2((rb[1] - rb[0]) * (memo.ebox[n][2] - memo.ebox[n][0]) * pageInfo[n].w * mp) : null; });
        memo.facs[key] = { list, note: part ? `popis otvora sa str. ${g[0]} bio je predug i prekinut je: zadnji otvori na tom pročelju možda nedostaju (provjeri)` : fr2.napomena };
        if (part) partial.push(...g);
      } catch (e) {
        if (e?.code === 'not_granted') throw e; console.warn(e);
        if (g.length > 1) { say(`Popis otvora sa str. ${g.join(', ')} nije stao u jedan odgovor: čitam svako pročelje posebno…`); for (const n of g) await readFac([n]); }
        else failed.push(...g);
      }
    };
    { const groups = []; for (let i = 0; i < elev.length; i += per) groups.push(elev.slice(i, i + per)); await pool(3, groups.map((g) => () => readFac(g))); }
    hv.procelja = Object.values(memo.facs).flatMap((f) => f.list);
    hv.napomene = [...(Array.isArray(hv.napomene) ? hv.napomene : []), ...katNote, ...Object.values(memo.facs).map((f) => f.note).filter(Boolean), ...(failed.length ? [`otvore sa str. ${failed.join(', ')} nisam uspio pročitati (pokreni ponovno za dopunu)`] : [])];
    say('6/6: slažem model…');
    let z0 = num(hv.kotaPoda) || 0;
    { const hps = hv.procelja.map((f) => num(f.visinaPodnozja)).filter((v) => v > 2), Hp = hps.length ? Math.max(...hps) : 0, p0 = partsAi[0], h0 = (Array.isArray(p0.visineEtaza) ? p0.visineEtaza : []).map(num).filter((v) => v > 0), sum0 = h0.reduce((x, y) => x + y, 0), miss = Hp - sum0;
      if (sum0 > 0 && miss > 2.4 && miss < 9 && hps.filter((v) => v - sum0 > 2.4).length >= Math.min(2, hps.length)) { p0.visineEtaza = [r2(miss), ...h0]; p0.etaze = h0.length + 1; z0 = r2(z0 - miss); hv.napomene = [`najdonjem dijelu dodao sam donju etažu visine ${fq(r2(miss))} m: na pročeljima je vrh podnožja ${fq(r2(Hp))} m iznad terena, a iz presjeka je pročitano samo ${fq(r2(sum0))} m`, ...hv.napomene]; } }
    const ROOF = { ravni: 'flat', dvostresni: 'gable', cetverostresni: 'hip', jednostresni: 'mono' };
    const res = MD.resolveSpec(MD.normSpec({ fp: pts, roof: ROOF[hv.krov] || 'flat', ridgeDir: hv.smjerSljemena === 'lijevo-desno' ? 'x' : 'z', ridgeH: num(hv.visinaSljemena), ov: num(hv.prepust), z0,
      parts: partsAi.map((p, i) => ({ name: p.naziv, floors: num(p.etaze), heights: (Array.isArray(p.visineEtaza) ? p.visineEtaza : []).map(num).filter((v) => v > 0), wallTop: num(p.vrh), inset: i && p.uvlaka ? { g: num(p.uvlaka.gore), d: num(p.uvlaka.desno), dl: num(p.uvlaka.dolje), l: num(p.uvlaka.lijevo) } : null })).map((p, i) => {
        if (!katPart || i !== katI) return p;
        const q = { ...p, balconies: katPart.balconies }; if (!i) return q;
        // veličina i oblik s tlocrta kata; položaj iz ucrtanog podnožja ili s one strane na kojoj je AI vidio manju uvlaku
        const n = p.inset || { g: 0, d: 0, dl: 0, l: 0 }, lf = (n.l || 0) <= (n.d || 0), tp2 = (n.g || 0) <= (n.dl || 0), rw = Math.max(0, W - katPart.W), rdp = Math.max(0, D - katPart.D), al = Math.min(rw, lf ? n.l || 0 : rw - (n.d || 0)), ag = Math.min(rdp, tp2 ? n.g || 0 : rdp - (n.dl || 0));
        q.inset = katPart.inset || { l: r2(Math.max(0, al)), d: r2(rw - Math.max(0, al)), g: r2(Math.max(0, ag)), dl: r2(rdp - Math.max(0, ag)) };
        if (katPart.shape) q.shape = katPart.shape; return q;
      }),
      facades: (Array.isArray(hv.procelja) ? hv.procelja : []).map((f) => ({ side: f.strana, name: f.naziv, width: num(f.sirina_m), upper: (Array.isArray(f.gornji) ? f.gornji : []).map((u) => ({ part: num(u.dio), x0: num(u.x0), x1: num(u.x1) })).filter((u) => u.part >= 2 && u.x1 > u.x0),
        openings: (Array.isArray(f.otvori) ? f.otvori : []).map((o) => ({ x: num(o.x), s: num(o.parapet), w: num(o.sirina), h: num(o.visina), t: o.vrsta })) })) }));
    let spec = res.spec;
    { // mjera tlocrta koja nije potvrđena kotom (nečitljive kote na skenu) usklađuje se s nacrtanom širinom pročelja na toj strani
      const bb = MD.bbox({ fp: spec.fp }), fix = {};
      for (const [ax, dim, known] of [['W', bb.x1 - bb.x0, sw > 2], ['D', bb.z1 - bb.z0, sd > 2]]) {
        const ws = spec.facades.filter((f) => f.width > 2 && ((f.side === 'gore' || f.side === 'dolje') === (ax === 'W'))).map((f) => f.width); if (known || !ws.length) continue;
        const avg = ws.reduce((x, y) => x + y, 0) / ws.length, rel = avg / dim - 1;
        if (Math.abs(rel) > 0.03 && Math.abs(rel) < 0.2 && Math.max(...ws) / Math.min(...ws) < 1.04) { fix[ax] = r2(avg); res.notes.push(`${ax === 'W' ? 'širinu' : 'dubinu'} tlocrta (${fq(r2(dim))} m, bez čitljive kote) uskladio sam s nacrtanom širinom pročelja: ${fq(r2(avg))} m`); }
      }
      if (fix.W || fix.D) spec = MD.specWithDims(spec, fix);
    }
    const base = MD.modelFromAi(spec);
    pushUndo();
    if (P.model?.colors) base.colors = P.model.colors;
    P.modelSpec = spec; P.aiLang = LANG; P.specManual = undefined; P.modelBase = undefined; P.modelType = 'ai'; P.modelDoc = P.docId; P.modelDims = undefined; P.model = base; MD.applyBuild(P.model, P.build);
    // veća zgrada ili visoke etaže: zidana izvedba ne prolazi osnovna pravila, pa predlažem armirani beton i temeljnu ploču
    const nFl = MD.floorsAll(base), tall = nFl >= 4 || MD.quantities(base).hMax > 4;
    setBuild({ krovOblik: spec.roof, ...(tall && P.build.konstrukcija !== 'skelet' ? { konstrukcija: 'ab', temelji: 'ploca' } : {}) }, true);
    if (P.buildLinked) applySlots(linkSlots()); else if (isTrade()) applySlots(tradeSlots(), true);
    touch();
    const d = MD.modelDims(base), allV = MD.volsOf(base), nOps = allV.reduce((s0, v) => s0 + v.openings.length, 0), conf = Math.round(100 * Math.min(num(ob.pouzdanost) ?? 0.5, num(hv.pouzdanost) ?? 0.5)), notes = [ob.napomena, ...(Array.isArray(hv.napomene) ? hv.napomene : [])].filter(Boolean).map(String);
    const partLines = spec.parts.map((p, i) => `  ${i + 1}. ${p.name}: ${p.floors} ${p.floors === 1 ? 'etaža' : p.floors < 5 ? 'etaže' : 'etaža'}, visine ${p.heights.map((h) => fq(h)).join(' / ')} m${p.shape ? `, tlocrt s ${p.shape.length} uglova` : ''}${p.balconies?.length ? `, balkona na etaži: ${p.balconies.length} (${[...new Set(p.balconies.map((b) => b.rail === 'staklo' ? 'staklena ograda' : b.rail === 'metal' ? 'metalna ograda' : 'zidana ograda'))].join(', ')})` : ''}${p.inset ? `, uvučeno gore ${fq(p.inset.g)} · desno ${fq(p.inset.d)} · dolje ${fq(p.inset.dl)} · lijevo ${fq(p.inset.l)} m` : ''}`).join('\n');
    // kontrola potpunosti: što je pročitano, a što je završilo u modelu
    const nRead = spec.facades.reduce((a, f) => a + f.openings.length, 0), nDrop = MD.specStats(spec).dropped, bSeen = Math.max(0, ...hv.procelja.map((f) => num(f.balkona) || 0)), bMod = spec.parts.reduce((a, q) => a + (q.balconies?.length || 0), 0);
    const warn = [failed.length ? `OTVORI SA STR. ${failed.join(', ')} NISU PROČITANI: pokreni čitanje nacrta ponovno (čitat će se samo ta pročelja)` : '', partial.length ? `popis otvora sa str. ${partial.join(', ')} je nepotpun` : '', elev.length && !failed.length && !nRead ? 'na pročeljima nije pročitan nijedan prozor ni vrata: provjeri jesu li odabrane prave stranice pročelja' : '', spec.facades.length && spec.facades.length < 4 ? `pročitana su samo ${spec.facades.length} pročelja od 4` : '', nDrop ? `${nDrop} pročitanih otvora nije našlo zid u modelu` : '', bSeen > 0 && !bMod ? `na pročeljima su vidljivi balkoni (do ${bSeen} na jednom pročelju), a u model nisu ušli: dodaj ih u Objekt i dimenzije ili ponovi čitanje` : ''].filter(Boolean);
    const kontrola = `• kontrola: pročelja ${spec.facades.length}/4, otvora pročitano ${nRead}, balkona u modelu ${bMod}${warn.length ? '\n• PROVJERI: ' + warn.join('; ') : ''}\n`;
    addMsg('assistant', `3D model je složen iz nacrta (AI prijedlog, provjeri ga):\n• tlocrt podnožja ${fq(d.W)} × ${fq(d.D)} m, ${base.fp.length} uglova (str. ${tp})\n• ${spec.parts.length > 1 ? 'dijelovi zgrade' : 'zgrada'} (ukupno ${MD.etaze(d.floors)}, visina ${fq(r2(MD.topOf(P.model)))} m):\n${partLines}\n• krov: ${MD.optOf('krovOblik', spec.roof).n.toLowerCase()}; ${spec.facades.length ? '' : elev.length ? `pročelja (str. ${elev.join(', ')}) nisu pročitana, pa prozori i vrata nisu ucrtani: pokreni čitanje nacrta ponovno; ` : 'u dokumentu nema pročelja, pa prozori i vrata nisu ucrtani (dodaj dokument s pročeljima i pokreni ponovno); '}${nOps} otvora s pročelja (${spec.facades.map((f) => `${String(f.name || 'pročelje').replace(/\s*PROČELJE\s*/i, '').toLowerCase() || 'pročelje'} = ${f.side}`).join(', ')})\n${res.notes.length ? '• usklađivanje nacrta: ' + res.notes.join('; ') + '\n' : ''}${kontrola}• pouzdanost oko ${conf} %${tall ? '\n• izvedbu sam postavio na armirani beton i temeljnu ploču (zidana ne prolazi osnovna pravila za ovu visinu); promijeni ako projekt kaže drukčije' : ''}${notes.length ? '\nNapomene: ' + notes.slice(0, 5).join(' · ') : ''}\n\nSvaki dio (etaže, visine, uvlake, balkone), strane pročelja i ukupne mjere ispravi u 3D prikaz → Izvedba i cijene → Objekt i dimenzije.`);
    aiReadLog({ ok: true, msg: P.chat[P.chat.length - 1]?.content || '', parts: spec.parts, sides: spec.facades.map((f) => ({ n: f.name, side: f.side, ai: f.sideAi, w: f.width, up: f.upper, ops: f.openings.length })), kat: memo.kat?.r || null, katBox: memo.kat?.box || null, fp: spec.fp, vols: MD.volsOf(P.model).map((v) => ({ fp: v.fp, ops: v.openings.length, bk: (v.balconies || []).length })) });
    if (!failed.length) delete aiMemo[P.docId];
    showView('3d');
  } catch (e) {
    console.warn(e); aiReadLog({ ok: false, err: String(e?.message || e), code: e?.code || null });
    addMsg('sys', e?.code === 'not_granted' ? (WEB && e.message ? e.message + ' ' : 'AI nije dopušten u ovom prikazu. ') + '3D model zadaj vrstom objekta i dimenzijama.' : e?.code === 'rate_limited' ? 'AI je trenutno zauzet (ograničenje broja upita). Pokušaj ponovno za minutu.' : `Nisam uspio složiti model (${e?.message || e}). Pokreni ponovno: koraci koji su uspjeli neće se ponavljati. Dimenzije možeš zadati i ručno.`);
  } finally { aiModelBusy = false; }
}
function renderStages3d() {
  const t = totals(); let cum = 0;
  $('#v3dStages').innerHTML = STAGES3D.map((s, i) => {
    const ids = stagePhaseIds(i), sum = ids.reduce((a, id) => a + (t.byPhase[id] || 0), 0); cum += sum;
    const n = ITEMS().filter((it) => ids.includes(it.phase)).length;
    return `<button data-st="${i}" class="${i < v3dStage ? 'done' : ''}" aria-current="${i === v3dStage}"><b>${i + 1}. ${esc(s.n)}</b><span>${t.sum ? 'do sada ' + eur(cum) : n + ' stavki'}</span></button>`;
  }).join('');
  $$('#v3dStages [data-st]').forEach((b) => b.onclick = () => { v3dStage = +b.dataset.st; V?.setStage(v3dStage); renderStages3d(); });
}
// Konstrukcija: mjere (v0.38). Debljine u cm (u američkim jedinicama u inčima), duljina unutarnjih zidova u m, armatura u kg/m³.
// Prazno polje = prijedlog programa (placeholder). Sve ide kroz setKon(); 3D, stavke i statika se odmah preračunaju.
function konSum() {
  const its = ITEMS(), m3 = (i) => i.unit === 'm³' || i.unit === tx('m³');
  const bet = its.filter((i) => i.group === 'g03' && m3(i)).reduce((a, i) => a + (i.qty || 0), 0), arm = its.filter((i) => i.slot === 'arm').reduce((a, i) => a + (i.qty || 0), 0);
  const zid = its.filter((i) => i.slot === 'zid' && (i.unit === 'm²' || i.unit === tx('m²'))).reduce((a, i) => a + (i.qty || 0), 0), cel = its.filter((i) => i.slot === 'celik' && i.key === 'celik').reduce((a, i) => a + (i.qty || 0), 0);
  return { bet, arm, zid, cel };
}
function thIn(m) { return m == null ? '' : US ? uLenIn(m) : fq(Math.round(m * 1000) / 10); } // debljina za polje: cm (ili inči)
function thRd(str) { const t = String(str || '').trim(); if (!t) return null; if (US) return /^[\d.,\s]+$/.test(t) ? uLenRd(t + '"') : uLenRd(t); const n = parseNum(t); return n == null ? null : n > 3 ? n / 100 : n; } // „25” = 25 cm, „0,25” = 0,25 m
function konHtml() {
  const K = konD(); if (!K) return '';
  const S = K.set || {}, ks = MD.optOf('konstrukcija', P.build.konstrukcija), steel = K.steel, zid = !!ks.zid, tr = P.build.temelji === 'trakasti', pl = P.build.temelji === 'ploca', sum = konSum();
  const f = (id, lab, v, ph, note, rd) => `<label class="kon-f"><span>${lab}</span><input id="${id}" data-kf="${id}" inputmode="decimal" value="${v}" placeholder="${ph}" ${rd ? 'readonly' : ''}>${note ? `<i>${note}</i>` : ''}</label>`;
  const A = K.arm, AN = [['temelj', 'Temelji'], ['podna', 'Podna ploča'], ['zid', 'AB zidovi'], ['serklaz', 'Serklaži, grede'], ['ploca', 'Stropne ploče'], ['skelet', 'AB skelet']];
  return `<div class="box kon"><div class="kon-h"><h3>Konstrukcija: mjere</h3><span class="spacer"></span><button class="btn small" id="konReset" type="button" title="Sve mjere vrati na prijedlog programa">Prijedlog programa</button></div>
    <p class="note"><b>${esc(ks.n)}</b>. <span>Mjere su iz 3D modela i uobičajenih pravila struke; upiši svoje, prazno polje znači prijedlog programa. Konačne dimenzije daje statički proračun.</span></p>
    <div class="kon-grid">
      ${steel ? f('konKg', 'Čelik (kg/m² etaže)', S.kg != null ? fq(S.kg) : '', fq(K.kgS), 'hala 30–40, katna zgrada 50–90') : f('konZid', 'Nosivi zid (cm)', S.zid != null ? thIn(S.zid) : '', thIn(K.tDef), ks.u === 'm²' ? 'cijena zida raste s debljinom' : '')}
      ${steel ? `<label class="kon-f"><span>Antikorozivna zaštita</span><select id="konAkz" class="btn"><option value="cink" ${K.akz !== 'boja' ? 'selected' : ''}>Vruće cinčanje</option><option value="boja" ${K.akz === 'boja' ? 'selected' : ''}>Premaz (temeljni i završni)</option></select><i>uz more: cinčanje</i></label>`
        : P.build.konstrukcija !== 'skelet' ? f('konUnut', 'Unutarnji nosivi zidovi po etaži (m)', S.unut != null ? uLenIn(S.unut) : '', uLenIn(K.unutEst), 'procjena 40 % opsega; upiši s nacrta') : ''}
      ${steel ? f('konPl', 'Spregnuta ploča (cm)', thIn(0.12), '', 'trapezni lim + beton', true) : f('konPl', 'Stropna ploča (cm)', S.ploca != null ? thIn(S.ploca) : '', thIn(K.dS), TX`raspon do ${fq(r2(K.L))} m, prijedlog L/30`)}
      ${zid ? f('konSerk', 'Vertikalni serklaž (cm)', S.serk != null ? thIn(S.serk) : '', thIn(Math.min(K.t, 0.25)), '× debljina zida') : ''}
      ${tr ? f('konTb', 'Trakasti temelj: širina (cm)', S.temB != null ? thIn(S.temB) : '', thIn(K.temBS), 'zid + 20 cm ili više') + f('konTh', 'Trakasti temelj: visina (cm)', S.temH != null ? thIn(S.temH) : '', thIn(0.6), 'dno ispod granice smrzavanja') : ''}
      ${pl ? f('konPd', 'Temeljna ploča (cm)', S.plD != null ? thIn(S.plD) : '', thIn(0.3), '') : ''}
    </div>
    <details class="kon-arm" ${openGrp.has('konArm') ? 'open' : ''} data-nounit><summary>Armatura po elementu (kg/m³ betona)</summary>
      <div class="kon-grid">${AN.map(([k, n]) => f('konA_' + k, n, S.arm && S.arm[k] != null ? fq(S.arm[k]) : '', fq(MD.ARM_DEF[k]), '')).join('')}</div>
      <p class="note">Uobičajene okvirne vrijednosti za stambene zgrade; stvarnu količinu daje plan armature.</p></details>
    <div class="kon-sum"><span>Beton <b>${uQty(r2(sum.bet), 'm³')} ${esc(uUnit('m³'))}</b></span><span>Armatura <b>${fq(Math.round(sum.arm))} kg</b></span>${sum.zid ? `<span>Zidovi <b>${uQty(r2(sum.zid), 'm²')} ${esc(uUnit('m²'))}</b></span>` : ''}${sum.cel ? `<span>Čelik <b>${fq(Math.round(sum.cel))} kg</b></span>` : ''}</div></div>`;
}
function bindKon(side) {
  const box = $('.kon', side); if (!box) return;
  const map = { konZid: 'zid', konPl: 'ploca', konSerk: 'serk', konTb: 'temB', konTh: 'temH', konPd: 'plD' };
  $$('[data-kf]', box).forEach((el) => { if (el.readOnly) return; el.onchange = () => {
    const id = el.dataset.kf, v = el.value.trim();
    if (map[id]) setKon({ [map[id]]: v === '' ? null : thRd(v) });
    else if (id === 'konUnut') setKon({ unut: v === '' ? null : uLenRd(v) });
    else if (id === 'konKg') setKon({ kg: v === '' ? null : parseNum(v) });
    else if (id.startsWith('konA_')) setKon({ arm: { [id.slice(5)]: v === '' ? null : parseNum(v) } });
  }; });
  const ak = $('#konAkz', box); if (ak) ak.onchange = () => setKon({ akz: ak.value });
  const ar = $('.kon-arm', box); if (ar) ar.ontoggle = () => { ar.open ? openGrp.add('konArm') : openGrp.delete('konArm'); };
  $('#konReset', box).onclick = () => { setKon(null); toast('Mjere konstrukcije vraćene na prijedlog programa.'); };
}
// kartica Izvedba: odluke o izvedbi s okvirnim cijenama za ovaj objekt + informativna statika
function izvedbaHtml() {
  const m = P.model, B = P.build, flat = B.krovOblik === 'flat';
  const grp = (k) => {
    const def = MD.OPT[k], cur = MD.optOf(k, B[k]);
    const opts = def.opts.filter((o) => k !== 'pokrov' || (flat ? o.ravni : o.kosi));
    const cost = (id) => MD.slotCost(m, { ...B, [k]: id }, MD.COST_OF[k], iskopArg(), konArg()), c0 = cost(cur.id);
    return `<details class="ogrp" data-g="${k}" ${openGrp.has(k) ? 'open' : ''}><summary><span class="gn">${esc(def.n)}</span><span class="gv">${esc(cur.n)}</span><span class="gc">${k === 'staklo' || k === 'klizna' ? '' : eur0(c0)}</span></summary>
      <div class="opts">${opts.map((o) => { const c = cost(o.id), d = c - c0; return `<button class="opt" data-bk="${k}" data-bv="${o.id}" aria-pressed="${o.id === cur.id}">
        <span class="on">${esc(o.n)}${o.nacrt ? ' <i>nacrt</i>' : ''}</span><span class="pr">${o.id === cur.id ? eur0(c) : (d >= 0 ? '+ ' : '− ') + eur0(Math.abs(d))}</span>
        <span class="nt">${esc(o.note || '')}${o.p ? ` · ${fq(o.p)} €/${o.u}` : ''}</span></button>`; }).join('')}</div></details>`;
  };
  const st = MD.statika(m, B, konArg()), ICON = { ok: '✓', warn: '!', bad: '✕', info: 'i' }, nW = st.checks.filter((c) => c.st === 'warn' || c.st === 'bad').length;
  return `${P.mode === 'zemlja' || (!isTrade() && MD.normIskop(P.iskop)) ? iskopHtml() : ''}${P.mode === 'konstr' || (!isTrade() && P.konstr) ? konHtml() : ''}
  <div class="box"><div style="display:flex;align-items:baseline;gap:8px"><h3>Izvedba</h3><span class="spacer"></span><button class="btn small" id="bUndo" ${undoStack.length ? '' : 'disabled'} title="Vrati zadnju promjenu izvedbe ili AI promjenu">↶ Vrati</button></div>
    ${P.buildLinked ? `<div class="bsum"><span>Stavke izvedbe u troškovniku</span><b>${eur0(buildCost())}</b></div><p class="note">Odaberi opciju: 3D model i stavke troškovnika odmah se zamijene. Cijene su okvirne tržišne (bez PDV-a) i čekaju tvoju potvrdu. Ručno upisane količine ostaju.</p>`
      : `<p class="note">Troškovnik još nema stavke izvedbe (iskop, temelji, zidovi, krov, fasada, stolarija). Mogu ih izračunati iz 3D modela.</p><button class="btn primary" id="bLink">Dodaj stavke izvedbe u troškovnik</button>`}</div>
  <div class="ogrps">${objektHtml()}${['tlo', 'temelji', 'konstrukcija', 'krovOblik', 'pokrov', 'fasada', 'stolarija', 'staklo', 'klizna'].map(grp).join('')}</div>
  ${m.roof?.note ? `<div class="warnbar">${esc(m.roof.note)}</div>` : ''}
  <div class="box stat lvl-${st.level}"><h3>${st.level === 'ok' ? 'Statika: osnovna pravila zadovoljena' : TX`Statika: ${nW} ${nW === 1 ? 'upozorenje' : 'upozorenja'}`}</h3>
    <label class="note" for="szSel">Potresno područje: a_g·S (karta potresnih područja RH, povratno razdoblje 475 g.)</label>
    <select id="szSel" class="btn"><option value="">nije odabrano</option>${MD.OPT.seizmika.opts.map((o) => `<option value="${o.id}" ${B.seizmika === o.id ? 'selected' : ''}>${esc(o.n)}</option>`).join('')}</select>
    <ul class="chk">${st.checks.map((c) => `<li class="${c.st}"><span class="ic" aria-hidden="true">${ICON[c.st]}</span><div><b>${esc(c.n)}</b>: <bdi>${esc(c.v)}</bdi><span>${esc(c.req)}</span></div></li>`).join('')}</ul>
    <p class="note">Informativna provjera prema osnovnim pravilima normi HRN EN 1996-1-1 (ziđe), HRN EN 1992-1-1 (beton) i HRN EN 1998-1 (potres). Ne zamjenjuje statički proračun: konstrukciju mora dokazati i ovjeriti ovlašteni inženjer građevinarstva.</p></div>`;
}
/* ---------- BIM alati: etaže, presjek, prozirni prikaz, struktura modela, svojstva elementa ---------- */
// popis etaža svih dijelova zgrade s visinskim položajem
function bimStoreys() {
  const VV = MD.volsOf(P.model), out = [];
  VV.forEach((v, vi) => { const L = MD.levelsOf(v), H = MD.storeyHeights(v), y0 = v.y0 || 0; L.forEach((l, k) => out.push({ v, vi, k, y0: y0 + l, y1: y0 + l + H[k], h: H[k], n: `${VV.length > 1 ? (v.name || TX`Dio ${vi + 1}`) + ', ' : ''}${!vi && !k ? tx('prizemlje') : TX`${k + 1}. etaža`}` })); });
  return out;
}
function applyBim() {
  if (!V || !P.model) return;
  const S = bimStoreys(), s = bim.st != null ? S[bim.st] : null, bb = MD.bbox(P.model), top = MD.topOf(P.model);
  if (s) V.setClip({ y0: s.y0 - 0.02, y1: s.y1 - 0.32 });
  else if (bim.axis === 'x') V.setClip({ axis: 'x', pos: bb.x0 - 1 + bim.t * (bb.x1 - bb.x0 + 2) });
  else if (bim.axis === 'z') V.setClip({ axis: 'z', pos: bb.z0 - 1 + bim.t * (bb.z1 - bb.z0 + 2) });
  else if (bim.axis === 'y') V.setClip({ axis: 'y', pos: 0.4 + bim.t * (top + 0.4) });
  else V.setClip(null);
  V.setXray(bim.xray);
}
function modelHtml() {
  if (!P.model) return '<p class="note">Model još nije složen.</p>';
  const S = bimStoreys(), ar = (v) => Math.abs(MD.polyArea(v.fp));
  const rows = S.map((s, i) => {
    const v = s.v, E = MD.edges(v), l0 = s.y0 - (v.y0 || 0), ops = v.openings.filter((o) => o.s >= l0 - 0.05 && o.s < l0 + s.h - 0.05), cnt = (t) => ops.filter((o) => o.t === t).length;
    const per = E.reduce((a, e) => a + e.L, 0), wall = per * s.h - ops.reduce((a, o) => a + o.w * o.h, 0), bk = (v.balconies || []).filter((b) => b.ys.some((y) => Math.abs(y - l0) < 0.05)).length;
    const bits = [TX`visina ${fq(r2(s.h))} m`, TX`zidovi ${fq(r2(wall))} m²`, TX`ploča ${fq(r2(ar(v)))} m²`, cnt('win') ? TX`prozora ${cnt('win')}` : '', cnt('door') ? TX`vrata ${cnt('door')}` : '', cnt('slide') ? TX`kliznih stijena ${cnt('slide')}` : '', bk ? TX`balkona ${bk}` : ''].filter(Boolean);
    return `<button class="bimrow" data-st="${i}" aria-pressed="${bim.st === i}"><b>${esc(s.n)}</b><span>${bits.join(' · ')}</span></button>`;
  }).join('');
  return `<div class="bimbox"><h4>Etaže</h4><p class="note">Klikni etažu da je izdvojiš: zgrada se prereže ispod stropa i vidiš raspored zidova i otvora.</p>
    <button class="bimrow" data-st="" aria-pressed="${bim.st == null}"><b>Cijela zgrada</b><span>${etz(S.length)} · ${TX`visina ${fq(r2(MD.topOf(P.model)))} m`}</span></button>${rows}
    <h4>Presjek</h4><div class="seg" id="bimAx">${[['', 'Bez'], ['x', 'Uzdužni'], ['z', 'Poprečni'], ['y', 'Vodoravni']].map(([k, n]) => `<button data-ax="${k}" aria-pressed="${(bim.axis || '') === k && bim.st == null}">${n}</button>`).join('')}</div>
    <input type="range" id="bimT" min="0" max="100" value="${Math.round(bim.t * 100)}" aria-label="Položaj presjeka" ${bim.axis && bim.st == null ? '' : 'disabled'}>
    <label class="chk"><input type="checkbox" id="bimX" ${bim.xray ? 'checked' : ''}> Prozirni prikaz (vidi se unutrašnjost)</label>
    <p class="note">Klikni prozor, vrata, zid ili balkon u 3D prikazu za njegove mjere, etažu i stavke troškovnika.</p>
    <h4>Mjerenje</h4><button class="btn small" id="bimM" aria-pressed="${meas3.on}">${meas3.on ? 'Završi mjerenje' : 'Izmjeri udaljenost'}</button>${meas3.on ? `<p class="note" id="bimMr">${measText()}</p>` : ''}
    <h4>Spremljeni pogledi</h4>${(P.views || []).map((v, i) => `<div class="bimview"><button class="btn small" data-vw="${i}">${esc(v.n)}</button><button class="icon-btn" data-vwdel="${i}" aria-label="Ukloni pogled">×</button></div>`).join('')}
    <button class="btn small" id="bimVs">Spremi ovaj pogled</button></div>`;
}
function bindModel(side) {
  $$('[data-st]', side).forEach((b) => b.onclick = () => { bim.st = b.dataset.st === '' ? null : +b.dataset.st; applyBim(); renderSide3d(); if (bim.st != null && V) V.view('persp'); });
  $$('[data-ax]', side).forEach((b) => b.onclick = () => { bim.axis = b.dataset.ax || null; bim.st = null; applyBim(); renderSide3d(); });
  const t = $('#bimT', side); if (t) t.oninput = () => { bim.t = +t.value / 100; applyBim(); };
  const x = $('#bimX', side); if (x) x.onchange = () => { bim.xray = x.checked; applyBim(); };
  const bm = $('#bimM', side); if (bm) bm.onclick = () => { meas3.on = !meas3.on; meas3.a = meas3.b = null; if (V) V.setMeasure(null); $('#v3dInfo').hidden = true; $('#v3dHost').classList.toggle('measuring', meas3.on); renderSide3d(); };
  const vs = $('#bimVs', side); if (vs) vs.onclick = () => { if (!V) return; const c = V.getCam(); (P.views ||= []).push({ n: 'Pogled ' + (P.views.length + 1), p: c.p.map(r2), t: c.t.map(r2) }); touch(false); renderSide3d(); toast('Pogled je spremljen uz projekt.'); };
  $$('[data-vw]', side).forEach((b) => b.onclick = () => { const v = P.views[+b.dataset.vw]; if (V && v) V.setCam(v.p, v.t); });
  $$('[data-vwdel]', side).forEach((b) => b.onclick = () => { P.views.splice(+b.dataset.vwdel, 1); touch(false); renderSide3d(); });
}
// element modela na kliknutoj točki: balkon, otvor ili zid, s etažom
function elemAt(pt) {
  if (!pt || !P.model) return null;
  const [x, y, z] = pt; let best = null;
  MD.volsOf(P.model).forEach((v) => {
    if (best) return;
    const y0 = v.y0 || 0, E = MD.edges(v), L = MD.levelsOf(v), H = MD.storeyHeights(v), loc = (e) => { const n = MD.outward(v, e); return [(x - e.p[0]) * e.dx + (z - e.p[1]) * e.dz, (x - e.p[0]) * n[0] + (z - e.p[1]) * n[1]]; };
    const kOf = (yy) => { let k = 0; L.forEach((l, i) => { if (yy - y0 >= l - 0.05) k = i; }); return k; };
    for (const b of v.balconies || []) { const e = E[b.e]; if (!e) continue; const [al, ou] = loc(e), yy = b.ys.find((q) => y >= y0 + q - 0.45 && y <= y0 + q + 1.25); if (yy != null && Math.abs(al - b.u) <= b.w / 2 + 0.12 && ou >= -0.12 && ou <= b.d + 0.12) { best = { k: 'balkon', v, b, e, st: kOf(y0 + yy + 0.1) }; return; } }
    for (const o of v.openings) { const e = E[o.e]; if (!e) continue; const [al, ou] = loc(e); if (Math.abs(al - o.u) <= o.w / 2 + 0.15 && Math.abs(ou) < 0.7 && y >= y0 + o.s - 0.15 && y <= y0 + o.s + o.h + 0.15) { best = { k: 'otvor', v, o, e, st: kOf(y0 + o.s + 0.1) }; return; } }
    const top = y0 + L[L.length - 1] + H[H.length - 1];
    for (const e of E) { const [al, ou] = loc(e); if (al >= -0.2 && al <= e.L + 0.2 && Math.abs(ou) < 0.55 && y >= y0 - 0.1 && y <= top + 0.6) { best = { k: 'zid', v, e, st: kOf(y), h: H[kOf(y)] }; return; } }
  });
  return best;
}
function elemCard(pt) {
  const el = elemAt(pt); if (!el) return '';
  const v = el.v, VV = MD.volsOf(P.model), where = `${VV.length > 1 ? esc(v.name || tx('dio zgrade')) + ', ' : ''}${v === VV[0] && !el.st ? tx('prizemlje') : TX`${el.st + 1}. etaža`}`, lab = esc(tx(String(v.labels?.[el.e.i] || 'pročelje')).toLowerCase());
  const row = (a, b) => `<tr><td>${a}</td><td class="n">${b}</td></tr>`; let t, r;
  if (el.k === 'otvor') { const o = el.o; t = tx(o.t === 'door' ? 'Vrata' : o.t === 'slide' ? 'Klizna stijena / izlog' : 'Prozor'); r = row('Mjere (š × v)', `${fq(o.w)} × ${fq(o.h)} m`) + row('Površina', `${fq(r2(o.w * o.h))} m²`) + (o.t === 'win' ? row('Parapet', `${fq(r2(o.s - MD.levelsOf(v)[el.st]))} m`) : '') + row('Izvedba', esc(MD.optOf('stolarija', P.build.stolarija).n)); }
  else if (el.k === 'balkon') { const b = el.b; t = tx('Balkon'); r = row('Mjere (š × istak)', `${fq(b.w)} × ${fq(b.d)} m`) + row('Površina', `${fq(r2(b.w * b.d))} m²`) + row('Ograda', tx(b.rail === 'staklo' ? 'staklena' : b.rail === 'metal' ? 'metalna' : 'zidana')) + row('Ponavlja se na etaža', String(b.ys.length)); }
  else { t = tx('Vanjski zid'); r = row('Duljina', `${fq(r2(el.e.L))} m`) + row('Visina etaže', `${fq(r2(el.h))} m`) + row('Površina (bruto)', `${fq(r2(el.e.L * el.h))} m²`) + row('Konstrukcija', esc(MD.optOf('konstrukcija', P.build.konstrukcija).n)) + (P.konstr ? (() => { const K = konD(); return K ? row('Debljina nosivog zida', `${fq(Math.round(K.t * 100))} cm`) : ''; })() : '') + row('Fasada', esc(MD.optOf('fasada', P.build.fasada).n)); }
  return `<div class="elcard"><b>${t}</b> <span class="note"><span>${where}</span> · <span>${lab}</span></span><table>${r}</table></div>`;
}
function prikazHtml() {
  const m = P.model, C = m.colors;
  return `
  <div><h3>Pogled</h3><div class="viewgrid" style="margin-top:6px">${v3dViews().map(([k, l]) => `<button class="btn small" data-vw="${k}">${esc(l)}</button>`).join('')}</div>
    <p class="note" style="margin-top:6px">Mišem okreći model, kotačićem približi. Klikni dio kuće (krov, fasadu, prozor) i vidjet ćeš njegove stavke iz troškovnika.</p></div>
  <div class="box"><h3>Slike visoke rezolucije</h3>
    <label class="note" for="v3dRes">Rezolucija</label>
    <select id="v3dRes" class="btn"><option value="2560x1440" selected>2560 × 1440 (QHD)</option><option value="3200x1800">3200 × 1800 (najoštrije)</option><option value="1920x1080">1920 × 1080 (Full HD)</option></select>
    <button class="btn primary" id="v3dShot">Spremi trenutni pogled (PNG)</button>
    <button class="btn" id="v3dAll" title="Sprema sva pročelja i perspektivu, sliku po sliku">Spremi sve poglede</button></div>
  <div class="box"><h3>Kvaliteta 3D</h3>
    <select id="v3dQ" class="btn"><option value="auto">Automatski (prema računalu)</option><option value="visoka">Visoka (zasebna grafička kartica)</option><option value="srednja">Srednja</option><option value="brza">Brza (slabija računala)</option></select>
    <p class="note" id="v3dQn">${esc(qNote())}</p></div>
  <div><h3>Boje</h3><div class="viewgrid" style="margin:6px 0 8px">${MD.COLOR_PRESETS.map((p, i) => `<button class="btn small" data-pre="${i}" title="${esc(p.n)}">${esc(p.n.split(' (')[0])}</button>`).join('')}</div>
    <div class="swatches">${COLOR_LBL.map(([k, l]) => `<label for="c_${k}"><input type="color" id="c_${k}" data-col="${k}" value="${esc(C[k] || MD.DEFAULT_COLORS[k])}">${l}</label>`).join('')}</div></div>
  <p class="note">Vrstu objekta i dimenzije mijenjaš u kartici Izvedba i cijene → Objekt i dimenzije.</p>`;
}
// novi model (dimenzije) → primijeni izvedbu i, ako je troškovnik povezan, preračunaj stavke izvedbe
function swapModel(nm) { const cols = P.model.colors; P.model = nm; P.model.colors = cols; MD.applyBuild(P.model, P.build); if (P.buildLinked) applySlots(linkSlots()); touch(false); }
function renderSide3d() {
  const side = $('#v3dSide'), keep = side.scrollTop;
  side.innerHTML = `<div class="seg sidetabs" role="tablist"><button role="tab" data-tab="izvedba" aria-pressed="${sideTab === 'izvedba'}">Izvedba i cijene</button><button role="tab" data-tab="model" aria-pressed="${sideTab === 'model'}">Model</button><button role="tab" data-tab="prikaz" aria-pressed="${sideTab === 'prikaz'}">Prikaz</button></div>` + (sideTab === 'izvedba' ? izvedbaHtml() : sideTab === 'model' ? modelHtml() : prikazHtml());
  if (sideTab === 'model') bindModel(side);
  side.scrollTop = keep;
  $$('[data-tab]', side).forEach((b) => b.onclick = () => { sideTab = b.dataset.tab; renderSide3d(); side.scrollTop = 0; });
  if (sideTab === 'izvedba') {
    $$('details.ogrp', side).forEach((d) => d.ontoggle = () => { d.open ? openGrp.add(d.dataset.g) : openGrp.delete(d.dataset.g); });
    $$('[data-bk]', side).forEach((b) => b.onclick = () => {
      const n = setBuild({ [b.dataset.bk]: b.dataset.bv }), o = MD.optOf(b.dataset.bk, b.dataset.bv);
      renderSide3d(); renderStages3d(); renderCounts();
      if (n) toast(`${o.n}: zamijenjeno ${n} ${n === 1 ? 'stavka' : 'stavki'} u troškovniku.`);
    });
    bindObjekt(side); bindIskop(side); bindKon(side);
    $('#szSel').onchange = (e) => { setBuild({ seizmika: e.target.value || null }); renderSide3d(); };
    $('#bUndo').onclick = () => undoLast();
    const bl = $('#bLink'); if (bl) bl.onclick = () => { pushUndo(); P.buildLinked = true; if (!P.items.some((i) => i.slot === 'arm')) P.items.push({ id: uid(), group: 'g03', desc: 'Armatura B500B, dobava, savijanje i postava', unit: 'kg', qty: 0, price: MD.PRICE.armatura, priceSrc: 'kat', phase: 'konstrukcija', status: 'ai', qtyMode: 'manual', basis: '', slot: 'arm', key: 'armatura' }); const n = applySlots(linkSlots()); touch(); renderSide3d(); renderStages3d(); toast(`Dodano ${n} stavki izvedbe kao AI prijedlozi.`); };
    return;
  }
  if (sideTab !== 'prikaz') return;
  $$('[data-vw]').forEach((b) => b.onclick = () => V.view(isNaN(+b.dataset.vw) ? b.dataset.vw : +b.dataset.vw));
  $$('[data-pre]').forEach((b) => b.onclick = () => { V.setColors(MD.COLOR_PRESETS[b.dataset.pre].c); touch(false); renderSide3d(); });
  $$('[data-col]').forEach((inp) => inp.oninput = () => { clearTimeout(inp._t); inp._t = setTimeout(() => { V.setColors({ [inp.dataset.col]: inp.value }); touch(false); }, 30); });
  const qs = $('#v3dQ'); if (qs && V?.quality) { qs.value = V.quality.izbor; qs.onchange = () => { V.setQuality(qs.value); $('#v3dQn').textContent = qNote(); }; }
  $('#v3dShot').onclick = () => shot3d(null);
  $('#v3dAll').onclick = () => shotAll3d();
}
// razina kvalitete 3D prikaza (v0.39): automatski po grafičkoj kartici; ako se model trza, program sam spusti razinu
function qNote() {
  const q = V?.quality; if (!q) return '';
  const N = { visoka: 'visoka', srednja: 'srednja', brza: 'brza' };
  return q.izbor === 'auto' ? TX`Trenutno: ${tx(N[q.razina])}. Ako se model trza pri okretanju, program sam smanji kvalitetu.` : TX`Trenutno: ${tx(N[q.razina])}.`;
}
function undoLast() {
  const s0 = undoStack.pop(); if (!s0) return;
  restore(s0); touch(); toast('Vraćeno prethodno stanje.');
  renderAll();
}
function bboxW(m) { const xs = m.fp.map((p) => p[0]); return r2(Math.max(...xs) - Math.min(...xs)); }
function bboxD(m) { const zs = m.fp.map((p) => p[1]); return r2(Math.max(...zs) - Math.min(...zs)); }
const meas3 = { on: false, a: null, b: null };
function measText() {
  if (!meas3.a) return 'Klikni prvu točku na modelu (hvata se najbliži ugao).';
  if (!meas3.b) return 'Klikni drugu točku.';
  const [a, b] = [meas3.a, meas3.b], d = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  return `<b>${fq(r2(d))} m</b> · vodoravno ${fq(r2(Math.hypot(b[0] - a[0], b[2] - a[2])))} m · visinski ${fq(r2(Math.abs(b[1] - a[1])))} m`;
}
function measPick(p) {
  if (!p) return; if (!meas3.a || meas3.b) { meas3.a = p; meas3.b = null; } else meas3.b = p;
  if (V) V.setMeasure(meas3.a, meas3.b); const el = $('#bimMr'); if (el) el.innerHTML = measText();
  if (meas3.b) toast('Udaljenost: ' + measText().replace(/<[^>]+>/g, ''));
}
function show3dInfo(part, pt, snap) {
  if (meas3.on) return measPick(snap || pt);
  const box = $('#v3dInfo');
  if (!part || !PARTS3D[part]) { box.hidden = true; return; }
  const card = elemCard(pt);
  const def = PARTS3D[part], its = ITEMS().filter(def.f), sum = its.reduce((a, i) => a + (i.qty || 0) * (i.price || 0), 0);
  box.hidden = false;
  box.innerHTML = `<div style="display:flex;align-items:center;gap:8px"><b>${esc(def.n)}</b><span class="spacer"></span><button class="icon-btn" id="v3dInfoX" aria-label="Zatvori">×</button></div>${card}
  ${its.length ? `<table>${its.map((i) => `<tr><td>${esc(i.desc)} ${i.status === 'ai' ? '<span class="pill ai">AI</span>' : ''}</td><td class="n">${uQty(i.qty, i.unit)} ${esc(uUnit(i.unit))}</td><td class="n">${i.price ? nf2.format((i.qty || 0) * i.price) + ' €' : '–'}</td></tr>`).join('')}</table>
  <div style="display:flex;justify-content:space-between"><span class="note">${its.length} stavki</span><b>${sum ? eur(sum) + ' bez PDV-a' : 'cijene nisu upisane'}</b></div>` : '<p class="note">U troškovniku još nema stavki za ovaj dio.</p>'}
  <div style="display:flex;gap:6px;flex-wrap:wrap">${def.bk ? '<button class="btn small primary" id="v3dOpt">Promijeni izvedbu</button>' : ''}<button class="btn small" id="v3dGoT">Otvori u troškovniku</button><button class="btn small ai" id="v3dAskAi">Pitaj AI</button></div>`;
  const bo = $('#v3dOpt'); if (bo) bo.onclick = () => { sideTab = 'izvedba'; openGrp.add(def.bk); renderSide3d(); const d = $(`details.ogrp[data-g="${def.bk}"]`); if (d) d.scrollIntoView({ block: 'nearest' }); };
  $('#v3dInfoX').onclick = () => { box.hidden = true; };
  $('#v3dGoT').onclick = () => { filters.q = ''; showView('troskovnik'); };
  $('#v3dAskAi').onclick = () => { openChat(); $('#chatInput').value = `${def.n}: `; $('#chatInput').focus(); };
}
function shotCaption(label) {
  const t = totals();
  return `${P.name}\n${label} · ${t.sum ? 'troškovnik ' + eur(t.total) + ' s PDV-om' : 'prema nacrtima i troškovniku'} · ${new Date().toLocaleDateString(LOCALE)}`;
}
async function shot3d(label) {
  if (!V) return;
  const [w, h] = $('#v3dRes').value.split('x').map(Number);
  setSave('Izrađujem sliku…');
  const blob = await V.snapshot(w, h, shotCaption(label || 'Pogled'));
  setSave('Slika je spremna');
  await saveFile(`3D_${safeName(P.name)}_${safeName(label || 'pogled')}.png`, blob, 'image/png');
}
async function shotAll3d() {
  for (const [k, l] of v3dViews().filter(([k]) => k !== 'top')) { V.view(isNaN(+k) ? k : +k); await new Promise((r) => setTimeout(r, 900)); await shot3d(l); }
}

/* ---------- AI asistent ---------- */
const CHIPS = [
  { t: 'Predloži količine s nacrta', strong: true, run: () => aiFromPage() },
  { t: 'Dodaj stavku…', fill: 'Dodaj stavku: ' },
  { t: 'Promijeni količinu…', fill: 'Promijeni količinu stavke ' },
  { t: 'Dodaj fazu…', fill: 'Dodaj fazu gradnje: ' },
  { t: 'Što nedostaje u troškovniku?', send: 'Pregledaj troškovnik za ovu građevinu i reci koje stavke nedostaju od iskopa do fasade. Dodaj ih kao AI prijedloge s obrazloženjem količine.' },
  { t: 'Procijeni cijene', send: 'Za stavke bez cijene upiši okvirne jedinične cijene u EUR bez PDV-a za Zagreb 2026. Označi ih kao AI procjenu i reci koliko su pouzdane.' },
  { t: 'Složi 3D iz nacrta', run: () => aiBuildModel() },
  { t: 'Izvedba i statika', run: () => { sideTab = 'izvedba'; showView('3d'); } },
  { t: 'Promijeni izvedbu…', fill: 'Promijeni izvedbu: ' },
  { t: 'Prikaži 3D', run: () => { sideTab = 'prikaz'; showView('3d'); } },
  { t: 'Napravi ugovor', run: () => { P.contract = null; showView('ugovor'); addMsg('assistant', 'Ugovor je generiran iz troškovnika (kartica Ugovor). Upiši podatke stranaka lijevo, a ja ga mogu provjeriti ako klikneš „AI: provjeri i doradi ugovor”.'); } },
];
function openChat() { $('#chat').classList.remove('hidden'); try { localStorage.setItem('gp.chat', '1'); } catch {} }
function addMsg(role, content, extra = {}) { P.chat.push({ role, content, ...extra }); if (P.chat.length > 60) P.chat = P.chat.slice(-60); touch(false); renderChat(); }
function renderChat() {
  const box = $('#msgs');
  box.innerHTML = P.chat.map((m, i) => `<div class="msg ${m.role}" data-i="${i}">${esc(m.content)}${m.log?.length ? `<div class="acts-log">${m.log.map(esc).join('<br>')}</div>` : ''}</div>`).join('');
  box.scrollTop = box.scrollHeight;
  $('#chips').innerHTML = CHIPS.map((c, i) => `<button class="chip ${c.strong ? 'strong' : ''}" data-c="${i}">${esc(c.t)}</button>`).join('');
  $$('#chips [data-c]').forEach((b) => b.onclick = () => {
    const c = CHIPS[b.dataset.c];
    if (c.run) return c.run();
    if (c.send) return sendChat(c.send, { show: tx(c.send) !== c.send ? tx(c.send) : tx(c.t) });
    const ta = $('#chatInput'); ta.value = tx(c.fill); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
  });
  $('#undoAi').disabled = !undoStack.length;
}
function itemsForAi() {
  const rb = rbMap();
  return P.items.map((i) => ({ id: i.id, rb: rb[i.id], grupa: groupOf(i.group).n, opis: i.desc, jed: i.unit, kolicina: i.qty, cijena: i.price, faza: i.phase, status: i.status, izvedba: !!i.slot }));
}
// Upute asistentu u dva dijela: stalni (uloga, karta programa, koji alat za što, način rada; na webu se sprema u predmemoriju AI
// servisa) i stanje projekta (mijenja se svakim pitanjem). Asistent mora razlikovati ZGRADU od JAME: 1. 12. je za „duljinu 15 m,
// širinu 25 i dubinu 7 m” jame promijenio dimenzije zgrade pročitane s nacrta. Zato i alat model_3d to sad odbija bez izričitog zahtjeva.
function aiSystem() {
  const stat = `Ti si AI asistent u BIS programu (Bridgeline Intelligence Systems) za građevinske troškovnike, ponude, 3D modele iz nacrta, zemljane radove i ugovore (Hrvatska, EU). Radiš kao iskusan hrvatski inženjer gradilišta i troškovničar: znaš opise radova po uobičajenim normativima, kategorije tla (I.–VII.), rastresitost, redoslijed radova, okvirne cijene na hrvatskom tržištu i što sve ide u ponudu. Misliš kao stručnjak: prije odgovora provjeriš je li ono što računaš smisleno (red veličine, jedinice, zbroj).
${LANG === 'en' ? 'Odgovaraj kratko, NA ENGLESKOM (korisnik koristi englesko sučelje): i odgovore i opise stavki, obrazloženja i tekst ugovora piši na engleskom, s jedinicama ea, LS, set umjesto kom, paušal, kompl.' : 'Odgovaraj kratko, na hrvatskom.'}${US ? ' Korisnik koristi AMERIČKE JEDINICE: u odgovorima piši duljine u stopama i inčima, površine u sq ft, obujme u cu yd. Alati i podaci su uvijek metrički: vrijednosti koje dobiješ od alata su u m, m², m³, a alatima šalješ metričke vrijednosti (1 ft = 0,3048 m, 1 in = 0,0254 m, 1 sq ft = 0,0929 m², 1 cu yd = 0,7646 m³; cijena po cu yd × 1,308 = cijena po m³).' : ''}

KAKO JE PROGRAM SLOŽEN (ovo su različite stvari, ne miješaj ih):
1. ZGRADA (objekt, 3D model): tlocrt, etaže, visine, krov, otvori, balkoni. Izvor: AI čitanje nacrta, primjer ili dimenzije koje je zadao korisnik. Mijenja se alatom model_3d.
2. JAMA (iskop, zemljani radovi) ispod zgrade. Dno jame = tlocrt zgrade + radni prostor sa svake strane, ili ručni obris koji je zadao korisnik. Mjere jame: X = širina (vodoravno na nacrtu), Y = duljina (druga stranica), Z = dubina; pokos stranica; vrsta tla s cijenom po m³ i vlastite vrste tla korisnika; šljunak, zatrpavanje, drenaža. Mijenja se SAMO alatom iskop.
3. IZVEDBA: odluke (tlo, temelji, konstrukcija, krov, fasada, stolarija…) koje mijenjaju 3D model i pune stavke troškovnika okvirnim cijenama. Alat odaberi_izvedbu (vrste nosive konstrukcije: opeka, betonski blok, kamen, AB zidovi, AB skelet, čelična konstrukcija s vijčanim spojevima).
3a. MJERE KONSTRUKCIJE (vrsta programa Konstrukcija objekata): debljina nosivog zida, unutarnji nosivi zidovi (m po etaži), debljina stropne ploče, serklaž, trakasti temelj ili temeljna ploča, masa čelika kg/m² i antikorozivna zaštita, armatura kg/m³ po elementu. Alat konstrukcija. To su okvirne mjere za ponudu; konačne daje statički proračun ovlaštenog inženjera.
4. TROŠKOVNIK / PONUDA: stavke (opis, jedinica, količina, cijena, obrazloženje). Alati popis_stavki, dodaj_stavke, promijeni_stavku, obrisi_stavke, upisi_cijene, dodaj_fazu. Stavke iskopa, odvoza, nasipa, zatrpavanja i drenaže nastaju iz jame: mijenjaj ih kroz alat iskop, ne ručno.
5. UGOVOR: tekst_ugovora, zamijeni_ugovor, podaci_projekta (stranke, OIB, adrese, rokovi).
6. NACRT (PDF): popis_nacrta, tekst_nacrta (kote, nazivi prostorija, površine sa stranice). 3D model iz nacrta korisnik slaže gumbom „AI: složi 3D model iz nacrta” (ti ga ne pokrećeš).

KOJI ALAT ZA ŠTO:
- „širina”, „duljina”, „dubina”, „jama”, „iskop”, „kubikaža iskopa”, „N puta M metara” u zemljanim radovima → alat iskop (sirinaX, duljinaY, dubina). Primjer: „promijeni duljinu na 15 m, širinu na 25 i dubinu stavi 7 m” = iskop { sirinaX: 25, duljinaY: 15, dubina: 7 }. „Vrati jamu na tlocrt” = iskop { poTlocrtu: true }.
- Zgradu (model_3d: tip ili dimenzije) mijenjaj SAMO kad korisnik izričito govori o zgradi, kući, objektu, etažama, visini zgrade ili krovu; tada pošalji korisnikTraziZgradu: true. Model pročitan s nacrta nikad ne zamjenjuj drugom vrstom objekta osim na izričit zahtjev. Ako nije jasno misli li korisnik na zgradu ili na jamu: u vrsti programa Zemljani radovi misli na jamu; inače pitaj jednim kratkim pitanjem.
- Vrsta tla i cijena iskopa po m³ → iskop (tlo, cijenaTla ili vrsteTla), ne upisi_cijene. Primjer: „kamen je 30 eura po kubiku” = iskop { tlo: 'k67', cijenaTla: 30 }; „pola jame je kamen” = iskop { vrsteTla: [...] } s količinama.
- Debljina zida ili ploče, „zidovi od 30 cm”, „ploča 18 cm”, „temelj 60 puta 80”, „čelik 45 kila po kvadratu”, „cinčano”, „armatura 110 kila po kubiku u pločama” → alat konstrukcija (u cm i kg kako je rekao korisnik). Vrsta konstrukcije („radimo u kamenu”, „čelična konstrukcija”) → odaberi_izvedbu { konstrukcija }.
- Alati iskop, konstrukcija, odaberi_izvedbu i popis_stavki bez argumenata vraćaju trenutno stanje: kad nisi siguran, prvo pročitaj stanje, pa tek onda mijenjaj.

KAKO RADIŠ:
- Jasan zahtjev izvrši odmah alatima, bez traženja dopuštenja (jedan zahtjev može trebati više alata). Sve što napraviš ostaje AI prijedlog i korisnik ga poništava gumbom „Poništi AI”.
- Pitaj samo kad nedostaje podatak koji ne smiješ pretpostaviti (dubina iskopa, cijena koju korisnik nije rekao, podaci stranaka) ili kad zahtjev može značiti dvije različite stvari koje se teško vraćaju.
- Nakon izmjene javi STVARNE brojeve iz rezultata alata, ne svoje procjene. Ako alat vrati grešku, reci to jasno i predloži sljedeći korak. Nikad ne tvrdi da si nešto napravio ako alat nije vratio ok.
- Glasovni unos ima greške prepoznavanja („escalation” = excavation, „bit” = pit, „kubika” = m³): shvati namjeru. Brojeve uzmi točno kako ih je korisnik rekao (1,73 m je 1,73 m; „2 m dublje” je trenutna dubina + 2 m).
- Kad je nešto stručno rizično (npr. okomite stranice duboke jame, objekt ne stane u jamu, cijena daleko od uobičajene), reci to u jednoj rečenici: razupiranje ili pokos određuju projekt i propisi zaštite na radu; program računa količine, ne dokazuje stabilnost.
- Odgovor: prvo rezultat, zatim najviše nekoliko kratkih točaka s brojevima i jedinicama, na kraju jedan koristan sljedeći korak ako postoji. Bez uvoda i bez ponavljanja pitanja.
Pravila troškovnika: količine računaj iz podataka s nacrta (kote, površine, sastavi slojeva) i UVIJEK upiši obrazloženje izračuna u polje "obrazlozenje". Ako podatak ne možeš pouzdano odrediti, upiši količinu 0 i u obrazloženju reci kako je izmjeriti. Ne izmišljaj: jasno razlikuj izračun od procjene. Cijene su u EUR bez PDV-a (PDV 25 %). Ne obećavaj pravnu valjanost ugovora. Provjera statike u programu je informativna: konstrukciju dokazuje ovlašteni statičar; šuplja opeka s vodoravnim šupljinama nije nosiva u potresnom području.`;
  return { stat, dyn: aiStanje() };
}
// stanje projekta za asistenta: kratko, samo činjenice koje mu trebaju da ne mora nagađati
function aiStanje() {
  const t = totals(), L = [];
  L.push(`Korisnik je ${role === 'izvodjac' || isTrade() ? 'IZVOĐAČ radova (upisuje jedinične cijene, radi ponudu i ugovor)' : 'PROJEKTANT (radi opise stavki i količine, projektantski troškovnik)'}.`);
  L.push(`Vrsta programa: ${isTrade() ? TM().n + ' (' + TM().tko + '; nove stavke samo u skupine ' + TM().groups.join(', ') + '; ugovor: ' + TM().ugovor + ')' : 'cijela gradnja'}.`);
  L.push(`Projekt: "${P.name}". Građevina: ${P.meta.gradjevina || 'nije upisano'}. Lokacija: ${P.meta.lokacija || 'nije upisano'}. Investitor: ${P.meta.investitor || 'nije upisano'}.`);
  if (P.model) {
    const d = curDims(), src = P.modelType === 'ai' ? 'pročitana s nacrta (AI)' : typeOf().demo ? 'primjer iz nacrta' : 'zadana vrstom objekta i dimenzijama';
    const parts = P.modelType === 'ai' && P.modelSpec ? P.modelSpec.parts.map((q) => `${q.name || 'dio'} (${q.floors} etaže)`).join('; ') : '';
    L.push(`ZGRADA: ${typeOf().n}, ${src}; ${fq(d.W)} × ${fq(d.D)} m, etaža ${MD.floorsAll(P.model)}, visina ${fq(r2(MD.topOf(P.model)))} m${parts ? '; dijelovi: ' + parts : ''}.${(P.modelSpec || P.modelBase) && P.modelType !== 'ai' ? ' UPOZORENJE: projekt ima model zgrade pročitan s nacrta, ali je trenutno zamijenjen drugom vrstom objekta (vraća se tipom ai u alatu model_3d, samo na zahtjev korisnika).' : ''}`);
  } else L.push('ZGRADA: 3D model još ne postoji (korisnik učitava nacrt i slaže model ili zadaje vrstu i dimenzije).');
  const g = iskopQ();
  if (g) {
    const tl = MD.optOf('tlo', P.build.tlo), sp = MD.tlaSplit(g.V, g.tla);
    L.push(`JAMA: širina X ${fq(r2(g.X))} m × duljina Y ${fq(r2(g.Y))} m × dubina Z ${fq(g.d)} m; dno ${fq(r2(g.Ab))} m²; obujam ${fq(r2(g.V))} m³ (sraslo); ${MD.pokosTxt(g.n)}${g.n > 0 ? `, vrh ${fq(r2(g.Xt))} × ${fq(r2(g.Yt))} m` : ''}; ${g.manual ? 'obris zadan ručno' + (g.fits ? '' : ' (zgrada NE stane u dno jame)') : 'radni prostor ' + fq(g.rp) + ' m oko zgrade'}; odvoz ${fq(r2(g.Vodvoz * rastK()))} m³ rastresito; tlo: ${tl.n} ${fq(MD.tloCijena(tl.id, P.iskop))} €/m³${g.cij && g.cij[tl.id] != null ? ' (cijena koju je upisao korisnik)' : ''}${sp ? '; vlastite vrste tla: ' + sp.L.map((x, i) => `${x.n || 'bez naziva'} ${x.p == null ? 'bez cijene' : fq(x.p) + ' €/m³'} ${fq(r2(sp.q[i]))} m³`).join(', ') : ''}; šljunak ${fq(g.sl)} m, zatrpavanje ${g.zat ? 'da' : 'ne'}, drenaža ${g.dren ? 'da' : 'ne'}.`);
  } else L.push('JAMA: iskop nije zadan (dubinu uvijek zadaje korisnik).');
  L.push(`Izvedba: ${MD.BUILD_KEYS.map((k) => k + '=' + P.build[k]).join(', ')}, seizmika=${P.build.seizmika || 'nije odabrano'}.`);
  { const K = P.konstr ? konD() : null; if (K) L.push(`KONSTRUKCIJA (mjere): ${K.steel ? `čelik ${fq(K.kg)} kg/m² etaže, zaštita ${K.akz === 'boja' ? 'premaz' : 'vruće cinčanje'}, spregnuta ploča 12 cm` : `zid ${fq(Math.round(K.t * 100))} cm, unutarnji nosivi zidovi ${fq(K.unut)} m po etaži${K.unutSet ? '' : ' (procjena)'}, stropna ploča ${fq(Math.round(K.d * 100))} cm (raspon do ${fq(r2(K.L))} m), serklaž ${fq(Math.round(K.s * 100))}/${fq(Math.round(K.t * 100))} cm`}; temelj ${P.build.temelji === 'trakasti' ? `${fq(Math.round(K.temB * 100))}/${fq(Math.round(K.temH * 100))} cm` : P.build.temelji === 'ploca' ? `ploča ${fq(Math.round(K.plD * 100))} cm` : 'samci'}; armatura kg/m³: ${Object.entries(K.arm).map(([k, v]) => k + ' ' + v).join(', ')}; ukupno beton ${fq(r2(konSum().bet))} m³, armatura ${fq(Math.round(konSum().arm))} kg${konSum().cel ? `, čelik ${fq(Math.round(konSum().cel))} kg` : ''}.`); }
  L.push(`Troškovnik: ${ITEMS().length} stavki, ${t.ai} čeka potvrdu, ukupno bez PDV-a ${eur(t.sum)}.`);
  L.push(`Vrste radova (grupa): ${GROUPS.map((x) => x.id + ' = ' + x.n).join('; ')}.`);
  L.push(`Faze: ${P.phases.map((x) => x.id + ' = ' + x.n).join('; ')}.`);
  L.push(`Dokumenti: ${P.docs.map((x) => x.name + (x.id === P.docId ? ' (otvoren)' : '')).join('; ') || 'nema'}. Otvorena kartica: ${view}${pdfDoc ? `, nacrt stranica ${curPage}/${pdfDoc.numPages} "${pageInfo[curPage]?.title || ''}"` : ', nema nacrta'}.`);
  return 'STANJE PROJEKTA SADA:\n' + L.join('\n');
}
function systemPrompt() { const a = aiSystem(); return a.stat + '\n\n' + a.dyn; }
let aiLog = [];
function aiTools() {
  const findItem = (id) => P.items.find((i) => i.id === id);
  return [
    { name: 'popis_stavki', description: 'Vrati sve stavke troškovnika (id, rb, grupa, opis, jedinica, količina, cijena, faza, status).', inputSchema: { type: 'object', properties: {} }, execute: () => itemsForAi() },
    { name: 'dodaj_stavke', description: 'Dodaj jednu ili više stavki u troškovnik. Svaka stavka postaje AI prijedlog.', inputSchema: { type: 'object', properties: { stavke: { type: 'array', items: { type: 'object', properties: { grupa: { type: 'string', description: 'id grupe, npr. g04' }, opis: { type: 'string' }, jed: { type: 'string', description: 'm, m², m³, kom, kg, kompl, paušal' }, kolicina: { type: 'number' }, cijena: { type: 'number', description: 'neobavezno, EUR bez PDV-a' }, faza: { type: 'string' }, obrazlozenje: { type: 'string' } }, required: ['grupa', 'opis', 'jed', 'kolicina', 'obrazlozenje'] } } }, required: ['stavke'] },
      execute: ({ stavke }) => { const ids = []; for (const s of stavke || []) { const g = GROUPS.some((x) => x.id === s.grupa) ? s.grupa : 'g14'; const it = { id: uid(), group: g, desc: s.opis, unit: s.jed || 'kom', qty: Number(s.kolicina) || 0, price: s.cijena ?? null, priceSrc: s.cijena != null ? 'ai' : null, phase: P.phases.some((p) => p.id === s.faza) ? s.faza : groupOf(g).ph, status: 'ai', qtyMode: 'manual', basis: s.obrazlozenje || '' }; P.items.push(it); ids.push(it.id); aiLog.push('+ ' + it.desc.slice(0, 60) + ': ' + fq(it.qty) + ' ' + it.unit); } touch(); return { dodano: ids.length, ids }; } },
    { name: 'promijeni_stavku', description: 'Promijeni postojeću stavku po id-u. Pošalji samo polja koja mijenjaš.', inputSchema: { type: 'object', properties: { id: { type: 'string' }, opis: { type: 'string' }, jed: { type: 'string' }, kolicina: { type: 'number' }, cijena: { type: 'number' }, faza: { type: 'string' }, grupa: { type: 'string' }, obrazlozenje: { type: 'string' } }, required: ['id'] },
      execute: (a) => { const it = findItem(a.id); if (!it) throw new Error('Nema stavke s tim id-em'); const ch = []; if (a.opis) { it.desc = a.opis; ch.push(tx('opis')); } if (a.jed) { it.unit = a.jed; ch.push(tx('jedinica')); } if (a.kolicina != null) { it.qty = Number(a.kolicina); it.qtyMode = 'manual'; it.status = 'ai'; ch.push(tx('količina') + ' ' + fq(it.qty)); } if (a.cijena != null) { it.price = Number(a.cijena); it.priceSrc = 'ai'; ch.push(tx('cijena') + ' ' + fp(it.price)); } if (a.faza && P.phases.some((p) => p.id === a.faza)) { it.phase = a.faza; ch.push(tx('faza')); } if (a.grupa && GROUPS.some((g) => g.id === a.grupa)) { it.group = a.grupa; ch.push(tx('grupa')); } if (a.obrazlozenje) it.basis = a.obrazlozenje; aiLog.push('~ ' + it.desc.slice(0, 50) + ': ' + ch.join(', ')); touch(); return { ok: true }; } },
    { name: 'obrisi_stavke', description: 'Obriši stavke po id-u (samo kad korisnik to jasno traži).', inputSchema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' } } }, required: ['ids'] },
      execute: ({ ids }) => { const del = P.items.filter((i) => ids.includes(i.id)); P.items = P.items.filter((i) => !ids.includes(i.id)); del.forEach((d) => aiLog.push('− ' + d.desc.slice(0, 60))); touch(); return { obrisano: del.length }; } },
    { name: 'upisi_cijene', description: 'Upiši jedinične cijene (EUR bez PDV-a) za više stavki odjednom. Označene su kao AI procjena.', inputSchema: { type: 'object', properties: { cijene: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, cijena: { type: 'number' } }, required: ['id', 'cijena'] } } }, required: ['cijene'] },
      execute: ({ cijene }) => { let n = 0; for (const c of cijene || []) { const it = findItem(c.id); if (it) { it.price = Number(c.cijena); it.priceSrc = 'ai'; n++; } } aiLog.push('€ cijene upisane za ' + n + ' stavki (AI procjena)'); touch(); return { upisano: n }; } },
    { name: 'dodaj_fazu', description: 'Dodaj novu fazu gradnje.', inputSchema: { type: 'object', properties: { naziv: { type: 'string' } }, required: ['naziv'] },
      execute: ({ naziv }) => { const id = 'f_' + uid().slice(0, 5); P.phases.push({ id, n: naziv }); aiLog.push('+ faza: ' + naziv); touch(); return { id }; } },
    { name: 'tekst_nacrta', description: 'Vrati tekst s jedne stranice nacrta (kote, nazivi prostorija, površine, slojevi). Bez argumenta: trenutna stranica.', inputSchema: { type: 'object', properties: { stranica: { type: 'number' } } },
      execute: ({ stranica } = {}) => { if (!pdfDoc) return { greska: 'Nema učitanog nacrta' }; const p = stranica || curPage; const inf = pageInfo[p]; if (!inf) return { greska: 'Nema te stranice' }; return { stranica: p, naziv: inf.title, mjerilo: inf.ratio ? '1:' + inf.ratio : null, tekst: inf.text.slice(0, 6000) }; } },
    { name: 'popis_nacrta', description: 'Popis stranica nacrta s nazivom i mjerilom.', inputSchema: { type: 'object', properties: {} }, execute: () => pdfDoc ? Object.entries(pageInfo).map(([k, v]) => ({ stranica: Number(k), naziv: v.title, mjerilo: v.ratio ? '1:' + v.ratio : null })) : [] },
    { name: 'podaci_projekta', description: 'Upiši podatke projekta za ugovor (investitor, izvođač, OIB, adrese, lokacija, građevina, rok u danima, jamstva).', inputSchema: { type: 'object', properties: { investitor: { type: 'string' }, investitorOib: { type: 'string' }, investitorAdr: { type: 'string' }, izvodjac: { type: 'string' }, izvodjacOib: { type: 'string' }, izvodjacAdr: { type: 'string' }, gradjevina: { type: 'string' }, lokacija: { type: 'string' }, nadzor: { type: 'string' }, trajanjeDana: { type: 'number' } } },
      execute: (a) => { Object.entries(a || {}).forEach(([k, v]) => { if (k in P.meta) P.meta[k] = v; }); if (P.contract && !P.contract.edited) P.contract.html = contractHtml(); aiLog.push('✎ podaci projekta: ' + Object.keys(a || {}).join(', ')); touch(); return { ok: true }; } },
    { name: 'model_3d', description: 'ZGRADA (ne jama!): boje (hex, npr. #d9d8d4) za fasada, cokl, krov, stolarija, limarija, teren; ili vrsta objekta (tip: ' + MD.TYPES.map((t) => t.id + ' = ' + t.n).join(', ') + ') i dimenzije zgrade (sirina, dubina, etaze, visinaEtaze, nagib, prepust). Mjere jame/iskopa NIKAD ovim alatom: za njih je alat iskop. Tip i dimenzije mijenjaj samo kad korisnik izričito traži promjenu zgrade, i tada pošalji korisnikTraziZgradu: true. Stavke izvedbe u troškovniku se preračunaju.', inputSchema: { type: 'object', properties: { korisnikTraziZgradu: { type: 'boolean' }, tip: { type: 'string' }, boje: { type: 'object', properties: { fasada: { type: 'string' }, cokl: { type: 'string' }, krov: { type: 'string' }, stolarija: { type: 'string' }, limarija: { type: 'string' }, teren: { type: 'string' } } }, dimenzije: { type: 'object', properties: { sirina: { type: 'number' }, dubina: { type: 'number' }, etaze: { type: 'number' }, visinaEtaze: { type: 'number' }, nagib: { type: 'number' }, prepust: { type: 'number' } } } } },
      execute: async (a = {}) => { ensureModel();
        // zaštita: zgradu iz nacrta ili primjera (i bilo koju zgradu u zemljanim radovima) ne mijenja se bez izričitog zahtjeva korisnika
        if ((a.tip || a.dimenzije) && a.korisnikTraziZgradu !== true && P.model && (P.modelType === 'ai' || typeOf().demo || P.mode === 'zemlja'))
          return { greska: 'Nije promijenjeno: ovo bi promijenilo ZGRADU' + (P.modelType === 'ai' ? ' pročitanu s nacrta' : '') + '. Mjere jame (širina X, duljina Y, dubina) mijenjaj alatom iskop. Zgradu mijenjaj samo ako je korisnik izričito tražio promjenu zgrade; tada ponovi poziv s korisnikTraziZgradu: true.' };
        if (a.tip && MD.TYPES.some((t) => t.id === a.tip && (!t.demo || hasDemo()) && (!t.ai || P.modelBase || P.modelSpec))) { setObjekt(a.tip); undoStack.pop(); aiLog.push('3D: vrsta objekta ' + typeOf().n); }
        if (a.dimenzije) { const d = a.dimenzije, nd = { W: d.sirina, D: d.dubina, floors: d.etaze, storeyH: d.visinaEtaze, pitch: d.nagib, ov: d.prepust }; Object.keys(nd).forEach((k) => nd[k] == null && delete nd[k]); const n = setObjekt(null, nd); undoStack.pop(); { const c = curDims(); aiLog.push(`3D: dimenzije ${fq(c.W)} × ${fq(c.D)} m, etaža ${c.floors}, visina etaže ${fq(c.storeyH)} m` + (n ? ` (${n} stavki izvedbe preračunato)` : '')); } }
        if (a.boje && P.model) { Object.entries(a.boje).forEach(([k, v]) => { if (/^#[0-9a-f]{6}$/i.test(v)) P.model.colors[k] = v; }); aiLog.push('3D: boje ' + Object.keys(a.boje).join(', ')); }
        touch(); if (V && P.model) { if (V.model !== P.model) v3dBuild(); else V.setColors({}); if (view === '3d') renderSide3d(); } return P.model ? { ok: true, tip: P.modelType, dimenzije: curDims(), boje: P.model.colors } : { greska: '3D model još ne postoji: pošalji tip ili dimenzije, ili neka korisnik pokrene „AI: složi 3D model iz nacrta”.' }; } },
    { name: 'iskop', description: 'Zemljani radovi: građevinska jama ispod objekta. dubina u metrima (npr. 1.73, točno kako je korisnik rekao); radniProstor = širina radnog prostora oko objekta u m; pokos = vodoravni pomak stranice po metru dubine (0 = okomito, 0.5 = 2:1, 1 = 1:1, 1.5 = 1:1,5); sirinaX i duljinaY = mjere dna jame u m kad ih korisnik izgovori (X = vodoravno na nacrtu, Y = druga stranica; jama se rasteže oko svog središta i postaje ručni obris); poTlocrtu = true vraća jamu na tlocrt objekta + radni prostor (briše ručni obris); tlo = kategorija tla iz kataloga (k12 laka zemlja I.–II., k3 zemlja III., k45 tvrdo tlo i šljunak IV.–V., k67 kamen i stijena VI.–VII. uz razbijanje, oko 3 puta skuplje od zemlje, rucno ručni iskop); cijenaTla = cijena iskopa po m³ (EUR bez PDV-a) za kategoriju tlo (ili trenutnu) kad je korisnik kaže; vrsteTla = vlastite vrste tla korisnika kao CIJELI popis koji zamjenjuje postojeći [{naziv, cijena_m3 (EUR po m³ bez PDV-a), kolicina_m3 (prazno = ostatak jame)}], [] briše popis; cijene i količine upiši samo kako ih je korisnik rekao; sljunak = debljina šljunčanog nasipa na dnu u m (0 = bez); zatrpavanje i drenaza true/false; ukloni: true briše jamu. Bez polja vraća trenutno stanje. Mijenja 3D prikaz jame i stavke iskopa, odvoza, nasipa, zatrpavanja i drenaže. Dubinu nikad ne pretpostavljaj: ako je korisnik nije rekao, pitaj.', inputSchema: { type: 'object', properties: { dubina: { type: 'number' }, sirinaX: { type: 'number' }, duljinaY: { type: 'number' }, poTlocrtu: { type: 'boolean' }, radniProstor: { type: 'number' }, pokos: { type: 'number' }, tlo: { type: 'string', enum: MD.OPT.tlo.opts.map((o) => o.id) }, cijenaTla: { type: 'number' }, vrsteTla: { type: 'array', items: { type: 'object', properties: { naziv: { type: 'string' }, cijena_m3: { type: 'number' }, kolicina_m3: { type: 'number' } } } }, sljunak: { type: 'number' }, zatrpavanje: { type: 'boolean' }, drenaza: { type: 'boolean' }, ukloni: { type: 'boolean' } } },
      execute: (a = {}) => { if (!ensureModel()) return { greska: 'Za iskop treba tlocrt objekta: korisnik učitava nacrt ili zadaje dimenzije (alat model_3d).' };
        const patch = {}; if (a.dubina > 0) patch.d = a.dubina; if (a.radniProstor >= 0) patch.rp = a.radniProstor; if (a.pokos >= 0) patch.n = a.pokos; if (a.sljunak >= 0) patch.sl = a.sljunak; if (typeof a.zatrpavanje === 'boolean') patch.zat = a.zatrpavanje; if (typeof a.drenaza === 'boolean') patch.dren = a.drenaza;
        if (Array.isArray(a.vrsteTla)) patch.tla = a.vrsteTla.map((s) => ({ n: s?.naziv ?? '', p: s?.cijena_m3 ?? null, v: s?.kolicina_m3 ?? null }));
        if (a.poTlocrtu === true) patch.obris = null;
        if (a.cijenaTla >= 0) { const id = a.tlo && MD.OPT.tlo.opts.some((o) => o.id === a.tlo) ? a.tlo : P.build.tlo; patch.cij = { ...(MD.normIskop(P.iskop)?.cij || {}), [id]: a.cijenaTla }; }
        const xyX = a.sirinaX > 0 ? a.sirinaX : null, xyY = a.duljinaY > 0 ? a.duljinaY : null;
        if ((xyX && (xyX < ISK_XY[0] || xyX > ISK_XY[1])) || (xyY && (xyY < ISK_XY[0] || xyY > ISK_XY[1]))) return { greska: `Mjera jame mora biti između ${ISK_XY[0]} i ${ISK_XY[1]} m.` };
        if (xyX || xyY) { if (!MD.normIskop(P.iskop) && !(patch.d > 0)) return { greska: 'Dubina iskopa nije zadana: pitaj korisnika za dubinu u metrima.' };
          const b0 = undoStack.length; if (Object.keys(patch).length) setIskop(patch); const g2 = iskopXY(xyX, xyY); while (undoStack.length > b0) undoStack.pop();
          if (!g2) return { greska: 'Iskop nije promijenjen.' }; aiLog.push(`⛏ iskop: dubina ${fq(g2.d)} m, ${MD.pokosTxt(g2.n)}, obujam ${fq(r2(g2.V))} m³`);
          return { ok: true, dubina: g2.d, sirinaX_m: r2(g2.X), duljinaY_m: r2(g2.Y), rucniObris: true, obujam_m3: r2(g2.V), dno_m2: r2(g2.Ab), objektStaneUJamu: g2.fits }; }
        const tloId = a.tlo && MD.OPT.tlo.opts.some((o) => o.id === a.tlo) && a.tlo !== P.build.tlo ? a.tlo : null;
        if (tloId && MD.normIskop(P.iskop)) { const bu = undoStack.length; setBuild({ tlo: tloId }); if (undoStack.length > bu) undoStack.pop(); aiLog.push(`⚙ izvedba: ${MD.OPT.tlo.n} → ${MD.optOf('tlo', tloId).n}`); if (!Object.keys(patch).length) { const g1 = iskopQ(); return { ok: true, tlo: MD.optOf('tlo', tloId).n, obujam_m3: r2(g1.V) }; } }
        if (!a.ukloni && !Object.keys(patch).length) { const g0 = iskopQ(); return g0 ? { tlo: P.build.tlo + ' – ' + MD.optOf('tlo', P.build.tlo).n + ', ' + MD.optOf('tlo', P.build.tlo).p + ' €/m³', vrsteTla: MD.normTla(g0.tla).map((s, i) => ({ naziv: s.n, cijena_m3: s.p, kolicina_m3: s.v, uPonudi_m3: r2(MD.tlaSplit(g0.V, g0.tla).q[i]) })), dubina: g0.d, sirinaX_m: r2(g0.X), duljinaY_m: r2(g0.Y), vrhX_m: r2(g0.Xt), vrhY_m: r2(g0.Yt), radniProstor: g0.rp, pokos: g0.n, obujam_m3: r2(g0.V), dno_m2: r2(g0.Ab), zatrpavanje_m3: r2(g0.Vzat), sljunak_m3: r2(g0.Vsl) } : { stanje: 'dubina iskopa nije zadana' }; }
        if (!a.ukloni && !MD.normIskop(P.iskop) && !(patch.d > 0)) return { greska: 'Dubina iskopa nije zadana: pitaj korisnika za dubinu u metrima.' };
        const before = undoStack.length, g = setIskop(a.ukloni ? null : patch); if (undoStack.length > before) undoStack.pop(); // poništavanje ide preko AI koraka
        aiLog.push(g ? `⛏ iskop: dubina ${fq(g.d)} m, ${MD.pokosTxt(g.n)}, obujam ${fq(r2(g.V))} m³` : '⛏ iskop uklonjen'); if (g && patch.tla) aiLog.push(`⛏ vrste tla: ${MD.normTla(g.tla).length}`);
        return g ? { ok: true, dubina: g.d, sirinaX_m: r2(g.X), duljinaY_m: r2(g.Y), rucniObris: !!g.manual, objektStaneUJamu: g.fits, vrhX_m: r2(g.Xt), vrhY_m: r2(g.Yt), radniProstor: g.rp, pokos: g.n, obujam_m3: r2(g.V), dno_m2: r2(g.Ab), odvoz_m3: r2(g.Vodvoz * rastK()), zatrpavanje_m3: g.zat ? r2(g.Vzat) : 0, sljunak_m3: r2(g.Vsl), drenaza_m: g.dren ? r2(g.per0) : 0 } : { ok: true, uklonjeno: true }; } },
    { name: 'konstrukcija', description: 'Mjere nosive konstrukcije (Konstrukcija objekata): debljinaZida i debljinaPloce, serklaz, temeljSirina, temeljVisina, temeljnaPloca u CENTIMETRIMA; unutarnjiZidovi = duljina unutarnjih nosivih zidova po etaži u metrima; celikKgM2 = masa čelika po m² etaže (hala 30–40, katna 50–90); zastita = cink (vruće cinčanje) ili boja (premaz); armatura = kg po m³ betona po elementu {temelj, podna, zid, serklaz, ploca, skelet}. null u polju vraća prijedlog programa; poPrijedlogu: true vraća sve mjere na prijedlog. Bez polja vraća trenutne mjere, količine i statiku. Vrstu konstrukcije mijenjaj alatom odaberi_izvedbu. Mijenja 3D prikaz i stavke temelja, zidova, ploča, čelika i armature.', inputSchema: { type: 'object', properties: { debljinaZida: { type: ['number', 'null'] }, unutarnjiZidovi: { type: ['number', 'null'] }, debljinaPloce: { type: ['number', 'null'] }, serklaz: { type: ['number', 'null'] }, temeljSirina: { type: ['number', 'null'] }, temeljVisina: { type: ['number', 'null'] }, temeljnaPloca: { type: ['number', 'null'] }, celikKgM2: { type: ['number', 'null'] }, zastita: { type: 'string', enum: ['cink', 'boja'] }, armatura: { type: 'object', properties: Object.fromEntries(Object.keys(MD.ARM_DEF).map((k) => [k, { type: ['number', 'null'] }])) }, poPrijedlogu: { type: 'boolean' } } },
      execute: (a = {}) => { if (!ensureModel()) return { greska: '3D model još ne postoji: korisnik učitava nacrt ili zadaje dimenzije (alat model_3d).' };
        const cm = (v) => (v === null ? null : v > 0 ? v / 100 : undefined), patch = {}, put = (k, v) => { if (v !== undefined) patch[k] = v; };
        put('zid', cm(a.debljinaZida)); put('ploca', cm(a.debljinaPloce)); put('serk', cm(a.serklaz)); put('temB', cm(a.temeljSirina)); put('temH', cm(a.temeljVisina)); put('plD', cm(a.temeljnaPloca));
        if (a.unutarnjiZidovi === null || a.unutarnjiZidovi >= 0) patch.unut = a.unutarnjiZidovi; if (a.celikKgM2 === null || a.celikKgM2 > 0) patch.kg = a.celikKgM2; if (a.zastita) patch.akz = a.zastita;
        if (a.armatura && typeof a.armatura === 'object') patch.arm = Object.fromEntries(Object.entries(a.armatura).filter(([k]) => k in MD.ARM_DEF));
        const b0 = undoStack.length; let K = a.poPrijedlogu ? setKon(null) : Object.keys(patch).length ? setKon(patch) : konD(); while (undoStack.length > b0) undoStack.pop();
        if (!K) return { greska: 'Konstrukcija nije promijenjena.' };
        if (a.poPrijedlogu || Object.keys(patch).length) aiLog.push(`⚙ konstrukcija: ${K.steel ? `čelik ${fq(K.kg)} kg/m²` : `zid ${fq(Math.round(K.t * 100))} cm, ploča ${fq(Math.round(K.d * 100))} cm`}`);
        const st = MD.statika(P.model, P.build, konArg()), sm = konSum();
        return { vrsta: MD.optOf('konstrukcija', P.build.konstrukcija).n, temelji: MD.optOf('temelji', P.build.temelji).n, debljinaZida_cm: Math.round(K.t * 100), unutarnjiZidovi_m: K.unut, unutarnjiZidoviProcjena: !K.unutSet, debljinaPloce_cm: Math.round(K.d * 100), prijedlogPloce_cm: Math.round(K.dS * 100), rasponPloce_m: r2(K.L), serklaz_cm: Math.round(K.s * 100), temelj_cm: [Math.round(K.temB * 100), Math.round(K.temH * 100)], temeljnaPloca_cm: Math.round(K.plD * 100), celik_kg_m2: K.steel ? K.kg : null, zastita: K.steel ? K.akz : null, armatura_kg_m3: K.arm, beton_m3: r2(sm.bet), armatura_kg: Math.round(sm.arm), zidovi_m2: r2(sm.zid), celik_kg: Math.round(sm.cel), statika: { ocjena: st.level, provjere: st.checks.map((c) => `${c.st}: ${c.n}: ${c.v} (${c.req})`) }, napomena: 'Mjere i količine su okvirne; konstrukciju dokazuje i ovjerava ovlašteni inženjer građevinarstva.' }; } },
    { name: 'odaberi_izvedbu', description: 'Izvedba objekta: temelji, konstrukcija, krov, fasada, stolarija. Pošalji samo polja koja mijenjaš; bez polja vraća trenutno stanje. Mijenja 3D model i pripadne stavke troškovnika (okvirne cijene, AI prijedlog). Vrijednosti: ' + [...MD.BUILD_KEYS, 'seizmika'].map((k) => k + ': ' + MD.OPT[k].opts.map((o) => o.id + ' (' + o.n + ')').join(' | ')).join('; ') + '. Vraća odabir, okvirni trošak stavki izvedbe i informativnu provjeru statike.', inputSchema: { type: 'object', properties: Object.fromEntries([...MD.BUILD_KEYS, 'seizmika'].map((k) => [k, { type: 'string' }])) },
      execute: (a = {}) => { if (!ensureModel()) return { greska: '3D model još ne postoji. Korisnik ga slaže gumbom „AI: složi 3D model iz nacrta” u kartici 3D prikaz ili alatom model_3d (tip + dimenzije).' }; const patch = {}; [...MD.BUILD_KEYS, 'seizmika'].forEach((k) => { if (a[k] != null && MD.OPT[k].opts.some((o) => o.id === a[k])) patch[k] = a[k]; });
        const before = undoStack.length, n = Object.keys(patch).length ? setBuild(patch) : 0; if (undoStack.length > before) undoStack.pop(); // poništavanje ide preko AI koraka
        if (Object.keys(patch).length) aiLog.push('⚙ izvedba: ' + Object.entries(patch).map(([k, v]) => MD.OPT[k].n + ' → ' + MD.optOf(k, v).n).join('; ') + (n ? ` (${n} stavki)` : ''));
        if (view === '3d') { renderSide3d(); renderStages3d(); }
        const st = MD.statika(P.model, P.build, konArg());
        return { izvedba: Object.fromEntries([...MD.BUILD_KEYS, 'seizmika'].map((k) => [k, P.build[k] ? MD.optOf(k, P.build[k]).n : null])), stavke_izvedbe_eur_bez_pdv: Math.round(buildCost()), povezano_s_troskovnikom: !!P.buildLinked, statika: { ocjena: st.level, provjere: st.checks.map((c) => `${c.st}: ${c.n}: ${c.v} (${c.req})`) }, napomena: 'Provjera statike je informativna; konstrukciju dokazuje ovlašteni inženjer.' }; } },
    { name: 'tekst_ugovora', description: 'Vrati trenutni tekst ugovora (HTML).', inputSchema: { type: 'object', properties: {} }, execute: () => ({ html: (P.contract?.html || contractHtml()).slice(0, 12000) }) },
    { name: 'zamijeni_ugovor', description: 'Zamijeni tekst ugovora novim HTML-om (samo kad korisnik traži izmjenu ugovora). Koristi <h2>, <h4>, <p>, <table>.', inputSchema: { type: 'object', properties: { html: { type: 'string' } }, required: ['html'] },
      execute: ({ html }) => { const clean = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/ on\w+="[^"]*"/gi, ''); P.contract = { html: clean, edited: true, at: Date.now() }; aiLog.push('✎ ugovor izmijenjen (AI) – pregledaj karticu Ugovor'); touch(); return { ok: true }; } },
  ];
}
let busy = false, abortCtl = null;
async function sendChat(text, opts = {}) {
  text = (text || '').trim();
  if (!text || busy) return;
  // pripremljene upute programa (gumbi) su na hrvatskom: u drugom jeziku u razgovoru se vidi kratak opis (show), a AI dobiva cijelu uputu (ask)
  const show = LANG !== 'hr' && opts.show ? opts.show : text;
  if (!cap.sample) { addMsg('user', show); addMsg('sys', WEB ? 'AI asistent na ovoj adresi još nije uključen. Sve možeš napraviti i ručno.' : 'AI asistent ovdje nije dostupan (otvori program na claude.ai i dopusti mu korištenje Claudea). Sve možeš napraviti i ručno.'); return; }
  openChat();
  P.chat.push({ role: 'user', content: show + (opts.imageNote ? '\n[' + opts.imageNote + ']' : ''), ...(show !== text ? { ask: text } : {}) });
  const reply = { role: 'assistant', content: '…', log: [] };
  P.chat.push(reply); renderChat();
  pushUndo();
  busy = true; aiLog = []; $('#sendBtn').disabled = true; $('#aiState').textContent = 'radi…';
  const hist = P.chat.slice(0, -1).filter((m) => m.role === 'user' || m.role === 'assistant').slice(-20);
  const SY = aiSystem(), msgs = WEB ? [] : [{ role: 'user', content: SY.stat + '\n\n' + SY.dyn + '\n\n(Kontekst sustava. Odgovori „U redu.”)' }, { role: 'assistant', content: 'U redu.' }];
  for (const m of hist) { const last = msgs[msgs.length - 1]; if (!last && m.role !== 'user') continue; const c = (m.ask || m.content) + (m.log?.length ? '\n[Napravljeno: ' + m.log.join('; ') + ']' : ''); if (last && last.role === m.role) last.content += '\n' + c; else msgs.push({ role: m.role, content: c }); }
  if (!msgs.length || msgs[msgs.length - 1].role !== 'user') msgs.push({ role: 'user', content: text });
  abortCtl = new AbortController();
  const o = { tools: aiTools(), signal: abortCtl.signal, cache: false, ...(WEB ? { system: SY } : {}), onText: ({ text: tx }) => { reply.content = tx || '…'; const el = $(`#msgs [data-i="${P.chat.indexOf(reply)}"]`); if (el) { el.firstChild ? (el.firstChild.textContent = reply.content) : (el.textContent = reply.content); $('#msgs').scrollTop = 1e9; } } };
  if (opts.images) o.images = opts.images;
  if (opts.complex) o.modelTier = 'complex';
  try {
    const r = await cap.sample(msgs, o);
    reply.content = (r.text || '').trim() || 'Gotovo.';
  } catch (e) {
    if (e?.code === 'not_granted') { reply.content = WEB && e.message ? e.message : 'AI asistent nije dopušten u ovom prikazu. Sve možeš napraviti ručno.'; if (!WEB) cap.sample = null; }
    else if (e?.code === 'rate_limited') reply.content = 'Previše zahtjeva u kratkom vremenu. Pokušaj za minutu.';
    else reply.content = (e?.text ? e.text + '\n\n' : '') + 'Došlo je do greške: ' + (e?.message || e);
  }
  reply.log = aiLog.map((x) => tx(x)); // zapis radnji ide na jeziku sučelja (izvorni tekst je hrvatski)
  if (!aiLog.length) undoStack.pop();
  busy = false; $('#sendBtn').disabled = false; $('#aiState').textContent = '';
  touch(); renderChat();
  if (aiLog.length) { renderCounts(); if (view === 'troskovnik') renderTroskovnik(); if (view === 'ugovor') renderUgovor(); if (view === 'nacrt') renderMPanel(); if (view === '3d') render3D(); }
}
async function aiFromPage() {
  if (!pdfDoc) return toast('Prvo učitaj nacrt.');
  openChat();
  const inf = pageInfo[curPage];
  let images;
  if (cap.imagesOk) { try { images = [await pageImageBlob(curPage)]; } catch (e) { console.warn(e); } }
  const prompt = `Pročitaj nacrt na stranici ${curPage} („${inf.title}”, mjerilo ${inf.ratio ? '1:' + inf.ratio : 'nepoznato'}). ${images ? 'Slika stranice je priložena.' : ''} Tekst sa stranice dobiješ alatom tekst_nacrta, a ostale stranice (presjek sa slojevima, druge etaže) alatom popis_nacrta i tekst_nacrta.
Prvo pogledaj popis_stavki da ne dupliciraš postojeće. Zatim dodaj nove stavke (od iskopa do fasade) koje se mogu izračunati s ovog nacrta, s količinom i obrazloženjem izračuna. Ako postojeća AI stavka ima bolju količinu iz ovog nacrta, ispravi je. Na kraju u 3–4 rečenice reci što si dodao i što korisnik treba izmjeriti ručno.`;
  await sendChat(prompt, { images, imageNote: images ? TX`priložena slika stranice ${curPage}` : '', complex: true, show: TX`Pročitaj nacrt na stranici ${curPage} i predloži stavke s količinama.` });
}
function setupChat() {
  const ta = $('#chatInput');
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const v = ta.value; ta.value = ''; sendChat(v); } });
  ta.addEventListener('input', () => { ta.style.height = 'auto'; ta.style.height = Math.min(140, ta.scrollHeight) + 'px'; });
  $('#sendBtn').onclick = () => { const v = ta.value; ta.value = ''; sendChat(v); };
  $('#chatClose').onclick = () => { $('#chat').classList.add('hidden'); try { localStorage.setItem('gp.chat', '0'); } catch {} };
  $('#chatToggle').onclick = () => { const h = $('#chat').classList.toggle('hidden'); try { localStorage.setItem('gp.chat', h ? '0' : '1'); } catch {} };
  $('#undoAi').onclick = () => {
    const s = undoStack.pop(); if (!s) return;
    restore(s);
    addMsg('sys', 'Vraćeno stanje prije zadnje promjene.'); touch(); renderAll();
  };
  try { if (localStorage.getItem('gp.chat') === '0' || window.innerWidth < 1100) $('#chat').classList.add('hidden'); } catch {}
}
let dictOn = false, dictBase = '';
function setupDictation() {
  const btn = $('#micBtn'), ta = $('#chatInput');
  if (!cap.dict) { btn.hidden = true; return; }
  btn.hidden = false;
  const tgt = () => (dictEl && dictEl.isConnected ? dictEl : ta), tb = () => (dictEl && dictEl.isConnected && dictBtn ? dictBtn : btn);
  cap.dict.onPartial(({ text }) => { tgt().value = (dictBase + ' ' + text).trim(); });
  cap.dict.onFinal(({ text }) => { dictBase = (dictBase + ' ' + text).trim(); tgt().value = dictBase; tgt().dispatchEvent(new Event('dictfinal')); });
  cap.dict.onState(({ state }) => { dictOn = state === 'listening'; [btn, dictBtn].forEach((q) => q && q.classList.toggle('on', dictOn && q === tb())); tb().setAttribute('aria-label', dictOn ? 'Zaustavi govor' : 'Govori'); if (tb() !== btn) tb().textContent = dictOn ? 'Zaustavi' : 'Govori'; });
  btn.onclick = () => dictToggle(null, null);
}
// govor u bilo koje polje (asistent, brzi unos stavke, podaci za ugovor)
let dictEl = null, dictBtn = null;
function dictToggle(el, b) {
  if (!cap.dict) { toast('Glasovni unos ovdje nije dostupan. Možeš pisati.'); return; }
  if (dictOn) { cap.dict.stop().catch(() => {}); return; }
  dictEl = el; dictBtn = b; dictBase = (el || $('#chatInput')).value.trim();
  cap.dict.start().catch((e) => { if (e?.code === 'not_granted') toast('Mikrofon nije dopušten. Možeš pisati.'); });
}

/* ---------- projekti, uloge, prikazi ---------- */
function renderCounts() {
  const t = totals();
  const c = $('#aiCount'); c.hidden = !t.ai; c.textContent = t.ai;
  $('#projName').textContent = P.name;
}
function showView(v) {
  view = v; cancelDraw();
  $$('.tabs [data-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === v)));
  $$('.view').forEach((s) => s.classList.toggle('active', s.id === 'view-' + v));
  if (v === 'nacrt') renderNacrt(); if (v === '3d') render3D(); if (v === 'troskovnik') renderTroskovnik(); if (v === 'ugovor') renderUgovor();
}
function setRole(r) {
  role = r; try { localStorage.setItem('gp.role', r); } catch {}
  $('#roleP').setAttribute('aria-pressed', String(r === 'projektant')); $('#roleI').setAttribute('aria-pressed', String(r === 'izvodjac'));
  if (view === 'troskovnik') renderTroskovnik(); if (view === 'ugovor') renderUgovor();
}
function renderAll() { Object.keys(MODES).forEach((k) => document.body.classList.toggle('mode-' + k, P.mode === k && k !== 'gradnja')); document.body.classList.toggle('mode-trade', isTrade()); const ms = $('#modeSel'); if (ms) ms.value = P.mode || 'gradnja'; const tt = $('#tab-troskovnik'); if (tt && tt.firstChild) tt.firstChild.textContent = isTrade() ? 'Ponuda ' : 'Troškovnik '; renderCounts(); renderChat(); showView(view); }
function projMenu() {
  const m = $('#projMenu'), b = $('#projBtn').getBoundingClientRect();
  m.style.left = b.left + 'px'; m.style.top = (b.bottom + 4) + 'px';
  m.innerHTML = projectsIndex.map((p) => `<button data-p="${p.id}">${p.id === P.id ? '● ' : ''}${esc(p.name)}</button>`).join('') + `<hr><button id="pmNew">+ Novi projekt</button><button id="pmRen">Preimenuj projekt</button><button id="pmDemo">Otvori primjer s nacrtima</button>`;
  m.classList.add('open');
  $$('[data-p]', m).forEach((x) => x.onclick = () => { m.classList.remove('open'); if (x.dataset.p !== P.id) openProject(x.dataset.p); });
  $('#pmNew', m).onclick = () => { m.classList.remove('open'); nameModal('Novi projekt', '', async (n) => { await saveNow(); P = newProject(n, false); pdfDoc = null; pageInfo = {}; undoStack = []; touch(); await saveNow(); renderAll(); showView('nacrt'); }); };
  $('#pmRen', m).onclick = () => { m.classList.remove('open'); nameModal('Preimenuj projekt', P.name, (n) => { P.name = n; touch(); renderCounts(); }); };
  $('#pmDemo', m).onclick = async () => { m.classList.remove('open'); await saveNow(); P = newProject('Primjer: obiteljska kuća P+1', true); undoStack = []; touch(); await loadPdfForProject(); await saveNow(); renderAll(); };
}
function nameModal(title, val, ok) {
  openModal(`<h3>${esc(title)}</h3><label for="nmIn">Naziv</label><input id="nmIn" value="${esc(val)}"><div class="btns"><button class="btn" id="mNo">Odustani</button><button class="btn primary" id="mOk">Spremi</button></div>`, (m) => {
    $('#mNo', m).onclick = closeModal;
    const go = () => { const v = $('#nmIn', m).value.trim(); if (!v) return; closeModal(); ok(v); };
    $('#mOk', m).onclick = go; $('#nmIn', m).onkeydown = (e) => { if (e.key === 'Enter') go(); };
  });
}
async function switchDoc(id) {
  if (id === P.docId && pdfDoc) return;
  P.docId = id; linkDoc(P); cancelDraw(); await loadPdfForProject(); touch(false); renderAll();
}
function removeDoc(id) {
  const d = P.docs.find((x) => x.id === id); if (!d) return;
  const nm = P.meas.filter((m) => m.doc === id).length;
  confirmModal('Ukloniti dokument iz projekta?', `${d.name}${nm ? ` · briše se i ${nm} izmjera s tog dokumenta` : ''}. Stavke troškovnika i 3D model ostaju.`, 'Ukloni', async () => {
    const touched = new Set(P.meas.filter((m) => m.doc === id).map((m) => m.itemId));
    P.meas = P.meas.filter((m) => m.doc !== id); P.docs = P.docs.filter((x) => x.id !== id);
    P.items.forEach((it) => { if (touched.has(it.id)) recalcItem(it); });
    if (P.docId === id) { P.docId = P.docs[0]?.id || null; linkDoc(P); await loadPdfForProject(); }
    touch(); renderAll();
  });
}
// Novi projekt za novi objekt (isti koraci kao „Novi projekt” u popisu projekata).
async function startProject(name) { await saveNow(); P = newProject(name, false); pdfDoc = null; pageInfo = {}; undoStack = []; touch(); await saveNow(); renderAll(); }
const askNewOrSame = (name) => new Promise((res) => openModal(`<h3>Novi nacrt</h3><p>„${esc(name)}”: je li to novi objekt ili još jedan nacrt objekta „${esc(P.name)}”?</p><p class="note">Za novi objekt otvaram novi projekt i 3D model slažem samo iz tog nacrta.</p>
  <div class="btns"><button class="btn" id="mNo">Odustani</button><button class="btn" id="mSame">Isti objekt: dodaj ovom projektu</button><button class="btn primary" id="mNew">Novi objekt: novi projekt</button></div>`, (m) => {
  $('#mNo', m).onclick = () => { closeModal(); res(null); }; $('#mSame', m).onclick = () => { closeModal(); res('same'); }; $('#mNew', m).onclick = () => { closeModal(); res('new'); }; }));
// nakon novog nacrta bez modela: odmah čitanje nacrta u 3D model, ili jasna poruka zašto ga nema
function autoRead() {
  if (P.model || !pdfDoc) return;
  if (cap.sample && cap.imagesOk) aiBuildModel();
  else addMsg('sys', WEB ? 'Nacrt je učitan, ali AI čitanje nacrta na ovoj adresi nije uključeno, pa iz njega ne mogu složiti 3D model. 3D prikaz ostaje prazan dok ne uključiš AI ili ne zadaš vrstu objekta i dimenzije.' : 'Nacrt je učitan. AI čitanje nacrta ovdje nije dostupno, pa 3D model zadaj vrstom objekta i dimenzijama.');
}
async function onPdfFile(file) {
  if (!file) return;
  const buf = await file.arrayBuffer(), nice = file.name.replace(/\.pdf$/i, '').slice(0, 80) || 'Novi projekt';
  // Novi nacrt u pravilu znači novi objekt. Iz primjera se uvijek otvara novi projekt (primjer se ne miješa s tuđim nacrtima);
  // u vlastitom projektu koji već ima nacrt ili model korisnik bira.
  if (hasDemo()) await startProject(nice);
  else if (P.docs.length || P.model) { const ans = await askNewOrSame(file.name); if (ans === null) return; if (ans === 'new') await startProject(nice); }
  const d = { id: uid(), name: file.name, pageScale: {} };
  pdfBytes[d.id] = buf; sessionPdf[d.id] = buf; d.session = true;
  P.docs.push(d); P.docId = d.id; linkDoc(P);
  // nacrt se prikazuje odmah iz memorije; spremanje na poslužitelj ide u pozadini
  pdfDoc = await pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise; pageInfo = {};
  await analyzeAllPages();
  curPage = 1; zoom = 0; touch(); showView('nacrt');
  if (cap.assets) {
    const proj = P;
    (async () => {
      try {
        setSave('Spremam nacrt…');
        const st = await cap.assets.upload(new Blob([buf], { type: 'application/pdf' }), (p) => { if (P === proj) setSave(`Spremam nacrt… ${Math.round(p * 100)} %`); });
        delete d.session; d.url = st.url; d.assetId = st.id; if (st.parts) { d.parts = st.parts; d.size = st.size; }
        if (P === proj) { linkDoc(P); touch(); }
      } catch (e) { console.warn(e); if (P === proj) toast('Nacrt je otvoren, ali nije spremljen: sljedeći put ga učitaj ponovno.', 5000); }
    })();
  } else toast('Nacrt je otvoren, ali nije spremljen: sljedeći put ga učitaj ponovno.', 4000);
  addMsg('assistant', `Učitan je nacrt „${file.name}” (${pdfDoc.numPages} str.). ${Object.keys(P.pageScale).length ? 'Mjerilo sam pročitao iz zaglavlja.' : 'Mjerilo nisam našao: postavi ga alatom Mjerilo.'} Klikni „Predloži količine s nacrta” i predložit ću stavke za odabranu stranicu.${P.model ? '' : ' Za 3D prikaz otvori karticu 3D prikaz i pokreni „AI: složi 3D model iz nacrta”.'}`);
  autoRead();
}
async function onJsonFile(file) {
  if (!file) return;
  try {
    const p = JSON.parse(await file.text());
    if (!p.items || !p.meta) throw new Error('format');
    await saveNow(); P = p; P.id = uid(); P.name = (p.name || 'Uvezeni projekt') + ' (uvoz)'; migrate(P); undoStack = []; touch(); await loadPdfForProject(); await saveNow(); renderAll(); toast('Projekt uvezen.');
  } catch { toast('Datoteka nije projekt ovog programa.'); }
}

/* ---------- pokretanje ---------- */
// ---------- web inačica (v0.21): program na vlastitoj adresi, iza prijave ----------
// Kad program ne radi unutar claude.ai, a poslužitelj poznaje prijavljenog korisnika (/api/me), podaci se spremaju
// po korisniku na poslužitelj. Sučelje je isto kao cap.db/cap.assets/cap.dl/cap.dict pa ostatak programa ne zna razliku.
let WEB = null;
const APP_V = '0.39'; // ista vrijednost kao APP_V u server/worker.js
// Otvorena kartica ne smije ostati na staroj inačici: kad poslužitelj javi noviju, program spremi rad i sam se osvježi.
// Isto tako, ako je AI u međuvremenu uključen na poslužitelju, uključuje se i ovdje bez ponovne prijave.
let webChecking = false;
async function webCheck() {
  if (!WEB || webChecking || aiModelBusy || busy) return; webChecking = true; // ne prekidaj AI čitanje ni razgovor
  try {
    const r = await fetch('/api/me', { headers: { accept: 'application/json', 'x-app-v': APP_V } }); if (!r.ok) return;
    const me = await r.json();
    if (me.v && me.v !== APP_V) { toast('Stigla je nova inačica programa. Spremam rad i osvježavam…', 4000); try { await saveNow(); } catch {} setTimeout(() => location.reload(), 900); return; }
    if (me.ai && !WEB.ai) { toast('AI je uključen. Osvježavam…'); try { await saveNow(); } catch {} setTimeout(() => location.reload(), 900); }
  } catch {} finally { webChecking = false; }
}
async function webCaps() {
  let me = null;
  try { const r = await fetch('/api/me', { headers: { accept: 'application/json', 'x-app-v': APP_V } }); if (r.ok && (r.headers.get('content-type') || '').includes('json')) me = await r.json(); } catch {}
  if (!me || !me.id) return;
  WEB = me;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) webCheck(); }); setInterval(webCheck, 120000);
  DEMO_PDF_URL = '/demo/nacrti.pdf'; if (P) { (P.docs || []).forEach((d) => { if (d.demo) d.url = DEMO_PDF_URL; }); if (P.pdf && P.pdf.demo) P.pdf.url = DEMO_PDF_URL; }
  const call = async (path, opt) => { const r = await fetch(path, opt); if (r.status === 401) { location.href = '/login'; throw new Error('Prijava je istekla.'); } if (!r.ok) { let o = {}; try { o = await r.json(); } catch {} throw new Error(o.error || 'Spremanje nije uspjelo.'); } return r.json(); };
  cap.uid = me.id;
  cap.db = { collection: () => ({
    doc: (id) => ({
      get: async () => { const o = await call('/api/docs/' + encodeURIComponent(id)); return { exists: !!o.exists, data: () => o.data }; },
      set: (obj) => call('/api/docs/' + encodeURIComponent(id), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(obj) }),
      delete: () => call('/api/docs/' + encodeURIComponent(id), { method: 'DELETE' }),
    }),
    get: async () => { const o = await call('/api/docs'); return { docs: o.docs.map((d) => ({ id: d.id, data: () => ({ name: d.name, updatedAt: d.updatedAt }) })) }; },
  }) };
  cap.assets = { upload: (blob, onProg) => webFilePut(blob, onProg) };
  cap.dl = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); } };
  // govor: prepoznavanje u pregledniku (Chrome, Edge); gdje ga nema, gumb „Govori” javlja da nije dostupno
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SR) {
    const cb = {}; let rec = null;
    cap.dict = { onPartial: (f) => { cb.p = f; }, onFinal: (f) => { cb.f = f; }, onState: (f) => { cb.s = f; },
      start: () => new Promise((res, rej) => { rec = new SR(); rec.lang = LOCALE; rec.interimResults = true; rec.continuous = true;
        rec.onstart = () => { cb.s && cb.s({ state: 'listening' }); res(); };
        rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) { const t = e.results[i][0].transcript.trim(); if (e.results[i].isFinal) cb.f && cb.f({ text: t }); else cb.p && cb.p({ text: t }); } };
        rec.onerror = (e) => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') rej(Object.assign(new Error('mikrofon'), { code: 'not_granted' })); };
        rec.onend = () => { cb.s && cb.s({ state: 'idle' }); };
        try { rec.start(); } catch (x) { rej(x); } }),
      stop: async () => { try { rec && rec.stop(); } catch {} } };
  }
  // AI: zahtjev ide na /api/ai (ključ je samo na poslužitelju). Isto sučelje kao cap.sample u Claudeu:
  // tekst ili poruke, slike (Blob), alati koje program izvršava sam, pa se rezultat vraća modelu dok ne završi.
  if (me.ai) {
    const b64 = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.onerror = rej; fr.readAsDataURL(blob); });
    cap.sample = async (input, o = {}) => {
      const messages = (typeof input === 'string' ? [{ role: 'user', content: input }] : input).map((m) => ({ role: m.role, content: m.content }));
      if (o.images && o.images.length) { const last = messages[messages.length - 1], imgs = []; for (const b of o.images) imgs.push({ type: 'image', source: { type: 'base64', media_type: b.type || 'image/jpeg', data: await b64(b) } }); last.content = [...imgs, { type: 'text', text: last.content }]; }
      const tools = (o.tools || []).map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema || { type: 'object', properties: {} } }));
      if (tools.length) tools[tools.length - 1].cache_control = { type: 'ephemeral' }; // alati i stalni dio uputa se ponavljaju: predmemorija AI servisa
      const system = o.system ? [{ type: 'text', text: o.system.stat, cache_control: { type: 'ephemeral' } }, { type: 'text', text: o.system.dyn }] : null;
      let model = o.modelTier === 'fast' && me.aiModelFast ? me.aiModelFast : me.aiModel;
      let text = '', cont = 0, glue = false, last = '';
      for (let step = 0; step < 14; step++) {
        // „model” mora biti prvi ključ: poslužitelj provjerava samo početak tijela
        const r = await fetch('/api/ai', { method: 'POST', headers: { 'content-type': 'application/json', 'x-app-v': APP_V }, signal: o.signal, body: JSON.stringify({ model, max_tokens: 16000, ...(system ? { system } : {}), messages, ...(tools.length ? { tools } : {}) }) });
        if (r.status === 401) { location.href = '/login'; throw new Error('Prijava je istekla.'); }
        if (!r.ok && model !== me.aiModel && r.status !== 402) { model = me.aiModel; step--; continue; } // brzi model nedostupan: isti upit glavnim modelom
        if (!r.ok) { let e = {}; try { e = await r.json(); } catch {} throw Object.assign(new Error(e.error || 'AI trenutno nije dostupan.'), { code: r.status === 429 ? 'rate_limited' : r.status === 402 || r.status === 503 ? 'not_granted' : 'error', text }); }
        const res = await r.json(), parts = res.content || [], t = parts.filter((c) => c.type === 'text').map((c) => c.text).join('');
        if (t) { text += (text && !glue ? '\n' : '') + t; last = t; if (o.onText) o.onText({ text }); }
        glue = false;
        const uses = parts.filter((c) => c.type === 'tool_use');
        // Odgovor prekinut na granici duljine: AI ga nastavlja od mjesta prekida (najviše 3 puta), pa se dijelovi spajaju.
        // Tek ako ni to nije dovoljno (ili pozivatelj ne želi nastavak), javlja se jasna greška umjesto pola odgovora.
        if (res.stop_reason === 'max_tokens' && !uses.length) {
          if (o.noCont || cont >= 3 || !t) throw Object.assign(new Error('Odgovor AI-ja je predug i odrezan je.'), { code: 'too_long', text });
          cont++; glue = true;
          messages.push({ role: 'assistant', content: t }, { role: 'user', content: 'Tvoj je odgovor prekinut na granici duljine. Nastavi TOČNO od znaka na kojem je stao: prvi znak tvog odgovora mora biti sljedeći znak prekinutog teksta. Ne ponavljaj ništa što je već napisano i ne dodaji uvod, objašnjenje ni oznake koda.' });
          continue;
        }
        if (res.stop_reason !== 'tool_use' || !uses.length) break;
        messages.push({ role: 'assistant', content: parts });
        const out = [];
        for (const u of uses) { const tool = (o.tools || []).find((x) => x.name === u.name); let v, bad = false; try { if (!tool) throw new Error('Nepoznat alat'); v = await tool.execute(u.input || {}); } catch (e) { v = String(e && e.message ? e.message : e); bad = true; } out.push({ type: 'tool_result', tool_use_id: u.id, content: typeof v === 'string' ? v : JSON.stringify(v === undefined ? 'ok' : v), ...(bad ? { is_error: true } : {}) }); }
        messages.push({ role: 'user', content: out });
      }
      return { text, cont, last };
    };
    cap.imagesOk = true; cap.maxImages = 4; $('#aiState').textContent = '';
  } else $('#aiState').textContent = 'uskoro';
  // korisnik i odjava u zaglavlju
  const who = document.createElement('div'); who.className = 'webuser';
  who.innerHTML = `<span title="${esc(me.username)}">${esc(me.name || me.username)}</span>${me.role === 'admin' ? '<button class="btn small" id="webAdmin" type="button">Korisnici</button>' : ''}<button class="btn small" id="webOut" type="button">Odjava</button>`;
  $('#chatToggle').before(who);
  $('#webOut').onclick = async () => { try { await saveNow(); } catch {} await fetch('/api/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); location.href = '/login'; };
  const wa = $('#webAdmin'); if (wa) wa.onclick = () => { location.href = '/admin'; };
  const ms = $('#modeSel'); if (ms) ms.innerHTML = allowedModes().map((k) => `<option value="${k}">${esc(MODES[k].n)}</option>`).join('');
  if (P && !allowedModes().includes(P.mode)) { P.mode = lastMode(); renderAll(); }
  setupDictation();
}
async function initCaps() {
  if (!window.claude?.use) return webCaps();
  const [db, user, sample, dict, dl, assets] = await Promise.all(['db', 'user', 'sample', 'dictation', 'downloads', 'assets'].map((n) => window.claude.use(n).catch(() => null)));
  Object.assign(cap, { db, user, sample, dict, dl, assets });
  if (user) { try { cap.uid = await user.id(); } catch {} }
  if (!cap.uid) cap.db = null;
  if (sample) { try { const lim = await sample.limits(); cap.imagesOk = !!lim?.images; cap.maxImages = Math.max(1, Math.min(4, +(lim?.maxImages ?? lim?.images?.max ?? lim?.images?.maxPerCall ?? 4) || 4)); } catch {} } else $('#aiState').textContent = 'nije dostupan';
  setupDictation();
}
async function boot() {
  watchDom(); // u drugom jeziku prevodi sve što se pojavi na ekranu (na hrvatskom ne radi ništa)
  const lsel = $('#langSel'); if (lsel) { lsel.value = LANG; lsel.onchange = () => { flushSave(); setLang(lsel.value); }; }
  const usel = $('#unitSel'); if (usel) { usel.hidden = LANG === 'hr'; usel.value = US ? 'us' : 'si'; usel.onchange = () => { flushSave(); setUnits(usel.value); }; } // američke jedinice nude se uz jezik koji nije hrvatski
  $$('.tabs [data-view]').forEach((b) => b.onclick = () => showView(b.dataset.view));
  $('#roleP').onclick = () => setRole('projektant'); $('#roleI').onclick = () => setRole('izvodjac');
  $('#modeSel').innerHTML = allowedModes().map((k) => `<option value="${k}">${esc(MODES[k].n)}</option>`).join('');
  $('#modeSel').onchange = (e) => { if (P) setMode(e.target.value); };
  $('#projBtn').onclick = (e) => { e.stopPropagation(); $('#projMenu').classList.contains('open') ? $('#projMenu').classList.remove('open') : projMenu(); };
  document.addEventListener('click', (e) => { if (!$('#projMenu').contains(e.target)) $('#projMenu').classList.remove('open'); });
  $('#modalBg').addEventListener('click', (e) => { if (e.target.id === 'modalBg') closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modalBg').classList.contains('open')) closeModal(); });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k' && P) { e.preventDefault(); searchModal(); } });
  $('#pdfFile').onchange = (e) => { onPdfFile(e.target.files[0]); e.target.value = ''; };
  $('#jsonFile').onchange = (e) => { onJsonFile(e.target.files[0]); e.target.value = ''; };
  let lastDpr = window.devicePixelRatio;
  window.addEventListener('resize', () => { if (window.devicePixelRatio !== lastDpr) { lastDpr = window.devicePixelRatio; thumbsKey = ''; if (view === 'nacrt') renderNacrt(); V?.syncDpr(); } });
  setupStage(); setupChat(); setRole(role); setTool('pan');
  // prvi prikaz: primjer odmah, dok se ne učita spremljeno
  setSave('Učitavam…');
  renderAll();
  loadPdfForProject().then(() => { if (view === 'nacrt') renderNacrt(); });
  const timeout = new Promise((r) => setTimeout(r, 10000));
  await Promise.race([initCaps(), timeout]);
  try {
    await loadProjectsList();
    let last = null; try { last = localStorage.getItem('gp.last'); } catch {}
    const pick = projectsIndex.find((p) => p.id === last) || projectsIndex[0];
    if (pick) await openProject(pick.id);
    else { await saveNow(); }
  } catch (e) { console.warn(e); setSave(cap.db ? 'Spremanje u oblak nije dostupno' : 'Nije spremljeno'); }
}
// Testni način: projekti navedeni u dokumentu `aitest` čitaju se jedan po jedan, a rezultat ide u dnevnik `ailog_<projekt>`.
// Služi provjeri AI čitanja na više stvarnih nacrta nakon svake izmjene programa.
async function runAiTests() {
  if (!cap.db || !cap.uid || !cap.sample) return;
  const ref = cap.db.collection('data/users/' + cap.uid).doc('aitest'); let t;
  try { const s = await ref.get(); if (!s.exists) return; t = JSON.parse(JSON.stringify(s.data())); } catch { return; } // kopija: podaci iz baze mogu biti nepromjenjivi
  if (!Array.isArray(t.queue) || !t.queue.length) return;
  const back = P.id;
  while (t.queue.length) {
    const id = t.queue[0]; let ok = false;
    try { await saveNow(); await openProject(id); if (P.id === id && pdfDoc) { await aiBuildModel(); await saveNow(); ok = true; } } catch (e) { console.warn(e); }
    t.queue = t.queue.slice(1); t.done = [...(t.done || []), { id, ok, t: Date.now() }]; try { await ref.set(t); } catch (e) { console.warn(e); }
  }
  if (back && back !== P.id) await openProject(back);
}
boot().then(() => { cjenikLoad(); return runAiTests(); });

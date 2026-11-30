// Jezik sučelja. Hrvatski je izvorni jezik koda; svaki drugi jezik je rječnik (lang/<jezik>.js) kojem je ključ hrvatski tekst.
// - t(tekst): prijevod gotovog teksta. Brojevi u tekstu su zamjenska mjesta („Dubina 2 m” nalazi ključ „Dubina # m”).
// - T`…${x}…`: prijevod teksta s umetnutim vrijednostima (ključ ima „{}” na mjestu vrijednosti); za podatke koji se spremaju
//   (opisi stavki, ugovor, izvoz, natpisi u 3D-u), jer se oni ne mogu prevesti naknadno na ekranu.
// - watchDom(): prevodi sve što se pojavi na ekranu (tekst i natpise polja), pa sučelje ne treba t() na svakom mjestu.
// Bez rječnika (hrvatski) sve funkcije vraćaju izvorni tekst i ništa ne promatraju.
export const LANGS = { hr: 'Hrvatski', en: 'English' };
export const LOCALES = { hr: 'hr-HR', en: 'en-US' };
const G = globalThis;
const ls = (k) => { try { return G.localStorage ? G.localStorage.getItem(k) : null; } catch { return null; } };
const fromUrl = (() => { try { return new URLSearchParams(G.location ? G.location.search : '').get('lang'); } catch { return null; } })();
const fromEnv = (() => { try { return G.process && G.process.env ? G.process.env.BIS_LANG : null; } catch { return null; } })();
export const LANG = LANGS[fromUrl] ? fromUrl : LANGS[fromEnv] ? fromEnv : LANGS[ls('gp.lang')] ? ls('gp.lang') : 'hr';
if (LANGS[fromUrl]) { try { G.localStorage.setItem('gp.lang', fromUrl); } catch { /* bez spremanja */ } }
export const LOCALE = LOCALES[LANG];
export function setLang(l) { if (!LANGS[l] || l === LANG) return; try { G.localStorage.setItem('gp.lang', l); } catch { /* bez spremanja */ } const u = new URL(G.location.href); u.searchParams.delete('lang'); G.location.replace(u.href); }

const NUM = /\d+(?:[.,]\d+)*/g;
const PREF = /^((?:[ⓘ●+↶✓✔⚠★•→←▸▾✕×⛏⚙✎~−€]\s+)+)(.+)$/u; // znakovi ispred teksta (i znakovi zapisa radnji asistenta)
const norm = (s) => s.replace(/\s+/g, ' ').trim();
// broj zapisan na hrvatski način u izvornom tekstu („0,30”, „1.234,56”) u jeziku s decimalnom točkom
const numOut = (x) => (LANG === 'hr' ? x : /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(x) ? x.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : /^\d+,\d{1,2}$/.test(x) ? x.replace(',', '.') : x);
let D = null, DN = null, PAT = [];
export const miss = new Set(); // tekstovi bez prijevoda (za provjeru pokrivenosti)

if (LANG !== 'hr') {
  const m = await import(`./lang/${LANG}.js`);
  D = Object.create(null); DN = Object.create(null); PAT = m.P || [];
  for (const [k0, v0] of Object.entries(m.D)) {
    const k = norm(k0), v = v0.replace(NUM, numOut); D[k] = v; // brojevi u prijevodu uvijek s decimalnom točkom
    // ključ s brojevima vrijedi i za druge brojeve, ako su brojevi u prijevodu isti i istim redom
    const a = k.match(NUM), b = v.match(NUM);
    if (a && b && a.map(numOut).join('|') === b.join('|')) { const kn = k.replace(NUM, '#'); if (!(kn in DN)) DN[kn] = v.replace(NUM, '#'); }
    else if (k.includes('#')) DN[k] = v;
  }
}

const outs = new Set(); // već prevedeni tekstovi (da se ne bilježe kao neprevedeni kad ponovno prođu kroz t())
const keep = (r) => { if (outs.size > 20000) outs.clear(); outs.add(norm(r)); };
export function t(s) {
  if (!D || typeof s !== 'string') return s;
  const k = norm(s); if (!k) return s;
  let r = D[k];
  if (r === undefined) {
    const nums = [], kn = k.replace(NUM, (x) => { nums.push(x); return '#'; });
    const rn = nums.length ? DN[kn] : undefined;
    if (rn !== undefined) { let i = 0; r = rn.replace(/#(\d)?/g, (_, n) => numOut(nums[n ? n - 1 : i++] ?? '')); }
  }
  if (r === undefined) { const m = k.match(PREF); if (m && m[2]) { const x = t(m[2]); if (x !== m[2]) r = m[1] + x; else return s; } }
  // uzorci s umetnutim riječima: [regularni izraz, 'prijevod s $1, $2'] (umetnuti dijelovi se također prevode)
  if (r === undefined) for (const [re, rep] of PAT) { const m = k.match(re); if (m) { r = typeof rep === 'function' ? rep(m, t) : rep.replace(/\$(\d)/g, (_, n) => t(m[+n] ?? '')); break; } }
  if (r === undefined && s.includes('\n')) { const rows = s.split('\n'), tr = rows.map((x) => t(x)); if (tr.some((x, i) => x !== rows[i])) return tr.join('\n'); return s; }
  if (r === undefined) { if (/\p{L}{2}/u.test(k) && !outs.has(k)) miss.add(k); return s; }
  keep(r);
  return s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0];
}
export function T(strs, ...vals) {
  const v = vals.map((x) => (typeof x === 'string' ? t(x) : x));
  const plain = () => strs.reduce((a, s, i) => a + s + (i < v.length ? v[i] ?? '' : ''), '');
  if (!D) return plain();
  const key = norm(strs.join('{}')), r = D[key];
  if (r === undefined) { miss.add(key); return plain(); }
  let i = 0; const out = r.replace(/\{(\d)?\}/g, (_, n) => String(v[n ? n - 1 : i++] ?? '')); keep(out); return out;
}

// Obrnuti prijevod (s jezika lang natrag na hrvatski) za podatke koje je program sam upisao u projekt na tom jeziku.
// Vraća funkciju; tekst kojeg nema u rječniku vraća nepromijenjen.
export async function reverseOf(lang) {
  if (!LANGS[lang] || lang === 'hr') return (x) => x;
  const m = await import(`./lang/${lang}.js`), R = Object.create(null), RN = Object.create(null);
  const numHr = (x) => (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(x) ? x.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.')) : /^\d+\.\d+$/.test(x) ? x.replace('.', ',') : x);
  const en = (x) => (/^\d+,\d{1,2}$/.test(x) ? x.replace(',', '.') : x);
  for (const [k0, v0] of Object.entries(m.D)) {
    const k = norm(k0), v = norm(v0.replace(NUM, en)); if (!(v in R)) R[v] = k;
    const a = k.match(NUM), b = v.match(NUM);
    if (a && b && a.map(en).join('|') === b.join('|')) { const vn = v.replace(NUM, '#'); if (!(vn in RN)) RN[vn] = k.replace(NUM, '#'); }
  }
  return (s) => {
    if (typeof s !== 'string') return s; const k = norm(s); if (!k) return s;
    if (R[k] !== undefined) return R[k];
    const nums = [], kn = k.replace(NUM, (x) => { nums.push(x); return '#'; });
    if (nums.length && RN[kn] !== undefined) { let i = 0; return RN[kn].replace(/#/g, () => numHr(nums[i++] ?? '')); }
    return s;
  };
}

// HTML koji se sprema ili izvozi (ugovor, ponuda za Word): prevodi se tekst između oznaka, oznake ostaju.
export function trHtml(html) {
  if (!D || !G.document || !html) return html;
  const full = /^\s*(<!DOCTYPE|<html)/i.test(html);
  let root, back;
  if (full) { const d = new G.DOMParser().parseFromString(html, 'text/html'); root = d.body; back = () => '<!DOCTYPE html>' + d.documentElement.outerHTML; const ti = d.querySelector('title'); if (ti) ti.textContent = t(ti.textContent); }
  else { const tpl = G.document.createElement('template'); tpl.innerHTML = html; root = tpl.content; back = () => tpl.innerHTML; }
  const w = G.document.createTreeWalker(root, 4);
  for (let n = w.nextNode(); n; n = w.nextNode()) { const v = n.nodeValue; if (v && /\p{L}/u.test(v)) { const r = uText(t(v)); if (r !== v) n.nodeValue = r; } }
  return back();
}

/* ---------- jedinice ---------- */
// Podaci u projektu su uvijek metrički. Američke jedinice (stope i inči, kvadratne stope, kubični jardi) su samo prikaz i upis:
// biraju se uz jezik koji nije hrvatski (izbornik gore, gp.units = 'us'). Sve pretvorbe idu kroz ove funkcije.
const fromEnvU = (() => { try { return G.process && G.process.env ? G.process.env.BIS_UNITS : null; } catch { return null; } })();
export const US = LANG !== 'hr' && (fromEnvU || ls('gp.units')) === 'us';
export function setUnits(u) { try { G.localStorage.setItem('gp.units', u === 'us' ? 'us' : 'si'); } catch { /* bez spremanja */ } G.location.reload(); }
const FT = 0.3048, IN = 0.0254;
const UF = { m: 1 / FT, 'm²': 1 / (FT * FT), 'm³': 1 / (0.9144 ** 3), cm: 1 / 2.54 };   // metrička jedinica → množitelj
const UL = { m: 'ft', 'm²': 'sq ft', 'm³': 'cu yd', cm: 'in' };                          // metrička jedinica → natpis
const ULB = { ft: 'm', lf: 'm', feet: 'm', 'sq ft': 'm²', sf: 'm²', sqft: 'm²', 'ft²': 'm²', 'cu yd': 'm³', cy: 'm³', 'yd³': 'm³', cuyd: 'm³', in: 'cm' };
const nfu = (d) => new Intl.NumberFormat(LOCALE, { maximumFractionDigits: d });
const numIn = (x) => parseFloat(String(x).replace(/,(?=\d{3})/g, '').replace(',', '.'));
export const uFac = (u) => (US && UF[u]) || 1;                 // 1 metrička jedinica = uFac prikazanih
export const uUnit = (u) => (US && UL[u]) || u;                // natpis jedinice za prikaz
export const uUnitRd = (s) => (US && ULB[String(s).trim().toLowerCase()]) || s;  // upisani natpis → metrička jedinica
// duljina u stopama i inčima, na cijeli inč: 1,73 m → 5' 8"
export function ftin(m) { const neg = m < 0, t = Math.round(Math.abs(m) / IN), f = Math.floor(t / 12), i = t % 12; return (neg ? '−' : '') + (f ? f + "'" + (i ? ' ' + i + '"' : '') : i + '"'); }
// upisana duljina → metri. Na američkim jedinicama broj bez oznake su stope: 5' 8", 5 ft 8 in, 68", 68 in, 5.5; oznaka m ili cm uvijek vrijedi.
export function rdLen(str) {
  const s = String(str ?? '').trim().toLowerCase().replace(/[“”″]/g, '"').replace(/[‘’′]/g, "'"); if (!s) return null;
  let m;
  if ((m = s.match(/^(-?[\d.,]+)\s*(m|cm|mm)$/))) { const v = numIn(m[1]); return isFinite(v) ? v * (m[2] === 'm' ? 1 : m[2] === 'cm' ? 0.01 : 0.001) : null; }
  if (!US) { const v = numIn(s); return /^-?[\d.,]+$/.test(s) && isFinite(v) ? v : null; }
  if ((m = s.match(/^([\d.,]+)\s*(?:'|ft|feet|foot)\s*(?:([\d.,]+)\s*(?:"|in|inch|inches)?)?$/))) return numIn(m[1]) * FT + (m[2] ? numIn(m[2]) * IN : 0);
  if ((m = s.match(/^([\d.,]+)\s*(?:"|in|inch|inches)$/))) return numIn(m[1]) * IN;
  if ((m = s.match(/^([\d.,]+)$/))) return numIn(m[1]) * FT;
  return null;
}
// Tekst s metričkim mjerama → američke jedinice (na metričkim jedinicama ne mijenja ništa). Radi nad gotovim tekstom, pa pokriva
// sve natpise, poruke i obrazloženja: „112.43 m³” → „147.1 cu yd”, „10 × 8 m” → „32' 10" × 26' 3"”, „d=30 cm” → „d=11.8 in”, „8.5 €/m³”.
const N = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)', NN = '(?:' + N.slice(1), SEP = '\\s*[×/–]\\s*';
const R_PRICE = new RegExp(N + '(\\s*€\\s*/\\s*)(m³|m²|m)(?![\\w²³])', 'g'), R_MULTI = new RegExp(N + '((?:' + SEP + NN + ')+)(\\s*)(cm|m)(?![\\w²³/])', 'g'),
  R_ONE = new RegExp(N + '(\\s*)(m³|m²|cm|m)(?![\\w²³/])', 'g'), R_PAR = /\((m³|m²|cm|m)\)/g, R_NUM = new RegExp(N, 'g');
const one = (v, u) => (u === 'm' ? ftin(v) : u === 'cm' ? nfu(1).format(v * UF.cm) + ' in' : u === 'm²' ? nfu(v * UF['m²'] >= 100 ? 0 : 1).format(v * UF['m²']) + ' sq ft' : nfu(v * UF['m³'] >= 100 ? 0 : 1).format(v * UF['m³']) + ' cu yd');
export function uText(s) {
  if (!US || typeof s !== 'string' || !/m|cm/.test(s)) return s;
  const k = s.trim(); if (UL[k]) return s.replace(k, UL[k]);
  return uWords(s)
    .replace(R_PRICE, (_, n, mid, u) => nfu(2).format(numIn(n) / UF[u]) + ' €/' + UL[u])
    .replace(R_MULTI, (all, n1, rest, sp, u) => (u === 'cm' ? (n1 + rest).replace(R_NUM, (x) => nfu(1).format(numIn(x) * UF.cm)) + ' in' : (n1 + rest).replace(R_NUM, (x) => ftin(numIn(x)))))
    .replace(R_ONE, (_, n, sp, u) => one(numIn(n), u))
    .replace(R_PAR, (_, u) => '(' + UL[u] + ')');
}
// primjeri u natpisima polja („180 cubic meters at 9 euros”): jedinica u primjeru prati odabir
function uWords(s) { return s.replace(/\bcubic meters\b/g, 'cubic yards').replace(/\bsquare meters\b/g, 'square feet');
}

/* ---------- prevođenje onoga što je na ekranu ---------- */
const ATTR = ['placeholder', 'title', 'aria-label', 'data-tip', 'alt'];
const done = new WeakMap(); // tekstni čvor → zadnja upisana vrijednost (da se prijevod ne prevodi ponovno)
const skip = (el) => !el || !!(el.closest && el.closest('script, style, textarea, [translate="no"], [contenteditable="true"]'));
function trText(n) {
  const v = n.nodeValue; if (!v || done.get(n) === v || !/\p{L}/u.test(v) || skip(n.parentElement)) return;
  let r = t(v); if (US && !(n.parentElement.closest && n.parentElement.closest('.msg.user, [data-nounit]'))) r = uText(r);
  if (r !== v) n.nodeValue = r; done.set(n, n.nodeValue);
}
function trAttrs(el) {
  for (const a of ATTR) { const v = el.getAttribute(a); if (v && el['__i18n_' + a] !== v) { const r = uText(t(v)); if (r !== v) el.setAttribute(a, r); el['__i18n_' + a] = el.getAttribute(a); } }
  if (el.tagName === 'INPUT' && /^(button|submit)$/.test(el.type) && el.value) { const r = t(el.value); if (r !== el.value) el.value = r; }
}
function trTree(root) {
  if (root.nodeType === 3) return trText(root);
  if (root.nodeType !== 1 || skip(root)) return;
  trAttrs(root);
  const w = root.ownerDocument.createTreeWalker(root, 5); // elementi i tekst
  for (let n = w.nextNode(); n; n = w.nextNode()) { if (n.nodeType === 3) trText(n); else trAttrs(n); }
}
export function watchDom() {
  if (!G.document) return;
  G.document.documentElement.lang = LANG;
  if (!D && !US) return;
  if (G.document.title) G.document.title = t(G.document.title);
  trTree(G.document.body);
  new G.MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === 'childList') m.addedNodes.forEach(trTree);
      else if (m.type === 'characterData') trText(m.target);
      else if (m.type === 'attributes' && m.target.nodeType === 1 && !skip(m.target)) trAttrs(m.target);
    }
  }).observe(G.document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTR });
}

# Upute za rad na ovom repozitoriju

- Jezik korisnika i sučelja: hrvatski. Komentari u kodu na hrvatskom.
- Vlasnik: gradi firmu za AI implementaciju; program prodaje po EU-u, počinje od Hrvatske.
- Ciljni korisnici: projektant i izvođač. Princip: kompleksno iznutra, vrlo jednostavno za korisnika.
- Pravilo AI-a: AI predlaže (status `ai`), čovjek potvrđuje; sve mora biti ručno ispravljivo.
- `web/app.js` – aplikacija (bez frameworka); `web/viz3d.js` – 3D prikaz (three.js r160, MIT, preko import mape);
  `web/model.js` – čisti podaci bez three.js: model objekta, geometrija krova (`roofGeom`), katalog opcija izvedbe s
  okvirnim cijenama (`OPT`, `PRICE`), količine (`quantities`), stavke izvedbe (`buildItems`), informativna statika (`statika`).
  `web/lib/` – pdf.js 6.2.108 i three.js r160 s dodacima, ne mijenjati.
- 3D model projekta je `P.model` {fp tlocrt u m (x desno, z dolje), eave, ridge, ridgeX, ov, openings[{e,u,w,h,s,t}],
  balcony, canopy, chimneys, colors}; `demoModel()` je složen iz priloženih nacrta, `autoModel()` iz dimenzija.
- Model podataka (projekt): `items[]` {group, desc, unit, qty, price, priceSrc, phase, status, qtyMode, basis},
  `meas[]` {page, type length|area|count, pts u PDF točkama, value, factor, itemId}, `pageScale{page:{mPerPt}}`,
  `phases[]`, `meta{}` (podaci za ugovor), `contract{html, edited}`, `chat[]`.
- GDPR/Data Act: podaci po korisniku privatni; izvoz cijelog projekta u JSON mora uvijek raditi.
- Prije objave provjeriti: `node --check web/app.js`.
- 3D brzina (v0.4): sjene se osvježavaju samo na zahtjev (`invalidateShadows()`), mreže se spajaju po materijalu
  (`mergeMeshes`), boje se mijenjaju preko `setColors()` bez ponovne izgradnje. Dok se model miče crta se brza
  slika (okluzija u pola rezolucije; na sporim računalima i niža rezolucija), a 140 ms nakon mirovanja puna kvaliteta.
  Novi dijelovi scene moraju pozvati `invalidateShadows()` ili postaviti `needFull`.
- Nacrt se crta u točnim fizičkim pikselima (`pdfSizes`), izvan ekrana, pa se zamijeni; ne vraćati `Math.floor` skaliranje.
- Izvedba (v0.5): `P.build` {tlo, temelji, konstrukcija, krovOblik, pokrov, fasada, stolarija, staklo, klizna, seizmika};
  mijenja se samo preko `setBuild()` (poništavanje, boje, 3D, troškovnik). Stavke izvedbe imaju `slot` + `key` + `opt`;
  `applySlots()` ih zamjenjuje, a ručne/izmjerene količine i ručno upisane cijene (uz istu opciju) ostaju.
  `priceSrc: 'kat'` = okvirna kataloška cijena, čeka potvrdu kao AI prijedlog (`needsOk`). `P.buildLinked` = troškovnik prati izvedbu.
- Statika je uvijek informativna: nikad ne tvrditi da je konstrukcija dokazana; šuplja opeka (vodoravne šupljine) samo kao ispuna.
  Uz svaku novu opciju konstrukcije dodati provjere u `statika()` i napomenu o ovlaštenom inženjeru.
- Novi oblik krova: dodati granu u `roofGeom()` (plohe + H + wallTop); 3D i količine ga tada preuzimaju sami.
- Objekt (v0.6): `P.modelType` (id iz `MD.TYPES`) + `P.modelDims` {W, D, floors, storeyH, pitch, ov}; mijenja se samo preko
  `setObjekt(type, dims)`. Model iz nacrta se uvijek izvodi iz izvornog `demoModel()` preko `resizeModel()` (ne kumulativno);
  ostale vrste preko `autoModel()`. Granice su u `DIM_LIM`. Dimenzije u `TYPES` su polazne vrijednosti, ne propis.
- Dokumenti (v0.7): `P.docs[]` {id, name, url|session, demo, pageScale}, `P.docId`; `P.pdf` i `P.pageScale` uvijek pokazuju na
  aktivni dokument (`linkDoc`). Izmjere imaju `doc`; filtrirati s `inPage(m, page)`. Učitavanje PDF-a nikad ne briše podatke.
- 3D model se NIKAD ne izmišlja: `ensureModel()` vraća null ako model nije iz primjera, iz AI čitanja (`aiBuildModel` →
  `MD.modelFromAi`, izvor u `P.modelBase`, tip `ai`) ili zadan dimenzijama. Bez modela `show3dEmpty()`.
- AI čitanje nacrta: slike idu preko `cap.sample(..., { images })` (alati ne mogu vraćati slike); kote se šalju kao tekst s položajem.
- `cap.sample` prima najviše 4 slike po upitu (`cap.maxImages`): `aiBuildModel` zato ide u koracima (stranice → obris →
  visine i krov → otvori po dva pročelja), s međurezultatima u `aiMemo` da ponovni pokušaj nastavi gdje je stao.
- Više dijelova (v0.9): `P.modelSpec` {fp, roof, ridgeDir, ov, parts[{name, floors, heights[], inset{g,d,dl,l}}], facades[]} je
  izvor istine za AI model; `MD.modelFromAi(spec)` slaže `P.model` (podnožje) + `P.model.vols[]` (gornji dijelovi s `y0`,
  `levels`, vlastitim `openings`). Mjere se mijenjaju samo kroz `specWithDims` → `setObjekt`. Kod uvijek ide kroz
  `volsOf(m)`, `levelsOf(v)`, `floorsAll(m)`, `topOf(m)`; krov iz odabira nosi najgornji dio, niži imaju ravni krov (terasu).
  U 3D-u se gornji dio gradi u grupi `this.cur` podignutoj na `y0`. Stari AI modeli bez `modelSpec` idu preko `modelBase`.
- Usklađivanje (v0.10): pročelja u `modelSpec.facades[]` nose {side, sideAi, name, width, upper[{part,x0,x1}], openings[]};
  `MD.resolveSpec(spec)` bira strane pročelja i položaj gornjih dijelova (bodovi: AI očitanje, širina pročelja, otvori na zidovima;
  strane svijeta u nazivima samo kao blaga prednost, nikad kao uvjet) i postavlja `spec.res = 2`; izvorno očitana uvlaka ostaje
  u `parts[i].insetAi`. Zove se samo nakon AI čitanja i u migraciji 9, nikad nakon ručne izmjene.
  Ručno: `setObjekt(null, { parts, sides })`.
- Balkoni i oblik (v0.11): `modelSpec.parts[i]` može imati `shape` (poligon u udjelima 0–1 pravokutnika dijela) i
  `balconies[{side, x0, x1, d, floors[], rail: staklo|metal|zid}]` (x0/x1 u udjelima širine dijela na tlocrtu).
  `MD.katToPart(obris, balkoni)` pretvara očitani tlocrt kata; `modelFromAi` slaže `v.balconies[{e, u, w, d, ys[], rail}]`,
  3D ih crta u `balconyAt`. Atribut `data-bk` je zauzet za odluke izvedbe: redovi balkona koriste `data-bal`.
  `cleanPoly` pomiče poligon u ishodište: ne koristiti ga za obrise koji moraju zadržati položaj.
- Testovi (v0.12): prije objave pokrenuti i `node tests/model.test.mjs` (stvarna zgrada u `tests/fixtures/`, mjere ručno
  očitane s nacrta). Svaki novi stvarni projekt koji vlasnik odobri dodaje se kao novi fixture s očekivanim modelom.
  AI čitanje se uživo provjerava kroz dnevnik `ailog_<projekt>` u bazi, ne čitanjem cijelog projekta.
- Kota poda (v0.13): `modelSpec.z0` = visinska kota poda najdonje etaže modela; `modelFromAi` i `fitParts` od parapeta otvora
  (zadanih od ±0,00) oduzimaju `z0`. Popravak visine podnožja iz pročelja (`visinaPodnozja`) je u `aiBuildModel` prije slaganja.
- Usklađivanje (v0.14): `resolveSpec` postavlja `res = 3`; proturječje s položajem s tlocrta (`fitParts().contra`) nosi −2,5 boda po osi.
  `P.specManual = true` nakon ručne izmjene dijelova ili strana: migracije i usklađivanje takav model ne mijenjaju. Migracija 10.
- Testni skup (v0.15): vlasnik je 13. 11. dopustio da se kompleti nacrta iz njegove mape Downloads koriste za testiranje.
  Testni projekti imaju id `test…` i naziv „Test: …”; pokreću se upisom id-eva u `data/users/<uid>/aitest.queue` (`runAiTests`).
  Skenirani PDF (bez teksta): `aiBuildModel` u koraku 1 razvrstava stranice po izgledu i puni `pageInfo[n].title/text/ratio`.
- Rezultati testnog skupa 13. 11.: „Test: prizemnica” (skenirani PDF, 11 str.) – obris L 22,15 × 10,35 m točan prema kotama,
  1 etaža, četverostrešni krov, 17 otvora; složeni krov (niži nad garažom) i natkrivena terasa nisu modelirani.
  „Test: IM ZAT” (34 str.) – 57,05 × 25,3 m, 2 etaže, točno prema kotama; dokument nema pročelja pa nema otvora.
- BIM alati (v0.17): stanje u `bim {st, axis, t, xray}`; `applyBim()` nakon svake izgradnje modela zove `V.setClip()` (globalne
  ravnine rezanja u koordinatama modela; nebo je ShaderMaterial pa se ne reže) i `V.setXray()`. `V.pick` javlja i točku pogotka;
  `elemAt(pt)` nalazi balkon/otvor/zid iz podataka modela (mreže su spojene po materijalu, pa se element ne čita iz mreže).
  Kartica „Model”: `modelHtml()`/`bindModel()`. Vezanje kontrola kartice „Prikaz” samo kad je ona otvorena.
- Vrsta programa (v0.18): `P.mode` 'gradnja' | 'krov' (zadano zadnje odabrano, `gp.mode`), mijenja se samo preko `setMode()`.
  Sve što zbraja ili prikazuje stavke ide kroz `ITEMS()` (u vrsti krov samo `inMode`: faza krov ili skupine g06–g08);
  `P.items` ostaje cijeli. U vrsti krov izvedba puni krovne utore `applySlots(ROOF_SLOTS, true)`; troškovnik je
  `renderKrovPonuda()`, ugovor `krovContractHtml()` + `krovUgovorExtras()`. Govor u bilo koje polje: `dictToggle(el, btn)`.
  Stavke iz rečenice (`krovParse`) su ručni unos korisnika (status `rucno`), AI samo razdvaja tekst.
- Brzina troškovnika (v0.19): `renderTroskovnik` crta najviše `TR_LIM` redova po skupini kad projekt ima više od 300 stavki
  („Prikaži još”), događaji idu preko jednog slušača na `#trosWrap` (ne vezati slušače po redu), izmjena polja zove
  `trRow(it)` + `trSums()` umjesto cijelog crtanja. Visine tekstnih polja samo preko `autoGrowAll` (čitanje pa upis).
  Mjera: `/tmp/perf.py` (20 000 stavki: crtanje ispod 0,5 s, izmjena polja ispod 50 ms).
- Katalog i cjenik (v0.19): `web/katalog.js` (`KAT`, zapis 'opis|jedinica', bez cijena) učitava se tek u `katIndex()`;
  `searchModal(group)` (Ctrl+K). Cjenik korisnika `CJ` (ključ `cjKey(opis)`) u dokumentima baze `cjenik` + `cjenik_<i>`
  (po 800 redova) ili `gp.cjenik`; uči se u `cjenikLearn(it)` samo iz cijena koje je upisao korisnik, nikad iz kataloških.
- Krov (v0.19): `P.krov {marza, otpad}`; `kf()` množi cijene u `totals()`, ispisu ponude i ugovoru (marža se ne ispisuje);
  `krovMaterijal()` i `krovRubovi()` računaju popis materijala iz `roofGeom` (potrošnje su okvirne i tako označene).
- 3D (v0.19): `V.pick` javlja i najbliži ugao (`snap`); mjerenje `meas3` + `V.setMeasure(a, b)`; pogledi `P.views[{n, p, t}]`,
  `V.getCam()` / `V.setCam(p, t)`.
- Naziv (v0.20): BIS program (Bridgeline Intelligence Systems). Vrste programa su u registru `MODES`
  {n, groups, slots, phase?, g, izv, naslov, doc, file, tko, primjer, toast, ugovor, predmet, rok, cl5n, cl5, brze[]}:
  nova struka = novi zapis + CSS pravilo `body.mode-<id> details.ogrp:not(...)` za vidljive skupine izvedbe.
  `isTrade()` / `TM()` za sve što je zajedničko strukama; `isKrov()` samo za krov (materijal, ploha krova).
  `allowedModes()` vraća vrste koje korisnik smije otvoriti (u prototipu sve; u proizvodu prema licenci).
  Stolarija po pozicijama: `stolPoz()`, stavke nose `poz`, `P.krov.poz = true` i tada `applySlots` preskače utor `stolarija`.
  Dodatni blok ponude po struci: `tradeExtra(Q)` → {html, bind}. Postavke struke po projektu su u `P.krov`
  {marza, otpad, poz, rast, kam} (naziv polja je povijesni).
- Web inačica (v0.21): `server/worker.js` (Cloudflare Worker, D1 `env.DB`, statika `env.ASSETS` iz `web/`, neobavezno R2
  `env.FILES`), stranice prijave/administracije u `server/pages.js`, shema u `server/schema.sql`, konfiguracija `wrangler.jsonc`.
  Svaki zahtjev prolazi kroz Worker: bez valjane sesije nema ni programa ni podataka. Korisnik je valjan ako je `active = 1`
  i `valid_until` nije prošao (administrator nema rok). Lozinka: preglednik je rasteže (PBKDF2, 310 000 koraka, sol
  `bis-gp:<korisničko ime>`), poslužitelj sprema SHA-256(sol + ključ); zato se korisničko ime ne može mijenjati.
  U `web/app.js` `webCaps()` zamjenjuje `cap.db/assets/dl/dict` pozivima `/api/...`; `WEB` je prijavljeni korisnik,
  `allowedModes()` čita njegove vrste programa.
  Prije objave: `node tests/server.test.mjs` (uz `node tests/model.test.mjs`). Repozitorij je javan: u njega ne idu
  nacrti, lozinke ni ključevi.
- AI na webu (v0.22): `/api/ai` u `server/worker.js` prosljeđuje tijelo zahtjeva AI servisu bez raspakiravanja (ključ je tajna
  `ANTHROPIC_API_KEY` na Workeru, nikad u kodu ni u pregledniku); provjerava samo da tijelo počinje s `{"model":"<AI_MODEL>",`.
  Potrošnja po korisniku i mjesecu u tablici `ai_month`; limit `AI_MONTHLY_CAP_USD` ili `users.ai_cap` (mijenja se na `/admin`).
  U pregledniku `cap.sample` iz `webCaps()` ima isto sučelje kao u Claudeu i sam vrti petlju alata (`tools[].execute`).
  Cijene modela su u `AI_PRICES` (provjeriti kad se promijene). Lokalna provjera: `BIS_MOCK_AI=1 node tests/dev-server.mjs`.
  Brisanje korisnika (`DELETE /api/admin/users/:id`) uklanja i njegove sesije, projekte, nacrte i potrošnju.
- Novi nacrt i brzina (v0.23): učitani PDF u pravilu znači novi objekt. Iz primjera se uvijek otvara novi projekt (`startProject`),
  u vlastitom projektu s nacrtom ili modelom korisnik bira (`askNewOrSame`); nakon učitavanja bez modela odmah ide `autoRead()`
  (AI čitanje ili jasna poruka). `P.modelDoc` pamti iz kojeg je nacrta model; ako otvoreni nacrt nije taj, `show3dWarn()` to
  jasno piše (nikad ne prikazivati stari model kao da je novi nacrt). Nacrt se prikazuje odmah iz memorije (`pdfBytes`), a na
  poslužitelj ide u pozadini u dijelovima (`webFilePut`/`webFileGet`, `/api/files/:id/part/:n`, base64 tekst, usporedno).
  `analyzeAllPages` analizira prvu stranicu odmah, ostale u pozadini; tko treba sve stranice čeka `pagesReady`.
- AI na webu ide preko posrednika `bridgeline-agent-proxy` (servisna veza `AI_PROXY`, licenca iz `PROXY_DB`, klijent „BIS program”);
  vlastita tajna `ANTHROPIC_API_KEY` nije potrebna, a ako postoji ima prednost. Administrator nema korisnički mjesečni limit.
- Inačica i dijagnostika (v0.24–v0.25): `APP_V` je u `web/app.js` i `server/worker.js` (mijenjati oba); `webCheck()` sam osvježi karticu
  kad poslužitelj ima noviju inačicu ili kad AI postane dostupan (ne dok `aiModelBusy` ili `busy`). Tablica `diag (k, v, t)`:
  `me`, `ai_ok` (model, tokeni), `ai_greska`: uživo se provjerava kroz nju i `ailog_<projekt>`, ne kroz snimke zaslona.
- Odrezani odgovori (v0.26): AI servis traži najveću duljinu odgovora (`max_tokens`, 16 000). `cap.sample` na webu odrezan odgovor
  (`stop_reason: max_tokens`) sam nastavlja do 3 puta i vraća `{text, cont, last}`; `askJson(prompt, slike, tier, {noCont})`.
  Pročelja se čitaju po dva u upitu, usporedno (`pool`); odrezana skupina se dijeli na pojedina pročelja, a jedno pročelje koje ni
  s nastavcima ne stane spašava se s `jsonSalvage` (otvori do prekida) uz napomenu „nepotpun”. Model se NIKAD ne slaže šutke bez
  otvora: `failed`/`partial` idu u red „PROVJERI”. Provjera: `BIS_MOCK_AI=rez node tests/dev-server.mjs` (i `BIS_MOCK_REZ=uvijek`),
  popis upita na `/__mock`. Svaki novi dugi popis iz AI-ja (stavke, pozicije) mora imati isti put: podjela, nastavak, spašavanje.
- Stare kartice (v0.27): `/api/ai` traži zaglavlje `x-app-v`; bez njega vraća 401, što svaka inačica klijenta pretvara u ponovno
  učitavanje stranice (`/login` prijavljenog vraća u program). Razlog: kartica s inačicom 0.23 nije imala `webCheck()` pa je i
  nakon popravaka čitala nacrt starim kodom. Svaki novi poziv prema `/api/ai` mora slati `x-app-v`.
- Iskop (v0.28): `P.iskop` {d dubina m, rp radni prostor m, n pokos (vodoravno po 1 m dubine), sl debljina šljunka m, zat, dren};
  mijenja se samo preko `setIskop(patch | null)` (poništavanje, stavke utora `iskop`, 3D). Dubinu uvijek zadaje korisnik
  (upis, govor preko `dictfinal` + `parseDubina`, alat asistenta `iskop`): nikad je ne pretpostavljati. `MD.pitGeom(m, isk)` računa
  jamu (dno = tlocrt + rp, vrh = dno + d × n, prizmoidna formula, sraslo stanje) i prateće radove; `MD.buildItems(m, b, isk)` tada
  daje stavke iskop / odvoz / nasip / zatrpavanje / drenaza (zatrpavanje i drenaža bez kataloške cijene). Rastresitost je jedna:
  `rastK()` (upisana u ponudi ili iz vrste tla), u model ide kroz `iskopArg()`. 3D: `V.setPit(spec)` (jama u mjerilu, teren s otvorom,
  kota dubine; vidljivo samo u fazi 0, simbolični iskop `userData.sym` se tada skriva), `v3dBuild()` umjesto `V.build`, pogled
  `V.view('pit')`. Program računa količine, ne dokazuje stabilnost iskopa (pokos/razupiranje: projekt i zaštita na radu).
  Test: `node tests/iskop.test.mjs` (pokrenuti prije objave uz ostale).
- Spremanje (v0.28): `flushSave()` sprema odmah kad se kartica sakrije ili zatvori (izmjena tik prije osvježavanja se ne gubi).
- Boje i tamna tema (v0.29): novi stilovi smiju koristiti samo varijable teme (`--bg`, `--panel`, `--ink`, `--muted`, `--line`,
  `--accent`, `--on-accent` za tekst na plavoj). Nikad čvrsta svijetla pozadina uz naslijeđenu boju teksta (u tamnoj temi tekst
  postane nevidljiv). Prije objave novog dijela sučelja pregledati ga i u tamnoj temi (`color_scheme='dark'`, kontrast ≥ 3).
- Jezici (v0.30): jedan program, izbor jezika gore desno (`#langSel`, `gp.lang`, ili adresa `?lang=en`). Hrvatski je izvorni jezik
  koda; drugi jezik = rječnik `web/lang/<jezik>.js` (`D`: ključ je hrvatski tekst, brojevi su zamjenska mjesta; `P`: uzorci za
  rečenice s umetnutim riječima) + zapis u `LANGS`/`LOCALES` u `web/i18n.js`. NE pisati `t()` po sučelju: `watchDom()` prevodi sve
  što se pojavi na ekranu. Na izvoru se prevodi samo ono što se sprema ili izvozi: opisi stavki (`add()` u `buildItems`, `TX\`…\``
  za sastavljene opise), primjer projekta, `krovAdd`, ugovor i Word (`trHtml`), CSV, natpisi u 3D-u. Brojevi i datumi idu kroz
  `LOCALE`; `parseNum` i `parseDubina` razumiju oba zapisa. `P.lang` = jezik na kojem su upisani tekstovi programa u projektu;
  `relang()` ih pri otvaranju prebaci na jezik sučelja (natrag na hrvatski preko `reverseOf`), a tekst korisnika ne dira.
  Upute AI-ju ostaju na hrvatskom; asistent odgovara jezikom sučelja. Novi tekst sučelja: dodati prijevod u `web/lang/en.js`
  (popis neprevedenog: `python3 tools/i18n/extract.py web/app.js web/index.html web/model.js`). Test: `node tests/i18n.test.mjs`.
  Engleski znači jezik (i po izboru američke jedinice, v0.31): cijene su u eurima, ugovor po hrvatskom pravu, AI čita metričke nacrte.
- Jedinice (v0.31): podaci su UVIJEK metrički (model, `P.iskop`, `items[].qty/price/unit`, izvoz JSON); američke jedinice su samo
  prikaz i upis. Izbor `#unitSel` (skriven na hrvatskom), `gp.units` 'si' | 'us', zastavica `US` u `web/i18n.js` (uz hrvatski uvijek
  false; u testu `BIS_UNITS=us`). Prikaz teksta: `uText()` (m → ft-in, m² → sq ft, m³ → cu yd, cm → in, €/m³ → €/cu yd) radi u
  `watchDom`, `trHtml` i u `add()` opisa stavki; ne dira poruke korisnika (`.msg.user`) ni `[data-nounit]`. Polja: količina `uQty` /
  `uQtyRd`, jedinična cijena `uPrc` / `uPrcRd`, duljina `uLenIn` / `uLenRd` (`rdLen` čita 5' 8", 5 ft 8 in, 68 in; broj bez oznake =
  stope; „m”/„cm” uvijek metrički), jedinica `uUnit` / `uUnitRd`. `parseDubina` u američkim jedinicama čita stope i inče (i riječima).
  `P.units` = jedinice u kojima su upisani opisi stavki; `reunit()` ih pri otvaranju i promjeni izbora složi ponovo iz utora.
  Tekst bez slova (npr. „1:1,5”) `watchDom` preskače: takav se prevodi na izvoru s `tx()`. Novo polje s mjerom mora ići kroz te
  pomoćne funkcije, nikad vlastito množenje. Test: dio 3b u `tests/i18n.test.mjs`.
- Jezik iz AI-ja i zapisa (v0.32): zapis radnji asistenta (`aiLog`) se piše na hrvatskom i sprema preveden (`tx`, uzorci u `lang/en.js`;
  znakovi ⛏ ⚙ € ✎ ~ − su u `PREF`). Upute AI-ju završavaju s `AI_JEZIK` (nazivi, napomene i opisi na jeziku sučelja). Nazive koje je AI
  pročitao s nacrta (dijelovi, pročelja) `relangNames()` pri otvaranju projekta jednom prevede preko AI-ja; `P.aiLang` = jezik tih naziva.
  Pripremljene upute s gumba: `sendChat(uputa, { show })` – u razgovoru se vidi kratki tekst na jeziku sučelja, AI dobiva `ask`.
  Rečenice s brojevima u sučelju idu kroz `TX` (test 3c u `tests/i18n.test.mjs` provjerava da svaki `TX` ima prijevod).
  `<option>` uvijek s `value`: prevoditelj ekrana mijenja tekst opcije. Broj etaža za prikaz: `etz()` (na engleskom „3 storeys”).
- Mjere jame (v0.33): `pitGeom` vraća `X`, `Y` (opisani pravokutnik dna: tlocrt + radni prostor), `Z` (= dubina), `Xt`, `Yt` (vrh s
  pokosom) i `rect`. X i Y idu po nacrtu (X = vodoravno na nacrtu): kad je model iz nacrta u 3D-u zakrenut (`MD.specRot(spec)`,
  dvostrešni/jednostrešni krov sa sljemenom vodoravno), `iskopQ()` ih zamijeni i postavi `swap`. Ploča iskopa: tri pločice X/Y/Z;
  3D: kote X i Y na terenu uz stražnji i desni rub jame (kota dubine Z je na prednjem lijevom uglu), natpisi kratki (mjera dna).
- Vrste tla (v0.34): kategorija iz kataloga je `P.build.tlo` (`MD.OPT.tlo`: k12 laka zemlja I.–II., k3, k45, k67, rucno), bira se i u
  ploči iskopa (`tloHtml`/`bindTlo`, isto kao u Izvedbi). Vlastite vrste tla korisnika: `P.iskop.tla[{n, p €/m³, v m³ ili null}]`
  (`MD.normTla`, najviše 8, 4 decimale). `MD.tlaSplit(V, tla)`: upisane količine vrijede kako su upisane, vrste bez količine dijele
  ostatak jame, a ako sve imaju količinu i jama je veća, ostatak ide po kategoriji (stavka `iskop`). Svaka vlastita vrsta je stavka
  ključa `tlo1`, `tlo2`… sa `src: 'rucno'` (priceSrc 'rucno'): ploča je mjerodavna, `applySlots` joj ne zadržava staru cijenu ni
  količinu, a izmjena cijene ili količine u ponudi/troškovniku vraća se u ploču preko `tlaSync(it, f)`. Odvoz računa sve iskopano.
  Alat asistenta `iskop`: `tlo` (id kategorije) i `vrsteTla` (cijeli popis). Test: `tests/iskop.test.mjs`.
- Ručni iskop (v0.35): `P.iskop.obris` = ručno zadan obris DNA jame (uglovi u m, koordinate modela), `MD.normObris` (3–`OBRIS_MAX` 24
  uglova, bez dvostrukih točaka, ≥ 1 m², ne siječe sam sebe – inače null). S obrisom `pitGeom` ne dodaje radni prostor (polje je
  onemogućeno), pokos se dodaje na obris (`offsetPoly`), `manual: true`, `fits` = stane li tlocrt objekta u dno (upozorenje u ploči).
  X/Y/Z u ploči su polja: X i Y preko `iskopXY()` rastežu dno oko središta (iz tlocrta nastaje obris), Z je dubina; „Vrati iskop po
  tlocrtu” = `setIskop({ obris: null })`. Skica: `openSketch()` (tlocrt odozgo, mreža, privlačenje na uglove objekta i jame i na 5 cm,
  Shift = vodoravno/okomito po većem pomaku, duljina uz miš, broj + Enter = točna duljina, klik na prvu točku/Enter/dvoklik zatvara,
  Backspace/desni klik briše točku, Esc odustaje). Zakrenut model (swap) se u skici crta kako stoji na nacrtu: (u, v) = (z, −x).
  Alat asistenta `iskop`: `sirinaX`, `duljinaY`, `poTlocrtu`. Test: `tests/iskop.test.mjs`.
- AI asistent (v0.36): upute su `aiSystem()` = {stat: uloga, karta programa (ZGRADA ≠ JAMA ≠ IZVEDBA ≠ TROŠKOVNIK ≠ UGOVOR ≠ NACRT),
  koji alat za što s primjerima, način rada; dyn: `aiStanje()` = stvarno stanje projekta (zgrada i izvor, jama X/Y/Z/obujam/tlo,
  izvedba, troškovnik, grupe, faze, kartica)}. Na webu idu kao prave sistemske upute (`system`), stalni dio i alati s `cache_control`
  (predmemorija AI servisa); u prototipu kao uvodna poruka. Povijest razgovora: zadnjih 20 poruka. Alat `model_3d` ne mijenja tip ni
  dimenzije zgrade iz nacrta ili primjera (ni bilo koje zgrade u zemljanim radovima) bez `korisnikTraziZgradu: true` – razlog: 1. 12.
  je asistent jamu „25 × 15 m” napravio promjenom zgrade pročitane s nacrta. Ploča Objekt upozori kad zgrada iz nacrta više nije
  odabrana. Modeli: glavni `AI_MODEL` (razgovor, čitanje nacrta) i brzi `AI_MODEL_FAST` (wrangler.jsonc, Haiku) za kratke tekstne
  poslove (`fastTier()`: rečenica u stavke, podaci za ugovor, prijevod naziva); poslužitelj dopušta samo ta dva i naplaćuje po modelu,
  a preglednik pri grešci brzog modela ponovi upit glavnim. Novi alat ili novo stanje: dopuniti kartu u `aiSystem()` i `aiStanje()`.
- Vrste tla u ploči (v0.37): popis kategorija tla (`tloHtml`) stoji odmah ispod mjera jame X/Y/Z: klik bira kategoriju (`setBuild({tlo})`),
  cijena po m³ se upisuje po kategoriji za projekt (`P.iskop.cij {id: €/m³}`, `MD.normCij`, `MD.tloCijena(id, isk)`; stavka tada nosi
  `src: 'rucno'`, ↺ vraća okvirnu), „+” dodaje kategoriju kao dio jame (`P.iskop.tla`). Cijena stavke `iskop` upisana u ponudi vraća se
  u `cij` (`tloSync`). Kamen i stijena VI.–VII. = 3 × zemlja III. (25,5 €/m³). Alat `iskop`: `cijenaTla`.
- Konstrukcija objekata (v0.38): vrsta programa `konstr` (skupine g03, g04 i nova g15 Čelične konstrukcije; utori temelji, zid,
  ploce, celik, arm). Mjere nosive konstrukcije su `P.konstr` {zid, unut, ploca, serk, temB, temH, plD (m), kg (kg/m² etaže),
  akz cink|boja, arm {temelj, podna, zid, serklaz, ploca, skelet} kg/m³}; mijenjaju se samo preko `setKon(patch | null)`;
  polje koje nije zadano = prijedlog programa (`MD.konDims`: raspon ploče do 6 m, ploča L/30 najmanje 16 cm, temelj zid + 20 cm,
  čelik 35/55/70 kg/m², unutarnji zidovi 40 % opsega kao procjena). `P.konstr` nastaje pri ulasku u vrstu `konstr`; bez njega
  `buildItems` i `statika` računaju kao prije (tipske mjere). `buildItems(m, b, isk, kon)` uz mjere daje i nadtemeljne zidove,
  unutarnje nosive zidove (`zidUnut`) i polje `arm` (kg/m³) na betonskim stavkama; `syncArmatura` zbraja armaturu po elementu.
  Nove opcije konstrukcije: `betonblok`, `kamen` (45 cm), `celik` (stavke celik, akz, montaza, sidra po kg/kom; spregnuta ploča
  po m²). Cijena zida po m² raste s debljinom. 3D: `V.kon` prije `V.build` (`v3dBuild`), `steelFrame()` crta okvir (dio `celik`).
  Statika: kamen najmanje 35 cm i vitkost ≤ 9 (HRN EN 1998-1, tab. 9.2), čelik (masa, spojevi EN 1993-1-8 i EN 1090-2, AKZ,
  požar), ploča L/d, trakasti temelj. Alat asistenta `konstrukcija` (cm, m, kg). Vrijednosti statike u sučelju idu u `<bdi>`
  (prevoditelj ekrana treba zaseban tekstni čvor). Test: `node tests/konstr.test.mjs` (pokrenuti prije objave uz ostale).
- Kvaliteta 3D (v0.39): razine `Q3D` u `viz3d.js` {brza, srednja, visoka} = {pr (najveći omjer piksela), shadow (veličina mape sjena),
  ao (uzorci GTAO), msaa}. `gpuTier()` bira po grafičkoj kartici (softversko crtanje → brza, integrirana/mobilna → srednja,
  zasebna → visoka); izbor korisnika u Prikaz → Kvaliteta 3D (`V.setQuality`, `gp.q3d`, 'auto' zadano). U 'auto' `pace()` nakon
  najniže rezolucije brze slike spušta razinu (`applyQuality`) da se model ne trza. Završna obrada `GradeShader` (kontrast, zasićenje,
  vinjeta) ide iza `OutputPass` u svim composerima, i u slikama visoke rezolucije.
- Izgled objekta (v0.40): vlasnik želi da bolje izgleda OBJEKT, ne okoliš: nebo je čisti gradijent BEZ oblaka (ne vraćati ih), drveće
  i teren se ne diraju. `worldTint(mat, key, glsl)` mijenja boju po položaju u svijetu (patina žbuke i trag prskanja pri dnu zida,
  nijanse crijepa, mrlje travnjaka); `key` mora biti različit za različit glsl (`customProgramCacheKey`). Podnožje je mozaična
  žbuka s UV-om u metrima (`boxM`). Staklo ima jači odsjaj (ior 1,9), a okolina za odsjaje (`envSky`) dublje plavo nebo od vidljivog.
  Sunce je 0,36 rad ulijevo od kamere (jedno pročelje puno svjetlo, drugo koso, sjena strehe na zabatu); dopunsko svjetlo je slabo
  da sjena ostane tamnija i hladnija. `GradeShader` blago izoštrava (uniform `px` prati veličinu preko `gradePass().setSize`).

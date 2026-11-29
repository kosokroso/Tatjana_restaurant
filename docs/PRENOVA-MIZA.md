# Prenova vmesnika /miza: pregled in predlog (1. faza)

Stanje 28. 11. 2026. Koda v tej fazi ni spremenjena. Ta dokument je predlog za potrditev pred 2. fazo.

## Kako je bil narejen pregled

- Lokalna kopija: začasni `miza/config.php` s SQLite, vzorec iz `lib/seed.php` (11 miz, meni) in dodatno 28 rezervacij (danes 16, naslednji trije dnevi 12) ter 5 naročil za prevzem.
- Ura v brskalniku je bila simulirana na 19:30, rezervacije in naročila so bili razporejeni okoli te ure. Tako so na zaslonu vsa stanja servisa hkrati: zamuja 40 min, zamuja 15 min, prihaja v 60 min, za mizo, kasneje, zaključeno, preklicano, ni prišel.
- Vsak pogled (Dan s tremi zavihki, Rezervacije, Naročila, Tloris, Meni, Nastavitve) je bil poslikan pri 375, 768, 1024 in 1440 px. Dodatno: meni Več, okno Nova rezervacija in okno Gost brez rezervacije na telefonu.
- Izmerjeno v brskalniku (375 px): velikost pisave, višina gumbov in vrstic, kje se začne seznam. Kontrast barv je izračunan po WCAG.

## Glavne ugotovitve

1. **Telefon: glava zasede 290 px od 812 px.** Ime restavracije, datum s puščicami, polje za datum, gumb Danes, gumb Gost brez rezervacije, statistika dneva in zavihki so pred prvo rezervacijo. Nad pregibom sta vidni samo 2 rezervaciji.
2. **Vrstica rezervacije je visoka 118 do 160 px** in ima do 8 podatkov in 3 gumbe: ura, ime, osebe, miza, zamuda, vir, telefon, opomba, Prišli, Ni prišel, Uredi. Na telefonu so vidne 4 vrstice naenkrat.
3. **Miza, ki jo natakar potrebuje, je najmanjši podatek v vrstici** (12 px siva oznaka desno). Telefonska številka (13 px, podčrtana) je bolj vidna od mize.
4. **Namizje (1440) kaže isti dan trikrat:** tloris, seznam in časovnico pod njima. Časovnica je pod pregibom.
5. **Na tlorisu zamuda ni vidna.** Miza 6 (Novak, zamuja 40 min) in T1 (Kos, zamuja 15 min) sta enako jantarni kot vsaka rezervirana miza. Zamuda je samo v seznamu in na časovnici.
6. **Naročila pri 375 in 768 px drsijo vodoravno.** Pri 375 je viden samo stolpec Nova, pri 768 stolpec Prevzeto ni viden. Naslov "Naročila za prevzem" se pri 375 lomi v tri vrstice.
7. **Rezervacije pri 768 px:** tabela z 9 stolpci, imena se lomijo v tri vrstice, datum se ponavlja v vsaki vrstici. Pri 375 sta pred iskanjem dve polji za datum; iskanje, ki ga vodja potrebuje najpogosteje, je tretje.
8. **Obvestilo o novi rezervaciji od Tatjane izgine po 3,2 s.** Kdor ga ni videl, nima načina, da ugotovi, katere rezervacije so nove.
9. **Cilji dotika so premajhni:** gumbi v vrsticah so visoki 40 px, `.btn.sm` 32 px. Cilj je 44 px.
10. **Pomožno besedilo je premajhno in preslabo kontrastno:** `.meta` 13 px, oznake 11,5 do 12 px. Barva `--muted` (#76817a) ima kontrast 4,05 na beli in 3,63 na podlagi strani, AA zahteva 4,5.

## Opravila po vlogah

Tapi so šteti od odprte aplikacije na pogledu Dan. Tipkanje ni štet kot tap. "Podatki" je število podatkov, ki so na zaslonu ob dejanju v eni vrstici ali kartici.

### Natakar na šanku (telefon ali tablica, med servisom)

| # | Opravilo | Zdaj | Podatki zdaj | Cilj |
|---|---|---|---|---|
| N1 | Kdo pride v naslednje pol ure | 0 tapov, a na telefonu drsenje: pred skupino "Prihaja" sta glava (290 px) in skupina "Zamuja" | 8 + 3 gumbi na vrstico | 0 tapov, prvih 5 prihodov vidnih brez drsenja |
| N2 | Gost je prišel ("na ime Novak") | Na Dan ni iskanja. Drsenje do vrstice, nato 1 tap "Prišli". Če je gost prišel zgodaj (skupina Kasneje), drsenje čez ves seznam | 8 + 3 | 1 tap, če je gost v Zamuja ali Prihaja; sicer iskanje + 2 črki + Prišli = 2 tapa |
| N3 | Gost brez rezervacije | 4 tapi: odpri, polje za število oseb (tipkovnica), izberi mizo, Posadi goste | 11 miz s 3 podatki | 3 tapi: odpri, število oseb (gumbi 1 do 8), Posadi. Predlagana miza je že izbrana |
| N4 | Je miza 4 prosta ob 20:00 | Telefon: zavihek Mize, nato drsnik časa (pod mrežo miz, treba drsati) in vlečenje na 20:00. Namizje: drsnik ali časovnica pod pregibom | cel tloris | 2 tapa: Mize, miza 4. Miza pove "prosta do 20:15 (Vidmar, 4)" |
| N5 | Gostje so odšli | Drsenje do skupine "Za mizo" (pod Prihaja), 1 tap "Odšli" | 6 + 2 | 1 tap v seznamu ali 2 tapa prek mize (Mize, miza, Odšli) |

### Vodja izmene (tablica ali računalnik, pred servisom in med njim)

| # | Opravilo | Zdaj | Podatki zdaj | Cilj |
|---|---|---|---|---|
| V1 | Nova rezervacija po telefonu | Okoli 7 tapov + tipkanje. Okno ima 9 polj (datum, ura, osebe, ime, telefon, cona, miza, trajanje, e-pošta, opombe) | 10 polj | 5 polj vidnih (dan, ura, osebe, ime, telefon) in opombe; cona, miza, trajanje, e-pošta pod "Več možnosti". Dan s hitrimi gumbi Danes / Jutri. Okoli 5 tapov + tipkanje |
| V2 | Najdi rezervacijo, ko gost pokliče | 3 tapi: Rezervacije, iskanje (na telefonu tretje polje pod dvema datumoma), vrstica | 9 stolpcev | 3 tapi, iskanje je prvo polje in ima fokus |
| V3 | Prestavi rezervacijo na drugo uro | 5 tapov: V2, sprememba ure, Shrani | 10 polj | 5 tapov. Urejanje ostane obrazec; ne gre pod 3 tape, ker je treba gosta najti |
| V4 | Prekliči rezervacijo | 5 tapov: V2, "Prekliči rezervacijo", potrditveno okno brskalnika | | 4 tapi: brez potrditvenega okna, obvestilo z gumbom "Razveljavi" |
| V5 | Je Tatjana medtem kaj rezervirala | Ni mogoče ugotoviti, če obvestila (3,2 s) ni videl | | 0 tapov: pas "2 novi rezervaciji (Tatjana)" ostane, dokler ga nekdo ne odpre; 1 tap pokaže nove |
| V6 | Gost ni prišel | 1 tap (po 30 min je "Ni prišel" glavni gumb) | 8 + 3 | Enako po 30 min. Prej: vrstica, "Ni prišel" = 2 tapa |

### Kuhinja pri naročilih (tablica)

| # | Opravilo | Zdaj | Podatki zdaj | Cilj |
|---|---|---|---|---|
| K1 | Opazi novo naročilo | Na pogledu Naročila: kartica v stolpcu Nova, zvok, če je vklopljen. Na drugem pogledu: obvestilo 3,2 s in značka | | 0 tapov: pas na vseh pogledih ostane, dokler naročila nihče ne odpre |
| K2 | Začni pripravo ("Predano kuhinji") | 1 tap | 9 na kartico | 1 tap |
| K3 | Kdaj je prevzem, koliko časa je še | 0 tapov za uro; "koliko še" je treba izračunati | | 0 tapov: ob uri "čez 25 min" ali rdeče "zamuja 5 min" |
| K4 | Naročilo je pripravljeno | 1 tap; pri 768 px je stolpec Opravljeno delno izven zaslona, Prevzeto ni viden | | 1 tap brez vodoravnega drsenja |
| K5 | Jed je zmanjkala | Telefon: Več, Meni, stikalo = 3 tapi. Tablica: Meni, stikalo = 2 tapa | 6 na jed | Enako, stikalo 44 px, vrstica brez gumba Uredi |
| K6 | Gost prevzame | 1 tap "Prevzeto" | | 1 tap, cena in koda sta na kartici v Opravljeno |

## Podatki: takoj, na zahtevo, odveč

"Na zahtevo" pomeni: v podrobnostih, ki se odprejo s tapom na vrstico ali kartico.

### Pogled Dan

| Podatek | Odločitev | Razlog |
|---|---|---|
| Ura rezervacije | **takoj**, največji podatek v vrstici | Po uri natakar ve, koga čaka |
| Ime | **takoj** | Gost se predstavi z imenom |
| Število oseb | **takoj** | Pove, ali je miza prava in koliko stolov |
| Miza | **takoj**, povečano (zdaj 12 px siva oznaka) | Natakar gosta pelje k mizi |
| Zamuda ("zamuja 15 min") | **takoj**, rdeče | Edino stanje, ki zahteva dejanje |
| Opomba (alergija, voziček, rojstni dan) | **takoj**, ena vrstica, skrajšano; celotna na zahtevo | Alergija je varnostni podatek |
| Telefon | **na zahtevo**; v skupini Zamuja gumb "Pokliči" | Klic je potreben skoraj samo ob zamudi; v vsaki vrstici zasede prostor in je zdaj bolj viden od mize |
| Vir (Tatjana, Ročno) | **na zahtevo**; namesto njega oznaka "Novo" za Tatjanine rezervacije, ki jih na tej napravi še nihče ni odprl | Natakar z gostom ne ravna drugače glede na vir; pomembno je, ali je rezervacija nova |
| Koda rezervacije | **na zahtevo** (iskanje po kodi ostane) | Uporablja se pri spremembi po telefonu, ne pri prihodu |
| E-pošta | **na zahtevo** | Za osebje med servisom ni uporabna |
| Oznaka statusa "Potrjena" | **odveč** | Privzeto stanje; ostala stanja pove skupina (Za mizo, Zaključeno) |
| Gumbi Prišli + Ni prišel + Uredi | **eno glavno dejanje** na vrstico (Prišli, Odšli, po 30 min Ni prišel); ostalo na zahtevo | Trije gumbi enake velikosti povzročajo napačne dotike in podaljšajo vrstico |
| Ime restavracije nad datumom | **odveč** | Račun ima eno restavracijo; ime je v naslovu zavihka |
| Polje za datum + puščice + "Danes" | **združi**: tap na datum odpre koledar, puščici ostaneta, "Danes" samo, ko ni prikazan današnji dan | Tri kontrole za isto stvar |
| Statistika dneva (rezervacije, gostje, za mizo, prevzemi) | tablica in računalnik: **takoj**, kratko ob datumu ("12 rez. · 42 gostov"); telefon: **odveč** | Vodja jo pogleda pred servisom; natakarju med servisom ne pomaga. Glej odprto vprašanje 3 |
| Prevzemi na dnu seznama Dan | **odveč** na Dan | So v pogledu Naročila, značka na zavihku pove število novih. Glej odprto vprašanje 4 |
| Legenda tlorisa (5 postavk) | **skrči** na 3: Prosto, Rezervirano, Za mizo; zamuda rdeča | "Kmalu" je razviden iz ure na mizi, "Ni za rezervacije" iz šrafure |
| Drsnik časa na tlorisu | tablica in računalnik: **takoj**; telefon: **na zahtevo** (tap na mizo pove prihodnost) | Drsnik je na telefonu pod mrežo miz in ga je težko natančno vleči |
| Časovnica | tablica in računalnik: preklop v plošči miz (Tloris / Časovnica); telefon: glej odprto vprašanje 5 | Zdaj je tretji pas pod vsem, pod pregibom |

### Pogled Rezervacije

| Podatek | Odločitev | Razlog |
|---|---|---|
| Datum v vsaki vrstici | **združi** v glavo dneva ("Danes", "Jutri", "Ponedeljek, 30. 11.") | Ponavljanje, na 768 px lomi vrstice |
| Ura, ime, osebe, miza | **takoj** | Enako kot Dan |
| Opomba (zdaj ikona s `title`) | **takoj**, skrajšano besedilo | Ikona s `title` na dotik ne deluje |
| Telefon | **na zahtevo** (glej odprto vprašanje 6) | Iskanje po telefonu ostane |
| Vir | **na zahtevo**; oznaka "Novo" kot na Dan | Enako kot Dan |
| Status | **samo, če ni "Potrjena"** | Potrjena je privzeto |
| Koda | **na zahtevo** | Iskanje po kodi ostane |
| Polji Od / Do | **na zahtevo**: privzeto naslednjih 30 dni, gumb "Obdobje" odpre polji | Vodja večinoma išče gosta, ne obdobja |

### Pogled Naročila

| Podatek | Odločitev | Razlog |
|---|---|---|
| Ura prevzema | **takoj**, z "čez N min" ali "zamuja N min" | Kuhinja razvršča po času; tako je predlagano tudi v `PLAN-NAROCILA.md`, faza C |
| Ime | **takoj** | Prevzem po imenu |
| Jedi s količino in izbirami | **takoj** | Delo kuhinje |
| Opomba ("brez čebule") | **takoj**, poudarjeno | Alergije in posebne želje |
| Cena | **takoj samo v stolpcu Opravljeno**; drugje na zahtevo | Potrebna pri prevzemu in plačilu, ne pri kuhanju |
| Koda (#3MQ3) | **takoj samo v Opravljeno**; drugje odveč | Gost jo lahko pove pri prevzemu |
| Telefon | **na zahtevo** (glej odprto vprašanje 7) | Kuhinja ne kliče; šank pokliče samo ob zamudi |
| Vir (Tatjana, Ročno) | **na zahtevo** (glej odprto vprašanje 7) | Enako kot pri rezervacijah |
| Gumb "Prekliči" na kartici | **na zahtevo**, v podrobnostih, z "Razveljavi" (glej odprto vprašanje 7) | Rdeč gumb ob glavnem gumbu je tveganje napačnega dotika |

### Meni, Tloris, Nastavitve

| Podatek | Odločitev | Razlog |
|---|---|---|
| Meni: ime, cena, stikalo "na voljo" | **takoj** | Najpogostejše dejanje osebja je izklop jedi |
| Meni: opis in alergeni | tablica in računalnik: **takoj** (ena vrstica, siva); telefon: **na zahtevo** | Na telefonu podvoji višino vrstice |
| Meni: gumb "Uredi" v vsaki vrstici | **odstrani**: tap na vrstico odpre urejanje | Na telefonu je gumb čez celo širino in podvoji višino vrstice |
| Meni: "Preimenuj" in "Izbriši" pri kategoriji | **na zahtevo**: tap na ime kategorije | Rdeči "Izbriši" ob vsaki kategoriji ni potreben vsak dan |
| Tloris: urejevalnik na telefonu | **odveč** na telefonu: sporočilo "Tloris uredi na tablici ali računalniku" | Vlečenje miz s prstom na 375 px ni uporabno |
| Nastavitve: kartica Namestitev | **samo, ko aplikacija ni nameščena** | Zdaj je vedno na vrhu |
| Nastavitve: naslov API in API ključ | **na zahtevo**: zložen razdelek "Povezava s Tatjano" | Lastnik ga potrebuje enkrat |
| Nastavitve: gumb "Shrani" | **takoj, ko je kaj spremenjeno**: lepljiva vrstica spodaj | Zdaj je samo na vrhu dolge strani |

## Nova informacijska hierarhija

Za vsak pogled velja isti red: **kaj zahteva dejanje zdaj** (zamuda, novo), **kaj pride naslednje**, **kar je v teku**, **kar je kasneje**, **kar je končano** (zloženo).

1. **Obvestila** (nova rezervacija od Tatjane, novo naročilo): pas pod vrhom na vseh pogledih. Ostane, dokler ga nekdo ne odpre ali zapre. Več obvestil se združi ("3 nova naročila"). Zvok ostane, kot je.
2. **Dan**: seznam po skupinah (Zamuja, Prihaja v 60 min, Za mizo, Kasneje, Zaključeno). Tloris in časovnica sta pomožna pogleda istih podatkov.
3. **Vrstica**: ura, ime, osebe, miza; pod tem ena siva vrstica (zamuda ali opomba); desno eno glavno dejanje. Tap na vrstico odpre podrobnosti z vsemi podatki in dejanji.
4. **Podrobnosti** (spodnji list na telefonu, stranska plošča na računalniku): telefon s klicem, koda, vir, e-pošta, celotna opomba; dejanja Prišli, Ni prišel, Odšli, Uredi, Prekliči.
5. **Razveljavi** namesto potrditvenih oken: Prišli, Ni prišel, Odšli, Prekliči rezervacijo, Prekliči naročilo in premik naročila pokažejo obvestilo "… · Razveljavi" (6 s). Potrditev ostane samo pri dvojni zasedbi mize (ni razveljavitev, je opozorilo) in pri novem API ključu.

### Navigacija

- **Telefon (< 700 px)**: spodnja vrstica Dan, Rezervacije, Naročila, Več. Več: Meni, Tloris, Nastavitve, Zvok, Odjava. Enako kot zdaj.
- **Tablica in računalnik**: navpična tirnica kot zdaj, ločilna črta med delom z gosti (Dan, Rezervacije, Naročila) in upravljanjem (Meni, Tloris, Nastavitve). Zvok in Odjava spodaj.
- Značka samo na Naročila (nova naročila). Oznaka "Novo" v vrstici samo za neodprte Tatjanine rezervacije. Drugih značk ni.
- Razporeditev Dan: pod 1000 px zavihka **Seznam | Mize** (zdaj trije: Seznam, Mize, Časovnica); od 1000 px dva stolpca: seznam levo, plošča miz desno s preklopom **Tloris | Časovnica**. Meja 1180 px se premakne na 1000 px, da tablica v ležečem položaju (1024) pokaže oba.

## Žične skice

### Dan, telefon (375 px)

```
┌─────────────────────────────────────┐
│ ‹  Sobota, 28. 11.  ›    [⌕] [Posadi]│  56 px; tap na datum = koledar
├─────────────────────────────────────┤
│ [   Seznam   ][    Mize    ]        │  44 px
├─────────────────────────────────────┤
│ ZAMUJA                            2 │
│ 18:50  Janez Novak     3   [Ni prišel]
│        miza 6 · zamuja 40 min   [☎] │
│ 19:15  Sara Kos        2    [Prišli]│
│        T1 · zamuja 15 · alergija:…  │
│ PRIHAJA V 60 MIN                  3 │
│ 19:40  Rojstni dan Horvat 6 [Prišli]│
│        miza 5 · rojstni dan, torta… │
│ 19:55  Ana Novak  Novo  2   [Prišli]│
│        T3                           │
│ 20:15  Luka Vidmar     4    [Prišli]│
│        miza 4 · dostop z vozičkom   │
│ ZA MIZO                           2 │
│ 18:20  Družina Zupan   4     [Odšli]│
│ …                                (+)│  plavajoči gumb: nova rezervacija
├─────────────────────────────────────┤
│  Dan   Rezervacije  Naročila•2  Več │
└─────────────────────────────────────┘
```

- Glava ima eno vrstico (zdaj sedem elementov v štirih vrsticah). "Posadi" odpre okno za gosta brez rezervacije (samo danes). ⌕ odpre iskalno polje čez glavo, ki filtrira današnji seznam.
- Vrstica ima največ dve vrstici besedila; ciljna višina 64 do 72 px. Nad pregibom vsaj 6 vrstic.

### Dan, tablica ležeče in računalnik (1024 in 1440 px)

```
┌────┬──────────────────────────────────────────────────────────────────────┐
│ ◯  │ ‹ Sobota, 28. 11. ›  12 rez. · 42 gostov   [⌕ Išči] [Posadi] [+ Nova]│
│Dan │──────────────────────────────┬───────────────────────────────────────│
│Rez │ ZAMUJA                     2 │  [ Tloris | Časovnica ]       19:30 ▸ │
│Nar2│ 18:50 Janez Novak 3 [Ni pr.] │   ┌──┐  ┌──┐   ┌──────┐   ┌──┐ ┌──┐   │
│ ── │   miza 6 · zamuja 40 min ☎   │   │1 │  │2 │   │  5   │   │T1│ │T2│   │
│Meni│ 19:15 Sara Kos   2  [Prišli] │   └──┘  └──┘   └──────┘   └──┘ └──┘   │
│Tlo │ PRIHAJA V 60 MIN           3 │   ┌──┐ ┌──┐   ┌──┐          ┌──┐ ┌──┐ │
│Nast│ 19:40 Horvat     6  [Prišli] │   │3 │ │4 │   │6 │          │T3│ │T4│ │
│    │ …                            │   └──┘ └──┘   └──┘ (rdeč rob)└──┘ └──┘ │
│    │ ZA MIZO                    2 │   ┌────────┐                          │
│    │ KASNEJE                    5 │   │   7    │                          │
│Zvok│ ▸ Zaključeno in preklicano 3 │   └────────┘   □ prosto ■ za mizo ▣ rez│
│Odj.│                              │   čas ──────────●──── [Zdaj]          │
└────┴──────────────────────────────┴───────────────────────────────────────┘
```

- Seznam levo (najmanj 380 px), plošča miz desno. Časovnica ni več tretji pas pod vsem, ampak preklop v plošči miz.
- Tap na rezervacijo v seznamu označi mizo na tlorisu (kot zdaj) in odpre podrobnosti v desni plošči namesto tlorisa, z gumbom "Nazaj na mize".
- Tap na mizo: majhen meni z rezervacijo ob tem času in njenim glavnim dejanjem; pri prosti mizi "Posadi goste tu" in "Nova rezervacija za to mizo". (To je predlog P1-6 iz `UX-PREDLOGI-MIZA.md`.)
- Zamujena rezervacija ima na tlorisu rdeč rob in v podnapisu "zamuja 15".

### Podrobnosti rezervacije (spodnji list na telefonu)

```
┌─────────────────────────────────────┐
│ 19:15 · Sara Kos · 2 os. · miza T1  │
│ zamuja 15 min                       │
│                                     │
│ Opomba: alergija na oreške          │
│ Telefon: 041 909 101        [Pokliči]│
│ Tatjana · koda HQJ4P5               │
│                                     │
│ [        Prišli (glavni)          ] │
│ [ Ni prišel ]  [ Uredi ]  [Prekliči]│
└─────────────────────────────────────┘
```

### Gost brez rezervacije (telefon)

```
┌─────────────────────────────────────┐
│ Posadi goste                      × │
│ Osebe  [1][2][3][4][5][6][7][8+]    │  gumbi 44 px, privzeto 2
│ Miza (predlog: 1, prosta do 21:00)  │
│ [1 ✓][4 do 20:15][7 do 20:45][T2]   │  zasedene mize skrite pod "Pokaži vse"
│ [T4][5 do 19:40]                    │
│ Ime (neobvezno) [               ]   │
│ [          Posadi za mizo 1        ]│
└─────────────────────────────────────┘
```

- Predlagana miza je izbrana takoj, zato zadostujeta 2 do 3 tapi.
- Zasedene mize (zdaj 5 sivih ploščic od 11) so skrite, ker jih ni mogoče izbrati.

### Nova rezervacija (telefon, čez cel zaslon)

```
┌─────────────────────────────────────┐
│ Nova rezervacija                  × │
│ Dan  [Danes][Jutri][Sob 28. 11. ▾]  │
│ Ura  [ 19:30 ]     Osebe [−] 2 [+]  │
│ Ime      [                        ] │
│ Telefon  [                        ] │
│ Opombe   [                        ] │
│ ▸ Več možnosti (cona, miza, trajanje, e-pošta)
│ ✓ Prosto: miza T2 · 90 min          │
│ [            Rezerviraj            ]│  lepljivo spodaj
└─────────────────────────────────────┘
```

### Rezervacije (telefon in računalnik)

```
Telefon                                 Računalnik
┌─────────────────────────────────┐    ┌──────────────────────────────────────────────┐
│ [⌕ ime, telefon, koda         ] │    │ Rezervacije  [⌕ ime, telefon, koda ] [Obdobje▾] [+ Nova]│
│ Naslednjih 30 dni ▾             │    │ DANES · sobota, 28. 11.         12 rez · 42 os.│
│ DANES                        12 │    │ 18:20  Družina Zupan   4  3   otroški stol  Za mizo │
│ 18:20 Družina Zupan  4  Za mizo │    │ 18:30  Nik Hribar      2  T4               Ni prišel│
│       miza 3 · otroški stol     │    │ 18:50  Janez Novak     3  6                      │
│ 18:50 Janez Novak  Novo  3      │    │ JUTRI · nedelja, 29. 11.        4 rez · 14 os. │
│       miza 6                    │    │ 18:00  Irena Pavlin  Novo 2  1               │
│ JUTRI                         4 │    │ …                                            │
└─────────────────────────────────┘    └──────────────────────────────────────────────┘
```

- Stolpci na računalniku: Ura, Ime, Osebe, Miza, Opomba, Status (samo, če ni Potrjena). Tap na vrstico odpre podrobnosti.

### Naročila (telefon in tablica do 1000 px; tablica ležeče in računalnik)

```
Telefon in 768 px: en seznam po stanjih    1024 in 1440 px: trije stolpci
┌─────────────────────────────────┐        ┌─────────────┬─────────────┬─────────────┐
│ ‹ Danes ›                       │        │ NOVA      2 │ V PRIPRAVI 1│ OPRAVLJENO 1│
│ NOVA                          2 │        │ 20:00       │ 19:45       │ 19:25 zamuja│
│ 20:00 čez 30 min  Nina Bregar   │        │ čez 30 min  │ čez 15 min  │ Simona E.   │
│ 1× Njoki s tartufi              │        │ Nina Bregar │ Aleš Kavčič │ 1× Burger … │
│ 1× Rižota z jurčki              │        │ 1× Njoki …  │ 1× Pršut …  │ #HJYC 21,50 │
│ ! brez čebule                   │        │ ! brez čeb. │ 2× Goveja … │ [Prevzeto]  │
│ [       Predano kuhinji       ] │        │ [Predano k.]│ [Opravljeno]│             │
│ V PRIPRAVI                    1 │        ├─────────────┴─────────────┴─────────────┤
│ …                               │        │ ▸ Prevzeto 1 · Preklicano 0             │
│ ▸ Prevzeto 1                    │        └─────────────────────────────────────────┘
└─────────────────────────────────┘
```

- Brez vodoravnega drsenja pri nobeni širini. Prevzeto je zloženo, ker je delo z njim končano.
- Glavni gumb čez celo širino kartice (44 px). Prekliči, telefon in vir v podrobnostih (tap na kartico), glej odprto vprašanje 7.
- Naslov strani "Naročila" (zdaj "Naročila za prevzem", pri 375 px tri vrstice).

### Meni (telefon)

```
┌─────────────────────────────────┐
│ Meni                    [+ Jed] │
│ Ko jed zmanjka, jo izklopi.     │
│ PREDJEDI                        │
│ Pršut in sir        11,50 € (●)│  vrstica 56 px, tap = uredi
│ Goveja juha          4,50 € (●)│
│ GLAVNE JEDI                     │
│ Njoki s tartufi     16,00 € (●)│
└─────────────────────────────────┘
```

### Nastavitve

Isti razdelki, v tem vrstnem redu: Restavracija, Delovni čas, Ure prevzema, Zaprti dnevi, Pravila rezervacij, Prevzem hrane, Uporabniki, Tatjana (pozdrav, SMS), Povezava s Tatjano (zloženo: naslov API, ključ). Kartica Namestitev samo, ko aplikacija ni nameščena. Vrstica "Neshranjene spremembe · [Shrani]" se pokaže spodaj, ko je kaj spremenjeno. Na telefonu en interval delovnega časa v eni vrstici (zdaj tri vrstice na dan).

## Kaj se odstrani, skrije, združi

**Odstrani**
- Ime restavracije nad datumom na Dan.
- Oznaka statusa "Potrjena" povsod.
- Oznaka vira "Tatjana / Ročno" v vrsticah in karticah (nadomesti jo "Novo", dokler ni odprta).
- Gumb "Uredi" v vrsticah rezervacij in jedi (tap na vrstico).
- Tretji pas Časovnica pod tlorisom in seznamom na računalniku.
- Prevzemi na dnu seznama Dan (odprto vprašanje 4).
- Zasedene mize v oknu Gost brez rezervacije (pod "Pokaži vse").
- Potrditvena okna brskalnika (`confirm`) za preklic rezervacije, preklic naročila, preklic v oknu Uredi; zamenja jih "Razveljavi".

**Skrij (na zahtevo)**
- Telefon, koda, vir, e-pošta: v podrobnosti. Izjema: gumb Pokliči v skupini Zamuja.
- "Ni prišel" pred 30 min zamude; "Prekliči" povsod.
- V oknu Nova rezervacija: cona, miza, trajanje, e-pošta pod "Več možnosti".
- Rezervacije: polji Od / Do pod "Obdobje".
- Naročila: cena in koda razen v stolpcu Opravljeno.
- Meni: opis in alergeni na telefonu; Preimenuj / Izbriši kategorije.
- Nastavitve: API ključ in naslov.

**Združi**
- Datum: puščici + tap na datum (koledar); "Danes" samo, ko ni danes. Polje za datum kot ločen element izgine.
- Časovnica in tloris v eno ploščo s preklopom.
- Zavihki Dan na telefonu: Seznam | Mize (glej odprto vprašanje 5).
- Naročila pod 1000 px: štirje stolpci v en seznam po stanjih.
- Obvestila (rezervacija, naročilo) v en pas pod vrhom.

## Vizualna pravila za 2. fazo

- Barve ostanejo: `--brand` #1b5e4b za glavno dejanje in izbrano, jantar za rezervirano, rdeča samo za zamudo, napako in "Ni prišel". Ostalo nevtralno.
- `--muted` se potemni, da doseže AA na podlagi strani (zdaj 3,63). Vrednost določim v 2. fazi z izračunom (okoli #5f6a63).
- Pisava ostane IBM Plex. Ure in števila v IBM Plex Mono ali s `font-variant-numeric: tabular-nums`.
- Velikosti na telefonu: ura 18 px, ime 16 px, pomožna vrstica 15 px (zdaj 13 px), oznake sekcij 12 px velike črke ostanejo.
- Cilji dotika najmanj 44 px na napravah z dotikom (`pointer: coarse`): gumbi v vrsticah, stikala, puščice, zavihki.
- Brez novih senc, prelivov, ikon brez pomena. Kartice ostanejo ploske z robom. Animacija samo ob novem naročilu, kot zdaj, in z `prefers-reduced-motion`.
- Stanja: prazno ("Danes ni rezervacij. [+ Nova rezervacija]"), nalaganje (siva vrstica brez vrtavke), napaka ("Ni shranjeno: miza je zasedena. Izberi drugo mizo."), brez povezave (pas `#offbar` ostane, kot je).
- Telefonske številke v podrobnostih oblikovane za branje (041 909 101); shranjena oblika se ne spremeni.

## Merila uspeha

Merim v brskalniku pri 375, 768, 1024 in 1440 px z enakimi vzorčnimi podatki in simulirano uro 19:30.

1. Najpogostejša dejanja med servisom (Prišli, Odšli, Predano kuhinji, Opravljeno, Prevzeto) so **1 tap** brez iskanja, ko je gost v skupini Zamuja, Prihaja ali Za mizo.
2. **Nobeno opravilo natakarja ali kuhinje ni več kot 3 tapi** (brez tipkanja). Opravila vodje z obrazcem (nova rezervacija, prestavitev) največ 5 tapov + tipkanje.
3. Telefon 375 px: glava pogleda Dan **največ 110 px** (zdaj 290), nad pregibom **vsaj 6 rezervacij** (zdaj 2).
4. **Brez vodoravnega drsenja** strani pri vseh štirih širinah na Dan, Rezervacije in Naročila (zdaj Naročila pri 375 in 768).
5. **Eno glavno dejanje** na vrstico ali kartico.
6. Vsi cilji dotika **≥ 44 px** na napravah z dotikom (zdaj 32 do 40).
7. Osnovno besedilo na telefonu **≥ 15 px**, kontrast vsega besedila **≥ 4,5:1**.
8. Obvestilo o novi Tatjanini rezervaciji ali naročilu **ostane vidno, dokler ga nekdo ne odpre** (zdaj 3,2 s).
9. Zamuda je vidna **na vseh treh prikazih** (seznam, tloris, časovnica).
10. PWA deluje enako: branje brez povezave, pas `#offbar`, zaklenjeno spreminjanje, odjava pobriše shranjene podatke.

## Odprta vprašanja (potrebna je tvoja odločitev)

1. **Vir "Tatjana" iz vrstic rezervacij.** Predlagam, da ga nadomesti oznaka "Novo", dokler rezervacije nihče ne odpre na tej napravi, vir pa je v podrobnostih. Ali osebje vir uporablja za kaj drugega (npr. preverjanje, ker Tatjana lahko narobe sliši ime)?
2. **"Novo" velja na napravo ali za vse?** Brez spremembe API je "videno" shranjeno samo na napravi (localStorage). Če vodja odpre rezervacijo na tablici, bo na telefonu še vedno "Novo". Za skupno stanje bi bila potrebna sprememba `api.php`, ki je v tej prenovi ne delam.
3. **Statistika dneva na telefonu.** Predlagam, da je na telefonu ni. Jo kdo uporablja na telefonu?
4. **Prevzemi na dnu seznama Dan.** Predlagam odstranitev, ker so v Naročila. Ali natakar na šanku izdaja prevzeme iz pogleda Dan?
5. **Časovnica na telefonu.** Pri 375 px se vidijo 3 ure in imena so odrezana. Predlagam, da je časovnica samo na tablici in računalniku. Ali jo kdo uporablja na telefonu?
6. **Telefon v tabeli Rezervacije na računalniku.** Predlagam, da je v podrobnostih (1 klik). Če vodja pogosto kliče goste z računalnika, ga pustim v tabeli.
7. **Naročila: vir, telefon in "Prekliči" na kartici.** `PLAN-NAROCILA.md` (faza B, točka 4) pravi: "Osebje vidi vir ("Tatjana") in številko; gumb "Preklicano" ostane na kartici." To je zaščita pred lažnimi naročili. Predlagam, da so v podrobnostih (1 tap), na kartici pa samo opozorilo, kadar je kaj sumljivo. Če velja odločitev iz načrta, jih pustim na kartici in "Prekliči" zmanjšam, da ni ob glavnem gumbu.
8. **Oznaka gumba "Predano kuhinji".** Je iz tvojega poteka in je ne spreminjam. Potrdi, da ostane.
9. **Razveljavi namesto potrditve pri preklicu.** Preklic rezervacije in naročila nima posledic za gosta (SMS se pošlje samo ob ustvarjanju in ob "Opravljeno"), zato predlagam "Razveljavi" (6 s). Se strinjaš?
10. **Tloris na telefonu.** Predlagam, da se na telefonu urejevalnik ne odpre (sporočilo). Lastnik ga ureja samo na računalniku?
11. **Meja za dva stolpca na Dan: 1000 px namesto 1180 px.** Pri 1024 px bi seznam in tloris stala drug ob drugem (tloris pomanjšan na okoli 58 %). Alternativa: tablica ostane z zavihki.

### Odločitve (28. 11. 2026)

Luka je odločitve prepustil meni ("naredi vse po svoje"). Odločeno:

1. Vir v vrsticah rezervacij: nadomesti ga oznaka "Novo"; vir je v podrobnostih.
2. "Novo" velja na napravo (localStorage), brez spremembe API. Šteje se od prvega zagona nove različice naprej, da stare rezervacije niso vse "nove".
3. Statistika dneva: tablica in računalnik ob datumu, na telefonu je ni.
4. Prevzemi na dnu seznama Dan: odstranjeni. Nova naročila oznani pas obvestil na vseh pogledih.
5. Časovnica: samo od 700 px naprej, kot preklop v plošči miz. Na telefonu je ni.
6. Telefon v Rezervacijah: v podrobnostih.
7. Naročila: velja Lukova odločitev iz `PLAN-NAROCILA.md`. Vir in telefon ostaneta na kartici (ena siva vrstica), "Prekliči" ostane na kartici, a kot tih gumb levo, ločen od glavnega gumba desno.
8. "Predano kuhinji" ostane.
9. Preklic rezervacije in naročila brez potrditvenega okna, z "Razveljavi". Pri "Opravljeno" se klic pošlje z zamikom 6 s, da razveljavitev ne pusti poslanega SMS. Brisanje jedi in kategorije ostane s potrditvijo (ni razveljavitve).
10. Tloris na telefonu: sporočilo, urejanje samo od 700 px.
11. Dva stolpca na Dan od 1000 px.

## Izvedeno (2. faza, 28. 11. 2026)

Spremenjena samo `miza/assets/app.js` in `miza/assets/app.css`. `api.php`, `lib/`, `sw.js`, `users.js` in oblika podatkov so nespremenjeni.

Preverjeno v brskalniku (lokalno, SQLite, ura simulirana na 19:30), pri 375, 768, 1024 in 1440 px:

| Merilo | Prej | Zdaj |
|---|---|---|
| Telefon: od vrha do prve rezervacije | 290 px | 126 px (z zavihkoma Seznam / Mize) |
| Telefon: rezervacij nad pregibom | 2 | 6 |
| Vodoravno drsenje strani (vsi pogledi, vse širine) | Naročila pri 375 in 768 | nikjer |
| Gumbi pod 44 px na dotik (Dan, telefon) | 32 do 40 px | 0 |
| Najmanjša pisava v vrstici rezervacije (telefon) | 13 px | 15 px |
| Kontrast `--muted` na podlagi | 3,63 | 5,29 |
| Obvestilo o Tatjanini rezervaciji | 3,2 s | do odprtja ali zaprtja |
| Zamuda na tlorisu | ni vidna | rdeč rob in "zamuja N min" |

Preizkušena dejanja: Prišli, Odšli, Ni prišel z Razveljavi (pri Odšli se vrneta miza in trajanje); gost brez rezervacije (s predlagano mizo, z mize na tlorisu) in Razveljavi; nova rezervacija in urejanje (dvojna zasedba še vedno vpraša); iskanje na Dan in v Rezervacijah (ime brez šumnikov, telefon v obliki 041 …, koda); obvestilo in oznaka "Novo" ob novi Tatjanini rezervaciji; naročila Predano kuhinji in Razveljavi, Opravljeno z zamikom 6 s (strežnik dobi stanje šele po 6 s; Razveljavi v tem času ne pošlje nič); izklop in vklop jedi; nastavitve (vrstica Shrani ob spremembi); brez povezave (pas, zaklenjeni gumbi, branje Dan, Naročila, Rezervacije, Meni; Nastavitve povedo, da niso shranjene); odjava pobriše shranjene podatke.

Najdeno med delom:
- **Napaka v `api.php` (`reservations/list`), popravljena 29. 11. 2026 (Luka potrdil):** iskanje brez števk je dodalo `phone LIKE '%%'` in vrnilo vse rezervacije; iskanje 041 … ni našlo številk, shranjenih kot +38641 … Zdaj je pogoj za telefon samo pri vsaj 3 števkah, primerja se jedro številke brez 00 / 386 / 0. Preverjeno lokalno: "novak" vrne 2, "xyz" 0, "041 909", "+386 41 909 101" in "909101" najdejo isto rezervacijo, koda deluje z malimi črkami. Omejitev samo lokalno (SQLite): `LOWER` ne pretvori šumnikov, zato "žagar" ne najde "Žagar"; MySQL na cPanelu primerja brez razlike v velikosti črk.
- Po odjavi je `route()` padel na `S.me = null` (napaka v konzoli). Popravljeno z varovalom.

Ni preverjeno: pravi telefon in tablica (samo emulacija v brskalniku), zvok, namestitev PWA na napravo, MySQL na cPanelu.

## Tehnične opombe za 2. fazo

- Spremembe samo v `miza/assets/app.js`, `miza/assets/app.css` in po potrebi `miza/index.php` (samo oznake, brez novih virov). `api.php`, `lib/`, oblika podatkov in imena polj ostanejo.
- `users.js` uporablja stare spremenljivke (`--accent`, `--off`); ostanejo v `:root`.
- **Razveljavi** brez spremembe API:
  - Prišli, Ni prišel, Prekliči rezervacijo: `reservations/status` nazaj na prejšnje stanje.
  - Odšli: strežnik ob `completed` skrajša `end_at` na zdaj. Razveljavitev: `reservations/status` na `seated`, nato `reservations/update` z istimi `table_ids` in prvotnim `duration_minutes`, da se miza ne zamenja. Preverim v 2. fazi.
  - Naročila: `orders/status` nazaj na prejšnje stanje. Pozor: "Opravljeno" doda SMS v vrsto; razveljavitev SMS ne prekliče. Zato pri "Opravljeno" ni razveljavitve ali pa je samo pred iztekom 6 s, preden se klic sploh pošlje (zakasnjen klic). Predlagam zakasnjen klic.
- Service worker: CSS in JS imata različico v naslovu, `RAZLICICA` v `sw.js` ni treba povečati, če se seznam lupine ne spremeni.
- Ohranim: obvestila (`markSeen`, `startBadgePoll`), zvok (`setSound`, `beep`), osveževanje (20 s Dan, 10 s Naročila, 15 s značka), zaznavo zamud (10 in 30 min), gosta brez rezervacije, odjavo s `offClear` in zastavico `tm_odjava`, branje brez povezave (`BRANJE`, `offSave`, `setOffline`).
- Brez povezave: gumbi za spreminjanje ostanejo vidni, a onemogočeni z razlogom v pasu (zdaj vrnejo napako šele ob kliku). Preverim, da se `body.offline` uporablja dosledno.

## Vrstni red 2. faze

1. Skupno: barve in velikosti v `:root`, 44 px, pas obvestil, spodnji list za podrobnosti, obvestilo z "Razveljavi".
2. Dan.
3. Naročila.
4. Rezervacije.
5. Meni, Nastavitve, Tloris (sporočilo na telefonu), prijava.

Po vsakem pogledu: posnetki pri 375, 768, 1024, 1440 px, preizkus vseh dejanj, preizkus brez povezave, kratko poročilo.

## Podoba "Kava" (29. 11. 2026)

Vizualna podoba je zamenjana po Claude Design platnu "Tatjana Miza – Kava" (oblikovalni sistem, komponente in zasloni pri 375, 768 in 1440 px).

- Barve: kremna podlaga #F8F1E7, površina #FFFCF7, besedilo #2A1C13, pomožno #66503E, poudarek (cimet) #8B4A24 samo za glavno dejanje, rdeča #B3171D samo za zamudo in napake. Vsi pari besedilo/podlaga imajo kontrast nad 4,5 (najnižji 5,16).
- Pisave: Roboto Condensed (ure, naslovi), Roboto (vmesnik), prek Google Fonts; service worker jih shrani za delo brez povezave.
- Mize: privzeto mreža po conah (Notranjost, Terasa). Stanje vedno tudi z obliko: polna, dvojna, črtkana, pikčasta črta, polna površina, debela rdeča + beseda. Prostorski tloris ostane kot izbira "Tloris" od 700 px.
- Od 1000 px desna plošča: prevzemi dneva, ob izbiri rezervacije ali mize pa njene podrobnosti; obrazci (nova rezervacija, posadi) se odprejo v plošči. Pod 1000 px spodnji list.
- Nova rezervacija: proste ure kot gumbi (polne prečrtane, preverjene z `availability`), mize kot čipi.
- Naročila: čipi Aktivna / Prevzeta; na telefonu en seznam po uri, od 1000 px trije stolpci. Oznake gumbov ostanejo po Lukovem poteku (Predano kuhinji, Opravljeno, Prevzeto).
- Odstopanja od dizajna: iskanje na Dan ostane (dizajn ga nima); v vrstici zamujene rezervacije po 30 min ostane "Ni prišel" (rdeča obroba); vir in telefon ostaneta na kartici naročila (PLAN-NAROCILA.md); temne teme dizajn nima, zato je ni. Ikone aplikacije (PNG v `assets/icons`) so še zelene.

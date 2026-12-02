# SMS gostom

Stanje 1. 12. 2026. Koda je deployana. DIDWW: SMS trunk "Tatjana Miza SMS" (HTTP OUT, dovoljen IP 212.44.102.96) je ustvarjen, ime pošiljatelja `PriTatjani` (verifikacija "Pri Tatjani EU", HQV-862588, identiteta Nejc Perkon s.p., skupina 1 s Slovenijo) je oddano in povezano s trunkom, odobritev čaka (DIDWW ocena do 5 delovnih dni). Pravi SMS še ni bil poslan.

## Kaj gost prejme

Besedilo je brez šumnikov (en SMS do 160 znakov; s šumniki bi bil en SMS le 70 znakov). Ime restavracije je na začetku, ker ga gost pri pošiljatelju s številko sicer ne vidi.

| Kdaj | Primer |
|---|---|
| Nova rezervacija (Tatjana ali osebje, s telefonom) | `Gostilna Pri Tatjani: rezervacija potrjena za torek 1. 12. ob 19:00, 4 osebe. Koda CWQQUJ. Sprememba ali odpoved: 05 777 4121.` |
| Dan prej, med 10:00 in 20:00 (cron) | `Gostilna Pri Tatjani: opomnik na rezervacijo jutri, ponedeljek 30. 11. ob 19:30, 3 osebe. Ce ne morete priti, nas prosim poklicite: 05 777 4121.` |
| Novo naročilo za prevzem | `Gostilna Pri Tatjani: narocilo Q3TE prejeto. Prevzem danes, nedelja 29. 11. ob 21:00, skupaj 18,00 EUR.` |
| Kuhinja označi "Opravljeno" | `Gostilna Pri Tatjani: vase narocilo Q3TE je pripravljeno za prevzem.` |

Telefon restavracije v sporočilu je iz Nastavitve > Restavracija > Telefon (prazno: stavek izpade).

## Jezik (slovenščina, angleščina, italijanščina)

Vsako sporočilo je v enem od treh jezikov. Jezik se določi tako:
1. **Tatjana pošlje `lang`** (`sl`, `en` ali `it`) pri `ai/reservations`, `ai/orders` in `ai/reservations/change`: jezik, v katerem je gost klical (številka za angleščino, italijanščino, slovenščino).
2. Osebje lahko jezik izbere v obrazcu (rezervacija: Več možnosti > Jezik SMS; naročilo: Jezik SMS).
3. Brez izbire **po številki gosta**: +386 slovenščina, +39 italijanščina, vse druge angleščina.

Jezik se shrani v stolpec `lang` (reservations, orders; produkcijska baza ga dobi sama ob prvi rezervaciji). Velja tudi za opomnik dan prej. Tuji gostje dobijo telefon restavracije v mednarodni obliki (+386 5 777 4121).

| Jezik | Primer potrditve |
|---|---|
| sl | `Pri Tatjani: rezervacija potrjena za torek 1. 12. ob 19:00, 2 osebi. Koda DGASGC. Sprememba ali odpoved: 05 777 4121.` |
| en | `Pri Tatjani: reservation confirmed for Tuesday 1 Dec at 19:00, 2 people. Code GYDXL6. To change or cancel, call +386 5 777 4121.` |
| it | `Pri Tatjani: prenotazione confermata per martedì 1 dic alle 19:00, 2 persone. Codice RH65GB. Per modifiche o disdette: +386 5 777 4121.` |

Vsa so pod 160 znakov (en SMS). Italijanski naglasi (à è é ì ò ù) so v naboru GSM-7 in ostanejo.

**Za Tatjanin agent (tatjana_ai, ločen repozitorij):** pri klicu orodij za rezervacijo in naročilo dodaj polje `"lang": "sl" | "en" | "it"` glede na številko ali jezik pogovora. Brez polja se jezik določi po številki klicatelja.

## Pravila (lib/sms.php)

- Isti tip SMS za isto rezervacijo ali naročilo gre samo enkrat (tudi ob "Razveljavi" in ponovnem kliku).
- Samo mobilne številke: slovenske 030, 031, 040, 041, 049, 051, 064, 065, 068, 069, 070, 071 in tuje v obliki +… Stacionarne se ne pošljejo (stanje "Ni poslano").
- Največ 6 SMS na številko na dan in 300 na restavracijo na dan (zaščita pred zlorabo prek lažnih rezervacij, docs/VARNOST.md).
- Opomnik samo za potrjene rezervacije, narejene vsaj 12 ur prej (kdor je rezerviral danes za jutri, je potrditev pravkar dobil).
- Pošiljanje takoj po odgovoru strežnika. Če ponudnik ne odgovori ali vrne 429/5xx: ponovitev čez 2, 4, 8 … minut, največ 5 poskusov (cron). 400/401/403/415: trajna napaka, brez ponovitve.
- Ko je SMS v Nastavitvah izklopljen, se dogodki zapišejo s stanjem "izklopljeno" in ne pošljejo.
- Tabela `notifications` dobi nove stolpce sama ob prvem zagonu (cPanel nima SSH za migracijo).

Osebje vidi stanje v podrobnostih rezervacije (vrstica SMS) in v Nastavitve > SMS gostom (zadnja sporočila, testni SMS).

## Kaj je treba narediti (Luka)

### 1. Kaj DIDWW omogoča (preverjeno v konzoli 29. 11. 2026)
- Slovenske DIDWW številke (+386 5 777 41xx) **nimajo SMS** (ikoni SMS pri številkah sta sivi). Pošiljanje iz njih ne gre.
- **Pošiljanje iz številke (Long-code)** podpira samo prejemnike v Avstraliji, na Poljskem, v Portoriku, na Švedskem, Tajskem in v ZDA. **Slovenije ni**, zato tudi ena tuja (angleška, italijanska) številka za SMS slovenskim gostom ne pride v poštev.
- **Ime pošiljatelja (Alphanumeric)**: skupina 1 (27 držav, med njimi **Slovenija**, Avstrija, Hrvaška, Nemčija, Združeno kraljestvo, Francija), skupina 2 Češka, skupina 3 **Italija**. Italija zahteva identiteto z "Country of Incorporation" Italija, zato je za nas ni mogoče oddati: gostje z italijansko številko SMS ne dobijo (stanje "Napaka"), dokler ne najdemo druge poti (npr. tip "Carrier"). Ni podprto tudi: Španija, Belgija, ZDA.
- Ime: 2 do 11 znakov, samo a-z, A-Z, 0-9 (brez presledkov). Odobritev do 24 ur. Mesečnina 0 $, nastavitev 0 $, plača se na sporočilo (cenik "Download Pricelist" v obrazcu).
- Pogoj: poslovna identiteta (ime podjetja, davčna številka, zastopnik z imenom, telefonom in e-pošto, spletna stran) in izpolnjen obrazec "DIDWW A2P Campaign".
- Pošiljanje z imenom je enosmerno: gost ne more odgovoriti, zato je v sporočilu telefon restavracije.

### 2. DIDWW: HTTP OUT trunk
V DIDWW konzoli ustvari SMS trunk tipa HTTP OUT:
- **Allowed IP addresses**: zunanji IP cPanel strežnika (cPanel > Server Information > Shared IP Address).
- **Callback URL**: `https://kreativnisplet.si/miza/sms-callback.php?t=<callback_token>` (isti niz kot v config.php).
- Zapiši uporabnika in geslo trunka.
- Za končno stanje dostave (DELIVERED) prosi podporo, naj vklopi DLR.

### 3. Ime pošiljatelja
DIDWW > SMS > Sender ID Verifications > Alphanumeric > Create New: ime (npr. `PriTatjani`), ciljne države (skupina z Slovenijo), poslovna identiteta. Po odobritvi poveži verifikacijo s trunkom in isto ime vpiši v Nastavitve > SMS gostom > Ime pošiljatelja. Vsako ime je ločena verifikacija; za začetek zadostuje eno (pilotna restavracija ali skupno `TatjanaMiza`).

### 4. config.php na strežniku
V `public_html/miza/config.php` (ni v gitu) dodaj blok `sms` iz `config.sample.php`: `provider` => `didww`, uporabnik in geslo trunka, dolg naključen `callback_token`.

### 5. cPanel cron
cPanel > Cron Jobs > vsakih 5 minut:
```
php -q /home/UPORABNIK/public_html/miza/lib/cron.php >/dev/null 2>&1
```
Brez crona potrditve vseeno gredo (takoj po odgovoru), ne gredo pa opomniki in ponovitve.

### 6. Vklop in test
Nastavitve > SMS gostom: vklopi "Pošiljaj SMS gostom", vpiši ime pošiljatelja, Shrani. Nato "Pošlji test" na svojo številko. Stanje "Poslano" pomeni, da je DIDWW sprejel sporočilo; "Dostavljeno" pride s povratnim klicem DLR.

## Odprto
- GDPR: DIDWW je podobdelovalec (telefon gosta, besedilo). Preveri pogodbo o obdelavi in lokacijo obdelave (EU končna točka je že izbrana).
- Hramba: vrstice v `notifications` ostanejo; anonimizacija skupaj z rezervacijami (90 dni, cron iz docs/VARNOST.md) še ni narejena.
- SMS ob odpovedi ali spremembi rezervacije ni vklopljen (ni bil izbran).

# Design

<!-- impeccable:design-schema 1 -->

## Visual World

Sveriges Radios Just nu-flöde, med paneler på en kontrasterande sidbakgrund. Rött bär Just nu-prefixet; text och tunna avskiljare skapar listans struktur. Ljust eller mörkt läge följer systeminställningen.

## Color

Färgerna följer Sveriges Radios semantiska färgtoken:

| Roll | Ljust | Mörkt |
|---|---|---|
| Just nu-prefix | `#e32444` | `#f53152` |
| Text | `#050505` | `#f7f7f8` |
| Sekundär text | `#494b50` | `#acb1b9` |
| Panel | `#ffffff` | `#17191c` |
| Sidbakgrund | `#f1f2f4` | `#050505` |
| Linje och flytande knapp | `#e2e5e9` | `#303236` |
| Fokus | `#3c4c69` | `#adbcd8` |

## Typography

- All text använder systemets sans-serif, inte Sveriges Radios typsnitt srLab. Det är ett medvetet avsteg: srLab kräver tillstånd och skulle få arkivet att se officiellt ut.
- Rubriker: 16 px, 17 px från 640 px skärmbredd och 18 px från 1280 px. Radhöjden är alltid 24 px, som i Sveriges Radios panel.
- Rubriker och sidhuvudets titel har vikt 600 och teckenavståndet −0,02 em, vilket ger ungefär samma textbredd som srLab.
- Datumrubriker: 13 px/16 px.
- Sidhuvudets små texter: 12 px/16 px, eller 13 px/16 px från 640 px.

## Components

- Sidhuvud med ”Just nu: Sveriges Radio” som länk till sverigesradio.se, följt av när den senaste rubriken arkiverades.
- Datumrubrik med antal rubriker, ovanför panelen på sidbakgrunden. Antalet utelämnas tills det är känt, eftersom den sista dagen kan fortsätta bland äldre rubriker som inte har hämtats. Rubriker utan tidpunkt samlas under ”Datum saknas”.
- Tunn avskiljare mellan varje Just nu-rad, med 12 px luft över och under.
- Rader med datum och källänk är klickbara; övriga visas som text.
- Dämpad text i sidhuvudet om att arkivet är inofficiellt. Den ligger inte längst ner, eftersom flödet laddar fler rubriker vid scroll. ”Inofficiellt arkiv” länkar till GitHub-repot och ”sverigesradio.se” till webbplatsen. Länkarna är alltid understrukna, har samma färg som texten och saknar hover-effekt.
- Flytande rund knapp för notiser i nedre högra hörnet, utan synlig text: Material Symbols ”campaign”, 24 px i en cirkel på 56 px utan kant och skugga. Bakgrunden har linjefärgen i både ljust och mörkt läge. Den ligger kvar när sidan scrollas.
- Ingen masthead, sök, hero eller sektionstitel.

## Layout

- Måtten följer Just nu-panelen på sverigesradio.se. Webbplatsens sidhuvud, logotyp, navigering och blå avsnittslinjer efterliknas inte.
- Under 640 px går panelerna från kant till kant. Från 640 px har de 16 px yttre padding på sidorna.
- Innehållet är högst 763 px brett, som Sveriges Radios panel, och centrerat. Centreringen är ett medvetet avsteg: där ligger panelen till vänster om en sidokolumn, som saknas här.
- Text har 16 px sidpadding, eller 24 px från 640 px.
- Notisknappen följer fönstrets hörn, inte innehållets kant.
- Datumrubriken fäster längst upp medan dess datumgrupp visas.

## States

- Rubriken visas i två textspan: prefixet i rött och notisen i textfärgen.
- När en rubrik i flödet bryts över flera rader börjar varje rad under notistextens första bokstav, inte under prefixet. Det gäller alla skärmbredder. Det är ett medvetet avsteg: i Sveriges Radios panel börjar nya rader under prefixet.
- Offline, eller när flödet inte kan uppdateras, visas en panel ovanför flödet om att rubrikerna är de senast hämtade.
- När besökaren återvänder till en öppen sida laddas den om, utan meddelande, om det finns nya rubriker. Scrollpositionen kan då gå förlorad. Annars, eller om kontrollen misslyckas, ligger flödet och scrollpositionen kvar. Panelen om senast hämtade rubriker försvinner när kontrollen visar att flödet är aktuellt.
- Om inga rubriker kan laddas visas en enkel textrad.
- Notisknappen har konturikon i sekundär textfärg när notiser är av och fylld ikon i Just nu-rött när de är på. Den har ingen hover-effekt. Skärmläsare får namn och läge. Tillstånd efterfrågas först vid klick.
- Om notiser inte kan slås på eller av behåller knappen sitt läge och inget felmeddelande visas. Där notiser inte stöds, till exempel på iPhone och iPad innan sidan har lagts till på hemskärmen, visas ingen knapp.
- Den installerade appens ikon får ett märke när en notis kommer. Det är alltid siffran 1 och räknar inte rubriker, eftersom iOS inte visar märken utan siffra. Det försvinner när flödet visar rubriken, eller när notiser stängs av, men inte när notisen avfärdas eller klickas. Det ligger kvar när bara de senast hämtade rubrikerna visas offline. Utseendet styrs av operativsystemet. Där märken inte stöds fungerar allt annat som vanligt.
- Källänkar öppnas i nytt fönster och har tydligt fokus.

## Motion

- Ingen sekvensanimation.
- Hover på en länkad rubrik visar understrykning på notistexten, inte på prefixet.
- Inget rör sig, så reducerad rörelse kräver ingen anpassning.

## Responsive

- Brytpunkterna är Sveriges Radios: 640 px och 1280 px. Marginaler och textstorlek anpassas; radstrukturen är oförändrad.
- Ingen horisontell scroll.

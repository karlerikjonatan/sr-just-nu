# Design

<!-- impeccable:design-schema 1 -->

## Visual World

Sveriges Radio-flödet för Just nu:, med paneler på en kontrasterande sidbakgrund. Rött bär Just nu-prefixet; text och tunna avskiljare skapar listans struktur. Ljust eller mörkt läge följer systeminställningen.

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

- Samtliga rubriker använder sans-serif.
- Primärt typsnitt: system sans-serif.
- Rubriken har 18 px/22 px på desktop och 16 px/20 px på mobil.

## Components

- Datumrubrik ovanför panelen på kontrasterande bakgrund.
- Tunn avskiljare mellan varje Just nu-rad.
- Rader med datum och källänk är klickbara; övriga rubriker visas som text.
- Dämpad text i sidhuvudet om att arkivet är inofficiellt. Den ligger inte längst ner, eftersom flödet laddar fler rubriker vid scroll. Länken till sverigesradio.se är alltid understruken, har samma färg som texten och saknar hover-effekt.
- Flytande rund knapp för notiser i nedre högra hörnet, utan synlig text: Material Symbols ”campaign”, 24 px i en cirkel på 56 px utan kant och skugga. Bakgrunden har linjefärgen i både ljust och mörkt läge. Den ligger kvar när sidan scrollas.
- Ingen masthead, sök, hero eller sektionstitel.

## Layout

- Flödespanelerna fyller tillgänglig bredd utan maxbredd, med 16 px yttre padding upptill och på sidorna.
- Panelernas text har 24 px sidpadding, eller 16 px på smala skärmar.
- Datumrubriken fäster längst upp medan dess datumgrupp visas.

## States

- Rubriken visas i två textspan för rött prefix och svart notis.
- Arkivfel visas som en enkel vit textnotis.
- Notisknappen har konturikon i sekundär textfärg när notiser är av och fylld ikon i Just nu-rött när de är på. Den har ingen hover-effekt. Skärmläsare får namn och läge. Tillstånd efterfrågas först vid klick.
- Om notiser inte kan slås på eller av behåller knappen sitt läge och inget felmeddelande visas. Där notiser inte stöds, till exempel på iPhone och iPad innan sidan har lagts till på hemskärmen, visas ingen knapp.
- Källlänkar öppnas i nytt fönster och har tydligt fokus.

## Motion

- Ingen sekvensanimation.
- Hover visar understrykning på notistexten.
- Reducerat rörelsemönster kräver ingen anpassning.

## Responsive

- På mobil anpassas marginaler och typsnitt men radstruktur är oförändrad.
- Inga horisontella överflöden.

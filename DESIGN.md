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
| Linje | `#e2e5e9` | `#303236` |
| Knappkant | `#494b50` | `#acb1b9` |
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
- Knapp i sidhuvudet, under texten om att arkivet är inofficiellt, som slår på och av notiser. Den har panelfärgad bakgrund, tunn knappkant, raka hörn och är minst 44 px hög. Under den står att notiserna inte skickas av Sveriges Radio.
- Ingen masthead, sök, hero eller sektionstitel.

## Layout

- Flödespanelerna fyller tillgänglig bredd utan maxbredd, med 16 px yttre padding upptill och på sidorna.
- Panelernas text har 24 px sidpadding, eller 16 px på smala skärmar.
- Datumrubriken fäster längst upp medan dess datumgrupp visas.

## States

- Rubriken visas i två textspan för rött prefix och svart notis.
- Arkivfel visas som en enkel vit textnotis.
- Notisknappen heter ”Få notiser” eller ”Stäng av notiser”. Resultat och fel visas som text under den. Tillstånd efterfrågas först vid klick.
- Knappen ersätts av en förklaring när notiser är blockerade, eller när sidan måste läggas till på hemskärmen på iPhone och iPad. I webbläsare utan stöd visas ingenting.
- Källlänkar öppnas i nytt fönster och har tydligt fokus.

## Motion

- Ingen sekvensanimation.
- Hover visar understrykning på notistexten.
- Reducerat rörelsemönster kräver ingen anpassning.

## Responsive

- På mobil anpassas marginaler och typsnitt men radstruktur är oförändrad.
- Inga horisontella överflöden.

# Design

<!-- impeccable:design-schema 1 -->

## Visual World

Sveriges Radio-flödet för Just nu:, återskapat som ett vitt block på grå sidbakgrund. Rött bär Just nu-prefixet; svart text och tunna grå avskiljare skapar listans struktur.

## Color

- Rött Just nu-prefix: `#e32444`
- Svart text: `#050505`
- Vit panel: `#ffffff`
- Grå sidbakgrund: `#f1f2f4`
- Linje: `#d8dadd`
- Fokusblå: `#006fbb`

## Typography

- Samtliga rubriker använder sans-serif.
- Primärt typsnitt: system sans-serif.
- Just nu-prefixet och rubriken har 17 px/21 px på desktop och 16 px/20 px på mobil.

## Components

- Vit block på grå bakgrund.
- Tunn avskiljare mellan varje Just nu-rad.
- Rader med datum och källänk är klickbara; övriga rubriker visas som text.
- Ingen masthead, sök, hero eller sektionstitel.

## Layout

- Huvudkolumn är 800 px bred på desktop.
- Vit flödesblock är 736 px bred med 24 px sidmarginal.
- Mobil använder 8–16 px yttre marginal och samma vita panel.

## States

- Rubriken visas i två textspan för rött prefix och svart notis.
- Arkivfel visas som en enkel vit textnotis.
- Källlänkar öppnas i nytt fönster och har tydligt fokus.

## Motion

- Ingen sekvensanimation.
- Hover visar understrykning på notistexten.
- Reducerat rörelsemönster kräver ingen anpassning.

## Responsive

- På mobil anpassas marginaler och typsnitt men radstruktur är oförändrad.
- Inga horisontella överflöden.

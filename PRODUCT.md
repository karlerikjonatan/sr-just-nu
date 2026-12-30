# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Besökare som snabbt vill följa historiska "Just nu:"-notiser från Sveriges Radio.

## Product Purpose

Ett automatiskt arkiv över Just nu-notiser från Sveriges Radios webbplats, sverigesradio.se.

## Positioning

Ett enkelt, kronologiskt svenskt nyhetsarkiv i Sveriges Radios stil.

## Operating Context

Statisk GitHub Pages-sida. Data hämtas från `docs/archive.json`; varje post kan länka till Sveriges Radios källartikel.

## Capabilities and Constraints

- Arkiverar unika rubriker.
- Behåller rubriker som bakgrundsbundna data.
- Skickar pushnotiser om nya rubriker till besökare som själva har slagit på dem.
- Webbplatsen har ingen server och inget ramverk. Undantaget är en Cloudflare Worker med en databas som bara lagrar pushprenumerationer.
- Sidvisningar räknas med Cloudflare Web Analytics, utan kakor och utan att besökare identifieras. Sidan ska fungera lika bra när skriptet blockeras.
- Ny designfil ska kunna fungera utan bilder.

## Brand Commitments

- Sveriges Radio som produktkontext och namn.
- Tydligt att arkivet är inofficiellt och inte drivs av Sveriges Radio.
- SR:s vita yta, svarta text, röda nyhetsmarkeringar och robusta sansserif-typsnitt.
- Rättvis, tät och lättläst nyhetsinformation.

## Evidence on Hand

- `docs/archive.json`: kanonisk textbaserad datakälla.
- `docs/index.html`: textbaserat flöde.

## Product Principles

- Text före bild.
- Senaste uppdatering synlig först.
- Tillgänglighet och mobilbeteende före dekor.

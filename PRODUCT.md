# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Besökare som snabbt vill följa eller söka historiska "Just nu:"-notiser från Sveriges Radio.

## Product Purpose

Ett automatiskt arkiv som samlar just nu-notiser som text och gör dem sökbara och läsbara, utan att förlita sig på skärmdumpar.

## Positioning

En enkel, kronologisk svensk nyhetsarchive i Sveriges Radios utgångsläge.

## Operating Context

Statisk GitHub Pages-sida. Data hämtas från `docs/archive.json`; varje post kan länka till Sveriges Radios källartikel.

## Capabilities and Constraints

- Arkiverar unika rubriker.
- Vårdar rubriksjusteringar som bakdata.
- Ingen server, databas eller ramverk.
- Ny designfil ska kunna fungera utan bilder.

## Brand Commitments

- Sveriges Radio som produktkontext och namn.
- SR:s vita yta, svarta text, röda nyhetsmarkeringar och robusta sansserif-typsnitt.
- Rättvis, tät och lättläst nyhetsinformation.

## Evidence on Hand

- `docs/archive.json`: kanonisk textbaserad datakälla.
- `docs/analytics/index.html`: befintlig analysyta.
- `docs/wrapped/index.html`: befintlig visualiseringsyta i annan design.
- `/docs/index.html`: befintlig skärmdumpsbaserad galleri.

## Product Principles

- Text före bild.
- Senaste uppdatering synlig först.
- Söktrafik och direktlänkar ska fungera utan JavaScript-kondition.
- Tillgänglighet och mobilbeteende före dekor.

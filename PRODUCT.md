# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Besökare som snabbt vill se de senaste Just nu-rubrikerna från Sveriges Radio, eller bläddra bland äldre.

## Product Purpose

Ett inofficiellt arkiv över Just nu-rubriker från Sveriges Radios webbplats, sverigesradio.se.

## Positioning

Ett enkelt, kronologiskt svenskt nyhetsarkiv i Sveriges Radios stil.

## Operating Context

Statisk GitHub Pages-sida. De 100 senaste rubrikerna läses från `docs/recent.json`, äldre från `docs/archive.json` vid scroll. En rubrik kan länka till källartikeln hos Sveriges Radio.

## Capabilities and Constraints

- Arkiverar varje rubrik en gång och ändrar den inte i efterhand. Samma rubriktext arkiveras igen bara när den länkar till en annan artikel, och visas då som vilken ny rubrik som helst.
- Tidpunkten anger när rubriken först observerades, inte när den publicerades. Äldre rubriker saknar tidpunkt och länk.
- Går att installera på hemskärmen och visar de senast hämtade rubrikerna offline.
- Söker efter nya rubriker när besökaren återvänder till en redan öppen sida.
- Skickar pushnotiser om nya rubriker till besökare som själva har slagit på dem. När en rubrik om samma artikel formuleras om ersätter den nya notisen den tidigare, om den fortfarande visas.
- Markerar den installerade appens ikon när rubriker har kommit sedan besökaren senast såg arkivet. Märket är alltid siffran 1 och räknar inte rubriker, så att en dags frånvaro inte ser ut som en hög att beta av.
- Webbplatsen har ingen server och inget ramverk. Undantaget är en Cloudflare Worker med en databas som bara lagrar pushprenumerationer.
- Sidvisningar räknas med Cloudflare Web Analytics, utan kakor och utan att besökare identifieras. Sidan ska fungera lika bra när skriptet blockeras.
- Gränssnittet ska fungera utan bilder.

## Brand Commitments

- Sveriges Radio som produktkontext och namn.
- Tydligt att arkivet är inofficiellt och inte drivs av Sveriges Radio.
- SR:s vita yta, svarta text, röda nyhetsmarkeringar och robusta sansserif-typsnitt.
- Rättvis, tät och lättläst nyhetsinformation.

## Evidence on Hand

- `docs/archive.json`: hela arkivet och den kanoniska datakällan.
- `docs/index.html`: hela webbplatsen.

## Product Principles

- Text före bild.
- Senaste rubriken först.
- Tillgänglighet och mobilbeteende före dekor.

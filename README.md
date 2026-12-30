# sr-just-nu

Ett automatiskt arkiv över Just nu-notiser från Sveriges Radios webbplats, [sverigesradio.se](https://www.sverigesradio.se/).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

1. Ett externt schemalagt anrop startar en process i GitHub Actions flera gånger om dagen.
2. Processen läser rubrikerna på Sveriges Radios webbplats och sparar nya Just nu-notiser i `docs/`.
3. GitHub Pages publicerar arkivet som en webbplats, med de senaste rubrikerna först.
4. Processen skickar en pushnotis om varje ny rubrik till dem som har slagit på notiser.

Webbplatsen kan installeras på hemskärmen och visar de senast hämtade rubrikerna även offline. Äldre rubriker hämtas när de behövs och kräver internetanslutning, om de inte redan har laddats under besöket.

## Notiser

Megafonen nere till höger på webbplatsen slår på pushnotiser om nya rubriker. På iPhone och iPad måste webbplatsen först läggas till på hemskärmen. Notiserna skickas av arkivet, inte av Sveriges Radio.

Notisen kommer strax efter att rubriken har arkiverats. Ett klick öppnar artikeln, eller arkivet om rubriken saknar länk. När en rubrik om samma artikel formuleras om ersätter den nya notisen den tidigare, om den fortfarande visas.

Det som lagras är webbläsarens pushadress och de nycklar som krypterar notiserna. Uppgifterna tas bort när notiserna stängs av med samma knapp. Om det inte går just då tas de bort efter att pushtjänsten har meddelat att adressen har upphört.

## Data

Rubrikerna finns som JSON och kan hämtas direkt:

- [`recent.json`](https://karlerikjonatan.github.io/sr-just-nu/recent.json): de senaste 100 rubrikerna.
- [`archive.json`](https://karlerikjonatan.github.io/sr-just-nu/archive.json): hela arkivet.

Tidpunkter och artikellänkar finns från och med den 16 oktober 2026. Tidpunkten anger när rubriken först observerades, inte när den publicerades. Formatet beskrivs i [`llms.txt`](docs/llms.txt).

## Rättigheter

Ett inofficiellt arkiv som inte drivs av Sveriges Radio. Rubrikerna kommer från [sverigesradio.se](https://www.sverigesradio.se/), och eventuella rättigheter till dem tillhör Sveriges Radio.

## Utveckling

Kräver Node.js; GitHub Actions använder version 26.

```sh
npm ci
npm test
```

`node index.js` hämtar rubriker från den riktiga webbplatsen och uppdaterar filerna i `docs/`. Mer om koden finns i [`AGENTS.md`](AGENTS.md).

`notify.js` skickar pushnotiserna från GitHub Actions. Prenumerationerna lagras av en Cloudflare Worker, som beskrivs i [`push-worker/README.md`](push-worker/README.md).

Sidvisningar räknas med [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/), utan kakor. Statistiken visas i Cloudflares kontrollpanel under Web Analytics.

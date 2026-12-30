# sr-just-nu

Ett automatiskt arkiv över Just nu-notiser från Sveriges Radios webbplats, [sverigesradio.se](https://www.sverigesradio.se/).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

1. Ett externt schemalagt anrop startar en process i GitHub Actions flera gånger om dagen.
2. Processen läser rubrikerna på Sveriges Radios webbplats och sparar nya Just nu-notiser i `docs/`.
3. GitHub Pages publicerar arkivet som en webbplats, med de senaste rubrikerna först.

Webbplatsen kan installeras på hemskärmen och visar de senast hämtade rubrikerna även offline. Äldre rubriker hämtas när de behövs och kräver internetanslutning, om de inte redan har laddats under besöket.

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

Pushnotiser är under uppbyggnad. Prenumerationerna hanteras av en Cloudflare Worker som beskrivs i [`push-worker/README.md`](push-worker/README.md).

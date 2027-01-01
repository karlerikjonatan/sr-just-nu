# sr-just-nu

Ett automatiskt arkiv över Just nu-notiser från Sveriges Radios webbplats, [sverigesradio.se](https://www.sverigesradio.se/).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

1. Ett externt schemalagt anrop startar en process i GitHub Actions var femte minut.
2. Processen läser rubrikerna på Sveriges Radios startsida och sparar nya Just nu-notiser i `docs/`.
3. GitHub Pages publicerar arkivet som en webbplats, med de senaste rubrikerna först.
4. Processen skickar en pushnotis om varje ny rubrik till dem som har slagit på notiser.

```mermaid
flowchart TD
    cron["cron-job.org"] -->|"startar var femte minut"| actions["GitHub Actions"]
    sr["sverigesradio.se"] -->|"rubriker"| actions
    actions -->|"sparar nya rubriker"| docs[("JSON i docs/")]
    docs --> pages["GitHub Pages"]
    pages -->|"webbplats och data"| browser["Besökarens webbläsare"]
    browser -->|"slår på eller av notiser"| worker[("Cloudflare Worker")]
    worker -->|"pushprenumerationer"| actions
    actions -->|"nya rubriker"| push["Webbläsarens pushtjänst"]
    push -->|"pushnotis"| browser
```

Webbplatsen kan installeras på hemskärmen och visar de senast hämtade rubrikerna, högst 100, även offline. Äldre rubriker hämtas vid scroll och kräver internetanslutning.

## Notiser

Megafonen nere till höger på webbplatsen slår på pushnotiser om nya rubriker. På iPhone och iPad måste webbplatsen först läggas till på hemskärmen. Notiserna skickas av arkivet, inte av Sveriges Radio.

Notisen kommer strax efter att rubriken har arkiverats. Ett klick öppnar artikeln, eller arkivet om rubriken saknar länk. När en rubrik om samma artikel formuleras om ersätter den nya notisen den tidigare, om den fortfarande visas.

Om webbplatsen är installerad får appikonen ett märke utan siffra när en ny rubrik har kommit, på enheter som stöder det. Märket ligger kvar även om notisen avfärdas, och försvinner när rubriken visas i arkivet eller när notiserna stängs av. Tidpunkten som behövs för det sparas bara på enheten.

Det som lagras på servern är webbläsarens pushadress och de nycklar som krypterar notiserna. Uppgifterna tas bort när notiserna stängs av med samma knapp, eller senare när pushtjänsten meddelar att adressen har upphört.

## Data

Rubrikerna finns som JSON och kan hämtas direkt:

- [`recent.json`](https://karlerikjonatan.github.io/sr-just-nu/recent.json): de 100 senaste rubrikerna.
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

`node index.js` hämtar rubriker från den riktiga webbplatsen och uppdaterar JSON-filerna i `docs/`. Då behövs även webbläsaren som `npm ci` laddar ner. Mer om koden finns i [`AGENTS.md`](AGENTS.md).

Insamlingen startas av [cron-job.org](https://cron-job.org/), som var femte minut anropar GitHubs API och kör arbetsflödet [`archive.yml`](.github/workflows/archive.yml). Schemat ligger i cron-job.org, inte i det här repot.

`notify.js` skickar pushnotiserna från GitHub Actions. Prenumerationerna lagras av en [Cloudflare Worker](https://developers.cloudflare.com/workers/), som beskrivs i [`push-worker/README.md`](push-worker/README.md).

Sidvisningar räknas med [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/), utan kakor. Statistiken visas i Cloudflares kontrollpanel under Web Analytics.

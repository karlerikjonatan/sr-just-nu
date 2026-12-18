# sr-just-nu

Ett arkiv för Just nu-notiser på [Sveriges Radio](https://www.sverigesradio.se).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

- En automatiserad process kontrollerar Sveriges Radios webbplats.
- Nya rubriker sparas i `docs/archive.json`.
- `docs/recent.json` uppdateras samtidigt och innehåller de första 100 rubrikerna i flödet. Äldre poster hämtas först när de behövs.
- Samma rubrik sparas bara en gång.
- Webbplatsen i `docs/index.html` visar rubrikerna som ett enkelt nyhetsflöde.
- Webbplatsen kan installeras på hemskärmen och visar de senaste sparade rubrikerna offline. En notis visar när flödet inte kan uppdateras; äldre poster kan bara visas offline om de redan har laddats under det pågående besöket.
- Rubrikerna visas från nyast till äldst när tid och länk finns.
- Sök rubriker och filtrera på ett lokalt datumintervall. Hela arkivet hämtas först när sökning eller filtrering används; rubriker utan datum ingår i sökningar men inte i datumfilter.

Processen körs i GitHub Actions och startas med ett externt
tidstyrt anrop. GitHub Actions sparar sedan nya ändringar i arkivet.

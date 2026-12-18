# sr-just-nu

Ett automatiskt arkiv över rubriker som börjar med **"Just nu:"** på
[Sveriges Radio](https://www.sverigesradio.se).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

- En automatiserad process kontrollerar Sveriges Radios webbplats.
- Nya rubriker sparas i `docs/archive.json`.
- Samma rubrik sparas bara en gång.
- Webbplatsen i `docs/index.html` visar rubrikerna som ett enkelt nyhetsflöde.
- Rubrikerna visas från nyast till äldst när tid och länk finns.

Processen körs automatiskt i GitHub Actions och startas med ett externt
tidstyrt anrop. GitHub Actions sparar sedan nya ändringar i arkivet.

## Kör lokalt

Du behöver Node.js 22.12 eller nyare.

```bash
npm ci
node index.js
npm test
```

Kommandot `node index.js` hämtar den aktuella sidan och kan uppdatera
`docs/archive.json`.

För att visa webbplatsen lokalt kan du starta en enkel webbserver i `docs`:

```bash
cd docs
python3 -m http.server 8000
```

Öppna sedan http://localhost:8000 i en webbläsare.

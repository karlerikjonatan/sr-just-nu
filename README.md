# sr-just-nu

Ett arkiv för Just nu-notiser på [Sveriges Radio](https://www.sverigesradio.se).

**Arkivet:** https://karlerikjonatan.github.io/sr-just-nu/

## Så fungerar det

- En automatiserad process kontrollerar Sveriges Radios webbplats.
- Nya rubriker sparas i `docs/archive.json`.
- `docs/recent.json` uppdateras samtidigt och innehåller de första 100 rubrikerna i flödet. Äldre poster hämtas först när de behövs.
- Samma rubrik sparas bara en gång.
- Webbplatsen i `docs/index.html` visar rubrikerna som ett enkelt nyhetsflöde.
- Webbplatsen kan installeras på hemskärmen och visar de senaste rubrikerna offline.
- Rubrikerna visas från nyast till äldst när tid och länk finns.

Processen körs i GitHub Actions och startas med ett externt
tidstyrt anrop. GitHub Actions sparar sedan nya ändringar i arkivet.

## Lägg till på hemskärmen

- **iPhone/iPad:** Öppna sidan i Safari, tryck på Dela och välj Lägg till på hemskärmen. Aktivera Öppna som webbapp om alternativet visas. Om valet saknas, rulla ned i delningsmenyn och lägg till det via Redigera åtgärder. Andra webbläsare kan ha motsvarande val i sin delningsmeny.
- **Android:**
  - **Chrome:** Öppna menyn och välj Installera app eller Lägg till på startskärmen.
  - **Firefox:** Öppna menyn och välj Installera.
  - **Samsung Internet:** Öppna menyn, välj Lägg till sida i och sedan Hemskärm.
  - **Opera:** Öppna menyn och välj Lägg till och sedan Hemskärm.
  - **Edge:** Öppna menyn och välj Lägg till på telefonen eller Installera app.
- **Chrome på dator:** Välj installationsikonen i adressfältet eller Installera sidan som app i menyn. Stöds på Windows, macOS, Linux och ChromeOS.
- **Edge på dator:** Välj installationsikonen i adressfältet eller Installera den här webbplatsen som en app i menyn. Stöds på Windows, macOS och Linux.
- **Brave på dator:** Välj installationsikonen eller Installera i menyn. Stöds på Windows, macOS och Linux.
- **Vivaldi på dator:** Högerklicka på fliken och välj Progressive Web Apps > Installera. Stöds på Windows, macOS och Linux.
- **Safari på Mac:** Välj Arkiv > Lägg till i Dock (macOS Sonoma 14 eller senare).
- **Firefox på Windows:** Välj Lägg till flik i aktivitetsfältet (Firefox 143 eller senare, eller 150 eller senare om Firefox installerats via Microsoft Store).

Installationsalternativ och menytexter kan variera mellan versioner och språk.
Om webbläsaren saknar ett installationsval, spara sidan som bokmärke eller skapa
en genväg från webbläsarens meny. En genväg öppnas i webbläsaren; en app som
installerats via webbläsaren öppnas i ett eget fönster. De senast hämtade
rubrikerna finns tillgängliga offline efter att sidan har laddats en gång.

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

# Prenumerationer för pushnotiser

En Cloudflare Worker med en D1-databas som sparar webbläsarnas pushprenumerationer. Den skickar inga notiser; det gör `notify.js` i GitHub Actions.

Det som sparas är webbläsarens pushadress och dess två krypteringsnycklar. Prenumerationen tas bort när besökaren stänger av notiser eller när pushtjänsten svarar att den inte längre finns.

## Driftsättning från början

Workern är redan i drift. Stegen behövs bara för att sätta upp den på nytt; se annars [Ändringar](#ändringar).

Workern hanteras med Cloudflares kommandoradsverktyg [`cf`](https://developers.cloudflare.com/cf/) och konfigureras i `cloudflare.config.ts`. `cf` använder i sin tur Wrangler för att bygga den, så båda installeras. Det kräver ett Cloudflare-konto; gratisplanen räcker.

Kör kommandona i en egen terminal, i `push-worker/`.

1. Installera verktygen och logga in:

   ```sh
   npm ci
   npx cf auth login
   ```

2. Skapa databasen. `--jurisdiction eu` gör att uppgifterna lagras inom EU och kan inte ändras i efterhand:

   ```sh
   npx cf d1 create --name sr-just-nu-push --jurisdiction eu
   ```

   Ange databasens id från svaret som `id` i `cloudflare.config.ts` och checka in ändringen. Id:t är inte hemligt. Det är också `DATABAS-ID` i kommandona nedan.

3. Skapa tabellen:

   ```sh
   npx cf d1 migrations apply DATABAS-ID
   ```

4. Skapa en API-token i `.env`, som ignoreras av Git, och driftsätt:

   ```sh
   echo "API_TOKEN=$(openssl rand -hex 32)" > .env
   npx cf deploy --secrets-file .env
   ```

   Spara Workerns adress från svaret.

5. Lägg in samma token i GitHub:

   ```sh
   sed 's/^API_TOKEN=//' .env | gh secret set PUSH_API_TOKEN
   ```

6. Skapa VAPID-nycklar från repots rot, spara dem i en lösenordshanterare och lägg in dem i GitHub. `gh` frågar efter värdena:

   ```sh
   cd ..
   npx web-push generate-vapid-keys
   gh variable set VAPID_PUBLIC_KEY
   gh secret set VAPID_PRIVATE_KEY
   ```

7. Kontrollera att Workern svarar med `401`, vilket betyder att den är igång och att listan är skyddad:

   ```sh
   curl -i https://WORKERNS-ADRESS/subscriptions
   ```

8. Ange Workerns adress och den publika VAPID-nyckeln som `workerUrl` och `vapidPublicKey` i `docs/index.html`. De måste vara samma som i GitHub.

9. Slå på utskicken genom att ange Workerns adress, utan avslutande snedstreck:

   ```sh
   gh variable set PUSH_WORKER_URL
   ```

Så länge `PUSH_WORKER_URL` saknas skickas inga notiser. Byt inte VAPID-nycklar i onödan: befintliga prenumerationer slutar då att fungera.

## Ändringar

- `npm run check` bygger Workern och kontrollerar konfigurationen utan att driftsätta.
- `npm run dev` startar Workern lokalt med en lokal databas. Kör först `npx cf d1 migrations apply DATABAS-ID --local`.
- `npm run deploy` driftsätter en ny version. Hemligheten i Cloudflare behöver inte skickas med igen.
- Ändra tabellen genom att lägga till en ny numrerad fil i `migrations/`, inte genom att ändra en som redan har körts.

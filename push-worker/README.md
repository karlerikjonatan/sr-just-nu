# Prenumerationer för pushnotiser

En Cloudflare Worker med en D1-databas som sparar webbläsarnas pushprenumerationer. Den skickar inga notiser; det gör `notify.js` i GitHub Actions.

Det som sparas är webbläsarens pushadress och dess två krypteringsnycklar. Prenumerationen tas bort när besökaren stänger av notiser eller när pushtjänsten svarar att den inte längre finns.

## Driftsättning

Kör i `push-worker/`:

```sh
npx wrangler login
npx wrangler d1 create sr-just-nu-push   # klistra in database_id i wrangler.jsonc
npx wrangler d1 execute sr-just-nu-push --remote --file schema.sql
npx wrangler deploy
openssl rand -hex 32                     # skapa PUSH_API_TOKEN
npx wrangler secret put API_TOKEN        # samma värde som PUSH_API_TOKEN
npx web-push generate-vapid-keys
```

Lägg sedan in följande i GitHub under Settings → Secrets and variables → Actions:

| Typ | Namn | Värde |
|---|---|---|
| Secret | `PUSH_API_TOKEN` | Samma värde som Workerns `API_TOKEN` |
| Secret | `VAPID_PRIVATE_KEY` | Den privata VAPID-nyckeln |
| Variable | `VAPID_PUBLIC_KEY` | Den publika VAPID-nyckeln |
| Variable | `PUSH_WORKER_URL` | Workerns adress, utan avslutande snedstreck |

Lägg in `PUSH_WORKER_URL` sist. Så länge den saknas skickas inga notiser. Byt inte VAPID-nycklar i onödan: befintliga prenumerationer slutar då att fungera.

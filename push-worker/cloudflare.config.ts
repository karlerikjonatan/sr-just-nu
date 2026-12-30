import { bindings, defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "sr-just-nu-push",
    compatibilityDate: "2026-12-01",
    entrypoint: "index.mjs",
    workersDev: true,
    env: {
      ALLOWED_ORIGIN: bindings.text("https://karlerikjonatan.github.io"),
      API_TOKEN: bindings.secret(),
      DB: bindings.d1({
        name: "sr-just-nu-push",
        // Replace with the id printed by `cf d1 create`.
        id: "00000000-0000-0000-0000-000000000000",
      }),
      RATE_LIMITER: bindings.rateLimit({
        namespace: "1001",
        simple: {
          limit: 20,
          period: 60,
        },
      }),
    },
  },
});

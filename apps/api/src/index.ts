import { loadEnv } from "@oncontrol/config";

import { buildApp } from "./app";

const env = loadEnv();
const app = buildApp({ env });

async function shutdown(signal: string): Promise<void> {
  app.log.info({ signal }, "encerrando API");
  await app.close();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}

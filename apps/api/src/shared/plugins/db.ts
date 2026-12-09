import fp from "fastify-plugin";

import { createDb } from "@oncontrol/db";

/**
 * Plugin de conexão com o banco de dados.
 *
 * Cria o cliente Drizzle/postgres.js, expõe `app.db` e encerra a conexão no
 * hook `onClose` para que o pool seja liberado ao fechar a aplicação.
 */

export interface DbPluginOptions {
  url: string;
}

export const dbPlugin = fp(async (app, opts: DbPluginOptions) => {
  const { db, client } = createDb(opts.url);
  app.decorate("db", db);
  app.addHook("onClose", async () => {
    await client.end();
  });
});

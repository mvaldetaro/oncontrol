import type { FastifyInstance, FastifyReply } from "fastify";

import type { AppEnv } from "@oncontrol/config";
import { durationToSeconds } from "@oncontrol/config";
import type { UserId } from "@oncontrol/domain-types";

/**
 * Sessão autenticada: cookie `token` com o JWT assinado.
 *
 * A sessão é deslizante: o cookie é gravado no login/registro e re-emitido a
 * cada requisição autenticada (ver `requireAuth`), de modo que a janela de
 * inatividade é `JWT_EXPIRES_IN`, contada a partir da última atividade.
 */

/**
 * Assina o JWT de sessão e o grava no cookie `token`.
 *
 * `reply.jwtSign` apenas assina e retorna o token; o cookie precisa ser gravado
 * explicitamente via `reply.setCookie` (a opção `cookie` do plugin só orienta a
 * LEITURA do token em `request.jwtVerify`).
 *
 * O flag `secure` é ligado somente em produção: em desenvolvimento/HTTP local o
 * cookie seria descartado pelo navegador e os testes (que rodam via `inject`)
 * também ficariam sem o `Set-Cookie` correspondente. O `maxAge` acompanha o
 * `JWT_EXPIRES_IN` (conversão em {@link durationToSeconds}) para cookie e token
 * expirarem juntos.
 */
export function setSessionCookie(
  app: FastifyInstance,
  reply: FastifyReply,
  userId: UserId,
  env: AppEnv,
): void {
  const token = app.jwt.sign({ sub: userId });
  const maxAge = durationToSeconds(env.JWT_EXPIRES_IN);
  reply.setCookie("token", token, {
    httpOnly: true,
    path: "/",
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    ...(maxAge === undefined ? {} : { maxAge }),
  });
}

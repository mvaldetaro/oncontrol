import type { FastifyInstance, FastifyReply } from "fastify";

import type { AppEnv } from "@oncontrol/config";
import type { UserId } from "@oncontrol/domain-types";

/**
 * Sessão autenticada: cookie `token` com o JWT assinado.
 *
 * A sessão é deslizante: o cookie é gravado no login/registro e re-emitido a
 * cada requisição autenticada (ver `requireAuth`), de modo que a janela de
 * inatividade é `JWT_EXPIRES_IN`, contada a partir da última atividade.
 */

const DURATION_UNITS: Record<string, number> = {
  s: 1,
  m: 60,
  h: 3600,
  d: 86_400,
  w: 604_800,
};

/**
 * Converte duração no formato do `JWT_EXPIRES_IN` (`15m`, `2h`, `7d`, `30s`,
 * `2w`) para segundos. Valores não reconhecidos viram `undefined`, e o cookie
 * fica sem `maxAge` (encerra com o navegador), como era antes da renovação.
 */
export function durationToSeconds(value: string): number | undefined {
  const match = /^(\d+)(s|m|h|d|w)$/.exec(value.trim());
  if (match === null) {
    return undefined;
  }
  const [, amount, unit] = match;
  if (amount === undefined || unit === undefined) {
    return undefined;
  }
  const unitSeconds = DURATION_UNITS[unit];
  if (unitSeconds === undefined) {
    return undefined;
  }
  return Number(amount) * unitSeconds;
}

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
 * `JWT_EXPIRES_IN` para o cookie e o token expirarem juntos.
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

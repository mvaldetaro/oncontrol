---
titulo: DEC-044 — Sessão deslizante: JWT re-emitido a cada requisição autenticada
tipo: adr
status: vigente
atualizado: 2026-12-21
fontes:
  - issue #2
  - apps/api/src/shared/security/session.ts
verificacao: "contrato em apps/api/tests/contract/session-renewal.test.ts (renovação, maxAge e token renovado autenticando); a expiração por inatividade não é exercitada no e2e (exigiria TTL curto)"
---

# DEC-044 — Sessão deslizante: JWT re-emitido a cada requisição autenticada

## Contexto

A sessão expirava 15 minutos após o login sem renovação: o cookie `token` só era emitido em login/registro, e um 401 no meio do uso virava erro genérico nas telas, sem voltar ao login. As alternativas eram renovação deslizante, refresh token com access token curto, ou apenas aumentar o `JWT_EXPIRES_IN`.

## Decisão

Sessão deslizante: toda requisição autenticada re-emite o JWT e o cookie `token`, com `maxAge` igual ao TTL, de modo que a sessão dura enquanto há atividade e `JWT_EXPIRES_IN` passa a ser a janela de inatividade. No web, um 401 de qualquer requisição (exceto `/auth/login` e `/auth/register`) leva a `/login`.

## Justificativa

A renovação mantém o JWT sem estado e não adiciona componente novo; o refresh token traria mais superfície (endpoint de refresh, revogação, cookie extra) sem ganho para um app de uso pessoal; apenas aumentar o TTL adiaria o problema e manteria um token valioso por muito tempo se vazasse.

## Consequências

Uma sessão ativa nunca expira sozinha; sem atividade por `JWT_EXPIRES_IN`, o cookie e o token expiram juntos e o próximo acesso cai no login. `JWT_EXPIRES_IN` é configuração de inatividade — o `.env.example` documenta esse efeito.

Como toda resposta autenticada re-emite o cookie, uma resposta em voo poderia re-animar a sessão depois do logout: `logout` espera as requisições em voo terminarem antes de encerrar, para que a limpeza seja a última palavra.

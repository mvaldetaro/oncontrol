---
titulo: DEC-038 — E2E: subset representativo (Playwright) + documentação do restante
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-038) em 2026-12-20"
---

# DEC-038 — E2E: subset representativo (Playwright) + documentação do restante

## Contexto (validado com o usuário)

O PLANNING §Etapa 10 lista 10 cenários E2E. Os fluxos financeiros já estão cobertos em integração (126 testes). O usuário escolheu "subset representativo + documentar o restante".

## Decisão

Playwright (`playwright.config.ts` com `webServer` que sobe api+web contra um banco dedicado `oncontrol_e2e`, criado/migrado por `e2e/global-setup.ts`). Dois specs de navegador: `e2e/salario-alocacao.spec.ts` (cenário 1) e `e2e/ledger.spec.ts` (receita+despesa+saldo). `docs/e2e.md` mapeia os 10 cenários, apontando os 8 restantes para os testes de integração equivalentes. Script `test:e2e` na raiz.

## Impacto/pendência (resolvida)

Os cenários de benefício (2) e cartão+fatura (3) exigiam campos que a UI de "Instrumentos" não expunha (`accountId`/`creditCardId`) e um editor de restrições por categoria. Ambos foram adicionados (DEC-039), e os dois cenários ganharam E2E de navegador (`e2e/beneficio.spec.ts` e `e2e/cartao-fatura.spec.ts`).

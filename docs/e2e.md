# Testes End-to-End (E2E)

Esta página documenta a cobertura de navegador do OnControl (Etapa 10).

## Como rodar

```bash
# Requer Docker (PostgreSQL) rodando e o Chromium do Playwright instalado.
pnpm exec playwright install chromium
pnpm test:e2e
```

O Playwright sobe a stack automaticamente (`webServer` no `playwright.config.ts`):
API na porta 3000 e web na 3001, contra um banco dedicado `oncontrol_e2e`
(criado e migrado pelo `e2e/global-setup.ts`).

## Cenários do PLANNING §Etapa 10

| # | Cenário | Status | Onde está coberto |
|---|---|---|---|
| 1 | salário + alocação | ✅ E2E | `e2e/salario-alocacao.spec.ts` |
| 2 | crédito de benefício + compra | ✅ E2E | `e2e/beneficio.spec.ts` |
| 3 | compra no cartão + pagamento da fatura | ✅ E2E | `e2e/cartao-fatura.spec.ts` |
| 4 | recorrência em débito automático + saldo reservado | ⚠️ Integração | `apps/api/tests/contract/recurring.test.ts` |
| 5 | parcelamento simples | ⚠️ Integração | `apps/api/tests/contract/installments.test.ts` |
| 6 | parcelamento em dois cartões | ⚠️ Integração | `apps/api/tests/contract/installments.test.ts` |
| 7 | parcelamento atravessando o ano | ⚠️ Integração | `apps/api/tests/contract/installments.test.ts` |
| 8 | investimento via transferência/alocação | ⚠️ Integração | `apps/api/tests/contract/allocations.test.ts` |
| 9 | planejado x realizado | ⚠️ Integração | `apps/api/tests/contract/reporting.test.ts` |
| 10 | exportação | ⚠️ Integração | `apps/api/tests/contract/export.test.ts` |

### E2E de navegador implementado

- **`e2e/salario-alocacao.spec.ts`** — salário + alocação (cenário 1).
- **`e2e/beneficio.spec.ts`** — crédito + compra de benefício com restrição de
  categoria (cenário 2).
- **`e2e/cartao-fatura.spec.ts`** — compra a crédito + pagamento da fatura
  (cenário 3).
- **`e2e/ledger.spec.ts`** — receita + despesa + saldo derivado (núcleo do ledger).

### Por que os cenários 4–10 ficam em integração

A lógica financeira dos cenários 4–10 já está totalmente coberta por testes de
integração/contrato (via `app.inject` contra PostgreSQL real). O E2E de navegador
acrescenta cobertura de UI; os três fluxos que mapeiam os invariantes financeiros
centrais (alocação, benefício e fatura) têm cobertura de navegador, e os demais
(recorrência, parcelamento, investimento, planejado x realizado e exportação)
permanecem no nível de integração — coerente com a decisão de "subset
representativo + documentar o restante".

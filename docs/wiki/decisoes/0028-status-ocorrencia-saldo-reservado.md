---
titulo: DEC-028 — Status da ocorrência e semântica do saldo reservado
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-028) em 2026-12-20"
---

# DEC-028 — Status da ocorrência e semântica do saldo reservado

## Contexto

RN-019 define que "despesas confirmadas e ainda não liquidadas" reservam saldo; CA-006 usa débito automático fixo (confirmado) e CA-007 usa conta variável (previsão).

## Decisão

1. **Ocorrência gerada**: `amountMode === "FIXED"` → status `CONFIRMED`; `amountMode === "VARIABLE"` → status `PLANNED`. O valor da ocorrência é sempre `expectedAmount` (previsão; o realizado é informado posteriormente conforme CA-007).
2. **Saldo reservado** (`getReservedBalance`): soma das transações `EXPENSE` com `status = CONFIRMED` de uma conta (não liquidadas por definição). Ocorrências `PLANNED` **não** reservam saldo.
3. **Saldo livre** (`GET /accounts/:id/balance`): `saldo atual − saldo reservado` (RN-020 / CA-015), com os campos `reservedBalance` e `freeBalance` adicionados ao DTO de saldo (aditivo, retrocompatível).
4. **Conta de destino da ocorrência**: derivada do `payment_instruments.accountId` do instrumento padrão (ex.: débito automático). Instrumento de cartão de crédito (sem `accountId`) gera ocorrência sem conta — o impacto em fatura de cartão é tratado em etapa futura.

## Justificativa

Distinbui obrigação confirmada (reserva) de previsão (não reserva) de forma explícita e derivável; o ciclo de vida realização (marcar `REALIZED` no pagamento) é uma pendência de etapa futura, coerente com o objetivo da Etapa 6 ("materializar despesas futuras e calcular necessidade de caixa").

---
titulo: DEC-039 — Resolução das pendências da Etapa 10: campos de instrumento, editor de restrições e métricas de domínio
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-039) em 2026-12-20"
---

# DEC-039 — Resolução das pendências da Etapa 10: campos de instrumento, editor de restrições e métricas de domínio

## Contexto

A DEC-038 registrou duas pendências: (1) os cenários E2E de benefício e cartão+fatura dependiam de campos ausentes na UI; (2) as métricas de domínio (divergência de fatura/parcelamento/split, tempo do dashboard) não estavam instrumentadas.

## Decisão

1. **Formulário de instrumentos** — `InstrumentosTab` ganhou `accountId` (para `BENEFIT_CARD`, filtrado a contas `BENEFIT`) e `creditCardId` (para `CREDIT_CARD`), validando o vínculo obrigatório por tipo.
2. **Editor de restrições** — `ContasTab` ganhou uma seção "Restrições de benefício" (listar/adicionar/remover categoria com modo `ALLOW`/`DENY`), consumindo `GET/PUT /accounts/:id/restrictions` via novos helpers no cliente (`listAccountRestrictions`/`setAccountRestrictions`).
3. **Métricas de domínio** — `MetricsRegistry` ganhou `setGauge` (gauges) e `observeNamed` (durações nomeadas), exposto em `app.metrics`. O dashboard registra `dashboard_request_duration_ms`; o `GET /metrics` atualiza os canários `oncontrol_{split,installment,invoice}_divergences` via `countFinancialDivergences` (3 agregações SQL que detectam divergência estrutural entre splits/prestações/faturas e seus totais).

## Justificativa

Completa o fluxo de benefício/cartão na UI e entrega as métricas de domínio exigidas pelo PLANNING §Etapa 10 sem dependência externa (o canário é computado sob demanda no scrape, coerente com o padrão "read model derivado"). Métricas de worker (jobs/retries/idempotência) pertencem ao processo do worker e seguem pós-MVP.

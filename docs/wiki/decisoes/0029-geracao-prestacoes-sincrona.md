---
titulo: DEC-029 — Geração de prestações síncrona e determinística no ato da criação
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-029) em 2026-12-20"
---

# DEC-029 — Geração de prestações síncrona e determinística no ato da criação

## Contexto

RF-023 exige que "ao criar uma parte parcelada, o sistema deverá gerar suas prestações futuras"; RNF-010 exige idempotência. O schema da Etapa 0 já trazia `installment_plans`/`installment_legs`/`installments` (com índice único `installments(installment_leg_id, sequence)`), mas nenhuma regra de geração.

## Decisão

1. **Geração no ato da criação** — as prestações são geradas de forma síncrona no `POST /installment-plans`, dentro da mesma transação SQL do plano e das partes (RNF-002). Diferente das recorrências (materializadas pelo worker em janela temporal), o parcelamento gera todas as prestações de uma vez, pois o horizonte é conhecido no cadastro.
2. **Distribuição exata dos centavos** — cada parte divide `financedAmount` por `installmentCount` via `Money.divideInto` (resto nas primeiras prestações), garantindo que a soma das prestações de uma parte seja exatamente o valor financiado (RN-014).
3. **Progressão mensal** — `computeInstallments` (domínio puro) deriva a competência via `shiftCompetence` e o vencimento via `addMonths`, atravessando o ano naturalmente (RN-016) e limitando dias inexistentes (ex.: 31 em fevereiro).
4. **Idempotência** — a geração é pura e determinística (mesma entrada → mesmas prestações); a última linha de defesa é o índice único `(installment_leg_id, sequence)`. Status inicial da prestação: `PLANNED` (pagamento futuro ainda não reconhecido).

## Justificativa

Mantém a regra de geração no domínio (testável, sem framework) e a persistência como infraestrutura; reutiliza primitivas de data/moeda já existentes; alinha com o padrão "domínio computa → repositório persiste" das recorrências (DEC-026).

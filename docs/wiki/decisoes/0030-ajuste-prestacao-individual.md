---
titulo: DEC-030 — Ajuste individual de prestação (RF-024) restrito a amount/dueDate/status com auditoria
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-030) em 2026-12-20"
---

# DEC-030 — Ajuste individual de prestação (RF-024) restrito a amount/dueDate/status com auditoria

## Contexto

RF-024 prevê ajustes de prestações (diferença de centavos, vencimento, antecipação, cancelamento, estorno e mudança excepcional de instrumento) com histórico preservado. O schema de `installments` não possui coluna de instrumento — o instrumento pertence à parte (`installment_legs.payment_instrument_id`, RN-015).

## Decisão

1. **Ajuste no nível da prestação** — `PATCH /installments/:id` aceita `amount` (diferença de centavos), `dueDate` (mudança de vencimento) e `status` (antecipação → `REALIZED`, cancelamento/estorno → `CANCELLED`), exigindo ao menos um campo. O valor ajustado deve ser positivo.
2. **Histórico via `audit_logs`** — cada ajuste grava uma entrada em `audit_logs` (`entity_type = "installment"`, `action = "UPDATE"`, `previous_value`/`new_value` em JSON), satisfazendo o "histórico preservado" do RF-024 e o RNF-004.
3. **Mudança de instrumento adiada** — como o instrumento é da parte (`InstallmentLeg`), a "mudança excepcional de instrumento" de uma prestação individual exigiria reatribuir a parte ou migrar a prestação para outro `installment_leg_id`, o que impacta a soma das partes (RN-014) e o vínculo de fatura. Fica como pendência de etapa futura, coerente com a DEC-017/DEC-020 (casos complexos adiados sem bloquear o fluxo central).

## Justificativa

Cobre integralmente os ajustes monetários e de cronograma dos critérios de aceite (CA-009..CA-011 não exigem realização automática), registra a trilha exigida pela SPEC e evita especular um mecanismo de troca de instrumento não respaldado pelo schema atual.

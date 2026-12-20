---
titulo: DEC-020 — Restrição de categoria de benefício (RN-007) e derivação de conta do cartão de benefício
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-020) em 2026-12-20"
---

# DEC-020 — Restrição de categoria de benefício (RN-007) e derivação de conta do cartão de benefício

## Contexto

A Etapa 3 exige validar as categorias permitidas de uma conta de benefício (RN-007) e garantir que uma compra com cartão de benefício reduza o saldo da conta vinculada (CA-003). O schema já tinha `account_category_restrictions` (com `mode` ALLOW/DENY) e o vínculo `payment_instruments.accountId` para `BENEFIT_CARD`, mas nenhum enforcement no momento da despesa.

## Decisão

1. **Predicado puro no domínio** — `isCategoryAllowedByRestrictions(restrictions, categoryId)` em `packages/domain-types/src/restrictions.ts` (sem framework), reutilizável pela API e pelo reporting futuro. Semântica: `ALLOW` forma a whitelist; `DENY` forma a blacklist; uma categoria é permitida sse `(whitelist vazia || categoria ∈ whitelist) && categoria ∉ blacklist` (DENY prevalece sobre ALLOW).
2. **Enforcement por bloqueio** — quando a conta de benefício possui restrições configuradas (lista não vazia), o uso em categoria não permitida é **bloqueado** com `422 BENEFIT_CATEGORY_RESTRICTED` (RN-007 escolheu "impedir" em vez de "alertar" porque o MVP ainda não tem mecanismo de alerta — isso é Etapa 9). O campo `accounts.isRestricted` permanece descritivo; a lista de restrições é a fonte de verdade do enforcement.
3. **Derivação da conta de destino** — em uma despesa com um único instrumento `BENEFIT_CARD`, o `accountId` da transação é derivado do `payment_instruments.accountId` (a conta de benefício). Se o cliente informar uma `accountId` divergente → `422 BENEFIT_ACCOUNT_MISMATCH`. Em splits de pagamento, a conta não é derivada (não há conta única); o impacto no saldo por conta em splits fica para a Etapa 8 (reporting), coerente com a DEC-017.

## Justificativa

Centraliza a regra de restrição como função pura testável (testes de domínio) e orquestra o enforcement na camada de aplicação (API), sem alterar o modelo de dados. A derivação da conta garante o CA-003 sem depender do cliente lembrar de informar `accountId`.

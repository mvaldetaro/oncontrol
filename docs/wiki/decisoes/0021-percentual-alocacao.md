---
titulo: DEC-021 — Percentual de alocação como decimal ("10" = 10%) + `Money.percentOf`
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-021) em 2026-12-20"
---

# DEC-021 — Percentual de alocação como decimal ("10" = 10%) + `Money.percentOf`

## Contexto

`AllocationRule.allocationValue` é `NUMERIC(19,4)` (Money) e serve tanto para regras `FIXED` (valor absoluto) quanto `PERCENTAGE` (percentual). Era preciso definir a representação do percentual.

## Decisão

Para `allocationType = PERCENTAGE`, `allocationValue` é interpretado como um número percentual decimal em que `"10"` representa 10% (não `0.10`). O cálculo usa `Money.percentOf(percentage)`, que divide por 100 com divisão inteira (trunca) sobre as unidades escaladas — o resíduo é absorvido pelo "não alocado" no motor de alocações. Validação no boundary: `FIXED` exige `> 0`; `PERCENTAGE` exige `0 < valor <= 100`.

## Justificativa

Representação mais intuitiva para o usuário final de finanças pessoais; preserva a precisão decimal exata (sem `number`) e mantém a soma exata (o resto vira "não alocado").

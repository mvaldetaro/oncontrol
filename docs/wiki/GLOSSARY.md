---
titulo: Glossário — linguagem ubíqua do projeto
tipo: glossario
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/SPEC.md (§4 Glossário funcional)
  - docs/ARCHITECTURE.md (§18 Glossary / Acronyms)
verificacao: "criado a partir dos glossários funcionais e de arquitetura absorvidos em 2026-12-20"
---

# Glossário — linguagem ubíqua do projeto

Fonte obrigatória para nomear conceitos de domínio no código, issues e documentação. Não criar sinônimos para um conceito já listado aqui.

## Receita

Evento que aumenta o saldo ou patrimônio disponível do usuário.

## Conta

Local lógico onde um saldo é mantido.

## Instrumento

Mecanismo utilizado para executar um pagamento.

## Despesa

Evento econômico de consumo.

## Transferência

Movimentação de recursos entre contas do próprio usuário.

## Alocação

Destinação planejada de recursos para uma categoria, envelope, meta, reserva ou investimento. Pode ser apenas orçamentária ou vinculada a uma transferência real.

## Compromisso

Obrigação financeira futura já assumida, como uma compra parcelada ou contrato com pagamentos futuros.

## Prestação

Ocorrência individual de pagamento pertencente a um compromisso parcelado.

## Fatura

Agrupamento de lançamentos realizados em um cartão de crédito e liquidados posteriormente por uma conta do usuário.

## Fonte de receita

Origem econômica do dinheiro (salário, benefício, provento, bônus etc.).

## Categoria econômica

Classificação que responde em que o dinheiro foi consumido.

## Natureza financeira

Efeito econômico da movimentação: `INCOME`, `EXPENSE`, `TRANSFER`, `ALLOCATION`.

## Saldo livre

Saldo atual menos valores reservados.

## Saldo reservado

Parcela do saldo atual comprometida com obrigações confirmadas ainda não liquidadas.

## Competência (visão econômica)

Leitura que reconhece receitas e despesas conforme a competência, independentemente do momento de liquidação de caixa.

## Caixa (visão de caixa)

Leitura baseada em entradas e saídas efetivas das contas.

## Money

Value object imutável com precisão decimal exata (`BigInt` escala 4, `NUMERIC(19,4)` no banco). Nunca convertido para `number` em cálculos canônicos.

## ID opaco

Tipo `string & { __brand: "X" }` que evita troca acidental de IDs entre entidades.

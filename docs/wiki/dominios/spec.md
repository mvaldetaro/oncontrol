---
titulo: Especificação — Controle Financeiro Pessoal
tipo: especificacao
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/SPEC.md
verificacao: "absorvido de docs/SPEC.md em 2026-12-20 (conteúdo completo)"
---

# Especificação — Controle Financeiro Pessoal orientado a origem, alocação e meio de pagamento

O princípio central da aplicação é separar conceitos que normalmente são misturados em gerenciadores financeiros.

**Cartão de crédito não é uma categoria de despesa.** Ele é um instrumento intermediário utilizado para realizar uma compra e gerar uma obrigação futura.

Da mesma forma, **Ticket/Vale Alimentação não deve ser tratado apenas como categoria ou forma de pagamento**. O crédito recebido é uma receita/benefício; o saldo fica em uma conta de benefício com uso restrito; e o cartão do benefício é o instrumento usado para pagar despesas de alimentação.

A aplicação deverá permitir responder, de forma independente, às seguintes perguntas:

1. **De onde o dinheiro veio?**
2. **Onde o dinheiro está?**
3. **Para que o dinheiro foi alocado?**
4. **Em que o dinheiro foi gasto?**
5. **Como o gasto foi pago?**
6. **Quando o compromisso impacta o orçamento e o caixa?**

---

## 1. Decisão conceitual

Toda movimentação financeira deverá ser modelada em dimensões independentes.

### 1.1 Natureza financeira

A natureza identifica o efeito econômico da movimentação:

- `INCOME` — receita.
- `EXPENSE` — despesa/consumo.
- `TRANSFER` — movimentação entre contas do próprio usuário.
- `ALLOCATION` — reserva ou destinação de dinheiro para orçamento, meta ou objetivo.

Uma transferência não deverá ser contabilizada como receita ou despesa.

Um aporte em investimento poderá gerar uma saída de caixa da conta corrente, mas não deverá ser tratado como despesa de consumo nem como custo de vida.

### 1.2 Fonte de receita

A fonte de receita identifica **a origem econômica do dinheiro**.

Exemplos:

- Salário líquido.
- Benefício alimentação.
- Benefício refeição.
- Proventos.
- Rendimentos.
- Freelance.
- Bônus.
- Receita extra.

### 1.3 Conta

A conta identifica **onde o dinheiro ou saldo pertence**.

Exemplos:

- Conta corrente Itaú.
- Conta Mercado Pago.
- Dinheiro em espécie.
- Conta de Vale Alimentação.
- Conta de Vale Refeição.
- Reserva de férias.
- Conta de investimentos.

Contas de benefício poderão possuir restrições de uso.

### 1.4 Instrumento de pagamento

O instrumento identifica **como uma despesa é paga**.

Exemplos:

- Pix.
- Débito.
- Débito automático.
- Boleto.
- Dinheiro.
- Cartão de crédito Nubank.
- Cartão de crédito Mercado Pago.
- Cartão de Vale Alimentação.
- Cartão de Vale Refeição.

O instrumento não define a categoria da despesa.

### 1.5 Categoria econômica

A categoria identifica **em que o dinheiro foi consumido**.

Exemplos:

- Moradia.
- Alimentação.
- Mercado.
- Feira.
- Transporte.
- Saúde.
- Lazer.
- Assinaturas.
- Educação.
- Presentes.
- Pessoal.

Categorias deverão suportar subcategorias.

### 1.6 Atributos comportamentais da despesa

Cada despesa ou definição recorrente poderá possuir atributos independentes:

- Recorrente ou não recorrente.
- Valor fixo ou variável.
- Essencial ou não essencial.
- Faz parte ou não do custo de vida.
- Planejada ou não planejada.
- Parcelada ou não parcelada.

Esses atributos não deverão ser inferidos automaticamente apenas pela categoria ou pelo meio de pagamento.

---

## 2. Objetivo

O objetivo do projeto é criar uma aplicação de controle financeiro pessoal capaz de representar corretamente receitas, contas, meios de pagamento, despesas, compromissos futuros, prestações, contas recorrentes, investimentos e alocações.

A aplicação deverá permitir que o usuário visualize tanto:

- A realidade econômica de suas despesas.
- O fluxo de caixa entre suas contas.
- Os compromissos futuros já assumidos.
- A distribuição de suas receitas entre consumo, custo de vida, lazer, investimentos, reservas e outras finalidades.

O sistema deverá evitar dupla contabilização causada por cartões de crédito, pagamentos de fatura e transferências entre contas próprias.

---

## 3. Premissas

- Cartão de crédito não será uma categoria de despesa.
- Pagamento de fatura não será uma nova despesa.
- Transferência entre contas próprias não será receita nem despesa.
- O crédito de um benefício será tratado como receita quando recebido.
- O saldo de um benefício será armazenado em uma conta própria.
- O instrumento de benefício será vinculado à conta correspondente.
- Categorias e meios de pagamento serão independentes.
- Uma despesa poderá ser marcada como parte do custo de vida independentemente de ser fixa, variável, essencial ou recorrente.
- Investimentos e metas deverão aparecer no planejamento financeiro sem serem confundidos com despesas de consumo.
- Parcelamentos deverão atravessar anos sem depender de planilhas anuais.
- Um único compromisso parcelado poderá utilizar mais de um cartão ou instrumento de pagamento.
- Valores monetários deverão ser armazenados com precisão decimal.
- O usuário deverá conseguir distinguir valores previstos, confirmados e realizados.

---

## 4. Glossário funcional

### 4.1 Receita

Evento que aumenta o saldo ou patrimônio disponível do usuário.

### 4.2 Conta

Local lógico onde um saldo é mantido.

### 4.3 Instrumento

Mecanismo utilizado para executar um pagamento.

### 4.4 Despesa

Evento econômico de consumo.

### 4.5 Transferência

Movimentação de recursos entre contas do próprio usuário.

### 4.6 Alocação

Destinação planejada de recursos para uma categoria, envelope, meta, reserva ou investimento.

A alocação poderá ser apenas orçamentária ou poderá estar vinculada a uma transferência real.

### 4.7 Compromisso

Obrigação financeira futura já assumida, como uma compra parcelada ou contrato com pagamentos futuros.

### 4.8 Prestação

Ocorrência individual de pagamento pertencente a um compromisso parcelado.

### 4.9 Fatura

Agrupamento de lançamentos realizados em um cartão de crédito e liquidados posteriormente por uma conta do usuário.

---

## 5. Fluxos principais

### 5.1 Recebimento de salário

1. O usuário registra ou importa uma receita.
2. A fonte da receita é identificada como `Salário`.
3. O valor é creditado em uma conta, por exemplo `Itaú`.
4. As regras de alocação da receita são aplicadas.
5. O sistema distribui virtualmente ou efetivamente o valor entre custo de vida, lazer, investimentos, reservas e outras finalidades.
6. O dashboard apresenta o valor recebido, alocado e ainda não alocado.

### 5.2 Recebimento de Ticket/Vale Alimentação

1. O usuário recebe um crédito mensal de benefício.
2. A fonte da receita é `Benefício Alimentação`.
3. O valor é creditado em uma conta do tipo `BENEFIT`.
4. A conta poderá aceitar somente categorias permitidas, como Alimentação/Mercado/Feira.
5. O cartão do benefício será um instrumento vinculado a essa conta.
6. Uma compra de mercado reduzirá o saldo da conta de benefício e será contabilizada como despesa de Alimentação.

O crédito do benefício e o gasto realizado com o benefício são eventos distintos.

### 5.3 Compra no cartão de crédito

1. O usuário registra uma despesa.
2. A despesa recebe uma categoria econômica.
3. O instrumento de pagamento é um cartão de crédito.
4. A compra é vinculada à fatura correspondente.
5. A despesa é contabilizada uma única vez.
6. O valor passa a compor a obrigação futura da fatura.

### 5.4 Pagamento da fatura

1. O usuário paga a fatura utilizando uma conta corrente.
2. O sistema registra uma transferência/liquidação entre a conta corrente e a obrigação do cartão.
3. O pagamento reduz o saldo da conta corrente.
4. O pagamento reduz o saldo devido do cartão.
5. O pagamento não cria uma nova despesa.

### 5.5 Conta recorrente em débito automático

1. O usuário cadastra uma definição recorrente.
2. Define categoria, vencimento, recorrência e conta de origem.
3. Define o instrumento como `Débito automático`.
4. O sistema gera a ocorrência prevista do mês.
5. Antes do vencimento, o valor compõe o `saldo reservado` da conta.
6. Após o débito, a ocorrência passa a `REALIZED`.

### 5.6 Conta recorrente no cartão de crédito

1. O usuário cadastra a recorrência.
2. Define categoria e atributos econômicos.
3. Define o cartão como instrumento.
4. A ocorrência mensal é adicionada à fatura do cartão.
5. A categoria permanece independente do cartão.

### 5.7 Compra parcelada em um cartão

1. O usuário informa o valor total da compra.
2. Define a quantidade de prestações.
3. Define o cartão utilizado.
4. O sistema gera as prestações e respectivas competências/vencimentos.
5. O compromisso apresenta valor total, valor pago, valor restante, quantidade paga, quantidade restante, data de início e data prevista de término.

### 5.8 Compra parcelada em mais de um cartão

1. O usuário cria um único compromisso.
2. Divide o compromisso em uma ou mais partes de pagamento.
3. Cada parte poderá utilizar um cartão ou instrumento diferente.
4. Cada parte poderá possuir quantidade de prestações e datas diferentes.
5. A soma das partes deverá corresponder ao valor total do compromisso.
6. A tela do compromisso deverá apresentar uma visão consolidada e também a divisão por cartão.

Exemplo conceitual:

```text
Compra: R$ 2.400

Parte A — Nubank
R$ 1.200 em 6x de R$ 200

Parte B — Mercado Pago
R$ 1.200 em 12x de R$ 100

Compromisso total: R$ 2.400
Duração total: até a última prestação da Parte B
```

---

## 6. Requisitos funcionais

### RF-001 — Cadastrar contas

O usuário deverá poder cadastrar contas financeiras.

Cada conta deverá possuir, no mínimo:

- Nome.
- Tipo.
- Moeda.
- Saldo inicial.
- Saldo atual.
- Instituição opcional.
- Status ativa/inativa.

Tipos iniciais:

- `CHECKING`.
- `SAVINGS`.
- `CASH`.
- `BENEFIT`.
- `INVESTMENT`.
- `OTHER`.

### RF-002 — Configurar conta de benefício

Uma conta do tipo `BENEFIT` deverá permitir configurar:

- Nome do benefício.
- Fonte pagadora.
- Categorias permitidas.
- Data típica do crédito.
- Expiração do saldo, quando aplicável.

### RF-003 — Cadastrar fontes de receita

O usuário deverá poder cadastrar fontes de receita.

Exemplos:

- Salário.
- Benefício alimentação.
- Benefício refeição.
- Proventos.
- Extra.
- Bônus.

### RF-004 — Registrar receitas

O usuário deverá poder registrar uma receita informando:

- Fonte da receita.
- Conta de destino.
- Valor.
- Data de recebimento.
- Competência.
- Descrição.
- Status.

### RF-005 — Cadastrar instrumentos de pagamento

O usuário deverá poder cadastrar instrumentos de pagamento.

Tipos mínimos:

- Pix.
- Débito.
- Débito automático.
- Dinheiro.
- Boleto.
- Cartão de crédito.
- Cartão de benefício.

### RF-006 — Cadastrar cartões de crédito

Para cada cartão de crédito, o sistema deverá armazenar:

- Nome.
- Instituição.
- Limite total.
- Dia de fechamento.
- Dia de vencimento.
- Conta padrão utilizada para pagamento da fatura.
- Status ativo/inativo.

### RF-007 — Cadastrar categorias e subcategorias

O usuário deverá poder criar, editar, arquivar e organizar categorias e subcategorias.

### RF-008 — Registrar despesas

Uma despesa deverá permitir informar:

- Descrição.
- Valor.
- Categoria.
- Subcategoria opcional.
- Data da compra.
- Competência.
- Vencimento, quando aplicável.
- Instrumento de pagamento.
- Conta ou cartão relacionado.
- Status.
- Tags.
- Observações.

### RF-009 — Dividir uma despesa entre categorias

O usuário deverá poder dividir uma despesa em múltiplas categorias.

Exemplo:

```text
Compra no supermercado: R$ 250

R$ 210 -> Alimentação / Mercado
R$ 40  -> Pessoal / Limpeza
```

### RF-010 — Dividir um pagamento entre instrumentos

Quando necessário, uma mesma compra poderá ser paga por mais de um instrumento.

Exemplo:

```text
Compra: R$ 180

R$ 120 -> Vale Alimentação
R$ 60  -> Cartão de crédito
```

### RF-011 — Registrar transferências

O usuário deverá poder transferir dinheiro entre suas próprias contas.

A transferência deverá possuir:

- Conta de origem.
- Conta de destino.
- Valor.
- Data.
- Taxa opcional.
- Descrição.

### RF-012 — Não contabilizar transferência como receita ou despesa

Transferências entre contas próprias deverão ser excluídas dos totais de receita e despesa.

### RF-013 — Criar regras de alocação de receita

O usuário deverá poder criar regras para distribuir receitas recebidas.

As regras poderão utilizar:

- Valor fixo.
- Percentual.
- Prioridade.
- Fonte de receita específica.
- Conta específica.
- Período de validade.

### RF-014 — Definir destinos de alocação

Uma alocação poderá ter como destino:

- Orçamento de categoria.
- Custo de vida.
- Reserva.
- Meta.
- Investimento.
- Lazer.
- Valor livre/não alocado.

### RF-015 — Visualizar receita alocada e não alocada

Para cada período, o sistema deverá apresentar:

- Receita total.
- Receita já alocada.
- Receita ainda não alocada.
- Percentual alocado.

### RF-016 — Criar orçamento mensal por categoria

O usuário deverá poder definir valores planejados por categoria e mês.

O sistema deverá comparar:

- Planejado.
- Realizado.
- Diferença.
- Percentual consumido.

### RF-017 — Criar despesas recorrentes

O usuário deverá poder cadastrar despesas recorrentes.

Cada definição deverá possuir:

- Descrição.
- Categoria.
- Frequência.
- Data de início.
- Data final opcional.
- Dia de vencimento.
- Instrumento padrão.
- Conta/cartão padrão.
- Valor esperado.
- Tipo de valor: fixo ou variável.
- Essencial ou não.
- Custo de vida ou não.

### RF-018 — Suportar recorrência com valor variável

Despesas como luz, gás e outras contas mensais deverão poder ser recorrentes sem possuir valor fixo.

O sistema poderá utilizar o último valor, média histórica ou valor definido manualmente como previsão.

### RF-019 — Marcar despesa como essencial

Qualquer despesa ou recorrência poderá possuir o atributo `isEssential`.

### RF-020 — Marcar despesa como custo de vida

Qualquer despesa ou recorrência poderá possuir o atributo `isCostOfLiving`.

A marcação deverá ser independente de categoria, recorrência e meio de pagamento.

### RF-021 — Criar compromisso parcelado

O usuário deverá poder registrar uma compra ou obrigação parcelada informando:

- Descrição.
- Categoria.
- Valor total.
- Data da compra.
- Data de início.
- Quantidade total de prestações.
- Instrumento/cartão.
- Observações.

### RF-022 — Dividir compromisso parcelado por cartão

O usuário deverá poder dividir um compromisso em múltiplas partes.

Cada parte deverá possuir:

- Cartão ou instrumento.
- Valor financiado nessa parte.
- Quantidade de prestações.
- Valor das prestações.
- Primeira competência.
- Primeira data de vencimento.

### RF-023 — Gerar prestações automaticamente

Ao criar uma parte parcelada, o sistema deverá gerar suas prestações futuras.

Cada prestação deverá armazenar:

- Número da prestação.
- Total de prestações da parte.
- Valor.
- Competência.
- Vencimento.
- Cartão/instrumento.
- Status.
- Fatura associada, quando aplicável.

### RF-024 — Permitir ajuste de prestações

O usuário deverá poder ajustar prestações individualmente quando houver:

- Diferença de centavos.
- Mudança de vencimento.
- Antecipação.
- Cancelamento.
- Estorno.
- Mudança excepcional de instrumento.

O histórico da alteração deverá ser preservado.

### RF-025 — Visualizar compromisso parcelado

A tela de um compromisso deverá apresentar:

- Valor total original.
- Valor já realizado/pago.
- Valor restante.
- Número total de prestações.
- Prestações realizadas.
- Prestações restantes.
- Data inicial.
- Data final prevista.
- Duração total em meses.
- Próxima prestação.
- Distribuição por cartão.

### RF-026 — Visualizar linha do tempo de prestações

O sistema deverá possuir uma visão temporal dos parcelamentos mostrando o impacto mensal futuro.

### RF-027 — Gerar faturas de cartão

O sistema deverá agrupar despesas de cartão de crédito em faturas conforme as regras de fechamento e vencimento do cartão.

### RF-028 — Visualizar composição da fatura

Uma fatura deverá apresentar:

- Compras recorrentes.
- Prestações.
- Compras avulsas.
- Estornos.
- Ajustes.
- Total.
- Data de fechamento.
- Data de vencimento.
- Status.

### RF-029 — Registrar pagamento da fatura

O pagamento da fatura deverá ser registrado como liquidação/transferência e não como despesa.

### RF-030 — Reservar saldo para débitos automáticos

O sistema deverá calcular quanto dinheiro precisa permanecer em cada conta para cobrir obrigações agendadas.

### RF-031 — Exibir saldo livre por conta

Para contas com pagamentos futuros previstos, o sistema deverá apresentar:

```text
Saldo atual
- valores já reservados
= saldo livre
```

### RF-032 — Criar metas e reservas

O usuário deverá poder cadastrar objetivos como:

- Carteira de investimentos.
- Caixa de férias.
- Caixa extra.
- Reserva de emergência.
- Outros objetivos.

### RF-033 — Registrar contribuição para meta

Uma contribuição para meta deverá poder ser vinculada a uma alocação e, opcionalmente, a uma transferência real para outra conta.

### RF-034 — Diferenciar previsto, confirmado e realizado

Receitas, despesas e obrigações deverão possuir estados compatíveis com planejamento e execução.

Estados iniciais:

- `PLANNED`.
- `CONFIRMED`.
- `REALIZED`.
- `CANCELLED`.

### RF-035 — Comparar previsto e realizado

O sistema deverá mostrar por mês:

- Receita prevista x realizada.
- Despesa prevista x realizada.
- Faturas previstas x fechadas.
- Investimentos/metas previstos x realizados.
- Sobra prevista x real.

### RF-036 — Filtrar movimentações

O usuário deverá poder filtrar por:

- Período.
- Natureza.
- Conta.
- Fonte de receita.
- Categoria.
- Subcategoria.
- Meio de pagamento.
- Cartão.
- Essencialidade.
- Custo de vida.
- Recorrência.
- Parcelamento.
- Status.

### RF-037 — Exibir visão mensal consolidada

A visão mensal deverá apresentar, no mínimo:

- Receitas.
- Despesas de consumo.
- Custo de vida.
- Despesas essenciais.
- Despesas não essenciais.
- Alocações para metas/investimentos.
- Faturas a vencer.
- Débitos automáticos a vencer.
- Sobra projetada.
- Sobra realizada.

### RF-038 — Exibir visão anual

A aplicação deverá consolidar os mesmos indicadores por ano e permitir comparação entre meses.

### RF-039 — Exibir compromissos futuros

O sistema deverá apresentar o total financeiro já comprometido em meses futuros.

### RF-040 — Exibir concentração por meio de pagamento

O sistema deverá permitir visualizar quanto das despesas elegíveis foi pago por:

- Crédito.
- Débito.
- Pix.
- Benefício.
- Dinheiro.
- Outros.

### RF-041 — Exibir utilização dos benefícios

Para contas de benefício, o sistema deverá apresentar:

- Crédito recebido no período.
- Saldo inicial.
- Gasto realizado.
- Saldo atual.
- Percentual utilizado.
- Categorias financiadas pelo benefício.

### RF-042 — Exportar dados

O usuário deverá poder exportar seus dados em formato aberto, como CSV e/ou JSON.

### RF-043 — Importar histórico

O sistema deverá futuramente permitir importação assistida de histórico proveniente de planilhas.

A importação deverá permitir mapear colunas e conceitos para o modelo da aplicação.

---

## 7. Regras de negócio

### RN-001 — Cartão de crédito não é categoria

Nenhuma despesa deverá receber `Cartão de crédito` como categoria econômica apenas por ter sido paga no cartão.

### RN-002 — Pagamento de fatura não gera despesa

O pagamento da fatura deverá apenas liquidar uma obrigação previamente criada pelas compras do cartão.

### RN-003 — Compra no cartão gera despesa e obrigação

Uma compra no cartão deverá produzir:

- Um evento econômico de despesa.
- Uma obrigação futura vinculada à fatura.

### RN-004 — Transferência não altera resultado

Transferências entre contas do usuário não deverão alterar:

- Receita total.
- Despesa total.
- Custo de vida.
- Taxa de poupança.

### RN-005 — Benefício recebido é receita

O crédito mensal de Vale/Ticket Alimentação deverá ser reconhecido como receita de benefício e creditado em uma conta de benefício.

### RN-006 — Uso do benefício é despesa

Uma compra realizada com benefício deverá ser contabilizada na categoria econômica correspondente e reduzir o saldo da conta de benefício.

### RN-007 — Restrição de benefício

Quando uma conta possuir categorias permitidas, o sistema deverá alertar ou impedir a utilização do saldo fora dessas categorias, conforme configuração.

### RN-008 — Categoria independe do instrumento

A mesma categoria poderá ser paga por diferentes instrumentos.

Exemplo:

```text
Mercado -> Vale Alimentação
Mercado -> Crédito
Mercado -> Débito
```

### RN-009 — Instrumento independe da categoria

Um cartão poderá financiar despesas de múltiplas categorias.

### RN-010 — Custo de vida é atributo explícito

O custo de vida deverá ser calculado pela soma das despesas marcadas como `isCostOfLiving = true`.

### RN-011 — Essencialidade é independente do custo de vida

Uma despesa poderá ser:

- Essencial e custo de vida.
- Essencial e fora do custo de vida.
- Não essencial e custo de vida.
- Não essencial e fora do custo de vida.

### RN-012 — Recorrência é independente do valor fixo

Uma despesa recorrente poderá possuir valor fixo ou variável.

### RN-013 — Investimento não é despesa de consumo

A transferência de dinheiro para investimento não deverá aumentar o total de despesas de consumo.

O sistema deverá apresentá-la separadamente como alocação/aporte.

### RN-014 — Soma das partes do parcelamento

A soma de todas as partes de pagamento de um compromisso parcelado deverá ser igual ao valor total do compromisso, respeitando tolerância de arredondamento monetário.

### RN-015 — Uma parte parcelada pertence a um instrumento

Cada parte de parcelamento deverá possuir um instrumento principal.

Um compromisso poderá possuir múltiplas partes e, consequentemente, múltiplos cartões.

### RN-016 — Prestações atravessam anos

Parcelamentos não poderão ser limitados ao ano corrente.

Uma compra iniciada em 2026 poderá continuar em 2027 ou anos seguintes sem qualquer tratamento especial.

### RN-017 — Não duplicar compra parcelada

O valor total do compromisso não poderá ser somado novamente às prestações nos relatórios mensais.

A aplicação deverá diferenciar:

- Valor total comprometido.
- Impacto mensal das prestações.

### RN-018 — Competência e caixa são visões diferentes

O sistema deverá oferecer duas leituras:

**Visão econômica/competência**

Mostra receitas e despesas conforme sua competência econômica.

**Visão de caixa**

Mostra entradas e saídas efetivas das contas.

O pagamento de uma fatura poderá aparecer na visão de caixa como saída da conta corrente, mas não como uma nova despesa econômica.

### RN-019 — Reserva para compromissos agendados

Valores de despesas confirmadas e ainda não liquidadas poderão ser reservados no saldo da conta.

### RN-020 — Saldo livre

O saldo livre deverá ser calculado como:

```text
saldo livre = saldo atual - valores reservados
```

### RN-021 — Alocação não altera saldo por si só

Uma alocação puramente orçamentária não deverá modificar o saldo financeiro da conta.

### RN-022 — Alocação vinculada a transferência

Quando uma alocação representar movimentação real para uma reserva ou investimento, ela poderá ser vinculada a uma transferência.

### RN-023 — Regra de alocação por fonte

Uma fonte de receita poderá possuir regras próprias.

Exemplo:

```text
Benefício Alimentação -> 100% Alimentação
Proventos -> 100% Reinvestimento
Salário -> distribuição entre custo de vida, lazer, metas e saldo livre
```

### RN-024 — Não exceder receita disponível sem alerta

Quando as alocações planejadas ultrapassarem a receita disponível do período, o sistema deverá apresentar um alerta de sobrealocação.

### RN-025 — Despesa dividida não pode duplicar total

A soma dos splits de categoria e/ou pagamento deverá ser igual ao valor total da despesa.

### RN-026 — Estorno deve reverter o lançamento original

Estornos deverão ser vinculados ao lançamento original sempre que possível, evitando contabilização como receita independente.

---

## 8. Modelo de dados conceitual

### User

- `id`
- `name`
- `email`
- `createdAt`
- `updatedAt`

### Account

- `id`
- `userId`
- `name`
- `type`
- `institution`
- `currency`
- `initialBalance`
- `isRestricted`
- `isActive`
- `createdAt`
- `updatedAt`

### AccountCategoryRestriction

- `accountId`
- `categoryId`
- `mode`

### IncomeSource

- `id`
- `userId`
- `name`
- `type`
- `defaultAccountId`
- `isActive`

### PaymentInstrument

- `id`
- `userId`
- `name`
- `type`
- `accountId`
- `creditCardId`
- `isActive`

Somente um dos campos `accountId` ou `creditCardId` deverá ser necessário conforme o tipo do instrumento.

### CreditCard

- `id`
- `userId`
- `name`
- `institution`
- `limitAmount`
- `closingDay`
- `dueDay`
- `defaultSettlementAccountId`
- `isActive`

### Category

- `id`
- `userId`
- `parentId`
- `name`
- `type`
- `isActive`

### Transaction

- `id`
- `userId`
- `nature`
- `description`
- `amount`
- `transactionDate`
- `competenceDate`
- `dueDate`
- `settledAt`
- `status`
- `accountId`
- `incomeSourceId`
- `paymentInstrumentId`
- `categoryId`
- `isEssential`
- `isCostOfLiving`
- `isPlanned`
- `recurringRuleId`
- `installmentId`
- `invoiceId`
- `createdAt`
- `updatedAt`

### TransactionSplit

- `id`
- `transactionId`
- `splitType`
- `categoryId`
- `paymentInstrumentId`
- `amount`

### Transfer

- `id`
- `userId`
- `fromAccountId`
- `toAccountId`
- `amount`
- `feeAmount`
- `date`
- `status`

### AllocationRule

- `id`
- `userId`
- `incomeSourceId`
- `sourceAccountId`
- `targetType`
- `targetId`
- `allocationType`
- `allocationValue`
- `priority`
- `startsAt`
- `endsAt`
- `isActive`

### Allocation

- `id`
- `userId`
- `sourceTransactionId`
- `targetType`
- `targetId`
- `amount`
- `period`
- `transferId`

### Budget

- `id`
- `userId`
- `period`
- `categoryId`
- `plannedAmount`

### RecurringRule

- `id`
- `userId`
- `description`
- `categoryId`
- `frequency`
- `amountMode`
- `expectedAmount`
- `startDate`
- `endDate`
- `dueDay`
- `paymentInstrumentId`
- `isEssential`
- `isCostOfLiving`
- `isActive`

### InstallmentPlan

Representa o compromisso econômico consolidado.

- `id`
- `userId`
- `description`
- `categoryId`
- `totalAmount`
- `purchaseDate`
- `startDate`
- `isEssential`
- `isCostOfLiving`
- `status`

### InstallmentLeg

Representa uma parte do compromisso financiada por um instrumento específico.

- `id`
- `installmentPlanId`
- `paymentInstrumentId`
- `financedAmount`
- `installmentCount`
- `firstCompetenceDate`
- `firstDueDate`

### Installment

- `id`
- `installmentLegId`
- `sequence`
- `amount`
- `competenceDate`
- `dueDate`
- `status`
- `invoiceId`
- `transactionId`

### CreditCardInvoice

- `id`
- `creditCardId`
- `period`
- `closingDate`
- `dueDate`
- `totalAmount`
- `status`
- `settledByTransferId`

### Goal

- `id`
- `userId`
- `name`
- `targetAmount`
- `targetDate`
- `linkedAccountId`
- `status`

---

## 9. Cálculos principais

### 9.1 Receita total

```text
receita total = soma das transações INCOME realizadas no período
```

### 9.2 Despesas de consumo

```text
despesas de consumo = soma das transações EXPENSE realizadas no período
```

Pagamentos de fatura e transferências deverão ser excluídos.

### 9.3 Custo de vida

```text
custo de vida = soma das despesas com isCostOfLiving = true
```

### 9.4 Custo de vida percentual

```text
custo de vida % = custo de vida / receita total
```

### 9.5 Despesas essenciais

```text
despesas essenciais = soma das despesas com isEssential = true
```

### 9.6 Total alocado para metas/investimentos

```text
total alocado = soma das ALLOCATION do período destinadas a metas, reservas e investimentos
```

### 9.7 Sobra econômica

```text
sobra econômica = receita total - despesas de consumo
```

### 9.8 Sobra após alocações

```text
sobra após alocações = receita total - despesas de consumo - alocações planejadas/realizadas
```

### 9.9 Taxa de poupança/alocação

```text
taxa de alocação = alocações para metas e investimentos / receita total
```

### 9.10 Saldo livre da conta

```text
saldo livre = saldo atual - obrigações reservadas ainda não liquidadas
```

### 9.11 Compromisso parcelado restante

```text
valor restante = valor total do compromisso - soma das prestações realizadas/canceladas por estorno aplicável
```

### 9.12 Quantidade restante

```text
prestações restantes = total de prestações - prestações realizadas/canceladas
```

### 9.13 Duração do compromisso

```text
duração = mês da última prestação - mês da primeira prestação + 1
```

### 9.14 Percentual pago por crédito

```text
% crédito = despesas elegíveis pagas por crédito / total de despesas elegíveis
```

Esse indicador poderá ser usado para acompanhar a estratégia de concentrar pagamentos no crédito sem transformar o cartão em categoria financeira.

---

## 10. Visualizações e dashboards

### 10.1 Dashboard mensal

O dashboard principal deverá destacar:

- Receita realizada.
- Receita prevista.
- Despesas de consumo.
- Custo de vida.
- Despesas essenciais.
- Despesas variáveis/discricionárias.
- Total alocado para investimentos/metas.
- Faturas do mês.
- Débitos automáticos do mês.
- Saldo livre.
- Sobra projetada.
- Sobra realizada.

### 10.2 Waterfall financeiro

Visualização sugerida:

```text
Receitas
- Custo de vida
- Outros gastos essenciais
- Gastos discricionários
- Metas/investimentos
= Sobra livre
```

### 10.3 Sankey de origem e destino

Um gráfico Sankey poderá mostrar:

```text
Fonte de receita
    -> Conta de recebimento
        -> Alocação
            -> Categoria / Meta / Reserva
```

Essa visualização deverá ajudar a responder para onde cada fonte de receita está sendo direcionada.

### 10.4 Evolução mensal por categoria

Gráfico de barras empilhadas com despesas mensais por categoria.

### 10.5 Custo de vida x receita

Gráfico de linhas apresentando:

- Receita mensal.
- Custo de vida mensal.
- Percentual do custo de vida sobre a receita.

### 10.6 Essencial x não essencial

Gráfico comparando despesas essenciais e não essenciais por período.

### 10.7 Meios de pagamento

Gráfico apresentando participação de:

- Crédito.
- Débito.
- Pix.
- Benefício.
- Dinheiro.
- Outros.

### 10.8 Utilização por cartão

Para cada cartão:

- Valor da fatura atual.
- Valor da próxima fatura.
- Limite utilizado.
- Limite disponível.
- Valor de prestações já comprometidas nos meses seguintes.

### 10.9 Timeline de prestações

Visualização semelhante a Gantt/linha do tempo apresentando cada compromisso e seus meses restantes.

Exemplo:

```text
TV TCL       Jan | Fev | Mar | Abr | Mai | Jun | Jul | Ago | Set | Out | Nov
Airbnb       Jan | Fev | Mar | Abr | Mai | Jun | Jul | Ago | Set | Out | Nov | Dez
Curso        Jan | Fev | Mar | Abr | Mai | Jun | Jul | Ago | Set | Out | Nov | Dez | 2027...
```

### 10.10 Curva de redução de compromissos

Gráfico mostrando quanto do orçamento mensal já está comprometido com prestações futuras.

### 10.11 Mapa de contas recorrentes

Tabela ou heatmap mostrando:

- Conta.
- Vencimento.
- Valor previsto.
- Forma de pagamento.
- Essencialidade.
- Custo de vida.
- Status.

### 10.12 Necessidade de caixa por conta

Visualização mostrando quanto deve permanecer em cada conta para cobrir:

- Débitos automáticos.
- Boletos.
- Pagamentos de fatura.
- Outras obrigações programadas.

### 10.13 Utilização de benefício

Para Vale/Ticket Alimentação:

- Crédito mensal.
- Gasto do mês.
- Saldo acumulado.
- Dias restantes no mês.
- Ritmo médio diário de consumo.
- Projeção de saldo no final do mês.

### 10.14 Planejado x realizado

Gráficos por categoria e por mês comparando planejamento e execução.

---

## 11. Telas principais

### 11.1 Dashboard

Resumo do mês e alertas principais.

### 11.2 Movimentações

Lista única de receitas, despesas, transferências e alocações com filtros avançados.

### 11.3 Receitas e alocações

Tela dedicada a:

- Fontes de receita.
- Receitas recebidas.
- Regras de alocação.
- Receita não alocada.

### 11.4 Contas

Tela com saldos atuais, saldos reservados e saldos livres.

### 11.5 Cartões

Tela com cartões, limites, faturas e lançamentos.

### 11.6 Prestações

Tela dedicada aos compromissos parcelados e sua linha do tempo.

### 11.7 Recorrentes

Tela com despesas recorrentes, vencimentos e previsão mensal.

### 11.8 Orçamento

Tela com orçamento por categoria e comparação previsto x realizado.

### 11.9 Metas e investimentos

Tela com reservas, objetivos e contribuições.

### 11.10 Relatórios

Área com gráficos, comparações históricas e exportação.

---

## 12. Alertas e inteligência operacional

### AL-001 — Conta com saldo insuficiente

Alertar quando o saldo livre projetado de uma conta não for suficiente para cobrir obrigações confirmadas.

### AL-002 — Fatura acima do planejado

Alertar quando a fatura projetada ultrapassar o orçamento ou limite definido.

### AL-003 — Sobrealocação de receita

Alertar quando as alocações previstas ultrapassarem a receita disponível.

### AL-004 — Orçamento de categoria próximo do limite

Permitir alertas em limiares configuráveis, por exemplo 80%, 100% e 120%.

### AL-005 — Benefício com consumo acelerado

Alertar quando a projeção indicar que o saldo do benefício poderá acabar antes do próximo crédito.

### AL-006 — Prestação terminando

Destacar compromissos que serão encerrados nos próximos meses, permitindo visualizar quanto de orçamento será liberado.

### AL-007 — Aumento de custo recorrente

Destacar crescimento relevante em despesas recorrentes de valor variável.

---

## 13. Mapeamento conceitual do controle atual em Excel

O modelo atual da planilha poderá ser migrado para conceitos mais explícitos.

### 13.1 Entradas

Itens como:

- Salário Líquido.
- Extra.
- Proventos.

Passam a ser fontes e lançamentos de receita.

### 13.2 Investimentos/Metas

Itens como:

- Reinvestimento.
- Carteira.
- Caixa de Férias.
- Caixa Extra.

Passam a ser alocações, metas e/ou transferências, sem serem classificados como despesas de consumo.

### 13.3 Moradia, Pessoal, Alimentação e Lazer

Passam a ser categorias, subcategorias e orçamentos mensais.

### 13.4 Cartões

O agrupamento atual de cartões deixa de existir como categoria de saída.

Os itens cadastrados sob cartões deverão ser decompostos em:

- Despesa econômica.
- Categoria.
- Recorrência, quando existir.
- Cartão utilizado.
- Fatura.

### 13.5 Serviços fixos do cartão

Serviços recorrentes atualmente agrupados por cartão deverão virar `RecurringRule` vinculada ao cartão como instrumento padrão.

### 13.6 Prestações

As linhas de prestações deverão virar `InstallmentPlan`, `InstallmentLeg` e `Installment`.

A indicação manual de que uma prestação “continua 2027” deixa de ser necessária, pois o plano não será limitado ao ano da visualização.

### 13.7 Extras do cartão

Gastos avulsos deverão ser lançamentos individuais com categoria própria, em vez de permanecerem como valores sem classificação dentro do cartão.

### 13.8 Custo de Vida

O cálculo atualmente consolidado manualmente deverá ser derivado automaticamente do atributo `isCostOfLiving`.

### 13.9 Débito automático

Valores que precisam permanecer em conta para débito automático serão representados como obrigações futuras e saldo reservado.

### 13.10 Mercado/benefício

O controle de benefício e gastos de mercado deverá ser representado por:

- Receita de benefício.
- Conta de benefício.
- Instrumento de benefício.
- Despesas de alimentação.
- Saldo restante.

---

## 14. Requisitos não funcionais

### RNF-001 — Precisão monetária

Valores financeiros deverão utilizar tipo decimal apropriado e não ponto flutuante binário.

### RNF-002 — Integridade de saldos

Toda alteração que afete saldos, faturas ou obrigações deverá ser transacional.

### RNF-003 — Ausência de dupla contabilização

O sistema deverá possuir testes automatizados específicos para impedir que:

- Compra e pagamento de fatura sejam somados como duas despesas.
- Transferência gere receita/despesa.
- Compromisso total e suas prestações sejam somados simultaneamente no mesmo indicador.

### RNF-004 — Auditabilidade

Alterações relevantes em movimentações deverão registrar:

- Data da alteração.
- Valor anterior.
- Valor novo.
- Origem da alteração.

### RNF-005 — Datas financeiras

O sistema deverá diferenciar:

- Data da transação.
- Competência.
- Vencimento.
- Liquidação.

### RNF-006 — Segurança

Dados financeiros do usuário deverão ser isolados por usuário e protegidos contra acesso não autorizado.

### RNF-007 — Exportabilidade

O usuário deverá poder obter uma cópia dos seus dados em formato aberto.

### RNF-008 — Backup

A aplicação deverá possuir estratégia documentada de backup e restauração.

### RNF-009 — Desempenho do dashboard

O dashboard mensal deverá utilizar agregações ou índices adequados para evitar recalcular todo o histórico a cada acesso.

### RNF-010 — Consistência de geração recorrente

A geração de recorrências e prestações deverá ser idempotente.

Executar o processo mais de uma vez não poderá criar ocorrências duplicadas.

### RNF-011 — Histórico contínuo

Os dados não deverão ser particionados de forma rígida por ano.

Ano e mês serão dimensões de visualização, não estruturas independentes de armazenamento.

---

## 15. Critérios de aceite

### CA-001 — Salário com alocação

**Dado** que o usuário recebe um salário de R$ 6.000
**E** possui regras de alocação configuradas
**Quando** registrar a receita
**Então** o saldo da conta deverá aumentar em R$ 6.000
**E** as alocações deverão ser calculadas
**E** a soma das alocações e do valor não alocado deverá corresponder à receita recebida.

### CA-002 — Benefício alimentação

**Dado** que o usuário recebe R$ 800 de benefício alimentação
**Quando** o crédito for registrado
**Então** uma receita de R$ 800 deverá ser criada
**E** a conta de benefício deverá receber R$ 800.

### CA-003 — Compra usando benefício

**Dado** que a conta de benefício possui saldo
**Quando** o usuário comprar R$ 120 em mercado usando o cartão de benefício
**Então** deverá ser criada uma despesa de R$ 120 em Alimentação/Mercado
**E** o saldo da conta de benefício deverá ser reduzido em R$ 120
**E** nenhuma nova receita deverá ser criada.

### CA-004 — Compra no cartão de crédito

**Dado** que o usuário possui um cartão ativo
**Quando** registrar uma compra de R$ 300 no cartão
**Então** uma despesa de R$ 300 deverá ser registrada na categoria selecionada
**E** o lançamento deverá aparecer na fatura correspondente
**E** o cartão não deverá aparecer como categoria de despesa.

### CA-005 — Pagamento da fatura

**Dado** que existe uma fatura de R$ 1.500
**Quando** o usuário pagar essa fatura a partir de sua conta corrente
**Então** a conta corrente deverá ser reduzida em R$ 1.500
**E** a obrigação do cartão deverá ser liquidada
**E** o total de despesas econômicas não deverá aumentar em R$ 1.500.

### CA-006 — Conta fixa em débito automático

**Dado** que uma conta de internet de R$ 120 está confirmada para débito automático
**Quando** o dashboard calcular o saldo livre
**Então** R$ 120 deverão ser considerados como saldo reservado até a liquidação.

### CA-007 — Despesa recorrente variável

**Dado** que uma conta de energia é mensal e de valor variável
**Quando** o próximo mês for planejado
**Então** o sistema deverá criar ou prever uma ocorrência recorrente
**E** deverá permitir que o valor real seja informado posteriormente.

### CA-008 — Custo de vida

**Dado** que existem despesas de diferentes categorias
**E** apenas parte delas está marcada como custo de vida
**Quando** o indicador de custo de vida for calculado
**Então** somente as despesas marcadas deverão compor o indicador.

### CA-009 — Parcelamento simples

**Dado** que o usuário registra uma compra de R$ 1.200 em 12 prestações
**Quando** o parcelamento for criado
**Então** o sistema deverá gerar 12 ocorrências
**E** deverá apresentar valor total, valor restante e data final prevista.

### CA-010 — Parcelamento em dois cartões

**Dado** que uma compra de R$ 2.400 foi dividida em R$ 1.200 no Cartão A e R$ 1.200 no Cartão B
**E** cada parte possui um parcelamento diferente
**Quando** o compromisso for salvo
**Então** o sistema deverá manter um único compromisso consolidado
**E** gerar prestações independentes para cada cartão
**E** a soma das partes deverá ser R$ 2.400.

### CA-011 — Parcelamento atravessando o ano

**Dado** que um parcelamento iniciado em 2026 termina em 2027
**Quando** o usuário alternar entre os anos
**Então** as prestações deverão permanecer vinculadas ao mesmo compromisso
**E** nenhuma informação deverá precisar ser duplicada manualmente.

### CA-012 — Investimento

**Dado** que o usuário transfere R$ 500 da conta corrente para uma conta de investimentos
**Quando** a transferência for concluída
**Então** o saldo da conta corrente deverá diminuir
**E** o saldo da conta de investimentos deverá aumentar
**E** o valor não deverá ser contabilizado como despesa de consumo
**E** poderá ser contabilizado como contribuição para uma meta/alocação.

### CA-013 — Planejado x realizado

**Dado** que uma categoria possui orçamento mensal de R$ 600
**E** o usuário realizou R$ 450 em despesas
**Quando** visualizar o orçamento
**Então** deverá ser exibido R$ 600 planejado
**E** R$ 450 realizado
**E** R$ 150 disponível
**E** 75% consumido.

### CA-014 — Não duplicar fatura

**Dado** que todas as compras de uma fatura já foram contabilizadas como despesas
**Quando** a fatura for paga
**Então** o dashboard de despesas não deverá aumentar novamente.

### CA-015 — Saldo livre

**Dado** que uma conta possui R$ 3.000 de saldo
**E** R$ 900 em obrigações confirmadas futuras
**Quando** o usuário consultar a conta
**Então** o saldo atual deverá ser R$ 3.000
**E** o saldo reservado R$ 900
**E** o saldo livre R$ 2.100.

---

## 16. História principal

Como usuário, quero organizar minhas finanças separando corretamente **origem da receita, conta onde o dinheiro está, destino da alocação, categoria da despesa e meio de pagamento**, para entender meu custo de vida, compromissos futuros e fluxo de caixa sem que cartões, transferências ou pagamentos de fatura distorçam os números.

Quero receber meu salário, benefícios e outras receitas, distribuir esses recursos entre despesas, metas e investimentos, acompanhar contas recorrentes e visualizar quanto do meu dinheiro já está comprometido.

Quero também acompanhar compras parceladas ao longo do tempo, inclusive quando um único compromisso estiver distribuído entre mais de um cartão, sabendo exatamente quantas prestações faltam, qual valor ainda está comprometido e quando esse compromisso terminará.

---

## 17. Definição de pronto do MVP

A primeira versão será considerada pronta quando:

- O usuário puder cadastrar contas.
- O usuário puder cadastrar fontes de receita.
- O usuário puder cadastrar cartões e outros instrumentos de pagamento.
- O usuário puder registrar receitas.
- O usuário puder registrar despesas com categoria independente do meio de pagamento.
- O usuário puder registrar transferências sem afetar receitas e despesas.
- O sistema tratar pagamento de fatura sem duplicar despesas.
- O usuário puder cadastrar conta de benefício e registrar créditos de benefício como receita.
- O usuário puder gastar saldo de benefício em categorias permitidas.
- O usuário puder criar regras simples de alocação de receita.
- O usuário puder cadastrar despesas recorrentes fixas e variáveis.
- O usuário puder marcar despesas como essenciais.
- O usuário puder marcar despesas como parte do custo de vida.
- O usuário puder cadastrar parcelamentos.
- Um parcelamento puder atravessar anos.
- Um compromisso puder utilizar mais de um cartão.
- O sistema apresentar valor total, restante, prestações restantes e duração dos compromissos.
- O sistema calcular saldo reservado e saldo livre por conta.
- O sistema apresentar visão mensal de receita, despesas, custo de vida, alocações e sobra.
- O sistema apresentar visão de prestações futuras.
- O sistema apresentar faturas por cartão.
- O sistema apresentar planejado x realizado.
- O usuário puder exportar seus dados.
- Os principais fluxos financeiros possuírem testes automatizados contra dupla contabilização.

---

## 18. Funcionalidades posteriores ao MVP

Poderão ser adicionadas posteriormente:

- Integração com Open Finance.
- Importação automática de extratos bancários.
- Importação de faturas de cartão.
- Reconciliação automática de lançamentos.
- Sugestão automática de categoria.
- Detecção automática de recorrências.
- OCR de comprovantes e notas fiscais.
- Alertas preditivos de estouro de orçamento.
- Simulações financeiras.
- Cenários de aumento/redução de renda.
- Cenários de quitação antecipada de prestações.
- Projeção de patrimônio.
- Consolidação de investimentos.
- Compartilhamento financeiro familiar.
- Regras automáticas de split de receita.
- Aplicativo mobile.

---

## 19. Consequência principal da modelagem

A consequência mais importante desta arquitetura é que **uma mesma despesa passa a poder ser analisada por múltiplas dimensões sem ambiguidade**.

Exemplo:

```text
Descrição: Compra no supermercado
Valor: R$ 180
Natureza: Despesa
Categoria: Alimentação / Mercado
Custo de vida: Sim
Essencial: Sim
Recorrente: Não

Pagamento:
R$ 120 -> Cartão Vale Alimentação -> Conta Benefício Alimentação
R$ 60  -> Cartão de crédito Nubank -> Fatura Nubank
```

A categoria responde **onde o dinheiro foi gasto**.

A fonte de receita responde **de onde o dinheiro veio**.

A conta responde **onde o dinheiro está**.

O instrumento responde **como o pagamento foi realizado**.

A alocação responde **qual destino foi planejado para o dinheiro**.

O compromisso responde **quanto do futuro já está ocupado por decisões tomadas hoje**.

Essa separação deverá ser considerada uma regra estrutural do produto, e não apenas uma convenção de interface.

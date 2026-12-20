---
titulo: Discussões sobre o projeto
tipo: discussoes
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DISCUSSIONS.md
verificacao: "absorvido de docs/DISCUSSIONS.md em 2026-12-20 (conteúdo completo)"
---

# Discussões sobre o projeto

Registro de dúvidas, dilemas de design, tradeoffs significativos e decisões que exigiram validação com o usuário.

---

## 2026-08-17 — Etapa 9: materialização e sensibilidade dos alertas

### Contexto

A SPEC §12 (AL-001..AL-007) e o PLANNING §Etapa 9 são intencionalmente vagos em três pontos que mudam materialmente a arquitetura e o esforço:

1. **Materialização** — os alertas devem ser persistidos (tabela + job no worker + ack/resolve) ou computados sob demanda como read model?
2. **Limiares configuráveis (AL-004)** — "80%, 100%, 120%" são fixos ou configuráveis por usuário?
3. **Referência do AL-002** — "fatura acima do planejado" compara com o quê (limite do cartão, despesas planejadas ou orçamento)?

### Opções consideradas

| Decisão | Opção A | Opção B |
|---|---|---|
| Materialização | Read model sob demanda (`GET /alerts`) | Tabela `alerts` + worker + ack/resolve |
| Limiares (AL-004) | Fixos (80% aviso, 100% crítico) + severidade | Configurável por usuário (settings) |
| Referência (AL-002) | `limitAmount` do cartão | Soma das despesas `isPlanned` do período |

### Resolução

Usuário validou a **Opção A em todos os pontos** (read model sob demanda; limiares fixos com severidade derivada; limite do cartão como referência do AL-002). Formalizado na DEC-034.

### Perguntas em aberto

- Configuração por usuário de limiares (AL-004) e sensibilidade de AL-006/AL-007 — pós-MVP.
- Notificações (push/e-mail) e histórico de alertas — pós-MVP.

---

## 2026-08-17 — Etapa 10: escopo do E2E de navegador

### Contexto

O PLANNING §Etapa 10 lista 10 cenários E2E de navegador. Não havia Playwright no projeto, e todos os fluxos financeiros já estavam cobertos em nível de integração (`app.inject` + PostgreSQL real). A UI web é grande (16 abas) e testes de navegador são mais frágeis.

### Opções consideradas

| Decisão | Opção A | Opção B | Opção C |
|---|---|---|---|
| E2E | Subset representativo (3 fluxos core) + documentar o restante | Os 10 cenários completos | Sem E2E de navegador agora |

### Resolução

Usuário validou a **Opção A** (subset representativo + documentar o restante). Formalizado na DEC-038.

### Descoberta durante a implementação

Dois dos três fluxos "core" (benefício e cartão+fatura) **não são executáveis via a UI atual**: o formulário "Instrumentos" só envia `name`/`type`, sem o `accountId`/`creditCardId` exigidos pela API para `BENEFIT_CARD`/`CREDIT_CARD`, e não há editor de restrições por categoria. Em vez de expandir escopo (mudança de UI), o subset de navegador ficou com os fluxos **salário+alocação** e **ledger básico**, e os demais permanecem cobertos em integração — documentado em `docs/e2e.md`.

### Resolução da pendência

O formulário de instrumentos ganhou `accountId`/`creditCardId` e a aba Contas ganhou o editor de restrições de benefício (DEC-039). Com isso, os cenários 2 (benefício) e 3 (cartão+fatura) passaram a ter E2E de navegador (`e2e/beneficio.spec.ts` e `e2e/cartao-fatura.spec.ts`).

### Perguntas em aberto

- Rodar a suíte Playwright em CI (o pipeline já possui a etapa configurada).
- Métricas do worker (jobs/retries/idempotência) — processo separado, pós-MVP.

# Qualidade

## Comandos

| Verificação | Comando |
|---|---|
| Typecheck | `pnpm typecheck` |
| Teste de um arquivo | `pnpm --filter <workspace> run test` |
| Suíte completa | `pnpm test` |
| Lint e formatação | `pnpm lint` |
| Build | `pnpm build` |

**Padrões de código:** `CODING_STANDARDS.md` (lido na revisão; o caminho do arquivo fica aqui, não no `AGENTS.md`).

## Definition of Done

Régua permanente que toda mudança precisa cumprir. Diferente dos critérios de aceite (que mudam por tarefa e respondem "construímos a coisa certa?"), esta lista é sempre a mesma e responde "está pronto segundo o nosso padrão?". Ajuste uma vez; não renegocie a cada sprint.

### Correção
- [ ] Todos os critérios de aceite da tarefa foram atendidos
- [ ] O código roda e se comporta como pretendido, **verificado em execução**, não só compilado ou tipado
- [ ] O comportamento novo tem testes que falham sem a mudança e passam com ela
- [ ] Os testes existentes continuam passando; nenhuma regressão
- [ ] Casos de borda e caminhos de erro tratados, não só o caminho feliz

### Qualidade
- [ ] O código revela a intenção pelos nomes e pela estrutura
- [ ] Sem lógica de negócio duplicada
- [ ] Sem código morto, saída de debug ou blocos comentados
- [ ] A mudança está restrita ao escopo da tarefa; nenhuma refatoração alheia
- [ ] Lint e formatação passam

### Integração
- [ ] A mudança funciona com o resto do sistema, não só isolada
- [ ] Migrações de banco, configuração e feature flags estão contabilizadas
- [ ] Compatibilidade retroativa considerada para qualquer interface pública

### Documentação
- [ ] Interfaces públicas e comportamento visível ao usuário documentados
- [ ] Decisões que valem preservar registradas em `<wiki>/decisoes/`
- [ ] A documentação descreve o estado atual, em linguagem atemporal, não o histórico da mudança

### Pronto para entrega
- [ ] Implicações de segurança revisadas para entrada não confiável, autenticação e dados
- [ ] Observabilidade para caminhos críticos novos (logs, métricas, traces)
- [ ] Existe caminho de rollback para qualquer coisa arriscada
- [ ] Um humano revisou e aprovou antes do merge ou deploy

## Sinais de alerta

- "Está pronto, só não rodei ainda": trabalho não verificado não está pronto.
- "Os testes passam" usado como sinônimo de pronto enquanto docs, regressões ou verificação em execução são pulados.
- Uma régua diferente conforme a pressão do prazo.

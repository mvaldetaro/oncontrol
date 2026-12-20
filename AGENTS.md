## Skills de agentes

### Issue tracker

Issues e specs vivem como issues do GitHub (`mvaldetaro/oncontrol`), gerenciadas via CLI `gh`. Ver `docs/agents/issue-tracker.md`.

### Labels de triagem

Vocabulário de 2 papéis de categoria (`bug`, `enhancement`) e 5 de estado (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`), cada string igual ao nome do papel. Ver `docs/agents/triage-labels.md`.

### Wiki

Wiki em `docs/wiki/` (índice em `docs/wiki/README.md`, linguagem em `docs/wiki/GLOSSARY.md`). Ver `docs/agents/wiki.md`.

### Qualidade

Comandos de typecheck (`pnpm typecheck`), teste de um arquivo (`pnpm --filter <workspace> run test`), suíte completa (`pnpm test`), lint (`pnpm lint`) e build (`pnpm build`); Definition of Done em `docs/agents/qualidade.md`. Ver `docs/agents/qualidade.md`.

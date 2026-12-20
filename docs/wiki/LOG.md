# LOG do OnControl

Log cronológico, só de acréscimo. Registra ingest, consulta e lint da wiki. Só o que aconteceu e quando.

## [2026-12-20] setup | wiki inicializada

- Criação da raiz da wiki em `docs/wiki/`
- Criação de `README.md` (índice) e `LOG.md` (este log)
- Configuração de `docs/agents/`: `issue-tracker.md`, `triage-labels.md`, `wiki.md`, `qualidade.md`
- Bloco `## Skills de agentes` adicionado ao `AGENTS.md`

## [2026-12-20] absorcao | docs/ antigos migrados para a wiki

- Absorção de `docs/SPEC.md` → `docs/wiki/dominios/spec.md` (especificação funcional)
- Absorção de `docs/ARCHITECTURE.md` → `docs/wiki/dominios/arquitetura.md` (arquitetura)
- Absorção de `docs/DESIGN.md` → `docs/wiki/dominios/design.md` (design system)
- Absorção de `docs/PLANNING.md` → `docs/wiki/operacao/planejamento.md` (planejamento)
- Absorção de `docs/HISTORY.md` → `docs/wiki/operacao/historico.md` (histórico de implementação)
- Absorção de `docs/DISCUSSIONS.md` → `docs/wiki/operacao/discussoes.md` (discussões)
- Absorção de `docs/DECISIONS.md` → 42 ADRs em `docs/wiki/decisoes/` (0001 a 0042)
- Atualização de `docs/wiki/README.md` com índice completo de todas as páginas

## [2026-12-20] padrões | CODING_STANDARDS.md e GLOSSARY.md criados

- Criação de `CODING_STANDARDS.md` na raiz (regras de juízo lidas na revisão `/code-review`; caminho registrado em `docs/agents/qualidade.md`)
- Criação de `docs/wiki/GLOSSARY.md` (linguagem ubíqua do projeto; fonte obrigatória para nomes de domínio)

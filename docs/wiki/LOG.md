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

## [2026-12-20] decisao | rotas irmãs por aba

- ADR [0043](decisoes/0043-rotas-irmas-por-aba.md): cada aba do app autenticado vira rota irmã na raiz; `/dashboard` fica só com a visão de relatórios
- Complemento da DEC-043: mapa de segmentos, casca compartilhada com entrada em `/dashboard`, filtros fora da URL, título `{rótulo} · OnControl` e não encontrado sem redirect

## [2026-12-21] decisao | DEC-043 completada com não encontrado e casca de sessão

- Complemento da DEC-043 (P8/P9): página de não encontrada pública com link para `/dashboard`, e checagem de sessão única na casca compartilhada

## [2026-12-21] decisao | sessão deslizante

- ADR [0044](decisoes/0044-sessao-deslizante-renovacao-jwt.md): JWT e cookie `token` re-emitidos a cada requisição autenticada; `JWT_EXPIRES_IN` vira janela de inatividade e 401 leva ao login

## [2026-12-21] entrega | rotas irmãs por aba e sessão deslizante

- Implementação da DEC-043: 16 rotas irmãs na raiz sob a casca `_app`, não encontrado em `/$`, títulos `{rótulo} · OnControl`
- Implementação da DEC-044: renovação deslizante na API e redirecionamento de 401 no web
- Correção: o preflight CORS não autorizava PUT/PATCH/DELETE (default do `@fastify/cors` é `GET,HEAD,POST`), bloqueando toda mutação não-POST no navegador
- Reparo do e2e: dependências do `global-setup`, hidratação no helper `register`, asserções e valores monetários dos cenários antigos, e `RATE_LIMIT_MAX` alto na config do Playwright

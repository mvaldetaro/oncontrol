---
titulo: DEC-040 — `postgres:16-alpine` no Compose + porta do web explícita (`PORT=3001`)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-040) em 2026-12-20"
---

# DEC-040 — `postgres:16-alpine` no Compose + porta do web explícita (`PORT=3001`)

## Contexto

O README documentava "stack completa" via `docker compose up --build`, mas na prática só o banco rodava em Docker — um container manual `oncontrol-pg` (`supabase/postgres:15.1.0.147`, sem volume) ocupava a porta 5432 (na Etapa 0 o acesso ao Docker Hub estava bloqueado). O serviço `web` do Compose mapeava `3001:3001`, mas o servidor Nitro escuta em `3000` por padrão quando `PORT`/`NITRO_PORT` estão ausentes, deixando a web inacessível.

## Decisão

1. **Banco:** usar `postgres:16-alpine` (imagem oficial, conforme README/SPEC) com volume nomeado `postgres_data`. O container manual `oncontrol-pg` foi removido (dados efêmeros, sem volume).
2. **Web:** definir `HOST: 0.0.0.0` e `PORT: 3001` no ambiente do serviço `web`, para o Nitro escutar na porta mapeada (`3001:3001`), coerente com `WEB_PORT=3001` e `WEB_ORIGIN`.

## Justificativa

Alinha o Compose à documentação (PG16) e corrige o descompasso de porta que impedia o acesso à web; mantém a persistência do banco via volume nomeado em vez de camada efêmera de container.

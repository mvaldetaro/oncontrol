---
titulo: DEC-019 — `compose.yaml` com serviço `migrate` + `.env` como fonte única de config
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-019) em 2026-12-20"
---

# DEC-019 — `compose.yaml` com serviço `migrate` + `.env` como fonte única de config

## Contexto

O `compose.yaml` não rodava migrations (a API subia contra banco vazio), não havia `.dockerignore` (o `COPY . .` arrastava `node_modules` do host) e os segredos estavam parcialmente hardcoded.

## Decisão

Serviço one-shot `migrate` (`pnpm db:migrate`, `depends_on: postgres healthy`) e `api`/`worker` com `depends_on: migrate → service_completed_successfully`. Adicionado `.dockerignore` (exclui `node_modules`, `.env`, artefatos). Criados `.env`/`.env.example` lidos pelo Compose (`${VAR}`), pela app (`process.loadEnvFile` subindo a partir do cwd, com precedência para `process.env`) e pelo web (`envDir: "../.."` no Vite). `VITE_API_URL` entra como build arg do web.

## Justificativa

`docker compose up --build` sobe o sistema completo (banco → migrations → api/worker → web) sem passos manuais; `.env` centraliza segredos/config fora do repositório (já ignorado no `.gitignore`).

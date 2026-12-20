---
titulo: DEC-008 — Hash de senha via `crypto.scrypt` (built-in do Node, zero dependência)
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-008) em 2026-12-20"
---

# DEC-008 — Hash de senha via `crypto.scrypt` (built-in do Node, zero dependência)

## Contexto

A Etapa 1 exige cadastro/login (RF-001..RF-007) e o armazenamento seguro de senhas (RNF-006).

## Decisão

Usar `crypto.scrypt` nativo do Node 22 (sem nova dependência), com salt aleatório de 16 bytes e chave derivada de 64 bytes. Formato persistido `base64(salt):base64(hash)`. Comparação com `crypto.timingSafeEqual`.

## Justificativa

Evita dependências nativas (argon2/bcrypt) que complicam builds Docker e já são cobertas por primitivas seguras do runtime. Alternativa documentada para futura troca por argon2, se necessário.

---
titulo: DEC-042 — `Money.toJSON()` para serialização JSON segura
tipo: adr
status: vigente
atualizado: 2026-12-20
fontes:
  - docs/DECISIONS.md
verificacao: "absorvido de docs/DECISIONS.md (DEC-042) em 2026-12-20"
---

# DEC-042 — `Money.toJSON()` para serialização JSON segura

## Contexto

`Money` encapsula um `BigInt` interno (DEC-001). Ao auditar mutações (`insertAuditLog` faz `JSON.stringify(newValue)`), passar um `Money` diretamente lançava `TypeError: Do not know how to serialize a BigInt` (HTTP 500 nos PATCHs).

## Decisão

Adicionar `Money.prototype.toJSON()` retornando `toDecimal()` (a string decimal canônica). `JSON.stringify` passa a invocar `toJSON` automaticamente, serializando qualquer `Money` para `"1234.5600"` sem expor o `BigInt`.

## Justificativa

Tornar o value object serializável em qualquer contexto (auditoria, logs, DTOs), sem mudar a API pública existente (`.toDecimal()` permanece o acesso explícito); elimina a classe de erro sem introduzir conversões ad hoc por call-site.

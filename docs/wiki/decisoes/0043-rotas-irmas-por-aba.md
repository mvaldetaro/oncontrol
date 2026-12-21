---
titulo: DEC-043 — Cada aba do app autenticado é uma rota irmã na raiz
tipo: adr
status: vigente
atualizado: 2026-12-21
fontes:
  - apps/web/src/routes/_app.tsx
verificacao: "mapa, casca, filtros, título, não encontrado e casca de sessão confirmados na discovery de 2026-12-20/21; implementado e coberto por e2e (e2e/rotas.spec.ts)"
---

# DEC-043 — Cada aba do app autenticado é uma rota irmã na raiz

## Contexto

As 16 telas do app autenticado vivem numa única rota `/dashboard` e trocam por estado local. Recarregar ou copiar o link sempre reabre a aba Dashboard. No TanStack Router, o encaixe óbvio seria um layout em `/dashboard` com filhas (`/dashboard/receitas`, `/dashboard/despesas`, …).

## Decisão

Cada aba é uma rota irmã na raiz, no mesmo nível de `/login` e `/register`. `/dashboard` deixa de ser o shell de todas as telas e passa a ser só a visão de relatórios (a aba Dashboard). Um registro individual (uma conta, uma fatura, um lançamento) continua sem URL própria. O segmento é a chave da aba, sem acento: `/dashboard`, `/alertas`, `/receitas`, `/despesas`, `/transferencias`, `/alocacoes`, `/orcamento`, `/metas`, `/recorrentes`, `/prestacoes`, `/contas`, `/fontes`, `/categorias`, `/instrumentos`, `/cartoes`, `/faturas`.

## Justificativa

O endereço da tela fica no primeiro segmento, legível e compartilhável. A árvore aninhada sob `/dashboard` foi rejeitada: manteria o nome "dashboard" como casca do app inteiro, em conflito com a visão de relatórios e com o read model `GET /dashboard` da API.

## Consequências

Barra de topo e navegação (mesmos rótulos, item ativo pela URL) valem em todas essas rotas. O título visível continua "Financeiro"; o título do documento passa a ser `{rótulo} · OnControl`. Sem sessão, qualquer uma delas vai para `/login`. `/`, login e cadastro abrem `/dashboard`. Período, visão competência/caixa e os outros filtros ficam no estado do componente: a URL identifica só a tela. Caminho fora dessa lista, de `/login` e de `/register` mostra não encontrado, sem redirecionar para `/dashboard`. O `GET /dashboard` da API não muda.

O não encontrado é uma página pública e curta: texto "Página não encontrada", link "Ir para o Dashboard" apontando para `/dashboard`, sem barra de topo nem navegação das 16 telas, e título de documento `Página não encontrada · OnControl`. A checagem de sessão acontece uma única vez, na casca compartilhada: trocar de rota não refaz o "Carregando…", o erro não-401 continua na casca, e o formulário aberto se perde na troca — como já acontece hoje ao mudar de aba.

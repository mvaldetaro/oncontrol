# Issue tracker: GitHub

Issues e specs deste repositório vivem como issues do GitHub. Use a CLI `gh` para todas as operações.

## Convenções

- **Criar issue**: `gh issue create --title "..." --body "..."`. Use heredoc para corpos com várias linhas.
- **Ler issue**: `gh issue view <número> --json number,title,body,labels,comments`.
- **Listar issues**: `gh issue list --state open --json number,title,body,labels,comments --jq '[.[] | {number, title, body, labels: [.labels[].name], comments: [.comments[].body]}]'` com `--label` e `--state` conforme necessário.
- **Tornar uma issue sub-issue de uma pai**: `gh issue create --parent <pai> ...` ou, depois, `gh issue edit <pai> --add-sub-issue <filha>` (`gh` 2.94+). Em `gh` mais antigo: `gh api --method POST repos/<dono>/<repo>/issues/<pai>/sub_issues -F sub_issue_id=<id-da-filha>` (id de banco de dados, como em **Bloqueio** abaixo). Sem sub-issues, ponha `Parte de #<pai>` no topo do corpo da filha.
- **Bloqueio**: use as **dependências nativas de issues** do GitHub, a representação canônica e visível na interface. Adicione uma aresta com `gh issue create --blocked-by <n>,<n> ...` ou `gh issue edit <filha> --add-blocked-by <bloqueadora>` (`gh` 2.94+). Em `gh` mais antigo: `gh api --method POST repos/<dono>/<repo>/issues/<filha>/dependencies/blocked_by -F issue_id=<id-da-bloqueadora>`, onde `<id-da-bloqueadora>` é o **id de banco de dados** numérico (`gh api repos/<dono>/<repo>/issues/<n> --jq .id`, _não_ o `#número` nem o `node_id`). Onde dependências não estiverem disponíveis, use como alternativa uma linha `Bloqueada por: #<n>, #<n>` no topo do corpo. Uma tarefa está desbloqueada quando todas as bloqueadoras estão fechadas.
- **Contar bloqueadoras abertas**: `gh api repos/<dono>/<repo>/issues/<n> --jq .issue_dependencies_summary.blocked_by` (só as abertas; 0 significa que pode começar).
- **Comentar**: `gh issue comment <número> --body "..."`
- **Aplicar / remover labels**: `gh issue edit <número> --add-label "..."` / `--remove-label "..."`
- **Fechar**: poste a explicação com `gh issue comment <número> --body "..."` e depois `gh issue close <número>`.

Infira o repositório a partir de `git remote -v`; o `gh` faz isso sozinho dentro de um clone.

Abra issues apenas no repositório do próprio usuário. Em um fork, o `gh` pode usar o repositório pai como padrão: antes do primeiro `gh issue create` da sessão, confira o destino com `gh repo view --json nameWithOwner` e confirme com o usuário se não for o repositório dele.

## Quando uma skill disser "publicar no issue tracker"

Crie uma issue do GitHub.

## Quando uma skill disser "buscar a tarefa relevante"

Leia-a como em **Ler issue**, incluindo os comentários.

## Papéis de triagem

Os papéis e as labels estão em `triage-labels.md`. Para sub-issues e bloqueios use os comandos acima.

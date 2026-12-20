# Labels de triagem

As skills falam em papéis canônicos de triagem. Este arquivo mapeia cada papel para a string de label realmente usada no issue tracker deste repositório.

**Categoria** (toda issue triada leva exatamente uma):

| Papel | Label neste repositório | Significado |
|---|---|---|
| `bug` | `bug` | Algo está quebrado |
| `enhancement` | `enhancement` | Funcionalidade nova ou melhoria |

**Estado** (toda issue triada leva exatamente um):

| Papel | Label neste repositório | Significado |
|---|---|---|
| `needs-triage` | `needs-triage` | O mantenedor precisa avaliar |
| `needs-info` | `needs-info` | Aguardando mais informação de quem reportou |
| `ready-for-agent` | `ready-for-agent` | Totalmente especificada; um agente pode fazer sem supervisão |
| `ready-for-human` | `ready-for-human` | Exige implementação humana |
| `wontfix` | `wontfix` | Não será feita |

Quando uma skill citar um papel (por exemplo "aplique a label pronta-para-agente"), use a string correspondente desta tabela. Edite a coluna "Label neste repositório" para refletir o vocabulário que você realmente usa.

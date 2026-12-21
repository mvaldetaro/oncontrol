# Padrões de código

Lido na revisão (`/code-review`). O que o linter, o formatador e o compilador já impõem não está aqui.

## Princípios

- **Não se repita.** Uma regra de negócio existe em um só lugar. Se aparece em dois, extraia para um módulo compartilhado.
- **Ortogonalidade.** Cada módulo tem uma responsabilidade clara e não sabe mais do que precisa sobre os outros.
- **Sem janelas quebradas.** Não deixe código degradado, comentado ou sem teste acumular; corrija ao tocar no arquivo.
- **Fazer a mudança fácil.** O código revela a intenção pelos nomes e pela estrutura, não por comentários óbvios.

## Estrutura e organização

- **Mantenha o código no workspace certo: `apps/*` para aplicações, `packages/*` para compartilhado.** Por quê: evita dependências circulares e duplicação entre API, web e worker.
- **`packages/domain-types` não depende de aplicações nem de infraestrutura.** Por quê: o domínio deve ser puro e testável sem Fastify, Drizzle ou PostgreSQL.
- **`packages/db` é infraestrutura; não contenha regras financeiras canônicas.** Por quê: persistência e regras de negócio ficam em camadas separadas.
- **O frontend não importa diretamente `packages/db`.** Por quê: o banco é um detalhe de infraestrutura da API.

## Nomes e linguagem de domínio

- **Use os termos do `GLOSSARY.md` para nomear conceitos de domínio.** Por quê: nomes consistentes entre código, issues e documentação evitam ambiguidade (categoria vs instrumento, conta vs fonte).
- **Não crie sinônimos para um conceito que já existe no glossário.** Por quê: dois nomes para a mesma coisa duplicam mental model e geram código paralelo.

## Fronteiras e erros

- **Valide toda entrada na borda do módulo (Zod nos boundaries da API).** Por quê: dados de fora nunca confiamos; regras de negócio veem apenas dados válidos.
- **Propague erros de domínio com códigos estáveis; nunca engula um erro em silêncio.** Por quê: um erro sumido corrompe o ledger financeiro sem deixar rastro.
- **Todo erro capturado deve ser logado ou retornado ao chamador.** Por quê: silêncio mascara falhas financeiras.

## Tipos e contratos

- **Contratos entre módulos via schemas Zod em `packages/contracts`; tipos de domínio puros em `packages/domain-types`.** Por quê: separa validação de entrada de modelagem de domínio.
- **Não use `any`.** Por quê: `any` desativa a verificação de tipos que é nossa principal rede de segurança financeira.

## Testes

- **Nomeie testes por comportamento, não por implementação.** Por quê: o teste deve sobreviver a refatorações internas.
- **A suíte `financial-invariants` é um gate de não-regressão; não remova nem enfraqueça seus invariantes.** Por quê: protege contra dupla contabilização, o erro mais caro deste domínio.
- **Use mocks apenas em seams externos (banco, HTTP, clock); nunca no domínio puro.** Por quê: o domínio puro é determinístico e não precisa de mock.

## Estado e dados

- **Estado de servidor via TanStack Query/cache; estado puramente visual fica local.** Por quê: separa dados oficiais (da API) de UI transitória. Até o Query ser adotado, a convenção em curso é o fetch no mount via `useResourceList`/`useCreateForm` (`apps/web/src/hooks`): siga-a nos módulos novos e não misture abordagens num mesmo módulo.
- **Dados financeiros oficiais vêm sempre da API; o cache do cliente nunca é fonte de verdade.** Por quê: o ledger canônico vive no servidor.

## Interfaces públicas

- **APIs via Fastify com validação Zod; IDs opacos e não enumeráveis.** Por quê: IDs opacos evitam acoplamento e enumeração indevida.
- **Datas com semântica explícita (`transactionDate`, `competenceDate`, `dueDate`, `settledAt`).** Por quê: confundir datas é a raiz de erros de competência vs caixa.

## Segurança e dados sensíveis

- **Segredos apenas em variáveis de ambiente; nunca versionados.** Por quê: credenciais no repositório são vazamento garantido.
- **Autorização owner-based por `userId` em todo recurso financeiro.** Por quê: usuário A não deve ler/escrever dados do usuário B.
- **Nunca logue credenciais, tokens ou payload financeiro completo.** Por quê: logs vazam para observabilidade e suporte.

## Comentários e documentação

- **Comente o porquê, não o quê; priorize ifs e decisões não óbvias.** Por quê: o código já diz o que faz; o porquê é o que se perde com o tempo.
- **Documentação em português-BR.** Por quê: é o idioma do projeto (AGENTS.md).
- **Registre decisões que valem preservar em `<wiki>/decisoes/`.** Por quê: decisões não documentadas são refeitas de forma diferente da próxima vez.

## Dependências

- **Adicione uma biblioteca apenas quando não houver equivalente no stdlib/ecossistema atual e justifique a escolha.** Por quê: cada dependência aumenta o build Docker e a superfície de ataque.
- **Avalie o impacto no build Docker antes de adicionar dependência.** Por quê: dependências nativas ou pesadas quebram a reprodução de containers.

## Git

- **Commits atômicos em português, descrevendo o quê e por quê.** Por quê: um commit deve ser reversível e compreensível isoladamente.
- **PRs pequenos e focados.** Por quê: revisão profunda é inviável em diffs grandes.

# Wiki do projeto

Como as skills devem consumir e manter a wiki deste repositório.

**Raiz da wiki (`<wiki>`)**: `docs/wiki/`

## Antes de explorar, leia

- **`<wiki>/README.md`**: o índice. Comece sempre por ele para achar as páginas relevantes.
- **`<wiki>/GLOSSARY.md`**: a linguagem ubíqua do projeto.
- **`<wiki>/dominios/`**: uma página por assunto ou contexto (contratos, regras, fronteiras). Leia as relevantes ao tema.
- **`<wiki>/decisoes/`**: leia as decisões que tocam a área em que você vai trabalhar.
- **`<wiki>/LOG.md`**: as últimas entradas dizem o que mudou por último.

Se algum desses arquivos não existir, **prossiga em silêncio**. Não sinalize a ausência nem sugira criá-los de antemão. A skill `modelagem-de-dominio` (acionada por `/discovery`) os cria sob demanda, quando termos ou decisões realmente se resolvem.

## Estrutura

```
<wiki>/
├── README.md        # índice (catálogo de páginas, uma linha cada)
├── LOG.md           # log cronológico, só de acréscimo (ingest, consulta, lint)
├── GLOSSARY.md      # linguagem ubíqua
├── decisoes/        # ADRs numerados: por que decidimos (inclui decisoes/fora-de-escopo/)
├── dominios/        # contratos e modelo por assunto/contexto
├── evidencias/      # provas datadas: leia e cite, nunca edite
└── operacao/        # guias, runbooks, ambiente, lições aprendidas
```

## Convenções desta wiki

- **Idioma**: português do Brasil
- **Frontmatter** em toda página: `titulo`, `tipo`, `status`, `atualizado`, `fontes`, `verificacao` (o que foi conferido e o que não foi)
- **ADRs numerados**: `decisoes/0001-slug.md`; demais páginas por assunto, em kebab-case
- **Evidências**: arquivos datados (`<assunto>/<tipo>-AAAA-MM-DD.md`), descrevem a versão de origem; texto, mais o par antes/depois quando a prova é visual — as demais capturas ficam no diretório temporário do usuário
- **Log**: `## [AAAA-MM-DD] operação | título`, só o que aconteceu e quando (ingest, consulta, lint). O commit de onde recuperar uma fonte retirada vai no `fontes` da página que a absorveu, não no log
- **Referência de código**: link relativo para o arquivo quando estável

## Use o vocabulário do glossário

Quando sua saída nomear um conceito de domínio (título de issue, proposta de refatoração, hipótese, nome de teste), use o termo como definido em `GLOSSARY.md`. Não derive para sinônimos que o glossário manda evitar. Se o conceito de que precisa não está no glossário, isso é um sinal: ou você está inventando linguagem que o projeto não usa (reconsidere) ou há uma lacuna real (registre para `modelagem-de-dominio`).

## Sinalize conflitos com decisões

Se sua saída contradiz uma decisão registrada, diga isso explicitamente em vez de sobrescrever em silêncio:

> _Contradiz a decisão "pedidos com event sourcing", mas vale reabrir porque…_

## Regras de manutenção

- `evidencias/` é a camada de provas: leia, cite, nunca modifique nem apague. Uma verificação nova é uma pasta ou arquivo novo.
- Toda página nova ou alterada entra em `<wiki>/README.md` e gera uma entrada em `<wiki>/LOG.md`.
- Contradições são marcadas na página (`> ⚠️ Contradição:`), não resolvidas em silêncio.
- Conferir as fontes técnicas antes de tratar uma regra ou medição como atual: páginas datadas descrevem a versão em que foram escritas.

# Backup e Restore

Documentação operacional de backup/restauração do PostgreSQL do OnControl
(Etapa 10).

## Visão geral

Os dados do OnControl vivem em um único PostgreSQL (serviço `postgres` do
`compose.yaml`, volume `postgres_data`). O backup é um `pg_dump` lógico
periódico, copiado para fora do host principal e com retenção definida.

## Backup periódico

Use `pg_dump` em formato custom (comprimido, restaurável via `pg_restore`):

```bash
# Variáveis usadas no resto do documento (ajuste para o seu ambiente).
DB_USER=postgres
DB_PASSWORD=postgres
DB_HOST=localhost
DB_PORT=5432
DB_NAME=oncontrol

# Backup diário (rode via cron/agendador do sistema).
PGPASSWORD="$DB_PASSWORD" pg_dump \
  --host="$DB_HOST" --port="$DB_PORT" --username="$DB_USER" \
  --dbname="$DB_NAME" --format=custom --no-owner \
  --file="backup-$(date +%F).dump"
```

Recomenda-se agendar fora do pico de uso (ex.: madrugada) para minimizar o
impacto no serviço.

## Retenção

- **Diários:** manter os últimos 7 dias.
- **Semanais:** manter as últimas 4 semanas.
- **Mensais:** manter os últimos 12 meses.

Exemplo de limpeza (apague backups mais antigos que N dias):

```bash
find /caminho/do/backup -name 'backup-*.dump' -mtime +7 -delete
```

## Cópia fora do host principal

O backup **não** deve residir apenas no servidor do banco. Copie para um
destino externo (object storage S3-compatível, outro servidor ou volume
criptografado):

```bash
# Exemplo com AWS CLI para S3.
aws s3 cp "backup-$(date +%F).dump" "s3://seu-bucket/oncontrol/backups/"
```

## Criptografia

- Em repouso: use armazenamento com criptografia ativada (S3 SSE, disco LUKS,
  volume EBS criptografado, etc.).
- Em trânsito: transporte por TLS (S3/HTTPS/SSH) e/ou criptografe o arquivo
  antes de enviá-lo:

```bash
# Criptografa o dump com uma chave simétrica (armazene a chave em cofre).
gpg --symmetric --cipher-algo AES256 "backup-$(date +%F).dump"
```

## Restore testado

O restore deve ser **testado regularmente** (RNF): um backup que nunca foi
restaurado não é um backup confiável. Procedimento:

1. Suba um PostgreSQL limpo (ou use um banco vazio separado):

   ```bash
   docker run --rm -d --name pg-restore-test \
     -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=oncontrol_restore \
     -p 5433:5432 postgres:16-alpine
   ```

2. Recrie o banco alvo (o `pg_restore --clean` não recria o próprio database):

   ```bash
   PGPASSWORD=postgres createdb --host=localhost --port=5433 --username=postgres oncontrol_restore
   ```

3. Restaure:

   ```bash
   PGPASSWORD=postgres pg_restore \
     --host=localhost --port=5433 --username=postgres \
     --dbname=oncontrol_restore --clean --if-exists --no-owner \
     "backup-YYYY-MM-DD.dump"
   ```

   (se o dump estiver criptografado, decriptografe antes: `gpg --decrypt`.)

4. Verifique (contagem de usuários e consistência mínima):

   ```sql
   SELECT count(*) FROM users;
   SELECT count(*) FROM transactions;
   ```

5. Encerre o banco de teste:

   ```bash
   docker rm -f pg-restore-test
   ```

## Pontos de atenção

- Teste o restore a cada release e ao menos uma vez por mês.
- Mantenha as credenciais de backup fora do repositório (chaves/copiar para
  cofre). O `.env` já é ignorado pelo `.gitignore`.
- Em ambientes com réplica/streaming, considere o backup lógico como camada
  adicional de proteção contra corrupção lógica (não apenas falha de hardware).

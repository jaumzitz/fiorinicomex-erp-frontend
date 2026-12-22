# Implantação local no Windows (etapa atual)

**Decidido em 2026-12-22:** o sistema começa **sem servidor**, em **um
computador Windows 11, usado por uma pessoa**. Sem iPhone até existir um
servidor. O plano do VPS ([08](08-implantacao-vps.md)) fica adiado.

## Arquitetura

```
Edge (front atual, instalado como app)
   └─> programa Node em 127.0.0.1 (serve o front e /api)
          └─> C:\Netuno\dados\  ├─ netuno.db  (SQLite)
                                └─ anexos\
```

| Peça | Escolha |
|---|---|
| Programa local | Node + Fastify + Zod, em `server/` |
| Banco | SQLite, um arquivo; acesso com Kysely |
| Anexos | arquivos em disco, nome original no banco |
| Início | junto com o Windows (tarefa agendada) e atalho na área de trabalho |
| Login | desligado: um usuário administrador fixo |
| Numerário em PDF | "Salvar como PDF" do próprio Edge, a partir da prévia |
| E-mail | envio manual no início |

Sem Docker, sem servidor de banco.

## Regras

- O programa escuta **só em `127.0.0.1`** e recusa `Host`/`Origin` de fora,
  para que outro computador da rede ou um site aberto no navegador não acesse
  os dados.
- A pasta de dados fica **fora do OneDrive e do Google Drive**: sincronizar um
  banco em uso pode corrompê-lo.
- **Backup diário:** cópia consistente do banco (`VACUUM INTO`) mais os anexos
  para uma pasta sincronizada com a nuvem. Restauração testada antes de usar
  com dados reais.
- A cópia na nuvem sai do computador: vale o que está em 08, seção 12, sobre
  LGPD.
- Ligar a criptografia do disco do Windows (roubo ou perda do computador).

## O que fica para quando houver servidor

Portal do cliente, link por PI com código por e-mail, login com TOTP e acesso
pelo iPhone. As telas de login e o cliente de API já feitos continuam no
repositório; o contrato ([07](07-contrato-api.md), rotas `/interno`) vale para
o programa local. O mesmo programa pode ir para o servidor depois.

## Banco

As migrações em `db/migrations/` são SQLite (detalhes em
[04-schema-banco.md](04-schema-banco.md)): enums são `CHECK`, o número do PI
sai de um contador na mesma transação, dinheiro é inteiro em centavos, e o
schema `portal` e as roles ficaram de fora por ora. O banco nasce com o usuário
administrador e o catálogo de tributos; empresas e processos começam vazios.

A conexão usa `foreign_keys = ON`, WAL e `busy_timeout`. O programa aplica as
migrações ao iniciar, em ordem de nome, cada arquivo numa transação (sem
`BEGIN`/`COMMIT` no arquivo), e registra em `_migracoes`. Durante a migração as
chaves estrangeiras ficam desligadas (recriar uma tabela no SQLite exige isso)
e são conferidas antes do `COMMIT`. Se o banco já existe e há migração
pendente, faz antes uma cópia `netuno-antes-migracao-*.db` na pasta de backup;
sem a cópia, não migra. Banco com migração que o programa não conhece não é
aberto.

## Como rodar

Node 22 ou mais novo. Na raiz do repositório:

```powershell
npm install
npm run build:local      # front sem login (admin fixo), em dist/
cd server
npm install
npm run build
npm start                # http://127.0.0.1:4780
```

- `npm run build` (o normal) sobrescreve `dist/` com a versão que pede login.
  Depois dele, rode `npm run build:local` de novo; o programa avisa no log.
- Desenvolvimento do programa: `npm run dev` em `server/`, com dados em
  `C:\Netuno\dados-dev` e backups em `C:\Netuno\backups-dev`. Com o programa
  instalado aberto, use outra porta (`NETUNO_PORTA`). O Vite ainda não encaminha
  `/api` (entra na etapa 2B; o proxy precisa de `changeOrigin: true`).
- A API fica em `/api/interno/*` ([07](07-contrato-api.md)); o front ainda não a
  usa.
- `npm run seed:demo`: carrega os dados de `src/data/mock-data.ts` (sem anexos)
  no banco de desenvolvimento. Recusa a pasta real e banco que já tenha
  processos ou empresas.
- `npm test` (pasta temporária) e `npm run typecheck`.
- `GET /api/saude` mostra o estado do programa e do backup
  (`ok`, `pendente` ou `falhou`, com a data do último).

| Variável | Padrão |
|---|---|
| `NETUNO_PORTA` | `4780` (1024 a 65535) |
| `NETUNO_DADOS` | `C:\Netuno\dados`; recusada se dentro do OneDrive ou Google Drive |
| `NETUNO_BACKUP` | `%OneDrive%\Netuno-backups`; sem OneDrive, `C:\Netuno\backups` |

Os caminhos são completos (com a letra da unidade). Uma pasta espelhada pelo
Google Drive com nome fora do comum não é detectada.

## Backup e restauração

Automático ao iniciar, se o último tiver mais de 24 h, e depois diariamente
enquanto o programa estiver aberto. Ficam os 30 bancos mais recentes; os anexos
só são acrescentados, nunca apagados do destino. Os comandos, em `server/`:

```powershell
npm run backup                     # cópia manual, pode ser com o programa aberto
npm run restaurar                  # lista os backups
npm run restaurar -- netuno-AAAAMMDD-HHMMSS-mmm.db   # ou o caminho completo
```

Para restaurar:

1. Feche o programa (a restauração recusa se ele estiver aberto).
2. Rode o comando com o arquivo escolhido. Ele confere a integridade antes de
   tocar em qualquer coisa, guarda o banco atual em
   `C:\Netuno\dados\antes-de-restaurar\` e recupera os anexos que faltarem (da
   pasta `anexos` ao lado do arquivo).
3. Inicie o programa.

`backup` e `restaurar` agem sobre os dados **reais**. Para outra pasta, defina
`NETUNO_DADOS` e `NETUNO_BACKUP` antes (no PowerShell o npm engole opções como
`--dev`).

## Ordem de execução

1. `server/` com banco, schema e backup.
2. API de CRUD e migração dos Contexts.
3. Anexos.
4. Instalação no Windows (início automático, atalho, restauração).
5. Importação da planilha atual, quando o arquivo estiver disponível.

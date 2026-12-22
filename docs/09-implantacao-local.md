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

As migrações atuais são de PostgreSQL e nunca foram aplicadas. Passam para
SQLite: enums viram `CHECK`, o número do PI sai de um contador em transação, e
o schema `portal` e as roles saem por ora.

## Ordem de execução

1. `server/` com banco, schema e backup.
2. API de CRUD e migração dos Contexts.
3. Anexos.
4. Instalação no Windows (início automático, atalho, restauração).
5. Importação da planilha atual, quando o arquivo estiver disponível.

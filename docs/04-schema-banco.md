# Schema do banco de dados

Proposta de schema relacional (Postgres, hospedado em **Aurora Serverless v2
na AWS** — atualizado 2026-09-27, era Supabase até então; ver
[05-implantacao-aws.md](05-implantacao-aws.md) para a arquitetura completa),
derivada do modelo de domínio em [03-modelo-dominio.md](03-modelo-dominio.md).
Convenção: tabelas e colunas em `snake_case`, em português, espelhando os
nomes já usados no front-end (só troca de `camelCase` para `snake_case`).

O SQL executável correspondente está em
[`db/migrations/20260808000000_initial_schema.sql`](../db/migrations/20260808000000_initial_schema.sql).
Mudanças de segurança (2026-12-19) estão numa migração incremental própria,
`20261219000000_seguranca_auth_auditoria.sql`. Como o projeto ainda não tem nenhum RDS provisionado, a migração inicial é editada
diretamente para acompanhar o modelo de domínio (não há histórico de
migração "real" para preservar ainda) — isso deve mudar assim que houver uma
instância rodando: dali em diante, mudanças de schema devem virar novas
migrações incrementais, nunca editar uma já aplicada.

## Decisões de modelagem

- **`empresas` unificada**: clientes, exportadores, fornecedores de frete,
  agentes de carga, transportadores e recintos são todos a mesma tabela,
  diferenciados por uma tabela associativa `empresa_relacionamentos`
  (N:N com um enum de papel) — porque uma empresa pode acumular papéis
  (ex.: cliente e exportador ao mesmo tempo).
- **`numerarios` como tabela própria, 1:1 opcional com `processos`**: nem
  todo PI tem numerário, e quando tem, é só um.
- **`numerario_tributos` guarda um snapshot de texto (`descricao`)**, não só
  uma FK para o catálogo — porque o catálogo pode ter itens renomeados ou
  inativados depois, e isso não deve alterar retroativamente um numerário já
  enviado ao cliente. Ainda assim, guarda uma FK opcional
  `tributo_catalogo_id` para permitir relatórios agregados por tipo de
  tributo sem depender de match textual.
- **`tributos_catalogo` é soft-delete via `ativo`**, nunca `DELETE` — mesmo
  padrão do front-end, para não quebrar a FK opcional citada acima.
- **`empresas`, `contatos_empresa` e `comentarios` também são soft-delete via
  `ativo`** (resolvido 2026-08-15) — "inativar" um registro some das
  sugestões/listagens padrão mas preserva o histórico e não quebra FKs
  (ex.: um PI antigo continua apontando para uma empresa inativada).
  **`processo_produtos` e `anexos` são a exceção**: são `DELETE` de verdade,
  porque não são referenciados por nenhuma outra tabela. No caso de `anexos`,
  o `DELETE` precisa ser acompanhado da remoção do objeto no Storage.
- **`processo_produtos` tem `nome` + `quantidade`** (antes era só uma coluna
  `produto` de texto) — acompanhando a mudança do front-end de
  `produtos: string[]` para `Produto[]` em 2026-09-18.
- **`usuarios` também é soft-delete via `ativo`** (2026-09-24) — "inativar"
  revoga o acesso sem apagar o registro. Tinha ficado de fora da migração
  quando o campo foi adicionado no front-end; corrigido junto com a tela de
  gestão de usuários.
- **`tributos_catalogo.padrao`** (2026-09-24) — quais itens entram
  automaticamente em todo numerário novo. Antes era uma lista hardcoded no
  front-end (`TRIBUTOS_CATALOGO_PADRAO`, os mesmos 6 itens do seed); agora é
  um campo editável por item (tela `/admin/tributos`), então a
  aplicação/API deve gerar `numerario_tributos` de um numerário novo
  consultando `tributos_catalogo where padrao and ativo`, não uma lista
  fixa no código.
- **`preferencias_sistema` é singleton, separada de `empresa_config`**
  (2026-09-24) — mesmo padrão de linha única (índice único parcial), mas
  conceitualmente distinta: não é dado institucional da empresa, é
  comportamento do front-end (hoje só o separador de exibição do número do
  PI). `processos.numero` continua sempre `PI-{sequência}` no banco; o
  separador é só uma transformação de exibição, nunca deve ser aplicado ao
  dado armazenado nem à geração do próximo número.
- **`portal_usuarios` (nova, 2026-09-27)** — mapeia uma conta Cognito do
  portal do cliente (`cognito_sub`) para uma `Empresa` (`empresa_id`), N:1
  (uma empresa pode ter múltiplas contas — decidido junto com a arquitetura
  AWS, ver [05-implantacao-aws.md](05-implantacao-aws.md)). Sem
  contrapartida em `domain.ts`: é infraestrutura de auth, não modelo de
  negócio.
- **`processos.link_token_version` (nova, 2026-09-27)** — mecanismo de
  revogação do link/token de acesso a um PI sem conta (mecanismo 3 de
  [05-implantacao-aws.md](05-implantacao-aws.md)): incrementar essa coluna
  invalida de uma vez todos os tokens já emitidos pra aquele PI, sem
  precisar de uma tabela de blacklist. Também sem contrapartida em
  `domain.ts` pelo mesmo motivo do item acima.
- **Enums do Postgres** para todo conjunto fechado de valores (`pi_status`,
  `pi_modal`, `pi_tipo_carga`, `tipo_relacionamento_empresa`,
  `numerario_status`, `separador_numero_pi`) — mapeiam 1:1 para os
  `as const` arrays do TypeScript. `unidade_medida` e
  `canal_parametrizacao` (2026-09-27, ver abaixo) seguem o mesmo padrão,
  mas **ainda não têm** contrapartida em `domain.ts` — são campos novos que
  o front-end (Fase 1, mockado) ainda não modela.
- **`processo_produtos.unidade_medida` (2026-09-27)** — enum fixo (`kg`,
  `unidade`, `caixa`, `tonelada`, `litro`, `m3`) em vez de texto livre, pra
  não deixar "kg"/"Kg"/"quilos" coexistindo pro mesmo conceito. Lista pode
  crescer — é só adicionar valor ao enum.
- **`processos.canal_parametrizacao` (2026-09-27)** — nível de fiscalização
  da Receita Federal (`verde`/`amarelo`/`vermelho`), nullable: só é
  conhecido depois que a DI é registrada, por isso mora junto dos outros
  campos de Desembaraço (`numero_di`, `data_ci` etc.), não nas
  "Informações primárias".
- **`processos.numero` agora tem `default`** (2026-09-27) —
  `'PI-' || nextval('pi_numero_seq')`. `nextval()` é atômico no Postgres,
  então substitui o cálculo client-side `PI-{maior + 1}` (que só
  funcionava porque a Fase 1 não tem escrita concorrente).
- **`exportador_id` é FK opcional para `empresas`** (resolvido 2026-08-15) —
  ver a nota em [03-modelo-dominio.md](03-modelo-dominio.md) sobre como o
  front-end resolve isso sem exigir cadastro prévio (cria a empresa
  automaticamente quando o nome digitado não corresponde a nenhuma
  sugestão).
- **RLS (Row Level Security)** ainda não está no schema — a Fase 1 do
  front-end não tem autenticação, então não há ainda um "usuário logado"
  para uma policy referenciar. Camada de API e modelo de auth já foram
  decididos (2026-09-27, ver [05-implantacao-aws.md](05-implantacao-aws.md)):
  Lambda + API Gateway, com Cognito (dois User Pools) + link assinado por PI.
  RLS "de verdade" no Postgres continua em aberto como possível camada extra
  — a filtragem primária deve acontecer no código da API (Lambda), que já
  recebe as claims do chamador via authorizer.

## Diagrama ER

```mermaid
erDiagram
    EMPRESAS {
        uuid id PK
        text nome_fantasia
        text razao_social
        boolean estrangeira
        text cnpj
        text tax_id
        text pais
        text site
        text telefone
        text email
        boolean ativo
        timestamptz criado_em
        timestamptz atualizado_em
    }

    EMPRESA_RELACIONAMENTOS {
        uuid empresa_id PK_FK
        enum tipo PK
    }

    CONTATOS_EMPRESA {
        uuid id PK
        uuid empresa_id FK
        text nome
        text telefone
        text email
        boolean ativo
    }

    EMPRESA_CONFIG {
        uuid id PK
        text nome
        text razao_social
        text cnpj
        text responsavel
        text endereco
        text email
        text telefone
        text banco
        text agencia
        text conta
        text pix
        text logo_horizontal_url
        text icone_url
        timestamptz atualizado_em
    }

    USUARIOS {
        uuid id PK
        text nome
        text email
        text cargo
        timestamptz criado_em
        boolean ativo
        text cognito_sub UK
        enum papel
    }

    CONFIGURACAO_SEGURANCA {
        uuid id PK
        integer otp_validade_min
        integer sessao_link_duracao_min
        integer otp_tentativas
        integer otp_intervalo_envio_seg
        integer otp_envios_por_hora
        integer link_validade_dias_pos_encerramento
        timestamptz atualizado_em
        uuid atualizado_por FK
    }

    LINK_OTP {
        uuid id PK
        uuid processo_id FK
        uuid contato_id FK
        text codigo_hash
        timestamptz expira_em
        integer tentativas
        timestamptz usado_em
        timestamptz criado_em
    }

    LINK_ACESSOS {
        uuid id PK
        uuid processo_id FK
        timestamptz criado_em
        text ip_truncado
    }

    AUDITORIA {
        uuid id PK
        timestamptz criado_em
        uuid usuario_id FK
        enum grupo
        text acao
        text entidade
        uuid entidade_id
        jsonb valor_anterior
        jsonb valor_novo
        text ip_truncado
    }

    PORTAL_USUARIOS {
        uuid id PK
        uuid empresa_id FK
        text cognito_sub UK
        text email
        boolean ativo
        timestamptz criado_em
    }

    PREFERENCIAS_SISTEMA {
        uuid id PK
        enum separador_numero_pi
    }

    PROCESSOS {
        uuid id PK
        text numero UK
        uuid cliente_id FK
        enum status
        enum modal
        uuid fornecedor_frete_id FK
        uuid exportador_id FK
        text referencia_cliente
        boolean licenca_importacao
        enum tipo_carga
        text navio
        text origem
        text destino
        date previsao_embarque
        date previsao_chegada
        text hbl_hawb
        text conhecimento_embarque
        date data_liberacao_mapa
        date data_chegada
        date data_presenca_carga
        date numerario_enviado_em
        date numerario_pago_em
        text numero_di
        date data_ci
        date data_siscargo
        date data_icms
        date data_encerramento
        enum canal_parametrizacao
        integer link_token_version
        timestamptz criado_em
        timestamptz atualizado_em
    }

    PROCESSO_FORNECEDORES_COTADOS {
        uuid processo_id PK_FK
        uuid empresa_id PK_FK
    }

    PROCESSO_PRODUTOS {
        uuid id PK
        uuid processo_id FK
        text nome
        numeric quantidade
        enum unidade_medida
    }

    NUMERARIOS {
        uuid id PK
        uuid processo_id FK_UK
        text invoice
        numeric cotacao_moeda
        enum status
    }

    TRIBUTOS_CATALOGO {
        uuid id PK
        text nome UK
        boolean ativo
        boolean padrao
    }

    NUMERARIO_TRIBUTOS {
        uuid id PK
        uuid numerario_id FK
        uuid tributo_catalogo_id FK
        text descricao
        numeric valor
    }

    COMENTARIOS {
        uuid id PK
        uuid processo_id FK
        text autor
        uuid usuario_id FK
        text texto
        timestamptz criado_em
        boolean visivel_no_portal
        enum estagio
        boolean ativo
    }

    ANEXOS {
        uuid id PK
        uuid processo_id FK
        text nome_arquivo
        text nome_original
        text tipo_mime
        bigint tamanho_bytes
        timestamptz enviado_em
        boolean visivel_no_portal
        text storage_path
    }

    EMPRESAS ||--o{ EMPRESA_RELACIONAMENTOS : "possui papel"
    EMPRESAS ||--o{ CONTATOS_EMPRESA : "possui"
    EMPRESAS ||--o{ PORTAL_USUARIOS : "tem contas de portal"
    EMPRESAS ||--o{ PROCESSOS : "e cliente em (cliente_id)"
    EMPRESAS ||--o{ PROCESSOS : "e fornecedor aceito em (fornecedor_frete_id)"
    EMPRESAS ||--o{ PROCESSOS : "e exportador em (exportador_id)"
    EMPRESAS ||--o{ PROCESSO_FORNECEDORES_COTADOS : "e cotado em"
    PROCESSOS ||--o{ PROCESSO_FORNECEDORES_COTADOS : "convida"
    PROCESSOS ||--o{ PROCESSO_PRODUTOS : "contem"
    PROCESSOS ||--o| NUMERARIOS : "possui"
    PROCESSOS ||--o{ COMENTARIOS : "possui"
    PROCESSOS ||--o{ ANEXOS : "possui"
    NUMERARIOS ||--o{ NUMERARIO_TRIBUTOS : "possui"
    TRIBUTOS_CATALOGO ||--o{ NUMERARIO_TRIBUTOS : "sugere descricao para"
    PROCESSOS ||--o{ LINK_OTP : "tem OTPs de link"
    CONTATOS_EMPRESA ||--o{ LINK_OTP : "recebe codigo"
    PROCESSOS ||--o{ LINK_ACESSOS : "registra acessos por link"
    USUARIOS ||--o{ COMENTARIOS : "e autor de (usuario_id)"
    USUARIOS ||--o{ AUDITORIA : "executa"
    USUARIOS ||--o| CONFIGURACAO_SEGURANCA : "alterou por ultimo"
```

> `USUARIOS.id` **não** referencia mais `auth.users` (isso era Supabase Auth;
> o provedor agora é Cognito — ver [05-implantacao-aws.md](05-implantacao-aws.md)).
> Desde a migração `20261219000000_seguranca_auth_auditoria.sql`, `usuarios`
> tem `cognito_sub` (único, nullable para linhas legadas) e `papel`
> (`admin` | `desenvolvedor`, default `admin`), espelhando os grupos do
> User Pool interno. `PORTAL_USUARIOS` já nascia com `cognito_sub` (User
> Pool separado, do portal do cliente).
> `EMPRESA_CONFIG`, `PREFERENCIAS_SISTEMA` e `CONFIGURACAO_SEGURANCA` são
> tabelas singleton (uma única linha, reforçada por índice único parcial) —
> só `CONFIGURACAO_SEGURANCA` se liga a outra tabela (`atualizado_por`).

## Segurança, auditoria e portal (migração 2026-12-19)

Migração incremental
[`db/migrations/20261219000000_seguranca_auth_auditoria.sql`](../db/migrations/20261219000000_seguranca_auth_auditoria.sql),
derivada de [06-seguranca.md](06-seguranca.md). A migração inicial **não** foi
editada.

- **`configuracao_seguranca`** (singleton, nasce com uma linha de padrões):
  `otp_validade_min` 5 (1-30), `sessao_link_duracao_min` 240 (15-720),
  `otp_tentativas` 5 (3-10), `otp_intervalo_envio_seg` 60 (30-600),
  `otp_envios_por_hora` 5 (1-20), `link_validade_dias_pos_encerramento` 30
  (1-365). Os limites são CHECKs e espelham
  `LIMITES_CONFIGURACAO_SEGURANCA` em `domain.ts`. `atualizado_por` guarda
  quem alterou; o histórico (anterior/novo) vai para `auditoria`.
- **`link_otp`**: só o HMAC do código (`codigo_hash`), `expira_em`,
  `tentativas`, `usado_em`. FKs com `on delete cascade` para `processos` e
  `contatos_empresa` (contatos são soft delete; o cascade só vale para
  remoção real do PI). Índices por `(processo_id, criado_em)` e
  `(contato_id, criado_em)` (limite de envios/hora e intervalo mínimo) e por
  `expira_em` (limpeza).
- **`link_acessos`**: PI, hora e IP **truncado pela aplicação**. Retenção de
  90 dias.
- **`limpar_link_efemeros()`**: apaga OTPs expirados há mais de 1 dia (a
  janela de 1 h do limite de envios precisa das linhas recentes) e acessos
  com mais de 90 dias. Deve ser chamada por job agendado.
- **`auditoria`** (append-only): `usuario_id` (nulo para ações do sistema),
  `grupo` no momento da ação, `acao`, `entidade`, `entidade_id`,
  `valor_anterior`/`valor_novo` (`jsonb`, sem segredos) e `ip_truncado`.
  Trigger bloqueia `UPDATE`, `DELETE` e `TRUNCATE`, e há `REVOKE` para
  `public`. A FK para `usuarios` não tem `on delete` (usuário é soft delete).
  A expurgação por retenção de 5 anos exige rotina de manutenção que
  desliga o trigger.
- **`comentarios.usuario_id`** (FK nullable): `autor` texto continua
  obrigatório para legado e exibição.
- **`anexos`**: `nome_original` (como enviado; `nome_arquivo` é o nome de
  exibição sanitizado), `tipo_mime` e `check (tamanho_bytes >= 0)`.
- **Schema `portal` + role `netuno_portal_leitura`**: views
  `portal.processos`, `produtos`, `numerarios`, `numerario_tributos`,
  `comentarios` (só `ativo` e `visivel_no_portal`; sem `autor`/`usuario_id`),
  `anexos` (só `visivel_no_portal`; sem `nome_original`), `dados_pagamento`
  (de `empresa_config`, só dados bancários) e `contas` (cognito_sub ->
  empresa). Ficam de fora fornecedor de frete/cotações, `usuarios`,
  contatos e qualquer comentário/anexo privado. O numerário em digitação
  (`nao_liberado`) é filtrado na view. A role é somente leitura
  (`default_transaction_read_only`) e sem acesso às tabelas; **a senha vem
  do Secrets Manager e é aplicada fora da migração**. O filtro por empresa
  continua no código da API; as views só aplicam regras globais.

## Mapeamento tipo TypeScript → tabela

| Tipo em `domain.ts` | Tabela(s) |
|---|---|
| `Empresa` | `empresas` + `empresa_relacionamentos` + `contatos_empresa` |
| `EmpresaConfig` | `empresa_config` (singleton) |
| `PreferenciasSistema` | `preferencias_sistema` (singleton) |
| `Usuario` | `usuarios` (+ `papel`, `cognito_sub`) |
| `ConfiguracaoSeguranca` | `configuracao_seguranca` (singleton) |
| `ProcessoImportacao` | `processos` + `processo_fornecedores_cotados` |
| `Produto` | `processo_produtos` |
| `Numerario` | `numerarios` |
| `ItemTributo` | `numerario_tributos` |
| `TributoCatalogo` | `tributos_catalogo` |
| `Comentario` | `comentarios` |
| `Anexo` | `anexos` |

`portal_usuarios`, `link_otp`, `link_acessos` e `auditoria` não têm uma
linha aqui porque não são tipos de domínio de negócio — são tabelas de
infraestrutura de auth/segurança, sem contrapartida em `domain.ts`.

## O que ainda falta decidir antes de provisionar

0. ~~Camada de API entre o front-end e o RDS~~ → **[DECIDIDO 2026-09-27]**
   Lambda + API Gateway, banco Aurora Serverless v2 (variante do RDS) via
   Data API. Ver [05-implantacao-aws.md](05-implantacao-aws.md).
1. ~~RLS e modelo de auth~~ → **[DECIDIDO 2026-09-27]** 2 usuários internos
   (Cognito User Pool próprio) + portal do cliente com conta (e-mail+senha,
   múltiplas contas por empresa, Cognito User Pool separado) e/ou link
   assinado por PI (sem conta). CNPJ como credencial foi descartado.
   Enforcement de acesso é no código da API, não RLS. Token do link expira
   30 dias após `data_encerramento`/cancelamento (avaliado a cada request,
   não como `exp` fixo no JWT) e é revogável via `link_token_version`. A
   tabela `portal_usuarios` e a coluna `processos.link_token_version` já
   estão na migração — ver [05-implantacao-aws.md](05-implantacao-aws.md).
   Existe uma tela de login (`/login`) desenhada, mas ainda sem nenhuma
   lógica por trás — isso é implementação, não decisão de arquitetura.
2. ~~Unidade de medida de `processo_produtos.quantidade`~~ → **[DECIDIDO
   2026-09-27]** enum fixo `unidade_medida` (`kg`, `unidade`, `caixa`,
   `tonelada`, `litro`, `m3`), coluna nova em `processo_produtos`, default
   `'unidade'`. Lista pode crescer depois — é só adicionar valor ao enum.
3. ~~Onde entra `canal de parametrização`~~ → **[DECIDIDO 2026-09-27]** aba
   Desembaraço, junto de `numero_di`/`data_ci`/etc. — só é conhecido depois
   que a DI é registrada. Enum `canal_parametrizacao` (`verde`, `amarelo`,
   `vermelho`), coluna nullable em `processos`.
4. ~~Confirmar semântica de `data_ci` e `data_siscargo`~~ → **[CONFIRMADO
   2026-09-27]** a semântica documentada em
   [01-dominio-negocio.md](01-dominio-negocio.md) está correta, nomes
   definitivos.
5. ~~Layout de keys no bucket S3~~ → **[DECIDIDO 2026-09-27]** anexos em
   `anexos/{processo_id}/{anexo_id}-{nome_arquivo}`; logo/ícone da empresa
   em paths fixos `empresa-config/logo.{ext}` e `empresa-config/icone.{ext}`
   (é singleton, não precisa de uuid) — cache velho após substituição se
   resolve com versionamento do bucket, não mudando a key. Ver
   [05-implantacao-aws.md](05-implantacao-aws.md).
6. ~~Geração do número do PI~~ → **[DECIDIDO 2026-09-27]** `sequence`
   (`pi_numero_seq`) do Postgres como default da coluna
   (`default ('PI-' || nextval('pi_numero_seq'))`) — atômico, substitui o
   cálculo client-side `PI-{maior + 1}` que só funcionava por não haver
   escrita concorrente na Fase 1. Já aplicado na migração.

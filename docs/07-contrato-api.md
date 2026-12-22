# Contrato da API REST (proposta)

> **2026-12-21:** hospedagem em VPS
> ([08-implantacao-vps.md](08-implantacao-vps.md)).

Status: **proposta de 2026-12-19, para revisão.** Nada disto está
implementado: não existe API nem endpoint. O front já tem o cliente da
autenticação (seção 2.1); o restante ainda roda sobre Contexts mockados. Este documento é o que o lote 2 (migrar os Contexts para
a API) e o back-end vão seguir, depois de revisado.

Fontes: [03-modelo-dominio.md](03-modelo-dominio.md) / `src/types/domain.ts`
(modelo), [04-schema-banco.md](04-schema-banco.md) (tabelas e views do
portal), [06-seguranca.md](06-seguranca.md) (regras de acesso),
[08-implantacao-vps.md](08-implantacao-vps.md) (infra). O cliente HTTP do
front é `src/lib/api/cliente.ts`.

Itens marcados **[DECISÃO]** são escolhas minhas, sem respaldo nos outros
documentos, para o usuário aprovar ou trocar. Itens **[DOMÍNIO]** precisam de
mudança em `domain.ts` (via `especialista-banco`).

## 1. Convenções gerais

- **Formato**: JSON UTF-8. Campos em `camelCase` e em português, com os
  mesmos nomes de `domain.ts` (o front não precisa de camada de tradução).
  Datas `YYYY-MM-DD`; instantes (`criadoEm` de comentário, `atualizadoEm`)
  em ISO 8601 UTC. O banco usa `snake_case`; a conversão é do back-end.
- **Três famílias de rota**, cada uma com sua verificação
  (docs/06, seção 3). Um token de uma família nunca vale em outra:
  - `/interno/*`: sessão de conta **interna** (papéis `admin` e `desenvolvedor`).
  - `/portal/*`: sessão de conta do **portal** (cliente).
  - `/link/*`: rota do **link por PI** (JWT do link, depois sessão do OTP).
- **Versionamento** **[DECISÃO]**: sem `/v1` no caminho. Front e API são
  publicados juntos por uma pessoa só; mudanças são aditivas e uma quebra
  vira `/interno/v2/...` quando precisar. Evita um prefixo que ninguém usa.
- **Prefixo**: todas as rotas ficam sob `/api`, na mesma origem do front; os
  caminhos deste documento são relativos a ele.
- **Autenticação**: sessão no banco em cookie `__Host-`, `httpOnly`, `Secure`,
  `SameSite`, enviado pelo navegador. Nenhum token acessível ao JavaScript.
  Escritas verificam o header `Origin`. Só `/link/*` usa
  `Authorization: Bearer`.
- **Papel e empresa vêm da sessão e do banco, nunca do corpo ou da query.** O
  cliente do portal não envia `clienteId`; o servidor o resolve por
  `portal_usuarios` (`auth_id` → `empresa_id`).
- **Servidor gera** `id` (uuid), `numero` do PI (`PI-{n}` por sequence),
  `criadoEm`, `atualizadoEm`, `atualizadoPor`, `link_token_version`. Se vierem
  no corpo, são **ignorados** (o front para de usar `crypto.randomUUID()` e
  `proximoNumero()`; passa a usar o que a resposta devolve).
- **Escrita com lista explícita de campos** (anti mass assignment). Cada
  recurso abaixo lista os campos aceitos; qualquer outro é descartado ou
  rejeitado (`422`, ver a política abaixo). `ativo` nunca vem no corpo: muda
  por ação dedicada (`/inativar`, `/reativar`).
- **Campo desconhecido no corpo** **[DECISÃO]**: rejeitar com `422` (modo
  `strict` do schema) em vez de ignorar em silêncio. Pega erro de digitação do
  front cedo. Exceção: os campos "servidor gera" acima, que o front pode
  reenviar ao devolver um objeto inteiro; esses são descartados.
- **Validação**: schema (ex.: Zod) em toda rota: tipos, tamanhos, enums de
  `domain.ts`, formato de data, CNPJ com dígitos verificadores. SQL sempre
  parametrizado.
- **Consistência de edição** **[DECISÃO]**: `PATCH` de processo aceita
  `atualizadoEm` opcional como "versão esperada". Se divergir do banco,
  `409 conflito_versao`. Protege contra duas abas/sessões (admin e
  desenvolvedor) sobrescrevendo uma à outra. Opcional no primeiro corte.
- **Idempotência** **[DECISÃO]**: `POST` de criação aceita `Idempotency-Key`
  (uuid do cliente), guardada 24 h; repetição devolve a resposta original.
  Evita PI duplicado por duplo clique ou reenvio, já que o cliente não faz
  retry automático de escrita. Opcional no primeiro corte.
- **Exclusão**: soft delete (`ativo`) para empresas, contatos, comentários,
  usuários e catálogo de tributos, exclusão real para produtos, anexos e
  itens de tributo (regra do projeto, `CLAUDE.md`). Ver "`DELETE` vs
  inativar" em cada recurso.
- **Cache**: toda resposta com `Cache-Control: no-store`.
- **Auditoria** (docs/06, seção 7): escritas sensíveis gravam em `auditoria`
  (quem, grupo, ação, antes/depois). Marcadas com **[AUD]** abaixo.
- **Throttling**: por rota na API, bem mais baixo em `/link/*`.

### 1.1 Erros

Corpo único, nunca com stack trace nem detalhe interno:

```json
{
  "codigo": "validacao",
  "mensagem": "Descrição técnica curta (vai para log, não para a tela)",
  "campos": [{ "campo": "cnpj", "motivo": "invalido" }]
}
```

`campos` só aparece em validação e traz **nome do campo e motivo, nunca o valor
enviado** (pode ser dado pessoal). O cliente do front mostra uma mensagem
genérica por status e guarda `mensagem` só para log (`ErroApi.detalhe`).

| Status | `codigo` | Quando |
|---|---|---|
| 400 | `requisicao_invalida` | JSON malformado, parâmetro de rota inválido |
| 401 | `nao_autenticado` | Sessão ou token ausente, inválido ou expirado. **No front, 401 em rota interna encerra a sessão** |
| 403 | `proibido` | Autenticado, mas o papel não permite (só `/interno`) |
| 404 | `nao_encontrado` | Não existe. **No portal e no link, também quando é de outra empresa** |
| 409 | `conflito`, `conflito_versao`, `transicao_invalida`, `cnpj_duplicado`, ... | Estado atual não permite a operação |
| 413 | `muito_grande` | Corpo ou arquivo acima do limite |
| 422 | `validacao` | Schema ou regra de domínio violados (`campos`) |
| 429 | `limite_excedido` | Throttling ou limite do OTP (`Retry-After`) |
| 500 | `erro_interno` | Qualquer falha inesperada (mensagem genérica) |

## 2. Rotas internas (`/interno/*`)

Quem pode chamar: **`admin` e `desenvolvedor`** em tudo (docs/06, seção 1.1:
o desenvolvedor acessa produção, compensado por MFA e auditoria com o
grupo registrado). Os poucos pontos em que proponho distinguir os papéis
estão marcados **[DECISÃO]**.

### 2.1 Autenticação e sessão

| Método e rota | Resposta | Notas |
|---|---|---|
| `GET /interno/eu` | `Usuario` da sessão | Usado pelo front para montar `usuario`/`papel` ao restaurar a sessão e logo depois do segundo fator. Resolve por `auth_id`; `ativo = false` responde `401` (a API checa a cada request). |

As rotas abaixo são do **Better Auth** (`/api/auth/*`). **Caminhos, corpos,
respostas e códigos de erro precisam ser conferidos contra a versão instalada
quando a API existir**: foram escritos sem ela. No front, tudo está
concentrado em `src/lib/auth/provedor-api.ts`.

| Passo | Rota suposta | Corpo | Resposta de que o front depende |
|---|---|---|---|
| E-mail e senha | `POST /auth/sign-in/email` | `{ email, password }` | Com TOTP: `{ twoFactorRedirect: true }`. Sem TOTP (primeiro acesso): `{ user: { twoFactorEnabled: false } }` e uma sessão parcial |
| Cadastrar TOTP | `POST /auth/two-factor/enable` | `{ password }` | `{ totpURI, backupCodes }` |
| Código TOTP (login e confirmação do cadastro) | `POST /auth/two-factor/verify-totp` | `{ code }` | `200` e a sessão plena |
| Código de recuperação | `POST /auth/two-factor/verify-backup-code` | `{ code }` | idem; uso único |
| Sair | `POST /auth/sign-out` | `{}` | apaga a sessão no banco |
| Pedir redefinição | `POST /auth/request-password-reset` | `{ email, redirectTo }` | `200` igual exista a conta ou não |
| Definir senha (recuperação e convite) | `POST /auth/reset-password` | `{ token, newPassword }` | `200` |

Etapa do segundo fator vencida: o front espera o código
`INVALID_TWO_FACTOR_COOKIE` e volta à senha.

**O que a API precisa garantir** (o front não é barreira):

- **TOTP obrigatório**: sessão sem segundo fator não passa em nenhuma rota de
  `/interno/*`, inclusive `/interno/eu` (`403 totp_pendente`). Ela só serve para
  cadastrar o TOTP e sair. Sem "confiar neste dispositivo".
- Auto-cadastro desligado.
- Senha errada, e-mail desconhecido e usuário inativo respondem igual (`401`).
- Senha de 12 a 128 caracteres; limite de tentativas em login, códigos e
  recuperação (`429`).
- Redefinir a senha apaga as sessões abertas do usuário.
- A resposta do login não deve expor o token da sessão no corpo.
- Links de e-mail apontam para `/redefinir-senha?token=...` (convite:
  `&convite=1`, com validade própria, mais longa). Link recusado antes de
  chegar ao front: `?error=...`. **O log de acesso do Caddy não pode gravar o
  parâmetro `token`.**

### 2.2 Processos (`ProcessoImportacao`)

O detalhe devolve a entidade completa; a lista devolve um **resumo**.
**[DECISÃO]** `ProcessoResumo` = `ProcessoImportacao` sem `comentarios` e
`anexos` (o drawer busca o detalhe ao abrir). Mantém a lista leve; BI e
Boas-vindas só usam campos do resumo.

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `GET /interno/processos` | query: `status`, `clienteId`, `busca`, `limite` (padrão 100, máx. 200), `cursor` | `{ itens: ProcessoResumo[], proximoCursor?: string }` | `busca` aceita número com ou sem hífen (`PI-123`, `pi123`, `123`), mesma regra de `normalizarNumeroPi()`. Ordenação fixa: `criadoEm` desc, `id`. |
| `GET /interno/processos/{id}` | | `ProcessoImportacao` | `404` se não existe. |
| `POST /interno/processos` | `{ clienteId, modal }` | `201` + `ProcessoImportacao` | O servidor gera `id`, `numero` (`PI-{n}` por sequence), `status: "aberto"`, datas. `clienteId` precisa ser empresa **ativa** com relacionamento `cliente`, senão `422`. **[AUD]** |
| `PATCH /interno/processos/{id}` | Parcial, campos abaixo | `ProcessoImportacao` | Ver lista aceita. `atualizadoEm` opcional (versão esperada). **[AUD]** quando mexe em datas de numerário e `numeroDi`. |
| `POST /interno/processos/{id}/status` | `{ status }` | `ProcessoImportacao` | Transição de estágio. **[DECISÃO]** fica fora do `PATCH` por ser o evento mais auditado e o ponto onde regras de "campo obrigatório por status" vão morar. Hoje aceita qualquer `PiStatus` (como o front). **[AUD]** |

**Campos aceitos no `PATCH`** (nada além disto): `exportadorId`,
`fornecedorFreteId`, `fornecedoresCotadosIds` (substitui o conjunto inteiro),
`referenciaCliente`, `licencaImportacao`, `tipoCarga`, `modal`, `navio`,
`origem`, `destino`, `previsaoEmbarque`, `previsaoChegada`, `hblHawb`,
`conhecimentoEmbarque`, `dataLiberacaoMapa`, `dataChegada`,
`dataPresencaCarga`, `numerarioEnviadoEm`, `numerarioPagoEm`, `numeroDi`,
`dataCi`, `dataSiscargo`, `dataIcms`, `canalParametrizacao`,
`dataEncerramento`. Campo `null` limpa um opcional. Fora da lista, de
propósito: `id`, `numero`, `status` (rota própria), `clienteId` **[DECISÃO]**
(trocar o cliente de um PI existente muda quem o vê no portal; se for
necessário, vira ação explícita e auditada), `produtos`, `numerario`,
`comentarios`, `anexos` (têm rotas próprias), `criadoEm`, `atualizadoEm`.
`fornecedorFreteId` e `exportadorId` precisam apontar para empresa ativa com o
relacionamento certo.

**Produtos** (exclusão real):

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /interno/processos/{id}/produtos` | `{ nome, quantidade, unidadeMedida }` | `201` + `Produto` |
| `PATCH /interno/processos/{id}/produtos/{produtoId}` | parcial dos mesmos campos | `Produto` |
| `DELETE /interno/processos/{id}/produtos/{produtoId}` | | `204` |

**Numerário** (1:1 com o PI, sem `id` próprio; máquina de estados em
[01-dominio-negocio.md](01-dominio-negocio.md)). Edição só em
`nao_liberado`; fora disso `409 transicao_invalida`.

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `PUT /interno/processos/{id}/numerario` | `{ invoice, cotacaoMoeda, tributos: [{ descricao, valor }] }` | `Numerario` | Cria (`nao_liberado`) ou substitui o rascunho. Os itens são substituídos como lista; valores `>= 0`. Só com status `nao_liberado` (ou sem numerário). **[AUD]** |
| `DELETE /interno/processos/{id}/numerario` | | `204` | Só em `nao_liberado`. Exclusão real do numerário e dos itens. **[AUD]** |
| `POST /interno/processos/{id}/numerario/liberar` | | `Numerario` | `nao_liberado` -> `liberado`. **[AUD]** |
| `POST /interno/processos/{id}/numerario/desfazer-liberacao` | | `Numerario` | `liberado` -> `nao_liberado`. **[AUD]** |
| `POST /interno/processos/{id}/numerario/registrar-pagamento` | `{ numerarioPagoEm? }` | `ProcessoImportacao` | `liberado` -> `pago`; preenche `numerarioPagoEm` com a data de hoje se vazia. **[AUD]** |
| `POST /interno/processos/{id}/numerario/enviar` | | `ProcessoImportacao` | Fase 1: só registra `numerarioEnviadoEm` (hoje se vazia). O envio de e-mail e o PDF entram depois, sem mudar a rota. Estados `liberado` e `pago`. |

`cancelado` não tem rota: o domínio ainda não definiu o gatilho (doc 01).
**[DECISÃO]** não inventar `POST .../cancelar` até haver regra.

**Comentários** (soft delete). O comentário vem dentro do detalhe do PI.
`autor` e `usuarioId` **saem da sessão**, não do corpo.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /interno/processos/{id}/comentarios` | `{ texto, visivelNoPortal?, estagio? }` | `201` + `Comentario` |
| `PATCH /interno/processos/{id}/comentarios/{comentarioId}` | `{ texto?, visivelNoPortal? }` | `Comentario` |
| `DELETE /interno/processos/{id}/comentarios/{comentarioId}` | | `204` (`ativo = false`) |

`visivelNoPortal` padrão `false`. Mudar visibilidade é **[AUD]**.
**[DECISÃO]** qualquer usuário interno edita/inativa qualquer comentário (uma
pessoa só); se quiser restringir ao autor, é uma regra no handler.

**Anexos** (exclusão real). O arquivo vai para o disco do servidor, sempre
pela API.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /interno/processos/{id}/anexos` | `multipart/form-data` com o arquivo | `201` + `Anexo` |
| `PATCH /interno/processos/{id}/anexos/{anexoId}` | `{ nomeArquivo?, visivelNoPortal? }` | `Anexo` **[AUD]** ao mudar visibilidade |
| `DELETE /interno/processos/{id}/anexos/{anexoId}` | | `204` (apaga linha e arquivo) **[AUD]** |
| `GET /interno/processos/{id}/anexos/{anexoId}/download` | | os bytes |

- Limite de 25 MB e allowlist de tipos, conferindo o conteúdo do arquivo.
  Excedido ou tipo recusado: `422`.
- Download com `Content-Disposition: attachment` para tipos que não sejam
  imagem.
- `Anexo.url` do domínio (object URL local) **deixa de existir**: a tela usa a
  rota de download. `enviadoEm` e `tamanhoBytes` vêm do servidor.

**Link do PI** (lado interno do fluxo de docs/06, seção 2.4). O link é uma
credencial: quem o tem chega à etapa do OTP.

| Método e rota | Resposta | Notas |
|---|---|---|
| `POST /interno/processos/{id}/link` | `201` `{ url, geradoEm }` | Gera o JWT `{ processoId, ver }` e devolve a URL já com o token no **fragmento** (`https://portal.../p/{...}#t=<jwt>`). A URL só é devolvida **nesta resposta**; não é armazenada. `422` se a empresa ou todos os contatos estiverem inativos/sem e-mail ("link inutilizável", aviso na UI). **[AUD]** |
| `POST /interno/processos/{id}/link/revogar` | `204` | Incrementa `link_token_version`: invalida todos os links já emitidos do PI e as sessões abertas por eles. **[AUD]** |
| `GET /interno/processos/{id}/link/acessos` | `{ itens: [{ em, ipTruncado }] }` | Lê `link_acessos` (retenção de 90 dias). |

### 2.3 Empresas e contatos (`Empresa`, `ContatoEmpresa`)

Soft delete em ambos. Não há `DELETE`.

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `GET /interno/empresas` | query: `tipo` (relacionamento), `ativo` (`true`/`false`/`todos`, padrão `true`), `busca` | `Empresa[]` (com `contatos`) | Volume pequeno: sem paginação. **[DECISÃO]** devolve ativos e inativos de contatos dentro da empresa; a tela filtra. |
| `GET /interno/empresas/{id}` | | `Empresa` | |
| `POST /interno/empresas` | `{ nomeFantasia, razaoSocial, tiposRelacionamento[], estrangeira, cnpj?, taxId?, pais?, site?, telefone?, email?, contatos?: [{ nome, telefone?, email? }] }` | `201` + `Empresa` | Brasileira exige `cnpj` válido; estrangeira exige `taxId` e `pais`. `409 cnpj_duplicado` se já existe **[DECISÃO]** (unicidade do CNPJ; confirmar com o `especialista-banco`). **[AUD]** |
| `PATCH /interno/empresas/{id}` | parcial: `nomeFantasia`, `razaoSocial`, `tiposRelacionamento`, `estrangeira`, `cnpj`, `taxId`, `pais`, `site`, `telefone`, `email` | `Empresa` | `contatos` não entra aqui. **[AUD]** quando muda `tiposRelacionamento` ou CNPJ. |
| `POST /interno/empresas/{id}/inativar` / `reativar` | | `Empresa` | **[DECISÃO]** inativar empresa com PI aberto é permitido (soft delete não quebra referência), mas o portal e os links dela passam a negar acesso na hora (docs/06, 2.4). A UI deve avisar. **[AUD]** |
| `POST /interno/empresas/{id}/contatos` | `{ nome, telefone?, email? }` | `201` + `ContatoEmpresa` | |
| `PATCH /interno/empresas/{id}/contatos/{contatoId}` | parcial dos mesmos campos | `ContatoEmpresa` | Mudar o e-mail de um contato invalida OTPs em andamento dele. |
| `POST /interno/empresas/{id}/contatos/{contatoId}/inativar` / `reativar` | | `ContatoEmpresa` | Invalida OTPs em andamento. |

### 2.4 Catálogo de tributos (`TributoCatalogo`)

**[DOMÍNIO]** `TributoCatalogo` não tem `id` em `domain.ts` (a chave é o
`nome`), mas a tabela `tributos_catalogo` tem. O contrato abaixo usa `id`;
precisa adicionar `id: string` ao tipo. Sem isso, o caminho teria de levar o
nome codificado na URL.

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `GET /interno/tributos-catalogo` | query: `ativo` | `TributoCatalogo[]` | |
| `POST /interno/tributos-catalogo` | `{ nome, padrao? }` | `201` + `TributoCatalogo` | Nome único sem diferenciar maiúsculas; se existir **inativo**, reativa e devolve `200` (mesmo comportamento de `adicionarTributoCatalogo`); se ativo, `200` sem alterar. |
| `PATCH /interno/tributos-catalogo/{id}` | `{ padrao? }` | `TributoCatalogo` | Renomear fica fora (o nome identifica o item nas telas). |
| `POST /interno/tributos-catalogo/{id}/inativar` / `reativar` | | `TributoCatalogo` | Soft delete; numerários que já usam o item não mudam. |

### 2.5 Usuários (`Usuario`)

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `GET /interno/usuarios` | query: `ativo` | `Usuario[]` | Nunca devolve `auth_id` nem dado de autenticação. |
| `POST /interno/usuarios` | `{ nome, email, cargo?, papel }` | `201` + `Usuario` | Convite: cria a conta de acesso e a linha em `usuarios`, e envia o e-mail de convite. Auto-cadastro continua desligado. **[AUD]** |
| `PATCH /interno/usuarios/{id}` | `{ nome?, cargo?, papel? }` | `Usuario` | `email` imutável **[DECISÃO]** (é o login; trocar exige fluxo próprio). **[AUD]** |
| `POST /interno/usuarios/{id}/inativar` / `reativar` | | `Usuario` | `ativo = false` **e** apaga as sessões. `409` ao inativar a si mesmo ou o **último admin ativo** (evita ficar sem acesso, ver break-glass em docs/06, 2.1). **[AUD]** |

**[DECISÃO]** só `admin` cria usuário ou altera `papel` (escalonamento de
privilégio: se o desenvolvedor pudesse promover alguém a `admin`, o papel
deixaria de ser um limite). Leitura da lista e as demais rotas valem para os
dois papéis. É a única diferença entre `admin` e `desenvolvedor` que proponho;
se o desenvolvedor deve poder tudo, basta remover a restrição no handler.

### 2.6 Preferências, empresa e segurança (singletons)

| Método e rota | Corpo | Resposta | Notas |
|---|---|---|---|
| `GET /interno/preferencias` | | `PreferenciasSistema` | |
| `PUT /interno/preferencias` | `{ separadorNumeroPi }` | `PreferenciasSistema` | Enum `SeparadorNumeroPi`. Só afeta exibição; o `numero` guardado é sempre `PI-{n}`. |
| `GET /interno/empresa-config` | | `EmpresaConfig` | `logoHorizontalUrl` e `iconeUrl` são rotas da API que servem a imagem. |
| `PATCH /interno/empresa-config` | parcial: `nome`, `razaoSocial`, `cnpj`, `responsavel`, `endereco`, `email`, `telefone`, `dadosBancarios: { banco, agencia, conta, pix }` | `EmpresaConfig` | **[AUD]**: dados bancários são o dado mais sensível exposto ao portal; grava valor anterior e novo. `logoHorizontalUrl`/`iconeUrl` não entram aqui. |
| `POST /interno/empresa-config/imagens/{logo\|icone}` | `multipart/form-data` com a imagem | `EmpresaConfig` | Só PNG, JPG ou WebP (SVG rejeitado, docs/06). |
| `DELETE /interno/empresa-config/imagens/{logo\|icone}` | | `EmpresaConfig` | |
| `GET /interno/configuracao-seguranca` | | `ConfiguracaoSeguranca` | |
| `PATCH /interno/configuracao-seguranca` | parcial dos 6 campos numéricos | `ConfiguracaoSeguranca` | O servidor valida cada valor contra `LIMITES_CONFIGURACAO_SEGURANCA` (fixos no código). Fora do limite: `422` com `campos`. `atualizadoEm`/`atualizadoPor` saem do servidor. **[AUD]** valor anterior e novo. |
| `POST /interno/configuracao-seguranca/restaurar-padrao` | | `ConfiguracaoSeguranca` | **[AUD]** |

`logoHorizontalUrl`/`iconeUrl` são caminhos de rotas da API que servem a
imagem.

## 3. Rotas do portal (`/portal/*`)

Sessão do portal (TOTP obrigatório). Somente leitura. O `empresa_id` vem de
`portal_usuarios` por `auth_id`; a API checa `ativo` da conta **e** da
empresa a cada request. Toda leitura passa pelo módulo único
`buscarProcessosDoCliente` e pelo usuário de banco somente leitura sobre as
views `portal.*` (docs/06, seção 3).

Acesso a PI de **outra empresa**, ou inexistente, responde `404
nao_encontrado` (nunca `403`), com o mesmo corpo nos dois casos.

| Método e rota | Resposta | Notas |
|---|---|---|
| `GET /portal/eu` | `{ email, empresa: { nomeFantasia } }` | |
| `GET /portal/processos` | `{ itens: ProcessoPortalResumo[], proximoCursor? }` | Só PIs da empresa do token. Query: `status`, `limite`, `cursor`. |
| `GET /portal/processos/{id}` | `ProcessoPortal` | |
| `GET /portal/processos/{id}/anexos/{anexoId}/download` | os bytes | Só anexo com `visivelNoPortal`; senão `404`. |
| `GET /portal/processos/{id}/pagamento` | `DadosPagamentoPortal` | Dados bancários e PIX. **[DECISÃO]** só no estágio "Pagamento Disponível", que defino como **numerário em `liberado`** (aguardando pagamento); fora disso `404`. Confirmar a definição de "Pagamento Disponível" (docs/01 só cita o nome). |

### 3.1 DTO do portal (allowlist)

O portal **nunca** devolve `ProcessoImportacao`. Os tipos abaixo são os únicos
formatos de saída (espelham as colunas das views `portal.*`). **[DECISÃO]**
os nomes `ProcessoPortal` etc. são meus; não existem em `domain.ts` e só são
criados quando o portal for construído.

```ts
interface ProcessoPortal {
  id: string
  numero: string                // "PI-{n}", cru; formatação é do app do portal
  status: PiStatus
  modal: Modal
  referenciaCliente?: string
  exportadorNome?: string       // nome, não o id nem a Empresa
  licencaImportacao?: boolean
  tipoCarga?: TipoCarga
  navio?: string
  origem?: string
  destino?: string
  previsaoEmbarque?: string
  previsaoChegada?: string
  hblHawb?: string
  conhecimentoEmbarque?: string
  dataLiberacaoMapa?: string
  dataChegada?: string
  dataPresencaCarga?: string
  numerarioEnviadoEm?: string
  numerarioPagoEm?: string
  numeroDi?: string
  dataCi?: string
  dataSiscargo?: string
  dataIcms?: string
  canalParametrizacao?: CanalParametrizacao
  dataEncerramento?: string
  criadoEm: string
  atualizadoEm: string
  produtos: { id: string; nome: string; quantidade: number; unidadeMedida: UnidadeMedida }[]
  numerario?: {                 // ausente se não existe ou está em digitação
    invoice: string
    cotacaoMoeda: number
    status: NumerarioStatus     // 'liberado' | 'pago' | 'cancelado'
    tributos: { descricao: string; valor: number }[]
  }
  comentarios: { id: string; texto: string; criadoEm: string; estagio?: PiStatus }[]
  anexos: { id: string; nomeArquivo: string; tipoMime?: string; tamanhoBytes: number; enviadoEm: string }[]
}

// Resumo para a lista (sem produtos, numerário, comentários e anexos).
type ProcessoPortalResumo = Pick<
  ProcessoPortal,
  | 'id' | 'numero' | 'status' | 'modal' | 'referenciaCliente' | 'exportadorNome'
  | 'origem' | 'destino' | 'previsaoEmbarque' | 'previsaoChegada' | 'atualizadoEm'
>

interface DadosPagamentoPortal {
  nome: string
  razaoSocial: string
  cnpj: string
  banco: string
  agencia: string
  conta: string
  pix: string
}
```

Nunca saem: `clienteId`, `fornecedorFreteId`, `fornecedoresCotadosIds`,
cotações, honorários e margens (se vierem a existir), comentários privados
(`visivelNoPortal = false`) e inativos, `autor`/`usuarioId`, `nomeOriginal`,
`storage_path`/`url` de anexo, `link_token_version`, qualquer campo de
`Usuario`, `Contato` e `portal_usuarios`. Comentário e anexo são filtrados
**no servidor** (padrão oculto).

## 4. Rotas do link por PI (`/link/*`)

Fluxo de docs/06, seção 2.4. Dois tokens, dois `typ`, que a API exige
por rota:

1. **JWT do link** (`typ: "link"`, `{ processoId, ver }`, vindo do fragmento
   `#t=` da URL). Abre **só** a etapa de verificação.
2. **Sessão do OTP** (`typ: "link-sessao"`, `{ processoId, contatoId, ver }`,
   duração absoluta configurável, padrão 4 h, não renova). Libera a leitura.

Nenhum dos dois serve em `/interno` ou `/portal`, e vice-versa. A API
**não usa cache** nessa verificação e confere a cada request: `ver ==
link_token_version`, status do PI, expiração (30 dias após
encerramento/cancelamento, configurável) e **empresa ativa**. Cada acesso
bem-sucedido grava `link_acessos` (IP truncado). Respostas com
`Referrer-Policy: no-referrer` e `Cache-Control: no-store`.

| Método e rota | Token | Corpo | Resposta | Notas |
|---|---|---|---|---|
| `GET /link/verificacao` | link | | `{ contatos: [{ id, emailMascarado }] }` | **Só** os contatos ativos com e-mail da empresa, e-mail mascarado (`j***@fiorini.com.br`: 1 caractere + domínio). Nada mais do PI. Sem contatos elegíveis: `404`. |
| `POST /link/otp` | link | `{ contatoId }` | `202` `{ reenvioPermitidoEm }` | O cliente envia o **id do contato**, nunca o endereço. Gera 6 dígitos (CSPRNG), guarda só o HMAC, envia por e-mail. Limites configuráveis (`/admin/seguranca`): intervalo mínimo entre envios e envios/hora por PI e por contato. Excedido: `429` com `Retry-After`. |
| `POST /link/otp/confirmar` | link | `{ contatoId, codigo }` | `200` `{ sessao, expiraEm }` | `sessao` é o token de sessão (`typ: "link-sessao"`). Código de uso único; tentativas limitadas por código (depois invalida). **Mesma resposta (`401 nao_autenticado`) para código errado, expirado, usado ou invalidado.** |
| `GET /link/processo` | sessão | | `ProcessoPortal` | O PI vem do token, não da URL (nada para um id forjado). Mesmo DTO do portal. |
| `GET /link/processo/anexos/{anexoId}/download` | sessão | | os bytes | Só `visivelNoPortal`. |
| `GET /link/processo/pagamento` | sessão | | `DadosPagamentoPortal` | Mesma regra de estágio do portal. |

No front, essas chamadas usam `api.get(..., { token })`: o token é explícito
(lido do fragmento e depois da sessão em memória) e um `401` **não** encerra a
sessão interna. A sessão do OTP fica em memória, nunca em `localStorage`.

## 5. Fora deste contrato

- **Contas do portal** (`portal_usuarios`): convidar/inativar o contato da
  empresa precisa de rotas internas
  (algo como `/interno/empresas/{id}/portal-usuarios`) e **[DOMÍNIO]** de um
  tipo em `domain.ts`, que hoje não existe. Fica para quando o portal entrar.
- **Auditoria**: a tela de logs do PI (hoje placeholder) leria a tabela
  `auditoria` (`GET /interno/processos/{id}/auditoria`), sem tipo em
  `domain.ts` ainda.
- **Geração do PDF do numerário** e envio real de e-mail: o contrato só
  reserva `numerario/enviar`. Rotas de PDF virão com a geração.
- **BI e Boas-vindas**: hoje calculam no front a partir da lista de
  processos. **[DECISÃO]** manter assim no lote 2 (com o resumo em mãos);
  endpoints agregados (`/interno/indicadores`) só se a lista ficar grande.

## 6. Mapa Contexto -> rotas (para o lote 2)

| Função do Context | Rota |
|---|---|
| `criarProcesso` | `POST /interno/processos` |
| `atualizarProcesso` | `PATCH /interno/processos/{id}` (e as rotas de numerário) |
| `alterarStatus` | `POST /interno/processos/{id}/status` |
| `adicionarComentario` / `atualizarComentario` / `inativarComentario` | `.../comentarios` |
| `adicionarAnexos` / `atualizarAnexo` / `removerAnexo` | `.../anexos` |
| `alternarFornecedorCotado` / `definirFornecedorAceito` | `PATCH` com `fornecedoresCotadosIds` / `fornecedorFreteId` |
| `adicionarProduto` / `atualizarProduto` / `removerProduto` | `.../produtos` |
| `criarEmpresa` / `atualizarEmpresa` / `alternarAtivoEmpresa` | `/interno/empresas` |
| `adicionarContato` / `atualizarContato` / `inativarContato` | `.../contatos` |
| `TributosCatalogoContext` (3 funções) | `/interno/tributos-catalogo` |
| `UsuariosContext` | `/interno/usuarios` |
| `PreferenciasContext` | `/interno/preferencias` |
| `EmpresaConfigContext` | `/interno/empresa-config` |
| `ConfiguracaoSegurancaContext` | `/interno/configuracao-seguranca` |

Os Contexts hoje têm mutações **síncronas** (`setState`). Com a API viram
assíncronas, com estado de carregamento/erro por operação; essa mudança de
assinatura é o principal custo do lote 2 e vale um desenho próprio (atualização
otimista ou aguardar a resposta).

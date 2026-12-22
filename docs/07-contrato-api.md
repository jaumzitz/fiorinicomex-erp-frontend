# Contrato da API REST

**Situação em 2026-12-22:** as rotas `/interno` das seções 1 e 2 estão
**implementadas** no programa local (`server/src/api/`,
[09-implantacao-local.md](09-implantacao-local.md)). O front ainda usa Contexts
mockados. A seção 3 lista o que ficou para depois; autenticação, portal e link
por PI (seções 4 a 6) são **proposta**, para quando houver servidor
([08-implantacao-vps.md](08-implantacao-vps.md)).

Fontes: `src/types/domain.ts` (modelo), [04-schema-banco.md](04-schema-banco.md)
(tabelas), [06-seguranca.md](06-seguranca.md) (regras de acesso).

## 1. Convenções

- Base `/api/interno`, mesma origem do front. JSON UTF-8, campos com os nomes de
  `domain.ts`. Respostas com `Cache-Control: no-store`.
- **Sem autenticação nem papéis** no modo local: o programa só atende o próprio
  computador (`Host`/`Origin`), e o ator é o administrador fixo do banco.
  Com `--dev`, aceita também a origem do Vite (`localhost:5173`); o proxy do
  Vite precisa de `changeOrigin: true`.
- **Toda mutação devolve a entidade completa atualizada** (o PI inteiro, a
  empresa inteira), inclusive `DELETE` de item. Criação responde `201`, o resto
  `200`. Não há `204`.
- **Servidor gera** `id`, `numero` do PI, `criadoEm`, `atualizadoEm`,
  `atualizadoPor`, `autor` e `usuarioId` de comentário.
- **Campo fora da lista é recusado** (`422`, `campo_nao_permitido`), inclusive
  os gerados pelo servidor. Não devolva o objeto inteiro num `PATCH`.
- Datas `YYYY-MM-DD` no fuso do computador (também `criadoEm`, `atualizadoEm`,
  `enviadoEm`). Só `ConfiguracaoSeguranca.atualizadoEm` é instante ISO.
- Dinheiro, câmbio e quantidade são `number` nas unidades de `domain.ts`; o
  servidor arredonda para 2, 4 e 3 casas. Negativos são recusados.
- Textos têm as pontas aparadas. Ações sem dados aceitam corpo vazio ou `{}`.
- Listas vêm inteiras, como array (sem paginação nem filtro).

### PATCH: `null` limpa, ausente não mexe

> | No corpo | Efeito |
> |---|---|
> | campo ausente (ou `undefined`, que o JSON descarta) | não mexe |
> | `null` (ou `""`) num campo opcional | **limpa** |
> | `null` ou `""` num campo obrigatório | `422` |
>
> Para limpar, o front precisa mandar `null`: `{ exportadorId: null }`, nunca
> `{ exportadorId: undefined }`.
>
> Nas respostas, **opcional vazio vem ausente**, nunca `null`.

Textos que o domínio exige mas podem ficar em branco (linha recém-criada)
aceitam `""` ou `null` e voltam como `""`: `contato.nome`, `produto.nome`,
`tributo.descricao`, `numerario.invoice` e todos os de `EmpresaConfig`.

### 1.1 Erros

```json
{
  "codigo": "validacao",
  "mensagem": "Descrição curta (para log, não para a tela)",
  "campos": [{ "campo": "tributos.0.valor", "motivo": "abaixo_do_minimo" }]
}
```

`campos` só aparece em validação e nunca traz o valor enviado. Motivos:
`obrigatorio`, `tipo_invalido`, `formato_invalido`, `valor_invalido`,
`abaixo_do_minimo`, `acima_do_maximo`, `campo_nao_permitido`,
`empresa_invalida`, `fornecedor_nao_cotado`.

| Status | `codigo` | Quando |
|---|---|---|
| 400 | `requisicao_invalida` | JSON malformado |
| 403 | `origem_recusada` | `Host`/`Origin` de fora |
| 404 | `nao_encontrado` | Registro ou rota inexistente, comentário inativo, numerário ausente |
| 409 | `transicao_invalida` | Estado do numerário não permite |
| 409 | `cnpj_duplicado`, `email_duplicado` | Já cadastrado |
| 409 | `usuario_do_programa` | Inativar ou mudar o papel do administrador fixo |
| 413 | `muito_grande` | Corpo acima de 1 MB |
| 422 | `validacao` | Entrada ou regra recusada (`campos`) |
| 500 | `erro_interno` | Falha inesperada |

## 2. Rotas implementadas

Auditadas (tabela `auditoria`) as escritas marcadas com **[AUD]**.

### 2.1 Processos

Resposta: `ProcessoImportacao` completo (com `produtos`, `numerario`,
`comentarios` e `anexos`).

| Método e rota | Corpo | Notas |
|---|---|---|
| `GET /processos` | | Array, do mais novo para o mais antigo |
| `GET /processos/{id}` | | |
| `POST /processos` | `{ clienteId, modal }` | Empresa ativa com o papel `cliente`. Número `PI-{n}` pelo contador, na mesma transação. **[AUD]** |
| `PATCH /processos/{id}` | parcial, lista abaixo | **[AUD]** em `numerarioEnviadoEm`, `numerarioPagoEm`, `numeroDi` |
| `POST /processos/{id}/status` | `{ status }` | Aceita qualquer `PiStatus`. **[AUD]** |

Campos do `PATCH`: `exportadorId`, `fornecedorFreteId`,
`fornecedoresCotadosIds` (substitui o conjunto; `[]` limpa),
`referenciaCliente`, `licencaImportacao`, `tipoCarga`, `modal`, `navio`,
`origem`, `destino`, `previsaoEmbarque`, `previsaoChegada`, `hblHawb`,
`conhecimentoEmbarque`, `dataLiberacaoMapa`, `dataChegada`,
`dataPresencaCarga`, `numerarioEnviadoEm`, `numerarioPagoEm`, `numeroDi`,
`dataCi`, `dataSiscargo`, `dataIcms`, `canalParametrizacao`,
`dataEncerramento`.

Exportador e fornecedores precisam ser empresas ativas com o papel certo,
conferido só no que muda. O fornecedor aceito precisa estar entre os cotados;
tirar a cotação do aceito o desfaz.

| Método e rota | Corpo | Notas |
|---|---|---|
| `POST /processos/{id}/produtos` | `{ nome, quantidade, unidadeMedida }` | |
| `PATCH /processos/{id}/produtos/{produtoId}` | parcial | |
| `DELETE /processos/{id}/produtos/{produtoId}` | | Exclusão real |
| `POST /processos/{id}/comentarios` | `{ texto, visivelNoPortal?, estagio? }` | Padrão não visível. **[AUD]** se já visível |
| `PATCH /processos/{id}/comentarios/{comentarioId}` | `{ texto?, visivelNoPortal? }` | **[AUD]** ao mudar a visibilidade |
| `DELETE /processos/{id}/comentarios/{comentarioId}` | | `ativo = false` (continua na resposta) |

### 2.2 Numerário

Máquina de estados em [01-dominio-negocio.md](01-dominio-negocio.md). Resposta:
o PI completo. Todas **[AUD]**.

| Método e rota | Corpo | Estado exigido |
|---|---|---|
| `PUT /processos/{id}/numerario` | `{ invoice, cotacaoMoeda, tributos: [{ descricao, valor }] }` | ausente (cria, `201`) ou `nao_liberado` (substitui) |
| `DELETE /processos/{id}/numerario` | | `nao_liberado` |
| `POST .../numerario/liberar` | | `nao_liberado` -> `liberado` |
| `POST .../numerario/desfazer-liberacao` | | `liberado` -> `nao_liberado` |
| `POST .../numerario/registrar-pagamento` | `{ numerarioPagoEm? }` | `liberado` -> `pago`; sem data, mantém a existente ou usa hoje |
| `POST .../numerario/enviar` | | `liberado` ou `pago`; só registra `numerarioEnviadoEm` (hoje, se vazia) |

Os tributos padrão de um numerário novo são montados pelo front, a partir do
catálogo. `cancelado` não tem rota: o domínio não definiu o gatilho.

### 2.3 Empresas e contatos

Resposta: `Empresa` completa (com os contatos, ativos e inativos). Sem
`DELETE`.

| Método e rota | Corpo | Notas |
|---|---|---|
| `GET /empresas` e `GET /empresas/{id}` | | Ativas e inativas |
| `POST /empresas` | `{ nomeFantasia, razaoSocial, tiposRelacionamento, estrangeira, cnpj?, taxId?, pais?, site?, telefone?, email?, contatos? }` | Pelo menos um papel. **[AUD]** |
| `PATCH /empresas/{id}` | parcial, sem `contatos` | `tiposRelacionamento` pode ficar `[]`. **[AUD]** em CNPJ e papéis |
| `POST /empresas/{id}/inativar` e `/reativar` | | **[AUD]** |
| `POST /empresas/{id}/contatos` | `{ nome?, telefone?, email? }` | |
| `PATCH /empresas/{id}/contatos/{contatoId}` | parcial | |
| `POST /empresas/{id}/contatos/{contatoId}/inativar` e `/reativar` | | |

CNPJ (inclusive o alfanumérico) tem os dígitos conferidos e é único; e-mail
tem o formato conferido. As duas regras valem só quando o valor muda. CNPJ,
`taxId` e país são opcionais, mesmo conforme `estrangeira`.

### 2.4 Catálogo, usuários e linhas únicas

| Método e rota | Corpo | Notas |
|---|---|---|
| `GET /tributos-catalogo` | | |
| `POST /tributos-catalogo` | `{ nome, padrao? }` | Nome já cadastrado (sem diferenciar maiúsculas) responde `200`, reativando se preciso |
| `PATCH /tributos-catalogo/{id}` | `{ padrao? }` | Não renomeia |
| `POST /tributos-catalogo/{id}/inativar` e `/reativar` | | |
| `GET /eu` | | O administrador fixo |
| `GET /usuarios` | | |
| `POST /usuarios` | `{ nome, email, cargo?, papel? }` | Só o cadastro (não há convite). **[AUD]** |
| `PATCH /usuarios/{id}` | parcial | **[AUD]** |
| `POST /usuarios/{id}/inativar` e `/reativar` | | **[AUD]** |
| `GET /preferencias` | | `PreferenciasSistema` |
| `PATCH /preferencias` | `{ separadorNumeroPi?, proximoNumeroPi? }` | `proximoNumeroPi` precisa passar do maior PI. **[AUD]** |
| `GET /empresa-config` | | Sem `logoHorizontalUrl` e `iconeUrl` por enquanto |
| `PATCH /empresa-config` | parcial; `dadosBancarios` também parcial | **[AUD]** |
| `GET /configuracao-seguranca` | | |
| `PATCH /configuracao-seguranca` | parcial dos 6 campos | Limites de `LIMITES_CONFIGURACAO_SEGURANCA`. **[AUD]** |
| `POST /configuracao-seguranca/restaurar-padrao` | | **[AUD]** |

### 2.5 Mapa Context -> rota

| Função do Context | Rota |
|---|---|
| `criarProcesso` / `atualizarProcesso` / `alterarStatus` | `POST`, `PATCH /processos`, `POST .../status` |
| `atualizarProcesso({ numerario })` | rotas de `.../numerario` |
| `alternarFornecedorCotado` / `definirFornecedorAceito` | `PATCH` com `fornecedoresCotadosIds` / `fornecedorFreteId` |
| `adicionarProduto` / `atualizarProduto` / `removerProduto` | `.../produtos` |
| `adicionarComentario` / `atualizarComentario` / `inativarComentario` | `.../comentarios` |
| `adicionarAnexos` / `atualizarAnexo` / `removerAnexo` | etapa 3 |
| `criarEmpresa` / `atualizarEmpresa` / `alternarAtivoEmpresa` | `/empresas` |
| `adicionarContato` / `atualizarContato` / `inativarContato` | `.../contatos` |
| `TributosCatalogoContext` (3 funções, por nome) | `/tributos-catalogo` (por `id`) |
| `criarUsuario` / `atualizarUsuario` / `alternarAtivoUsuario` | `/usuarios` |
| `atualizarPreferencias` | `PATCH /preferencias` |
| `atualizarEmpresa` (`EmpresaConfigContext`) | `PATCH /empresa-config` |
| `atualizarConfiguracao` / `restaurarPadrao` | `/configuracao-seguranca` |

## 3. Para depois

- **Etapa 3:** anexos e imagens da empresa (tabelas abaixo, proposta).
- **Com servidor:** autenticação, papéis, portal e link por PI (seções 4 a 6),
  envio de e-mail e convite de usuário.
- Sem prazo: versão esperada no `PATCH` (`409 conflito_versao`),
  `Idempotency-Key`, paginação e filtros, consulta da auditoria e PDF do
  numerário.

**Anexos** (exclusão real). O arquivo vai para o disco do servidor, sempre
pela API.

| Método e rota | Corpo | Resposta |
|---|---|---|
| `POST /processos/{id}/anexos` | `multipart/form-data` com o arquivo | `201` + `Anexo` |
| `PATCH /processos/{id}/anexos/{anexoId}` | `{ nomeArquivo?, visivelNoPortal? }` | `Anexo` **[AUD]** ao mudar visibilidade |
| `DELETE /processos/{id}/anexos/{anexoId}` | | `204` (apaga linha e arquivo) **[AUD]** |
| `GET /processos/{id}/anexos/{anexoId}/download` | | os bytes |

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
| `POST /processos/{id}/link` | `201` `{ url, geradoEm }` | Gera o JWT `{ processoId, ver }` e devolve a URL já com o token no **fragmento** (`https://portal.../p/{...}#t=<jwt>`). A URL só é devolvida **nesta resposta**; não é armazenada. `422` se a empresa ou todos os contatos estiverem inativos/sem e-mail ("link inutilizável", aviso na UI). **[AUD]** |
| `POST /processos/{id}/link/revogar` | `204` | Incrementa `link_token_version`: invalida todos os links já emitidos do PI e as sessões abertas por eles. **[AUD]** |
| `GET /processos/{id}/link/acessos` | `{ itens: [{ em, ipTruncado }] }` | Lê `link_acessos` (retenção de 90 dias). |

## 4. Autenticação e sessão (com servidor)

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

## 5. Rotas do portal (`/portal/*`)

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

### 5.1 DTO do portal (allowlist)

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

## 6. Rotas do link por PI (`/link/*`)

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

**Contas do portal** (`portal_usuarios`): convidar e inativar o contato da
empresa precisa de rotas internas e de um tipo em `domain.ts`.

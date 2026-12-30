# Modelo de domínio

Fonte de verdade: [`src/types/domain.ts`](../src/types/domain.ts). Este
documento descreve cada tipo em prosa, para quem for desenhar o schema do
banco ou uma API sem precisar ler TypeScript.

## Enums (conjuntos fechados de string)

| Tipo | Valores | Usado em |
|---|---|---|
| `PiStatus` | `aberto`, `contratacao_frete`, `em_transito`, `desembaraco`, `carregamento`, `encerramento`, `cancelado` | `ProcessoImportacao.status` |
| `Modal` | `maritimo`, `rodoviario`, `aereo`, `ferroviario` | `ProcessoImportacao.modal` |
| `TipoCarga` | `FCL`, `LCL` | `ProcessoImportacao.tipoCarga` (só relevante quando `modal === 'maritimo'`) |
| `TipoRelacionamentoEmpresa` | `cliente`, `exportador`, `fornecedor_frete`, `agente_carga`, `transportador`, `recinto` | `Empresa.tiposRelacionamento` (array — uma empresa pode ter vários papéis) |
| `NumerarioStatus` | `nao_liberado`, `liberado`, `pago`, `cancelado` | `Numerario.status` |
| `CanalParametrizacao` | `verde`, `amarelo`, `vermelho` | `ProcessoImportacao.canalParametrizacao` (nullable — só conhecido após o registro da DI) |
| `UnidadeMedida` | `unidade`, `kg`, `caixa`, `tonelada`, `litro`, `m3` | `Produto.unidadeMedida` (default `unidade`) |
| `PapelUsuario` | `admin`, `desenvolvedor` | `Usuario.papel` (default `admin`) |

## `Empresa`

Entidade unificada para qualquer contraparte com quem a Fiorini se
relaciona: clientes, exportadores, fornecedores de frete, agentes de carga,
transportadores, recintos. Uma linha pode acumular múltiplos papéis via
`tiposRelacionamento`.

| Campo | Tipo | Obrigatório | Observação |
|---|---|---|---|
| `id` | string (uuid) | sim | |
| `nomeFantasia` | string | sim | |
| `razaoSocial` | string | sim | |
| `tiposRelacionamento` | `TipoRelacionamentoEmpresa[]` | sim (não-vazio na prática) | modelar como tabela associativa N:N, não array |
| `estrangeira` | boolean | sim | determina se usa `cnpj` (`false`) ou `taxId`+`pais` (`true`) |
| `cnpj` | string | condicional | preenchido quando `estrangeira === false` |
| `taxId` | string | condicional | equivalente ao CNPJ para empresa estrangeira (EIN, VAT number, etc.), preenchido quando `estrangeira === true` |
| `pais` | string | condicional | só relevante quando `estrangeira === true` |
| `site`, `telefone`, `email` | string | não | |
| `contatos` | `ContatoEmpresa[]` | sim (pode ser vazio) | relação 1:N |
| `ativo` | boolean | sim | soft delete — ver nota abaixo |

`ContatoEmpresa`: `id`, `nome` (obrigatório), `telefone?`, `email?`, `ativo` (soft
delete — mesmo padrão de `TributoCatalogo.ativo`, ver abaixo).

`Empresa.ativo`: soft delete no mesmo padrão — "inativar" uma empresa não a
remove, só some das sugestões (exportador, fornecedor de frete, etc.) e da
listagem padrão da tela de Cadastro de Empresas. Resolvido 2026-08-15.

## `EmpresaConfig`

Perfil da própria Fiorini Comex (**linha única** — não é uma lista). Usado
para montar o cabeçalho do Numerário e a identidade visual do app (logo,
ícone/favicon).

| Campo | Tipo | Observação |
|---|---|---|
| `nome`, `razaoSocial`, `cnpj`, `responsavel`, `endereco`, `email`, `telefone` | string | dados institucionais |
| `dadosBancarios` | `DadosBancarios` (`banco`, `agencia`, `conta`, `pix`, todos string) | exibidos no rodapé do Numerário |
| `logoHorizontalUrl?`, `iconeUrl?` | string | URLs públicas montadas pela API (`/api/publico/identidade/{logo,icone}?v=...`), só leitura: mudam pelo upload |

## `PreferenciasSistema`

Também **linha única**, mas deliberadamente separada de `EmpresaConfig`:
não é dado institucional da empresa, é comportamento do front-end.
Gerenciada por `PreferenciasContext` (`usePreferencias()`), tela em
`/admin/preferencias`.

| Campo | Tipo | Observação |
|---|---|---|
| `separadorNumeroPi` | `SeparadorNumeroPi` (`'hifen'` \| `'nenhum'`) | controla só a **exibição** do número do PI (`PI-123` vs `PI123`) — o valor armazenado em `ProcessoImportacao.numero` nunca muda, é sempre `PI-{sequência}` |
| `proximoNumeroPi` | number | número que o próximo PI vai receber, para continuar uma numeração existente (ex.: ao instalar no computador do cliente). Nunca vale menos que o maior PI + 1. No banco é uma sequence, então pode haver saltos |

Formatação e normalização ficam em `src/lib/numero-pi.ts`:
- `formatarNumeroPi(numero, separador)` — transforma o valor canônico para
  exibição. Usado via o atalho `useFormatarNumeroPi()` (mesmo arquivo do
  Context) em toda tela que mostra `processo.numero`: Boas-vindas, tabela/
  cards/kanban de Processos, drawer do PI (título e aba do navegador),
  prévia do Numerário.
- `normalizarNumeroPi(valor)` — remove hífen/espaços e caixa. Usado na busca
  de Processos (`ProcessosImportacao.tsx`) para que `"PI-123"`, `"pi123"` e
  `"123"` combinem com o mesmo processo, **independente da preferência
  configurada**. Qualquer tela nova que aceite busca por número de PI deve
  usar essa função, não comparar `numero` cru.

## `ConfiguracaoSeguranca`

**Linha única** de parâmetros do link/OTP do portal (tela futura
`/admin/seguranca`; política de sistema, nunca `localStorage`). Decisões em
[06-seguranca.md](06-seguranca.md), seção 2.5. Limites e padrões ficam em
`LIMITES_CONFIGURACAO_SEGURANCA` (inclusivos, fixos no código, usados pela UI
e pela validação no servidor); `CONFIGURACAO_SEGURANCA_PADRAO` deriva deles.
Espelham os CHECKs de `configuracao_seguranca`.

| Campo | Unidade | Padrão | Limites |
|---|---|---|---|
| `otpValidadeMin` | min | 5 | 1 a 30 |
| `sessaoLinkDuracaoMin` | min (absoluta, não renova) | 240 (4 h) | 15 a 720 |
| `otpTentativas` | tentativas por código | 5 | 3 a 10 |
| `otpIntervaloEnvioSeg` | s | 60 | 30 a 600 |
| `otpEnviosPorHora` | envios/h, por PI e por contato | 5 | 1 a 20 |
| `linkValidadeDiasPosEncerramento` | dias | 30 | 1 a 365 |
| `atualizadoEm?`, `atualizadoPor?` | metadados (`atualizado_em`, `atualizado_por`) | — | preenchidos pelo servidor |

Rótulos e unidades: `CAMPO_CONFIGURACAO_SEGURANCA_LABELS` e
`CAMPO_CONFIGURACAO_SEGURANCA_UNIDADES`; lista de campos em
`CAMPOS_CONFIGURACAO_SEGURANCA`. O link por PI e o OTP ainda não existem; os
parâmetros já são gravados.

## `EventoAuditoria` (logs do PI)

Somente leitura: a API grava os eventos e `GET
/interno/processos/{id}/auditoria` os devolve em páginas (`PaginaAuditoria`:
`itens`, do mais recente ao mais antigo, e `proximoCursor`, opaco).

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | |
| `criadoEm` | string (instante ISO) | exibido em `America/Sao_Paulo` |
| `acao` | string | rótulos em `ACAO_AUDITORIA_LABELS`; ação desconhecida aparece com o nome cru |
| `entidade` | `'processos'` \| `'comentarios'` \| `'anexos'` | |
| `entidadeId` | string \| null | |
| `autor` | `{ id, nome, papel }` \| null | `null` = "Sistema" |
| `mudancas` | `MudancaAuditoria[]` | `{ campo, antes, depois }`; o formato do valor depende do campo (`src/lib/auditoria.ts`) |

## `Usuario`

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | |
| `nome` | string | |
| `email` | string | |
| `cargo` | string \| undefined | opcional |
| `criadoEm` | string (instante ISO) | |
| `ativo` | boolean | soft delete — mesmo padrão de `Empresa`/`ContatoEmpresa`; "inativar" revoga o acesso sem apagar o registro |
| `papel` | `PapelUsuario` (`'admin'` \| `'desenvolvedor'`) \| undefined | opcional no front; ausente = `admin`. Espelha `usuarios.papel` (default `admin`) do banco. Rótulos em `PAPEL_USUARIO_LABELS`. No banco há também `usuarios.auth_id` (único, nullable), que é infraestrutura de auth e não existe em `Usuario` |

Tela própria em `/admin/usuarios` (`UsuariosContext` / `useUsuarios()`), com
listagem (tabela no desktop, cards no mobile), criação, edição e
inativar/ativar — mesmo padrão de `EmpresasCadastradasContext`.

A conta nasce por convite (a API envia o link para definir a senha) e o
`email`, que é o login, não muda depois. `auth_id` é infraestrutura e não
chega ao front.

## `ProcessoImportacao` (o PI — entidade central)

O drawer de detalhe do PI tem sete abas: **Processo** (com as seções
colapsáveis *Informações primárias* e *Produtos*), **Transporte** (campos de
transporte + a seção colapsável *Frete internacional* — separada de
Processo em 2026-09-27, cresceu demais pra ser uma seção só), **Desembaraço**,
**Financeiro**, **DI** (placeholder vazio), **Anexos** e **Comentários**. A
coluna abaixo indica onde cada campo aparece.

| Campo | Tipo | Obrigatório | Aba / seção | Observação |
|---|---|---|---|---|
| `id` | string (uuid) | sim | — | |
| `numero` | string | sim | cabeçalho | `PI-{sequência}`, único |
| `clienteId` | string (uuid → Empresa) | sim | Processo › Informações primárias | FK — somente leitura no drawer, definido ao criar o PI |
| `status` | `PiStatus` | sim | cabeçalho | default `aberto` |
| `modal` | `Modal` | sim | Transporte | |
| `fornecedoresCotadosIds` | string[] (uuid → Empresa) | não | Transporte › Frete internacional | fornecedores convidados a cotar — N:N |
| `fornecedorFreteId` | string (uuid → Empresa) | não | Transporte › Frete internacional | qual cotação foi aceita, subconjunto de `fornecedoresCotadosIds` |
| `exportadorId` | string (uuid → Empresa) | não | Processo › Informações primárias | FK — ver nota abaixo |
| `referenciaCliente` | string | não | Processo › Informações primárias | |
| `licencaImportacao` | boolean | não | Transporte | rotulado "LPCO" na UI |
| `tipoCarga` | `TipoCarga` | não | Transporte | só quando `modal === 'maritimo'` |
| `navio` | string | não | Transporte | só quando `modal === 'maritimo'` |
| `origem`, `destino` | string | não | Transporte | |
| `previsaoEmbarque`, `previsaoChegada` | string (data) | não | Transporte | |
| `hblHawb` | string | não | Transporte | |
| `conhecimentoEmbarque` | string | não | Transporte | "CE Mercante", só `maritimo` na prática |
| `dataLiberacaoMapa` | string (data) | não | Transporte | |
| `dataChegada` | string (data) | não | Transporte | |
| `dataPresencaCarga` | string (data) | não | Transporte | |
| `produtos` | `Produto[]` | sim (pode ser vazio) | Processo › Produtos | 1:N — ver seção própria abaixo |
| `numeroDi` | string | não | Desembaraço | |
| `dataCi` | string (data) | não | Desembaraço | semântica confirmada 2026-09-27, ver domínio de negócio |
| `dataSiscargo` | string (data) | não | Desembaraço | idem |
| `dataIcms` | string (data) | não | Desembaraço | "Pagamento ICMS" |
| `canalParametrizacao` | `CanalParametrizacao` (`'verde'` \| `'amarelo'` \| `'vermelho'`) | não | Desembaraço | implementado 2026-09-27 — nullable, só conhecido depois do registro da DI. Espelha `processos.canal_parametrizacao` no schema |
| `dataEncerramento` | string (data) | não | Desembaraço | |
| `numerario` | `Numerario` \| undefined | não | Financeiro | ver seção própria abaixo — 1:1 opcional |
| `numerarioEnviadoEm` | string (data) | não | Financeiro | "Data de emissão" |
| `numerarioPagoEm` | string (data) | não | Financeiro | "Data de pagamento" |
| `criadoEm`, `atualizadoEm` | string (instante ISO) | sim | — | preenchidos pelo servidor |
| `comentarios` | `Comentario[]` | sim (pode ser vazio) | Comentários | 1:N |
| `anexos` | `Anexo[]` | sim (pode ser vazio) | Anexos | 1:N |

Quase todos os campos acima também estão disponíveis como **colunas opcionais
da tabela de PIs** — ver `COLUNAS_DISPONIVEIS` em
`src/components/processos/colunas.ts`. Algumas colunas são derivadas e não
existem como campo no tipo: `cnpj` (do cliente), `numerarioStatus`/
`numerarioTotal`/`numerarioInvoice` (do numerário), `produtos` (nomes
concatenados) e `comentarios`/`anexos` (contagens).

> **`exportadorId` — resolvido 2026-08-15**: é FK para `Empresa` (não texto
> livre). O seletor no drawer do PI (`ComboBoxTexto`) sugere `Empresa`s cujo
> `tiposRelacionamento` inclui `exportador`; se o nome digitado não
> corresponder a nenhuma sugestão, o front-end **cria automaticamente** um
> novo registro de `Empresa` (`tiposRelacionamento: ['exportador']`,
> `estrangeira: true`) e liga o PI a ele — isso preserva a ergonomia de não
> exigir cadastro prévio, sem abrir mão de ser uma FK de verdade.

## `Produto` (embutido em `ProcessoImportacao.produtos`)

Item de mercadoria do PI. Era uma lista de strings até 2026-09-18; virou
entidade com identidade própria para comportar quantidade e edição in-place.

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | gerado pelo servidor |
| `nome` | string | texto livre, pode estar vazio enquanto a linha acabou de ser criada |
| `quantidade` | number | número solto, a unidade é o campo separado abaixo |
| `unidadeMedida` | `UnidadeMedida` (`'kg'` \| `'unidade'` \| `'caixa'` \| `'tonelada'` \| `'litro'` \| `'m3'`) | implementado 2026-09-27, default `'unidade'`. Espelha `processo_produtos.unidade_medida` no schema |

A UI segue o mesmo padrão dos tributos do numerário: o botão "Adicionar"
insere uma linha em branco (`{ nome: '', quantidade: 1, unidadeMedida:
'unidade' }`) que é editada in-place, e o botão de remover exclui de
verdade (sem soft delete). A prévia do numerário (`NumerarioPreview.tsx`) e
a coluna "Produtos" da tabela concatenam apenas os `nome`s (sem quantidade
nem unidade).

## `Numerario` (embutido em `ProcessoImportacao.numerario`, opcional)

Representa o documento de cobrança estimada enviado ao cliente. Um PI tem
**no máximo um** numerário (relação 1:1 opcional) — hoje é embutido como
objeto, mas no banco relacional vira tabela própria com FK única para
`processos`.

| Campo | Tipo | Observação |
|---|---|---|
| `invoice` | string | número da invoice comercial |
| `cotacaoMoeda` | number | taxa de câmbio usada para converter os valores |
| `tributos` | `ItemTributo[]` | linha de tributo/despesa: `{ descricao: string, valor: number }` — 1:N |
| `status` | `NumerarioStatus` | ver fluxo em [01-dominio-negocio.md](01-dominio-negocio.md) |

Antes tinha também `produto` e `exportador`, removidos por duplicarem campos
já existentes no `ProcessoImportacao` (`produtos`, `exportadorId`) — a prévia
do numerário (`NumerarioPreview.tsx`) deriva esses dois valores do processo
pai, não os armazena de novo.

## `TributoCatalogo`

Catálogo compartilhado (não vinculado a um PI específico) de descrições de
tributo/despesa sugeridas ao preencher `ItemTributo.descricao`.

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | identificador (acrescentado 2026-12-22) |
| `nome` | string | único sem diferenciar maiúsculas; a API identifica o item pelo `id` |
| `ativo` | boolean | soft delete — item inativo some das sugestões mas nunca é removido |
| `padrao` | boolean | entra automaticamente em todo numerário novo (ver `criarNumerario()` em `ProcessoDrawer.tsx`) — filtra por `padrao && ativo`. Alternado pelo botão "Padrão" em `/admin/tributos`. Um item recém-criado nasce com `padrao: false`; o usuário decide explicitamente marcá-lo |

Seed inicial (nasce com `padrao: true`, entra em todo numerário novo — mas
essa lista deixou de ser hardcoded, é só o estado inicial editável do
catálogo): *Frete Internacional e Taxas, IPI, PIS, COFINS, Taxa Siscomex,
ICMS*.

## `Comentario`

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | |
| `autor` | string | nome de quem escreveu, preenchido pelo servidor |
| `usuarioId` | string (uuid → Usuario) \| undefined | autor como usuário do sistema (`comentarios.usuario_id`, FK nullable); ausente em legado |
| `texto` | string | |
| `criadoEm` | string (instante ISO) | |
| `visivelNoPortal` | boolean | **default `false`** — usuário decide explicitamente exibir no portal; a UI rotula os dois estados como "Visível no portal" / "Visível só para mim" |
| `estagio` | `PiStatus` \| undefined | status do PI no momento do comentário, para dar contexto na timeline |
| `ativo` | boolean | soft delete — "inativar" um comentário some da timeline mas nunca remove o registro (resolvido 2026-08-15) |

## `Anexo`

| Campo | Tipo | Observação |
|---|---|---|
| `id` | string (uuid) | |
| `nomeArquivo` | string | nome de exibição, editável depois do upload (ícone de lápis na linha); no banco, sanitizado |
| `nomeOriginal` | string \| undefined | nome exatamente como enviado (`anexos.nome_original`); só leitura, nunca exposto ao portal |
| `tipoMime` | string \| undefined | tipo MIME validado no upload (`anexos.tipo_mime`) |
| `tamanhoBytes` | number | `>= 0` (CHECK no banco) |
| `enviadoEm` | string (instante ISO) | exibido na linha do anexo |
| `visivelNoPortal` | boolean | **default `false`**, igual comentário, mesmos rótulos |

O arquivo não tem URL no tipo: baixa por
`/api/interno/processos/{pi}/anexos/{anexo}/download` (imagem abre no
navegador e vira miniatura; o resto é download).

O upload segue a configuração de anexos: `TipoAnexoCatalogo` (`chave`,
`rotulo`, `extensoes`, `mime`), `TiposAnexoAceitos` (o que vale agora) e
`ConfiguracaoAnexos` (escolha do `admin` em `/admin/anexos`, com `tetoMb`).

Diferente de comentários, **anexo é excluído de verdade** (`removerAnexo`,
sem soft delete), atrás de um diálogo de confirmação. A API apaga também o
arquivo em disco.

## Como fica no banco

Dinheiro, câmbio e quantidade são `number` aqui e `numeric` no Postgres;
`criadoEm`, `atualizadoEm` e `enviadoEm` são instantes ISO, gravados em UTC e
exibidos no fuso de São Paulo (`formatarData()`). Os demais campos de data são
`YYYY-MM-DD`. O schema é o do repositório do back-end.

# Schema do banco de dados

**SQLite**, um arquivo no computador do usuário
([09-implantacao-local.md](09-implantacao-local.md)), derivado do modelo em
[03-modelo-dominio.md](03-modelo-dominio.md). Tabelas e colunas em
`snake_case`, em português. O SQL é a referência para colunas, CHECKs e
índices:

| Arquivo em `db/migrations/` | Conteúdo |
|---|---|
| `20261222000000_schema_inicial.sql` | tabelas, índices e triggers |
| `20261222000100_dados_iniciais.sql` | linhas únicas, administrador e catálogo de tributos (empresas e processos começam vazios) |

O programa aplica os arquivos em ordem de nome, cada um em uma transação (chaves
estrangeiras desligadas e conferidas antes do `COMMIT`), e registra os aplicados em `_migracoes`. **Arquivo já
aplicado não se edita**: mudança de schema é arquivo novo.

## Tipos

Todas as tabelas são `STRICT`.

| Dado | Coluna | Na aplicação |
|---|---|---|
| id | `TEXT` | uuid gerado pelo programa (`crypto.randomUUID()`) |
| booleano | `INTEGER` 0/1 | o `better-sqlite3` não aceita `true`/`false`: converter |
| data | `TEXT` `YYYY-MM-DD` | data inexistente e `''` são recusados; opcional vazio é `NULL` |
| instante | `TEXT` `YYYY-MM-DDTHH:MM:SS.sssZ` | exatamente o `toISOString()` |
| enum | `TEXT` + `CHECK` | os mesmos valores dos arrays `as const` |
| dinheiro | `INTEGER` em centavos (`valor_centavos`) | `Math.round(valor * 100)` e `/ 100` |
| câmbio | `INTEGER` x 10000 (`cotacao_moeda_e4`) | 4 casas |
| quantidade | `INTEGER` x 1000 (`quantidade_milesimos`) | 3 casas |

**Por que inteiros:** o SQLite não tem decimal exato e `REAL` acumula erro
(`0.1 + 0.2`). Com inteiros, somas no banco são exatas, e a tabela `STRICT`
recusa um valor fracionário gravado sem conversão. O sufixo na coluna deixa a
escala visível. O tipo em `domain.ts` continua `number` em unidades (reais,
kg); a conversão acontece só na camada de acesso ao banco.

Campos `criadoEm`, `atualizadoEm` e `enviadoEm` são datas em `domain.ts`, mas
instantes no banco: ao devolver como data, converter para o fuso local
(`date(criado_em, 'localtime')`), não cortar a string UTC.

## Relações

```mermaid
erDiagram
    empresas ||--o{ empresa_relacionamentos : "tem papel"
    empresas ||--o{ contatos_empresa : "tem"
    empresas ||--o{ processos : "cliente / exportador / frete"
    empresas ||--o{ processo_fornecedores_cotados : "cotada em"
    processos ||--o{ processo_fornecedores_cotados : "convida"
    processos ||--o{ processo_produtos : "contem"
    processos ||--o| numerarios : "tem"
    numerarios ||--o{ numerario_tributos : "tem"
    tributos_catalogo ||--o{ numerario_tributos : "sugere"
    processos ||--o{ comentarios : "tem"
    processos ||--o{ anexos : "tem"
    usuarios ||--o{ comentarios : "escreve"
    usuarios ||--o{ auditoria : "executa"
```

Sem relação com as demais (ou quase): `empresa_config`,
`preferencias_sistema`, `configuracao_seguranca` (só `atualizado_por`) e
`pi_contador`. As quatro têm uma única linha, `id = 1`.

| Tipo em `domain.ts` | Tabela(s) |
|---|---|
| `Empresa`, `ContatoEmpresa` | `empresas`, `empresa_relacionamentos`, `contatos_empresa` |
| `EmpresaConfig` | `empresa_config` |
| `PreferenciasSistema` | `preferencias_sistema` |
| `ConfiguracaoSeguranca` | `configuracao_seguranca` |
| `Usuario` | `usuarios` |
| `ProcessoImportacao` | `processos`, `processo_fornecedores_cotados` |
| `Produto` | `processo_produtos` |
| `Numerario`, `ItemTributo` | `numerarios`, `numerario_tributos` |
| `TributoCatalogo` | `tributos_catalogo` |
| `Comentario`, `Anexo` | `comentarios`, `anexos` |

Nomes que não são só a troca para `snake_case`:

| `domain.ts` | Banco |
|---|---|
| `dadosBancarios.{banco,agencia,conta,pix}` | `empresa_config.{banco,agencia,conta,pix}` |
| `logoHorizontalUrl`, `iconeUrl` | `logo_horizontal_caminho`, `icone_caminho` (caminho em disco; a URL é da API) |
| `Anexo.url` | `anexos.caminho_arquivo`, relativo à pasta de dados: `anexos/{processo_id}/{anexo_id}` |
| `valor`, `cotacaoMoeda`, `quantidade` | colunas escaladas da tabela de tipos |
| ordem dos arrays | coluna `ordem` em `contatos_empresa`, `processo_produtos`, `numerario_tributos` |

A `ordem` precisa ser gravada pelo programa: o `rowid` não é estável depois de
um `VACUUM`.

## Número do PI

`processos.numero` é sempre `PI-{n}` (CHECK) e não pode ser alterado. O
separador de `preferencias_sistema` é só exibição. Na **mesma transação**:

```ts
const inserir = db.transaction(() => {
  const { n } = db
    .prepare('update pi_contador set ultimo_numero = ultimo_numero + 1 returning ultimo_numero as n')
    .get()
  db.prepare('insert into processos (id, numero, cliente_id, modal) values (?, ?, ?, ?)')
    .run(id, `PI-${n}`, clienteId, modal)
})
inserir.immediate()
```

Monte a string no JavaScript: um `number` vinculado chega como `REAL`, e
`'PI-' || ?` vira `PI-1.0` (o CHECK recusa). Se a transação falha, o número
volta. Um insert com número próprio (importação da planilha) adianta o
contador sozinho. Para começar de outro número, a
preferência `proximoNumeroPi` grava `ultimo_numero = proximoNumeroPi - 1`,
nunca abaixo do maior PI existente.

## Triggers

- **`atualizado_em`** em `empresas`, `empresa_config`, `processos` e
  `configuracao_seguranca` (nesta fica `NULL` até a primeira alteração). Um
  valor novo enviado no `UPDATE` é respeitado.
- Inserir, alterar ou remover produto, numerário, tributo, comentário, anexo
  ou cotação também atualiza `processos.atualizado_em`.
- O `RETURNING` devolve a linha **antes** dos triggers: releia para obter o
  `atualizado_em` novo.
- **Soft delete:** `DELETE` é bloqueado em `empresas`, `contatos_empresa`,
  `usuarios`, `tributos_catalogo` e `comentarios` (nestes, só passa a cascata
  da exclusão do PI inteiro, para o expurgo por retenção). `DELETE` de verdade:
  `processo_produtos`, `anexos` (apagar também o arquivo),
  `numerario_tributos`, o numerário em digitação e as cotações.
- **`auditoria`** é append-only: `UPDATE`, `DELETE` e reaproveitar um `id` são
  bloqueados. Quem grava é a aplicação. O expurgo por retenção exige remover e
  recriar o trigger numa rotina de manutenção. Sem usuários de banco, isso
  protege contra erro do programa, não contra quem abre o arquivo.

**Não usar `INSERT OR REPLACE`**: apaga a linha sem disparar os triggers. Para
upsert, `ON CONFLICT ... DO UPDATE`.

## Decisões de modelagem

- `empresas` é uma tabela só; os papéis ficam em `empresa_relacionamentos`,
  porque uma empresa acumula papéis.
- `numerario_tributos.descricao` é cópia do texto: mudar o catálogo não altera
  numerários já feitos. `tributo_catalogo_id` é opcional, para relatórios.
- Um numerário novo usa `tributos_catalogo where padrao = 1 and ativo = 1`.
- `tributos_catalogo.nome` e `usuarios.email` são únicos sem diferenciar
  maiúsculas (o SQLite só faz isso para letras sem acento).
- `usuarios.auth_id` fica `NULL` enquanto o login estiver desligado. O
  administrador fixo tem o id `00000000-0000-4000-8000-000000000001`.
- `processos.link_token_version` e `configuracao_seguranca` ficam, embora o
  link por PI só exista com servidor.

**O banco não valida** (fica na aplicação): CNPJ/`tax_id` conforme
`estrangeira` e unicidade de CNPJ; papel da empresa escolhida como cliente,
exportador ou frete; fornecedor aceito estar entre os cotados; edição de
numerário fora de `nao_liberado`; sinal de `valor_centavos`.

## Fora por ora (volta com o servidor)

`portal_usuarios`, `link_otp`, `link_acessos`, as views do schema `portal`,
os usuários de banco e a limpeza de dados efêmeros. O desenho em PostgreSQL,
nunca aplicado, está no histórico do git (commit `550fd8f`); as regras estão
em [06-seguranca.md](06-seguranca.md).

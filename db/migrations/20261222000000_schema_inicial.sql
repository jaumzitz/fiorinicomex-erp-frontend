-- Netuno ERP: schema inicial (SQLite, implantação local).
-- Ver docs/04-schema-banco.md e docs/09-implantacao-local.md.
--
-- O executor aplica cada arquivo dentro de uma transação, com as chaves
-- estrangeiras desligadas e conferidas (foreign_key_check) antes do COMMIT.
-- Os BEGIN ... END abaixo são corpo de trigger.
--
-- Convenções:
--   id        TEXT (uuid) gerado pela aplicação
--   booleano  INTEGER 0/1
--   data      TEXT 'YYYY-MM-DD'
--   instante  TEXT 'YYYY-MM-DDTHH:MM:SS.sssZ' (UTC, o toISOString() do JS)
--   dinheiro  INTEGER em centavos; câmbio x 10000; quantidade x 1000
-- Os CHECKs "coluna is date(coluna)" aceitam NULL e recusam texto fora do
-- formato ou data inexistente.

-- ============================================================
-- Empresas (clientes, exportadores, agentes, transportadores,
-- recintos, fornecedores de frete)
-- ============================================================

create table empresas (
  id text not null primary key,
  nome_fantasia text not null,
  razao_social text not null,
  -- Brasileira usa cnpj; estrangeira usa tax_id + pais. Sem CHECK cruzado:
  -- a tela grava campo a campo e a validação é da aplicação.
  estrangeira integer not null default 0 check (estrangeira in (0, 1)),
  cnpj text,
  tax_id text,
  pais text,
  site text,
  telefone text,
  email text,
  ativo integer not null default 1 check (ativo in (0, 1)),
  criado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (criado_em is strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  atualizado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (atualizado_em is strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em))
) strict;

create table empresa_relacionamentos (
  empresa_id text not null references empresas(id),
  tipo text not null check (tipo in (
    'cliente', 'exportador', 'fornecedor_frete',
    'agente_carga', 'transportador', 'recinto'
  )),
  primary key (empresa_id, tipo)
) strict;

create index empresa_relacionamentos_tipo_idx on empresa_relacionamentos(tipo);

create table contatos_empresa (
  id text not null primary key,
  empresa_id text not null references empresas(id),
  nome text not null,
  telefone text,
  email text,
  ordem integer not null default 0,
  ativo integer not null default 1 check (ativo in (0, 1))
) strict;

create index contatos_empresa_empresa_id_idx on contatos_empresa(empresa_id, ordem);

-- ============================================================
-- Linhas únicas: empresa, preferências
-- ============================================================

create table empresa_config (
  id integer primary key check (id = 1),
  nome text not null default '',
  razao_social text not null default '',
  cnpj text not null default '',
  responsavel text not null default '',
  endereco text not null default '',
  email text not null default '',
  telefone text not null default '',
  banco text not null default '',
  agencia text not null default '',
  conta text not null default '',
  pix text not null default '',
  -- Caminhos relativos à pasta de dados.
  logo_horizontal_caminho text,
  icone_caminho text,
  atualizado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (atualizado_em is strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em))
) strict;

create table preferencias_sistema (
  id integer primary key check (id = 1),
  -- Só a exibição. processos.numero é sempre 'PI-{n}'.
  separador_numero_pi text not null default 'hifen'
    check (separador_numero_pi in ('hifen', 'nenhum'))
) strict;

-- ============================================================
-- Usuários, segurança e auditoria
-- ============================================================

create table usuarios (
  id text not null primary key,
  nome text not null,
  email text not null unique collate nocase,
  cargo text,
  papel text not null default 'admin' check (papel in ('admin', 'desenvolvedor')),
  -- Vínculo com a conta de acesso; sem uso enquanto o login estiver desligado.
  auth_id text unique,
  ativo integer not null default 1 check (ativo in (0, 1)),
  criado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (criado_em is strftime('%Y-%m-%dT%H:%M:%fZ', criado_em))
) strict;

-- Limites espelham LIMITES_CONFIGURACAO_SEGURANCA em src/types/domain.ts.
create table configuracao_seguranca (
  id integer primary key check (id = 1),
  otp_validade_min integer not null default 5
    check (otp_validade_min between 1 and 30),
  sessao_link_duracao_min integer not null default 240
    check (sessao_link_duracao_min between 15 and 720),
  otp_tentativas integer not null default 5
    check (otp_tentativas between 3 and 10),
  otp_intervalo_envio_seg integer not null default 60
    check (otp_intervalo_envio_seg between 30 and 600),
  otp_envios_por_hora integer not null default 5
    check (otp_envios_por_hora between 1 and 20),
  link_validade_dias_pos_encerramento integer not null default 30
    check (link_validade_dias_pos_encerramento between 1 and 365),
  -- NULL até a primeira alteração.
  atualizado_em text
    check (atualizado_em is strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em)),
  atualizado_por text references usuarios(id)
) strict;

create table auditoria (
  id text not null primary key,
  criado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (criado_em is strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  -- NULL para ações do sistema.
  usuario_id text references usuarios(id),
  -- Papel no momento da ação.
  grupo text check (grupo in ('admin', 'desenvolvedor')),
  -- Ex.: 'processo.status_alterado', 'usuario.criado'.
  acao text not null,
  entidade text not null,
  entidade_id text,
  -- JSON. Nunca gravar segredo, token ou código.
  valor_anterior text check (json_valid(valor_anterior)),
  valor_novo text check (json_valid(valor_novo)),
  ip_truncado text
) strict;

create index auditoria_criado_em_idx on auditoria(criado_em);
create index auditoria_entidade_idx on auditoria(entidade, entidade_id, criado_em);
create index auditoria_usuario_id_idx on auditoria(usuario_id, criado_em);

-- ============================================================
-- Processos de importação (PI)
-- ============================================================

-- Último número de PI usado. Na MESMA transação do insert:
--   update pi_contador set ultimo_numero = ultimo_numero + 1
--   returning ultimo_numero;
--   insert into processos (id, numero, ...) values (?, ?, ...);
-- Monte 'PI-{n}' no JavaScript: um number vinculado chega como REAL e
-- 'PI-' || ? daria 'PI-1.0' (recusado pelo CHECK).
create table pi_contador (
  id integer primary key check (id = 1),
  ultimo_numero integer not null default 0 check (ultimo_numero >= 0)
) strict;

create table processos (
  id text not null primary key,
  numero text not null unique
    check (numero glob 'PI-[0-9]*' and substr(numero, 4) not glob '*[^0-9]*'),
  cliente_id text not null references empresas(id),
  status text not null default 'aberto' check (status in (
    'aberto', 'contratacao_frete', 'em_transito', 'desembaraco',
    'carregamento', 'encerramento', 'cancelado'
  )),
  modal text not null
    check (modal in ('maritimo', 'rodoviario', 'aereo', 'ferroviario')),

  -- Informações primárias
  exportador_id text references empresas(id),
  referencia_cliente text,

  -- Transporte
  fornecedor_frete_id text references empresas(id),
  licenca_importacao integer check (licenca_importacao in (0, 1)),
  tipo_carga text check (tipo_carga in ('FCL', 'LCL')),
  navio text,
  origem text,
  destino text,
  previsao_embarque text check (previsao_embarque is date(previsao_embarque)),
  previsao_chegada text check (previsao_chegada is date(previsao_chegada)),
  hbl_hawb text,
  conhecimento_embarque text,
  data_liberacao_mapa text check (data_liberacao_mapa is date(data_liberacao_mapa)),
  data_chegada text check (data_chegada is date(data_chegada)),
  data_presenca_carga text check (data_presenca_carga is date(data_presenca_carga)),

  -- Financeiro
  numerario_enviado_em text check (numerario_enviado_em is date(numerario_enviado_em)),
  numerario_pago_em text check (numerario_pago_em is date(numerario_pago_em)),

  -- Desembaraço
  numero_di text,
  data_ci text check (data_ci is date(data_ci)),
  data_siscargo text check (data_siscargo is date(data_siscargo)),
  data_icms text check (data_icms is date(data_icms)),
  data_encerramento text check (data_encerramento is date(data_encerramento)),
  canal_parametrizacao text
    check (canal_parametrizacao in ('verde', 'amarelo', 'vermelho')),

  -- Revogação do link do PI (volta a ter uso com o servidor).
  link_token_version integer not null default 0 check (link_token_version >= 0),

  criado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (criado_em is strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  atualizado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (atualizado_em is strftime('%Y-%m-%dT%H:%M:%fZ', atualizado_em))
) strict;

create index processos_cliente_id_idx on processos(cliente_id);
create index processos_exportador_id_idx on processos(exportador_id);
create index processos_fornecedor_frete_id_idx on processos(fornecedor_frete_id);
create index processos_status_idx on processos(status);

create table processo_fornecedores_cotados (
  processo_id text not null references processos(id) on delete cascade,
  empresa_id text not null references empresas(id),
  primary key (processo_id, empresa_id)
) strict;

create index processo_fornecedores_cotados_empresa_id_idx
  on processo_fornecedores_cotados(empresa_id);

create table processo_produtos (
  id text not null primary key,
  processo_id text not null references processos(id) on delete cascade,
  nome text not null,
  -- Quantidade x 1000 (1,5 kg = 1500).
  quantidade_milesimos integer not null default 1000
    check (quantidade_milesimos >= 0),
  unidade_medida text not null default 'unidade'
    check (unidade_medida in ('unidade', 'kg', 'caixa', 'tonelada', 'litro', 'm3')),
  ordem integer not null default 0
) strict;

create index processo_produtos_processo_id_idx on processo_produtos(processo_id, ordem);

-- ============================================================
-- Numerário (0 ou 1 por PI)
-- ============================================================

create table numerarios (
  id text not null primary key,
  processo_id text not null unique references processos(id) on delete cascade,
  invoice text not null default '',
  -- Taxa de câmbio x 10000 (5,1634 = 51634).
  cotacao_moeda_e4 integer not null default 0 check (cotacao_moeda_e4 >= 0),
  status text not null default 'nao_liberado'
    check (status in ('nao_liberado', 'liberado', 'pago', 'cancelado'))
) strict;

create table tributos_catalogo (
  id text not null primary key,
  nome text not null unique collate nocase,
  ativo integer not null default 1 check (ativo in (0, 1)),
  -- Entra em todo numerário novo (padrao = 1 and ativo = 1).
  padrao integer not null default 0 check (padrao in (0, 1))
) strict;

create table numerario_tributos (
  id text not null primary key,
  numerario_id text not null references numerarios(id) on delete cascade,
  -- Cópia do texto: renomear ou inativar no catálogo não muda o numerário.
  descricao text not null,
  valor_centavos integer not null default 0,
  tributo_catalogo_id text references tributos_catalogo(id),
  ordem integer not null default 0
) strict;

create index numerario_tributos_numerario_id_idx
  on numerario_tributos(numerario_id, ordem);

-- ============================================================
-- Comentários e anexos
-- ============================================================

create table comentarios (
  id text not null primary key,
  processo_id text not null references processos(id) on delete cascade,
  autor text not null,
  usuario_id text references usuarios(id),
  texto text not null,
  criado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (criado_em is strftime('%Y-%m-%dT%H:%M:%fZ', criado_em)),
  visivel_no_portal integer not null default 0 check (visivel_no_portal in (0, 1)),
  estagio text check (estagio in (
    'aberto', 'contratacao_frete', 'em_transito', 'desembaraco',
    'carregamento', 'encerramento', 'cancelado'
  )),
  ativo integer not null default 1 check (ativo in (0, 1))
) strict;

create index comentarios_processo_id_idx on comentarios(processo_id, criado_em);
create index comentarios_usuario_id_idx on comentarios(usuario_id);

create table anexos (
  id text not null primary key,
  processo_id text not null references processos(id) on delete cascade,
  -- Nome de exibição (sanitizado, editável) e nome como enviado.
  nome_arquivo text not null,
  nome_original text,
  tipo_mime text,
  tamanho_bytes integer not null check (tamanho_bytes >= 0),
  enviado_em text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    check (enviado_em is strftime('%Y-%m-%dT%H:%M:%fZ', enviado_em)),
  visivel_no_portal integer not null default 0 check (visivel_no_portal in (0, 1)),
  -- Relativo à pasta de dados: anexos/{processo_id}/{anexo_id}
  caminho_arquivo text not null unique check (
    caminho_arquivo <> ''
    and caminho_arquivo not glob '*..*'
    and caminho_arquivo not glob '/*'
    and caminho_arquivo not glob '\*'
    and caminho_arquivo not glob '?:*'
  )
) strict;

create index anexos_processo_id_idx on anexos(processo_id, enviado_em);

-- ============================================================
-- Triggers: atualizado_em
-- Só preenchem quando o UPDATE não trouxe um valor novo.
-- ============================================================

create trigger empresas_atualizado_em
after update on empresas
when new.atualizado_em is old.atualizado_em
begin
  update empresas set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.id;
end;

create trigger empresa_config_atualizado_em
after update on empresa_config
when new.atualizado_em is old.atualizado_em
begin
  update empresa_config set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.id;
end;

create trigger configuracao_seguranca_atualizado_em
after update on configuracao_seguranca
when new.atualizado_em is old.atualizado_em
begin
  update configuracao_seguranca
  set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.id;
end;

create trigger processos_atualizado_em
after update on processos
when new.atualizado_em is old.atualizado_em
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.id;
end;

-- Mudança em item do PI também atualiza processos.atualizado_em.

create trigger processo_fornecedores_cotados_toca_pi_i
after insert on processo_fornecedores_cotados
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger processo_fornecedores_cotados_toca_pi_d
after delete on processo_fornecedores_cotados
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = old.processo_id;
end;

create trigger processo_produtos_toca_pi_i
after insert on processo_produtos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger processo_produtos_toca_pi_u
after update on processo_produtos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger processo_produtos_toca_pi_d
after delete on processo_produtos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = old.processo_id;
end;

create trigger numerarios_toca_pi_i
after insert on numerarios
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger numerarios_toca_pi_u
after update on numerarios
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger numerarios_toca_pi_d
after delete on numerarios
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = old.processo_id;
end;

create trigger numerario_tributos_toca_pi_i
after insert on numerario_tributos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = (select processo_id from numerarios where id = new.numerario_id);
end;

create trigger numerario_tributos_toca_pi_u
after update on numerario_tributos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = (select processo_id from numerarios where id = new.numerario_id);
end;

create trigger numerario_tributos_toca_pi_d
after delete on numerario_tributos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = (select processo_id from numerarios where id = old.numerario_id);
end;

create trigger comentarios_toca_pi_i
after insert on comentarios
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger comentarios_toca_pi_u
after update on comentarios
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger anexos_toca_pi_i
after insert on anexos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger anexos_toca_pi_u
after update on anexos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = new.processo_id;
end;

create trigger anexos_toca_pi_d
after delete on anexos
begin
  update processos set atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
  where id = old.processo_id;
end;

-- ============================================================
-- Triggers: número do PI
-- ============================================================

create trigger processos_numero_imutavel
before update of numero on processos
when new.numero is not old.numero
begin
  select raise(abort, 'o número do PI não pode ser alterado');
end;

-- Insert com número próprio (importação) adianta o contador.
create trigger processos_adianta_contador
after insert on processos
begin
  update pi_contador set ultimo_numero = cast(substr(new.numero, 4) as integer)
  where ultimo_numero < cast(substr(new.numero, 4) as integer);
end;

-- ============================================================
-- Triggers: soft delete (DELETE bloqueado, usar ativo = 0)
-- INSERT OR REPLACE apaga sem passar por estes triggers: não usar.
-- ============================================================

create trigger empresas_sem_delete
before delete on empresas
begin
  select raise(abort, 'empresas não são excluídas: use ativo = 0');
end;

create trigger contatos_empresa_sem_delete
before delete on contatos_empresa
begin
  select raise(abort, 'contatos não são excluídos: use ativo = 0');
end;

create trigger usuarios_sem_delete
before delete on usuarios
begin
  select raise(abort, 'usuários não são excluídos: use ativo = 0');
end;

create trigger tributos_catalogo_sem_delete
before delete on tributos_catalogo
begin
  select raise(abort, 'itens do catálogo não são excluídos: use ativo = 0');
end;

-- Deixa passar só a cascata da exclusão do PI inteiro (expurgo por retenção).
create trigger comentarios_sem_delete
before delete on comentarios
when exists (select 1 from processos where id = old.processo_id)
begin
  select raise(abort, 'comentários não são excluídos: use ativo = 0');
end;

-- ============================================================
-- Triggers: auditoria append-only
-- ============================================================

create trigger auditoria_sem_update
before update on auditoria
begin
  select raise(abort, 'auditoria é append-only');
end;

create trigger auditoria_sem_delete
before delete on auditoria
begin
  select raise(abort, 'auditoria é append-only');
end;

-- Fecha o INSERT OR REPLACE, que apagaria a linha sem disparar o de cima.
create trigger auditoria_sem_substituicao
before insert on auditoria
when exists (select 1 from auditoria where id = new.id)
begin
  select raise(abort, 'auditoria é append-only');
end;

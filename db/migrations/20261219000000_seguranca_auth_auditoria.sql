-- Netuno ERP — segurança, autenticação e auditoria (2026-12-19)
-- Decisões em docs/06-seguranca.md (seções 1.1, 2.4, 2.5, 3, 6, 7 e 8).
-- Migração incremental: não edita a migração inicial.

-- ============================================================
-- 1. Usuários: vínculo com o Cognito (pool interno) e papel
-- ============================================================

create type papel_usuario as enum ('admin', 'desenvolvedor');

-- cognito_sub nullable para não quebrar linhas já existentes; passa a ser
-- preenchido quando o usuário é criado/vinculado no Cognito. UNIQUE aceita
-- vários NULL no Postgres.
alter table usuarios
  add column cognito_sub text unique,
  add column papel papel_usuario not null default 'admin';

-- ============================================================
-- 2. Configuração de segurança (singleton, mesmo padrão de empresa_config)
-- Limites fixos no código e validados no servidor; os CHECKs são a última
-- barreira. Espelha LIMITES_CONFIGURACAO_SEGURANCA em src/types/domain.ts.
-- ============================================================

create table configuracao_seguranca (
  id uuid primary key default gen_random_uuid(),
  -- Validade do código OTP (minutos).
  otp_validade_min integer not null default 5
    constraint configuracao_seguranca_otp_validade_min_check
    check (otp_validade_min between 1 and 30),
  -- Duração absoluta da sessão aberta pelo link (minutos; 240 = 4 h).
  sessao_link_duracao_min integer not null default 240
    constraint configuracao_seguranca_sessao_link_duracao_min_check
    check (sessao_link_duracao_min between 15 and 720),
  -- Tentativas por código antes de invalidá-lo.
  otp_tentativas integer not null default 5
    constraint configuracao_seguranca_otp_tentativas_check
    check (otp_tentativas between 3 and 10),
  -- Intervalo mínimo entre envios de OTP (segundos).
  otp_intervalo_envio_seg integer not null default 60
    constraint configuracao_seguranca_otp_intervalo_envio_seg_check
    check (otp_intervalo_envio_seg between 30 and 600),
  -- Envios de OTP por hora, por PI e por contato.
  otp_envios_por_hora integer not null default 5
    constraint configuracao_seguranca_otp_envios_por_hora_check
    check (otp_envios_por_hora between 1 and 20),
  -- Validade do link após encerramento/cancelamento do PI (dias).
  link_validade_dias_pos_encerramento integer not null default 30
    constraint configuracao_seguranca_link_validade_dias_check
    check (link_validade_dias_pos_encerramento between 1 and 365),
  atualizado_em timestamptz not null default now(),
  -- Quem alterou por último. O histórico (valor anterior/novo) vai para
  -- `auditoria`. Usuários são soft delete, então a FK nunca fica órfã.
  atualizado_por uuid references usuarios(id) on delete set null
);

create trigger configuracao_seguranca_set_atualizado_em
  before update on configuracao_seguranca
  for each row execute function set_atualizado_em();

create unique index configuracao_seguranca_singleton_idx on configuracao_seguranca((true));

-- Linha única com os padrões (a aplicação só faz UPDATE).
insert into configuracao_seguranca default values;

-- ============================================================
-- 3. OTP do link por PI (docs/06-seguranca.md, 2.4)
-- Guarda só o HMAC do código de 6 dígitos, nunca o código.
-- ============================================================

create table link_otp (
  id uuid primary key default gen_random_uuid(),
  processo_id uuid not null references processos(id) on delete cascade,
  -- Contato escolhido pelo visitante (o front envia o id, nunca o e-mail).
  contato_id uuid not null references contatos_empresa(id) on delete cascade,
  codigo_hash text not null,
  expira_em timestamptz not null,
  -- Limite vem de configuracao_seguranca.otp_tentativas (aplicação).
  tentativas integer not null default 0 check (tentativas >= 0),
  usado_em timestamptz,
  criado_em timestamptz not null default now(),
  constraint link_otp_expira_depois_de_criar check (expira_em > criado_em)
);

-- Limite de envios por hora e intervalo mínimo: contagem/último envio por
-- PI e por contato.
create index link_otp_processo_id_criado_em_idx on link_otp(processo_id, criado_em desc);
create index link_otp_contato_id_criado_em_idx on link_otp(contato_id, criado_em desc);
-- Limpeza de expirados.
create index link_otp_expira_em_idx on link_otp(expira_em);

-- ============================================================
-- 4. Registro de acessos por link (docs/06-seguranca.md, 2.4 item 7)
-- ============================================================

create table link_acessos (
  id uuid primary key default gen_random_uuid(),
  processo_id uuid not null references processos(id) on delete cascade,
  criado_em timestamptz not null default now(),
  -- IP truncado pela aplicação antes de gravar (IPv4 /24, IPv6 /48), ex.:
  -- '203.0.113.0'. Nunca o IP completo.
  ip_truncado text
);

create index link_acessos_processo_id_criado_em_idx on link_acessos(processo_id, criado_em desc);
create index link_acessos_criado_em_idx on link_acessos(criado_em);

-- Limpeza de dados efêmeros. Retenção: OTP expirado há mais de 1 dia (a
-- janela de 1 h do limite de envios precisa das linhas recentes) e acessos
-- por link com mais de 90 dias. Chamar por job agendado (EventBridge ->
-- Lambda), com a role de aplicação.
create or replace function limpar_link_efemeros()
returns void as $$
begin
  delete from link_otp where expira_em < now() - interval '1 day';
  delete from link_acessos where criado_em < now() - interval '90 days';
end;
$$ language plpgsql;

-- ============================================================
-- 5. Auditoria append-only (docs/06-seguranca.md, 7)
-- ============================================================

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  criado_em timestamptz not null default now(),
  -- Quem: usuário interno. NULL para ações do sistema (job, Lambda).
  -- Sem ON DELETE: a auditoria não pode ser alterada, e usuários são
  -- soft delete (a FK restringe a exclusão real, o que é desejado).
  usuario_id uuid references usuarios(id),
  -- Grupo no momento da ação (toda ação de `desenvolvedor` precisa constar).
  grupo papel_usuario,
  -- Ex.: 'processo.status_alterado', 'configuracao_seguranca.atualizada',
  -- 'link.gerado', 'link.revogado', 'usuario.criado'.
  acao text not null,
  -- Ex.: 'processos', 'numerarios', 'configuracao_seguranca'.
  entidade text not null,
  entidade_id uuid,
  -- Nunca gravar segredo, token, código OTP ou hash aqui.
  valor_anterior jsonb,
  valor_novo jsonb,
  -- IP truncado (mesma regra de link_acessos). Opcional.
  ip_truncado text
);

create index auditoria_criado_em_idx on auditoria(criado_em desc);
create index auditoria_entidade_idx on auditoria(entidade, entidade_id, criado_em desc);
create index auditoria_usuario_id_idx on auditoria(usuario_id, criado_em desc);

-- Append-only: trigger bloqueia UPDATE, DELETE e TRUNCATE inclusive do dono
-- da tabela; REVOKE reforça para as demais roles. A expurgação por retenção
-- (5 anos, a contar do encerramento do PI) deve ser feita por rotina de
-- manutenção que desliga o trigger explicitamente (ALTER TABLE ... DISABLE
-- TRIGGER), registrada fora do caminho normal da aplicação.
create or replace function auditoria_bloquear_alteracao()
returns trigger as $$
begin
  raise exception 'auditoria é append-only: % não permitido', tg_op
    using errcode = 'insufficient_privilege';
end;
$$ language plpgsql;

create trigger auditoria_sem_update_delete
  before update or delete on auditoria
  for each row execute function auditoria_bloquear_alteracao();

create trigger auditoria_sem_truncate
  before truncate on auditoria
  for each statement execute function auditoria_bloquear_alteracao();

revoke update, delete, truncate on auditoria from public;

-- ============================================================
-- 6. Comentários: autor como usuário (mantém `autor` texto para legado)
-- ============================================================

alter table comentarios
  add column usuario_id uuid references usuarios(id);

create index comentarios_usuario_id_idx on comentarios(usuario_id);

-- ============================================================
-- 7. Anexos: metadados do arquivo
-- (docs/06-seguranca.md, 6: o nome do usuário é sanitizado e não é
-- confiável; a chave no S3 é gerada no servidor.)
-- ============================================================

alter table anexos
  -- Nome exatamente como enviado (legado: NULL). `nome_arquivo` segue sendo
  -- o nome de exibição, sanitizado e editável.
  add column nome_original text,
  add column tipo_mime text,
  add constraint anexos_tamanho_bytes_check check (tamanho_bytes >= 0);

-- ============================================================
-- 8. Portal: views só com colunas de portal + role somente leitura
-- Defesa em profundidade (docs/06-seguranca.md, 3): handlers do portal usam
-- outro secret/usuário do banco, que só lê estas views. Um bug de filtro
-- não expõe campo interno e uma injeção não escreve.
-- Fora das views por construção: fornecedor_frete_id e cotações, honorários/
-- margens (se vierem a existir, não entram aqui sem decisão), comentários
-- privados, autor/usuario_id, nome_original de anexos, tabela usuarios,
-- contatos, empresa_config exceto dados bancários.
-- O filtro por empresa/PI continua sendo feito no código (módulo único
-- `buscarProcessosDoCliente`); as views aplicam apenas o que é regra global
-- (visibilidade no portal, comentário/anexo ativo, numerário liberado).
-- security_barrier impede vazamento por funções do chamador. As views rodam
-- com os privilégios do dono, então a role não precisa de grant nas tabelas.
-- ============================================================

create schema portal;

create view portal.processos with (security_barrier = true) as
select
  p.id,
  p.numero,
  p.cliente_id,
  -- Para a checagem "empresa ativa" a cada request do link.
  e.ativo as cliente_ativo,
  p.status,
  p.modal,
  p.referencia_cliente,
  -- Nome do exportador sem expor a tabela empresas.
  x.nome_fantasia as exportador_nome,
  p.licenca_importacao,
  p.tipo_carga,
  p.navio,
  p.origem,
  p.destino,
  p.previsao_embarque,
  p.previsao_chegada,
  p.hbl_hawb,
  p.conhecimento_embarque,
  p.data_liberacao_mapa,
  p.data_chegada,
  p.data_presenca_carga,
  p.numerario_enviado_em,
  p.numerario_pago_em,
  p.numero_di,
  p.data_ci,
  p.data_siscargo,
  p.data_icms,
  p.data_encerramento,
  p.canal_parametrizacao,
  -- Contador de revogação do link (não é segredo; o authorizer compara com
  -- a claim `ver` do JWT).
  p.link_token_version,
  p.criado_em,
  p.atualizado_em
from processos p
join empresas e on e.id = p.cliente_id
left join empresas x on x.id = p.exportador_id;

create view portal.produtos with (security_barrier = true) as
select id, processo_id, nome, quantidade, unidade_medida
from processo_produtos;

-- Numerário em digitação ('nao_liberado') não é do cliente.
create view portal.numerarios with (security_barrier = true) as
select id, processo_id, invoice, cotacao_moeda, status
from numerarios
where status <> 'nao_liberado';

create view portal.numerario_tributos with (security_barrier = true) as
select t.id, t.numerario_id, t.descricao, t.valor
from numerario_tributos t
join numerarios n on n.id = t.numerario_id
where n.status <> 'nao_liberado';

create view portal.comentarios with (security_barrier = true) as
select id, processo_id, texto, criado_em, estagio
from comentarios
where ativo and visivel_no_portal;

create view portal.anexos with (security_barrier = true) as
select id, processo_id, nome_arquivo, tamanho_bytes, tipo_mime, enviado_em, storage_path
from anexos
where visivel_no_portal;

-- Dados bancários para pagamento (exibidos só no estágio "Pagamento
-- Disponível" e após MFA/OTP; essa regra de estágio é do código).
create view portal.dados_pagamento with (security_barrier = true) as
select nome, razao_social, cnpj, banco, agencia, conta, pix
from empresa_config;

-- Resolve a conta do pool do portal para a empresa (cognito_sub -> empresa).
create view portal.contas with (security_barrier = true) as
select u.cognito_sub, u.empresa_id, (u.ativo and e.ativo) as ativo
from portal_usuarios u
join empresas e on e.id = u.empresa_id;

-- Role somente leitura. A SENHA NÃO FICA NESTE ARQUIVO: ela é gerada e
-- guardada no AWS Secrets Manager (secret próprio do portal) e aplicada fora
-- da migração, p.ex. `ALTER ROLE netuno_portal_leitura PASSWORD '...'`
-- feito pelo provisionamento (CDK/custom resource) lendo o secret.
do $$
begin
  if not exists (select from pg_roles where rolname = 'netuno_portal_leitura') then
    create role netuno_portal_leitura login;
  end if;
end
$$;

alter role netuno_portal_leitura set default_transaction_read_only = on;

revoke all on all tables in schema public from netuno_portal_leitura;
revoke create on schema public from netuno_portal_leitura;
grant usage on schema portal to netuno_portal_leitura;
grant select on all tables in schema portal to netuno_portal_leitura;
-- Views novas no schema portal exigem grant explícito (sem default privileges
-- de propósito: cada exposição nova é uma decisão).

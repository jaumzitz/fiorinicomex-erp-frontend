-- Netuno ERP: dados iniciais mínimos. Empresas e processos começam vazios.

insert into empresa_config (id, nome) values (1, 'Fiorini Comex');
insert into preferencias_sistema (id) values (1);
insert into configuracao_seguranca (id) values (1);
insert into pi_contador (id, ultimo_numero) values (1, 0);

-- Usuário fixo da instalação local (login desligado).
insert into usuarios (id, nome, email, cargo, papel) values (
  '00000000-0000-4000-8000-000000000001',
  'Fiorini',
  'fiorini@fiorinicomex.com.br',
  'Administradora',
  'admin'
);

insert into tributos_catalogo (id, nome, padrao) values
  ('00000000-0000-4000-8000-000000000101', 'Frete Internacional e Taxas', 1),
  ('00000000-0000-4000-8000-000000000102', 'IPI', 1),
  ('00000000-0000-4000-8000-000000000103', 'PIS', 1),
  ('00000000-0000-4000-8000-000000000104', 'COFINS', 1),
  ('00000000-0000-4000-8000-000000000105', 'Taxa Siscomex', 1),
  ('00000000-0000-4000-8000-000000000106', 'ICMS', 1);

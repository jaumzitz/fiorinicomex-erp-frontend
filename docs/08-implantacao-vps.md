# Implantação em VPS Hostinger (Fase 2)

> **Adiado em 2026-12-22:** o sistema começa local, ver
> [09-implantacao-local.md](09-implantacao-local.md).

**Decidido em 2026-12-21:** a AWS foi descartada por custo. O ERP, o portal, a
API e o banco rodam em **um VPS na Hostinger**, plano **KVM 2** (decidido
2026-12-21). Os demais detalhes são proposta; nada está contratado nem
provisionado.

## 1. Servidor

| Item | Escolha |
|---|---|
| Plano | **KVM 2**: 2 vCPU, 8 GB RAM, 100 GB NVMe |
| Sistema | Ubuntu Server LTS (24.04 ou mais novo), sem painel de controle |
| Região | Data center no **Brasil** (conferir na contratação) |

Preços vistos em 2026-12-21 na página brasileira da Hostinger (conferir no
checkout; pagamento antecipado de 24 meses):

| Plano | Recursos | Promocional | Renovação |
|---|---|---|---|
| KVM 1 | 1 vCPU, 4 GB, 50 GB | R$ 29,99/mês (R$ 719,76) | R$ 59,99/mês |
| **KVM 2** | 2 vCPU, 8 GB, 100 GB | R$ 43,99/mês (R$ 1.055,76) | R$ 77,99/mês |

O KVM 1 aguenta a carga de poucos usuários. O KVM 2 é recomendado pela folga
quando o Chromium gera o PDF do numerário e para um eventual ambiente de
homologação. O build roda no GitHub Actions, não no servidor.

O WordPress e o domínio que já estão na Hostinger **não são tocados**: o VPS é
separado.

## 2. Arquitetura

Tudo em Docker Compose, num único host:

```
Internet ── 443 ──> Caddy (HTTPS automático, headers, arquivos estáticos)
                     ├─ netuno.fiorinicomex.com.br  → ERP (build do Vite) + /api → api
                     └─ portal.fiorinicomex.com.br  → portal (build) + /api/portal, /api/link → api
                    api (Node + TypeScript) ──> postgres   (rede interna, sem porta publicada)
                                             └─> /srv/netuno/anexos (volume)
                    tarefas (cron): backup, limpeza de OTP, retenção
```

| Peça | Escolha | Observação |
|---|---|---|
| Proxy e front | **Caddy** | |
| API | **Node LTS + Fastify**, validação com Zod, importa `src/types/domain.ts` | |
| Banco | **PostgreSQL 17** em container, volume próprio | |
| Autenticação | **Better Auth** dentro da API (sessão no Postgres, TOTP) | |
| Arquivos | **Disco local**, fora da raiz web, servidos só pela API | |
| PDF | Playwright/Chromium, reaproveitando o HTML do `NumerarioPreview` | |
| E-mail | **SMTP do Google Workspace** (já contratado, confirmar) | |

Não usar Kubernetes, Keycloak, MinIO nem Redis: cada um é mais um serviço para
manter e o porte não pede.

Mesma origem para front e API (`/api`) dispensa CORS e permite cookie
`httpOnly`.

## 3. Banco de dados

**Instância:** PostgreSQL 17, nunca exposto à internet. Acesso administrativo
só por túnel SSH (porta presa em `127.0.0.1`).

**Ajustes iniciais (VPS de 8 GB compartilhado):**

| Parâmetro | Valor |
|---|---|
| `shared_buffers` | 1GB |
| `effective_cache_size` | 3GB |
| `work_mem` | 16MB |
| `maintenance_work_mem` | 256MB |
| `max_connections` | 50 (pool da API: 10) |
| `password_encryption` | scram-sha-256 |
| `log_min_duration_statement` | 500ms |

Regras que dependem de data (ex.: expiração do link) usam `America/Sao_Paulo`.

**Usuários do banco:**

| Usuário | Permissão |
|---|---|
| `netuno_migrador` | Dono do schema; só o passo de migração usa |
| `netuno_app` | Leitura e escrita, sem DDL; em `auditoria`, só `INSERT` e `SELECT` |
| `netuno_portal_leitura` | Somente leitura nas views do schema `portal` (já está na migração) |

**Migrações:** SQL puro em `db/migrations/`, aplicado com **dbmate** antes de
subir a nova versão da API, sempre depois de um backup. Acesso a dados com
Kysely (SQL tipado e parametrizado).

**Mudanças no schema atual** (nunca foi aplicado num banco, então dá para
editar as migrações existentes):

- Acrescentar as tabelas de autenticação do Better Auth (usuário, sessão,
  conta, verificação, segundo fator), separadas para interno e portal.
- `usuarios.auth_id` e `portal_usuarios.auth_id` ligam à conta de
  autenticação; a senha da role do portal vem do `.env`.
- `anexos.storage_path` passa a ser caminho relativo no volume.

## 4. Autenticação

Mantém os três mecanismos de acesso, agora na própria API:

- **Interno** (admin e desenvolvedor): e-mail e senha + **TOTP obrigatório**.
  Sem auto-cadastro; o primeiro admin é criado por script no servidor.
- **Portal:** convite, e-mail e senha + TOTP obrigatório.
- **Link por PI + OTP:** sem mudança no desenho ([06-seguranca.md](06-seguranca.md), seção 2.4).

Sessão em cookie `__Host-`, `httpOnly`, `Secure`, `SameSite`, revogável no
banco, com verificação de `Origin` nas escritas. O usuário não perde a sessão
no reload.

Convite e recuperação de senha passam a depender de e-mail **já na primeira
versão**.

## 5. Arquivos (anexos, logo, ícone)

- `/srv/netuno/anexos/{processo_id}/{anexo_id}`; nome original só no banco.
- Upload em um passo (`multipart`) pela API: limite de 25 MB, allowlist de
  tipos. Download pela API, depois de checar o acesso ao PI e, no portal,
  `visivelNoPortal`.
- Cópias: o original no VPS, a criptografada na Magalu e a imagem do servidor
  no backup da Hostinger.
- Espaço: estimativa de ~70 GB livres para anexos nos 100 GB. Se faltar, subir
  de plano ou mover para armazenamento de objetos.
- Antivírus (ClamAV) fica fora no início: consome bastante RAM. Reavaliar
  quando o portal aceitar upload (hoje é somente leitura).

## 6. Segurança do servidor

- Conta Hostinger com **2FA** (ela controla servidor e DNS).
- SSH só por chave, sem login de root, usuário próprio de deploy.
- Firewall do painel da Hostinger **e** `ufw`: só 22, 80 e 443. O Docker
  contorna o `ufw` nas portas publicadas: **só o Caddy publica portas**.
- `fail2ban` e atualizações automáticas de segurança (janela de reboot
  noturna).
- Segredos em `/srv/netuno/.env` (`chmod 600`), fora do git e com cópia num
  gerenciador de senhas.
- Limite de requisições na API (`@fastify/rate-limit`), mais rígido em login,
  OTP e link.
- Headers de segurança (CSP, HSTS etc.) no Caddy.
- O link de redefinir senha e de convite leva o token na URL: o log de acesso
  do Caddy e da API **não pode gravá-lo** (ver
  [07-contrato-api.md](07-contrato-api.md)).
- **Nunca expor o front com o login mock:** ele aceita qualquer senha. Antes
  da autenticação real, só com `basic_auth` do Caddy na frente.

## 7. Backup e recuperação

**Decidido em 2026-12-21: por enquanto, só o backup padrão da Hostinger.**

- Semanal e incluso no plano. Pela central de ajuda em 2026-12-21: até 4
  cópias; snapshot manual, um só, que expira em 1 dia; restaurar
  **sobrescreve o VPS todo**, sem recuperação por arquivo.
- Complemento sem custo: `pg_dump` a cada 6 h no próprio disco (7 dias). Dá
  cópia consistente do banco dentro da imagem semanal e permite desfazer um
  erro sem restaurar o servidor.
- Snapshot manual antes de atualizações arriscadas.

**Riscos aceitos:**

- Perda do servidor pode custar **até uma semana** de dados.
- Não há cópia fora da Hostinger: problema na conta leva servidor e backups.
- Os backups não são criptografados em repouso e a Hostinger não informa o
  país onde ficam.

**Rever antes de usar com dados reais.** Próximo passo recomendado: cópia
criptografada (restic) na Magalu Cloud, no Brasil (cerca de R$ 2 a 10/mês).

## 8. Monitoramento e logs

- Disponibilidade: verificador externo em `/api/saude` (conferir se o plano
  gratuito permite uso comercial).
- Alerta se o `pg_dump` não rodar (ex.: Healthchecks.io).
- Alerta de disco acima de 80%.
- Logs do Docker **com rotação** (`max-size`), sem token nem dado pessoal.
- Auditoria da aplicação na tabela `auditoria`.

## 9. Deploy

GitHub Actions: type-check, lint e build → imagens no GHCR → por SSH no VPS:
backup, migração, `docker compose up -d`, teste de saúde. Voltar atrás =
subir a tag anterior (migrações precisam ser compatíveis com a versão
anterior).

Desenvolvimento local: Postgres em Docker (no Windows exige Docker Desktop com
WSL2). Homologação no mesmo VPS só quando fizer falta.

Estrutura no repositório: `server/` (API) e `deploy/` (compose, Caddyfile,
scripts).

## 10. DNS (Hostinger)

- Registros **A** (e AAAA, se usar IPv6) de `netuno` e `portal` para o IP do
  VPS.
- E-mail: conferir SPF, DKIM e DMARC do Google Workspace. Não mexer nos MX.
- Conferir no primeiro dia se o VPS consegue sair pela porta 587.

## 11. Ordem de execução

1. Revisar este plano e contratar o VPS.
2. Provisionar e endurecer o servidor, DNS, Caddy, `pg_dump` local.
3. Banco: ajustar e aplicar as migrações.
4. API com autenticação real; trocar o provedor mock no front.
5. CRUD na API e migração dos Contexts.
6. Anexos, numerário em PDF, e-mail.
7. Portal do cliente e link com OTP.

## 12. Custos e LGPD

### Custos

| Item | Custo |
|---|---|
| VPS KVM 2 | R$ 1.055,76 adiantados por 24 meses (R$ 43,99/mês); renovação R$ 77,99/mês |
| Backup semanal da Hostinger | incluso; o diário é pago (preço no painel) |
| E-mail (Google Workspace) e domínio | já contratados |
| Software, certificados, GitHub Actions | sem custo no volume esperado |

Total aproximado: **R$ 43,99/mês** nos primeiros 24 meses e **R$ 77,99/mês**
na renovação.

### LGPD: onde os dados ficam

Guardar cópia fora do Brasil é **transferência internacional** (Lei 13.709,
art. 33), que exige uma base: país com nível adequado reconhecido pela ANPD,
cláusulas-padrão contratuais ou outra hipótese do artigo. Criptografar antes
de enviar reduz o risco, mas não tratar como dispensa. O país do backup da
Hostinger não é informado, então ele pode configurar transferência. Registrar
no aviso de privacidade a Hostinger (empresa estrangeira; o contrato admite
tratamento fora do país de origem) e o e-mail (Google).

A confirmar com quem cuida do jurídico: regulamento de transferência
(Resolução CD/ANPD nº 19/2024) e o reconhecimento da União Europeia como
adequada (2026) não foram verificados na fonte oficial.

## 13. Em aberto

1. E-mail pelo Google Workspace (confirmar que o plano continua ativo).
2. Perguntar à Hostinger em que país ficam os backups do VPS.

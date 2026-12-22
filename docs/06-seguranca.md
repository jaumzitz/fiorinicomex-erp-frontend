# Segurança: autenticação, autorização e comunicação (Fase 2)

Diretrizes para o back-end. Complementa
[08-implantacao-vps.md](08-implantacao-vps.md), que fixa **o quê** (VPS,
autenticação na API, arquivos em disco). Este documento fixa **como**. Status:
**proposta (2026-12-19, adaptada ao VPS em 2026-12-21)**.

## 1. Atores e níveis de acesso

| Ator | Autenticação | Escopo | Escrita |
|---|---|---|---|
| **Operador/admin** (Fiorini) | Conta interna + TOTP | Tudo | Sim |
| **Desenvolvedor** | Conta interna + TOTP, papel próprio | Tudo, inclusive produção (decidido 2026-12-19) | Sim |
| **Cliente (conta do portal)** | Conta do portal (e-mail + senha + TOTP) | PIs da sua `empresa_id`, só campos de portal | Não |
| **Visitante por link** | JWT `{processoId, ver}` + OTP | Um único PI, só campos de portal | Não |
| **Sistema** (API, tarefas) | Usuários do banco e do servidor | Menor privilégio | n/a |

Contas internas e do portal são **separadas**: tabelas, cookies e rotas
próprios. Uma sessão de um lado nunca vale no outro.

### 1.1 Papéis internos (decidido 2026-12-19)

`usuarios.papel`: `admin` ou `desenvolvedor`, lido do banco a cada request.

- `admin`: tudo, inclusive gestão de usuários e preferências.
- `desenvolvedor`: **pode acessar dados de produção**. Como o acesso é amplo,
  as compensações são: MFA obrigatório, **toda ação do desenvolvedor entra na
  auditoria** (seção 7) com o papel registrado, e acesso ao servidor e ao
  banco só por chave SSH individual.
- Não criar mais papéis até haver necessidade. O sistema tem uma pessoa só.

Regra de ouro: **autorização é sempre decidida na API**. Guardas de rota no
React (`/admin/*`, esconder botões) são só UX, nunca controle de acesso.

## 2. Autenticação

Implementada com **Better Auth** dentro da API. Não escrever à mão hash de
senha, sessão ou TOTP.

### 2.1 Contas internas
- Criação **só por admin** (convite). Auto-cadastro desligado. O primeiro
  admin é criado por script no servidor.
- **MFA obrigatório (TOTP)**. SMS não, por causa de SIM swap.
- Senha: mínimo 12 caracteres, sem expiração periódica forçada (NIST 800-63B),
  bloqueio progressivo por tentativas.
- Recuperação por e-mail. Documentar o plano de *break-glass* (o que fazer se
  o único admin perder o TOTP).

### 2.2 Contas do portal
- **Sem auto-cadastro.** A Fiorini convida os contatos da empresa e cria a
  linha em `portal_usuarios` (`auth_id`, `empresa_id`).
- Respostas de login e recuperação não revelam se o e-mail existe.
- **MFA obrigatório** (decidido 2026-12-19), porque o portal expõe dados
  bancários no estágio "Pagamento Disponível". O TOTP é cadastrado no primeiro
  acesso; redefinição via admin.
- Desativar conta = `portal_usuarios.ativo = false` **e** apagar as sessões.

### 2.3 Sessão no navegador
- Sessão no banco, identificada por cookie `__Host-`, `httpOnly`, `Secure`,
  `SameSite`. Nenhum token acessível ao JavaScript e nada em `localStorage`.
- Expiração absoluta e por inatividade (ex.: 7 dias no interno). Logout e
  desativação apagam a sessão, com efeito imediato.
- Escritas verificam o header `Origin` (proteção contra CSRF).
- Mesmo com cookie `httpOnly`, XSS age em nome do usuário: CSP restritiva
  (seção 5) e nada de `dangerouslySetInnerHTML` com dado de usuário.

### 2.4 Link assinado por PI
Escopo de um único PI, somente leitura, sem conta. Regras de acesso:

- **Expiração (decidido 2026-09-27):** 30 dias após `data_encerramento` ou
  depois que o PI virar `cancelado`, avaliada **a cada request** contra o
  banco. O `exp` do JWT é só um teto distante (ex.: 1 ano).
- **Revogação:** o JWT leva `ver`, comparado a `processos.link_token_version`.
  Incrementar a coluna invalida todos os links do PI.

Endurecimentos:

1. **O link carrega um segredo.** Quem tem a URL chega à verificação. Por isso:
   - Token no **fragmento** (`/p/…#t=<jwt>`), que não vai em logs de servidor
     nem em `Referer`. O front lê e envia no header `Authorization`.
   - `Referrer-Policy: no-referrer` e `Cache-Control: no-store`.
2. **Segundo fator por OTP de e-mail (decidido 2026-12-19).** O link sozinho
   **não** dá acesso aos dados:
   1. A API valida o JWT e devolve **somente os e-mails dos contatos ativos da
      empresa, mascarados** (ex.: `j***@fiorini.com.br`). Nada mais do PI.
   2. O usuário escolhe um e-mail. O front envia o **id do contato**, nunca o
      endereço.
   3. A API gera um código de **6 dígitos** (CSPRNG), guarda **só o hash**
      (HMAC) com `processo_id`, `contato_id`, expiração de **5 min**,
      tentativas e `usado_em`, e envia por e-mail.
   4. Confirmado o código, a API emite uma **sessão** de **4 h** de **duração
      absoluta**, escopada àquele PI. É ela, e não o JWT do link, que libera a
      leitura.
   - Limites: **5 tentativas** por código; novo envio com intervalo mínimo de
     **60 s** e teto de **5 envios/hora por PI** e por contato; mesma resposta
     para código errado, expirado ou usado; uso único.
   - Sem contato ativo com e-mail, o link fica inutilizável e a UI avisa o
     admin. Empresa ou contato inativo invalida o OTP em andamento.
   - Dados sensíveis (dados bancários, QR) só aparecem **após** o OTP.
   - Envio pelo SMTP do Google Workspace, com SPF, DKIM e DMARC.
   - Tabela `link_otp`, com limpeza periódica das linhas expiradas.
3. **Assinatura:** HMAC-SHA256 com chave de 256 bits no `.env` do servidor,
   com `kid` para rotação. Verificar `alg` explicitamente (rejeitar `none` e
   troca de algoritmo), `iss`, `aud` e `exp`.
4. **Sem cache** da verificação: revogação e expiração valem na hora.
5. Checar a cada request: `ver`, status do PI, prazo **e empresa ativa**.
6. Rota de leitura separada. O JWT de link **nunca** serve em rota interna nem
   de conta.
7. Registrar acessos por link (PI, hora, IP truncado).

### 2.5 Parâmetros configuráveis (decidido 2026-12-19)

Tela **Administração → Segurança e autenticação** (`/admin/seguranca`).
Persistência na tabela singleton `configuracao_seguranca`, **não** em
`localStorage`.

| Parâmetro | Padrão | Limites (validados no servidor) |
|---|---|---|
| Validade do OTP | 5 min | 1 a 30 min |
| Duração da sessão do link (absoluta) | 4 h | 15 min a 12 h |
| Tentativas por código | 5 | 3 a 10 |
| Intervalo mínimo entre envios | 60 s | 30 s a 10 min |
| Envios de OTP por hora, por PI e por contato | 5 | 1 a 20 |
| Validade do link após encerramento/cancelamento do PI | 30 dias | 1 a 365 dias |

- **A UI nunca é a barreira.** A API valida contra os limites acima, fixos no
  código.
- Toda alteração entra na **auditoria** (quem, valor anterior e novo).
- A API lê a configuração com cache de até 60 s.
- **Não configuráveis na tela** (mudam com deploy): MFA obrigatório, política
  de senha, duração da sessão das contas.

## 3. Autorização na API

- **Famílias de rotas separadas:** `/api/interno/*` (sessão interna),
  `/api/portal/*` (sessão do portal) e `/api/link/*` (JWT do link e sessão do
  OTP). O host do portal não expõe `/api/interno`.
- **Papel e empresa vêm da sessão e do banco, nunca do corpo ou da query.** O
  `empresa_id` do portal sai de `portal_usuarios`.
- **Risco principal: IDOR/BOLA**, porque o filtro é no código, sem RLS:
  - Todo acesso do portal passa por um módulo único
    (`buscarProcessosDoCliente` e equivalentes). **Proibido SQL solto em
    handler do portal.**
  - PI de outra empresa responde **404**, não 403.
  - Testes automatizados de isolamento entre empresas (primeira área a ter
    testes).
- **Defesa no banco:** o portal usa o usuário `netuno_portal_leitura`, somente
  leitura e só nas **views** do schema `portal`.
- **Allowlist de resposta:** o portal nunca devolve `ProcessoImportacao`
  inteiro. `visivelNoPortal` é filtrado no servidor (padrão é oculto). Campos
  internos nunca saem.
- **Validação de entrada** em toda rota (Zod). Consultas **sempre
  parametrizadas**.
- **Mass assignment:** escrita aceita lista explícita de campos. `id`,
  `ativo`, `criado_em` e `link_token_version` nunca vêm do cliente.
- IDs e número do PI são gerados pelo servidor.

## 4. Protocolos e comunicação

- **TLS 1.2+** em tudo (Caddy, certificados automáticos) e HSTS.
- Front e API na **mesma origem**: CORS não é habilitado.
- **Domínios separados** para ERP e portal, isolando cookies e CSP.
- **Limite de requisições** na API, mais rígido em login, OTP e link. Sem WAF
  no início.
- **Erros** genéricos ao cliente, detalhe só no log, sem stack trace.
- Links em e-mails sem credenciais embutidas, fora o token do link por PI.

## 5. Front-end

Headers enviados pelo Caddy:

- `Content-Security-Policy`: `default-src 'self'`; `frame-ancestors 'none'`;
  `object-src 'none'`. Sem `unsafe-inline` em script.
- `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer` (portal) e `strict-origin-when-cross-origin`
  (interno), `Permissions-Policy` mínimo.
- Variáveis `VITE_*` são **públicas** no bundle. Nenhum segredo.
- `npm audit` no CI e Dependabot.
- Sessão expirada (401): ir ao login e limpar o estado em memória.

## 6. Dados e arquivos

**Anexos**
- Caminho gerado no servidor (`anexo_id` uuid). O nome enviado pelo usuário é
  sanitizado e guardado só no banco.
- Upload com limite de 25 MB e allowlist de tipos (PDF, imagens, planilhas,
  XML), conferindo o conteúdo e não só a extensão.
- Download só depois de checar o acesso ao PI (e `visivelNoPortal` no portal),
  com `Content-Disposition: attachment` para tipos não-imagem.
- Logo e ícone: PNG, JPG ou WebP. SVG rejeitado (pode carregar script).

**Banco e segredos**
- Segredos no `.env` do servidor (`chmod 600`) e num gerenciador de senhas,
  nunca no git.
- Um usuário de banco por função (migração, aplicação, portal).
- Backup: por enquanto o da Hostinger, com os riscos em 08, seção 7. Testar a
  restauração.

**LGPD** — o sistema guarda dados de pessoas físicas e dados bancários de
empresa.
- Base legal e finalidade: execução do serviço aduaneiro. Registrar isso.
- *Soft delete* **não atende pedido de eliminação** de titular. Prever rotina
  de anonimização de `contatos`, `portal_usuarios` e `comentarios`.
- **Retenção: 5 anos (inicial, decidido 2026-12-19)** a partir de
  `data_encerramento` ou do cancelamento, para PI, anexos, numerários e
  auditoria; depois, anonimizar ou excluir. OTPs e logs de acesso por link têm
  retenção bem menor (ex.: 90 dias).
- Sem dados pessoais em logs de aplicação.

## 7. Auditoria e monitoramento

- `Comentario.autor` hoje é texto livre. Com auth real vira `usuario_id`.
- Tabela **auditoria** append-only para escritas sensíveis: status do PI,
  numerário, dados bancários, geração e revogação de link, usuários e
  visibilidade no portal.
- Logs com retenção definida (ex.: 90 dias), sem token nem senha.
- Alertas: disponibilidade, falha de backup, disco, picos de 401/403.
- Conta Hostinger com 2FA.

## 8. Pendências

Decididas: desenvolvedor com acesso a produção; link com OTP por e-mail
mascarado; MFA obrigatório no portal; retenção de 5 anos; TOTP; sem WAF no
início.

Falta implementar: API, autenticação, convites, role de **escrita** para o
fluxo do OTP (`netuno_portal_leitura` só lê), job de
`limpar_link_efemeros()`, expurgo após 5 anos, plano de break-glass,
`buscarProcessosDoCliente` e DTOs do portal.

Em aberto: confirmar o prazo legal mínimo de retenção com contador ou
jurídico.
